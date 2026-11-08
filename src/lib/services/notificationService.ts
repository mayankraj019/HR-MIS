/**
 * BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
 * Phase 14: In-App Notification and Multi-Channel Delivery Service
 *
 * Implements:
 * 1. Role-scoped in-app notifications
 * 2. Deterministic idempotency keys for deduplication
 * 3. Read/unread tracking and badge counters
 * 4. Multi-channel delivery attempts logging (IN_APP, EMAIL, SMS)
 * 5. Bounded retry backoff and safe queue processing
 */

import { supabase } from "@/lib/supabase/client";
import {
  NotificationRecord,
  NotificationDeliveryAttemptRecord,
  CreateNotificationPayload,
  DeliveryChannel,
  DeliveryStatus,
} from "@/types/notification";
import { ExternalNotificationClient } from "./externalNotificationClient";
import { ValidationError, DatabaseError, NotFoundError } from "@/lib/errors";

const MAX_DELIVERY_ATTEMPTS = 3;

export class NotificationService {
  /**
   * Fetches notifications for the authenticated recipient.
   */
  static async getNotifications(options?: {
    unreadOnly?: boolean;
    limit?: number;
  }): Promise<NotificationRecord[]> {
    try {
      let query = (supabase as any)
        .from("notifications")
        .select(`
          id,
          recipient_id,
          notification_type,
          title,
          message,
          severity,
          reporting_period_start,
          reporting_period_end,
          compliance_evaluation_id,
          action_url,
          is_read,
          read_at,
          idempotency_key,
          created_at,
          updated_at,
          recipient:employees!notifications_recipient_id_fkey(
            id,
            full_name,
            employee_code
          )
        `)
        .order("created_at", { ascending: false });

      if (options?.unreadOnly) {
        query = query.eq("is_read", false);
      }

      if (options?.limit && options.limit > 0) {
        query = query.limit(options.limit);
      }

      const { data, error } = await query;
      if (error) {
        throw new DatabaseError(error.message);
      }

      return (data || []) as NotificationRecord[];
    } catch (err: any) {
      if (err instanceof ValidationError || err instanceof DatabaseError) throw err;
      throw new DatabaseError(err.message || "Failed to fetch notifications.");
    }
  }

  /**
   * Returns unread notifications count for the authenticated recipient.
   */
  static async getUnreadCount(): Promise<number> {
    try {
      const { count, error } = await (supabase as any)
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .eq("is_read", false);

      if (error) {
        throw new DatabaseError(error.message);
      }

      return count || 0;
    } catch (err: any) {
      return 0;
    }
  }

  /**
   * Marks a specific notification as read.
   */
  static async markAsRead(notificationId: string): Promise<NotificationRecord> {
    try {
      if (!notificationId) throw new ValidationError("Notification ID is required.");

      const { data, error } = await (supabase as any)
        .from("notifications")
        .update({
          is_read: true,
          read_at: new Date().toISOString(),
        })
        .eq("id", notificationId)
        .select()
        .single();

      if (error) {
        throw new DatabaseError(error.message);
      }

      if (!data) {
        throw new NotFoundError("Notification not found or access denied.");
      }

      return data as NotificationRecord;
    } catch (err: any) {
      if (err instanceof ValidationError || err instanceof NotFoundError) throw err;
      throw new DatabaseError(err.message || "Failed to mark notification as read.");
    }
  }

  /**
   * Marks all unread notifications as read for the current user.
   */
  static async markAllAsRead(): Promise<number> {
    try {
      const { data, error } = await (supabase as any)
        .from("notifications")
        .update({
          is_read: true,
          read_at: new Date().toISOString(),
        })
        .eq("is_read", false)
        .select("id");

      if (error) {
        throw new DatabaseError(error.message);
      }

      return data?.length || 0;
    } catch (err: any) {
      throw new DatabaseError(err.message || "Failed to mark all notifications as read.");
    }
  }

  /**
   * Creates a notification idempotently using a deterministic key.
   * If a notification with the same idempotency key already exists, returns the existing record.
   */
  static async createNotification(payload: CreateNotificationPayload): Promise<NotificationRecord> {
    try {
      if (!payload.recipient_id) throw new ValidationError("Recipient ID is required.");
      if (!payload.title || payload.title.trim().length < 3) {
        throw new ValidationError("Title must be at least 3 characters.");
      }
      if (!payload.message || payload.message.trim().length < 5) {
        throw new ValidationError("Message must be at least 5 characters.");
      }
      if (!payload.idempotency_key) {
        throw new ValidationError("Deterministic idempotency_key is required.");
      }

      // Check if notification with this idempotency key already exists
      const { data: existing } = await (supabase as any)
        .from("notifications")
        .select("*")
        .eq("idempotency_key", payload.idempotency_key)
        .maybeSingle();

      if (existing) {
        return existing as NotificationRecord;
      }

      // Insert new notification
      const { data, error } = await (supabase as any)
        .from("notifications")
        .insert({
          recipient_id: payload.recipient_id,
          notification_type: payload.notification_type,
          title: payload.title.trim(),
          message: payload.message.trim(),
          severity: payload.severity || "INFO",
          reporting_period_start: payload.reporting_period_start || null,
          reporting_period_end: payload.reporting_period_end || null,
          compliance_evaluation_id: payload.compliance_evaluation_id || null,
          action_url: payload.action_url || null,
          idempotency_key: payload.idempotency_key,
        })
        .select()
        .single();

      if (error) {
        // If race condition caused unique constraint violation, return existing
        if (error.code === "23505") {
          const { data: duplicate } = await (supabase as any)
            .from("notifications")
            .select("*")
            .eq("idempotency_key", payload.idempotency_key)
            .single();
          if (duplicate) return duplicate as NotificationRecord;
        }
        throw new DatabaseError(error.message);
      }

      // Log initial in-app delivery attempt
      await this.recordDeliveryAttempt(data.id, "IN_APP", 1, "DELIVERED", "SYSTEM_IN_APP");

      return data as NotificationRecord;
    } catch (err: any) {
      if (err instanceof ValidationError) throw err;
      throw new DatabaseError(err.message || "Failed to create notification.");
    }
  }

  /**
   * Records a delivery attempt for auditing multi-channel delivery.
   */
  static async recordDeliveryAttempt(
    notificationId: string,
    channel: DeliveryChannel,
    attemptNumber: number,
    status: DeliveryStatus,
    provider: string,
    providerResponse?: Record<string, any>,
    errorMessage?: string,
    nextRetryAt?: string
  ): Promise<NotificationDeliveryAttemptRecord> {
    try {
      const { data, error } = await (supabase as any)
        .from("notification_delivery_attempts")
        .insert({
          notification_id: notificationId,
          channel,
          attempt_number: attemptNumber,
          status,
          provider,
          provider_response: providerResponse || null,
          error_message: errorMessage || null,
          next_retry_at: nextRetryAt || null,
          completed_at: status === "DELIVERED" || status === "ACCEPTED" ? new Date().toISOString() : null,
        })
        .select()
        .single();

      if (error) {
        throw new DatabaseError(error.message);
      }

      return data as NotificationDeliveryAttemptRecord;
    } catch (err: any) {
      // Non-fatal delivery attempt logging
      return {
        id: "local-attempt",
        notification_id: notificationId,
        channel,
        attempt_number: attemptNumber,
        status,
        provider,
        attempted_at: new Date().toISOString(),
        created_at: new Date().toISOString(),
      };
    }
  }

  /**
   * Dispatches a notification across configured channels with retry tracking.
   */
  static async dispatchMultiChannel(
    notification: NotificationRecord,
    channels: DeliveryChannel[] = ["IN_APP"],
    recipientContact?: { email?: string; phone?: string; consent?: boolean }
  ): Promise<void> {
    for (const channel of channels) {
      if (channel === "IN_APP") continue; // Already delivered on insert

      const result = await ExternalNotificationClient.dispatch({
        recipientId: notification.recipient_id,
        recipientEmail: recipientContact?.email,
        recipientPhone: recipientContact?.phone,
        channel,
        title: notification.title,
        message: notification.message,
        hasRecipientConsent: recipientContact?.consent,
      });

      await this.recordDeliveryAttempt(
        notification.id,
        channel,
        1,
        result.status,
        result.provider,
        result.providerResponse,
        result.errorMessage
      );
    }
  }

  /**
   * Retries failed notification deliveries with bounded exponential backoff.
   */
  static async retryDelivery(
    attemptId: string,
    currentAttemptNumber: number
  ): Promise<DeliveryStatus> {
    if (currentAttemptNumber >= MAX_DELIVERY_ATTEMPTS) {
      // Mark as exhausted
      await (supabase as any)
        .from("notification_delivery_attempts")
        .update({ status: "EXHAUSTED" })
        .eq("id", attemptId);
      return "EXHAUSTED";
    }

    const nextAttempt = currentAttemptNumber + 1;
    const backoffMinutes = Math.pow(2, nextAttempt) * 5; // 20m, 40m, etc.
    const nextRetry = new Date(Date.now() + backoffMinutes * 60 * 1000).toISOString();

    await (supabase as any)
      .from("notification_delivery_attempts")
      .update({
        attempt_number: nextAttempt,
        status: "RETRY_SCHEDULED",
        next_retry_at: nextRetry,
      })
      .eq("id", attemptId);

    return "RETRY_SCHEDULED";
  }
}

