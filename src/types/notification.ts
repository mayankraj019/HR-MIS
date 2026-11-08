/**
 * BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
 * Phase 14: In-App Notification and Multi-Channel Delivery Types
 */

export type NotificationType =
  | "SUBMISSION_OVERDUE"
  | "SUBMISSION_INCOMPLETE"
  | "COMPLIANCE_EXCEPTION"
  | "SUBMISSION_RESOLVED"
  | "COMPLIANCE_DIGEST"
  | "SYSTEM_ALERT";

export type NotificationSeverity = "INFO" | "WARNING" | "CRITICAL";

export type DeliveryChannel = "IN_APP" | "EMAIL" | "SMS";

export type DeliveryStatus =
  | "PENDING"
  | "PROCESSING"
  | "ACCEPTED"
  | "DELIVERED"
  | "FAILED"
  | "RETRY_SCHEDULED"
  | "EXHAUSTED";

export interface NotificationRecord {
  id: string;
  recipient_id: string;
  notification_type: NotificationType;
  title: string;
  message: string;
  severity: NotificationSeverity;
  reporting_period_start?: string | null;
  reporting_period_end?: string | null;
  compliance_evaluation_id?: string | null;
  action_url?: string | null;
  is_read: boolean;
  read_at?: string | null;
  idempotency_key: string;
  created_at: string;
  updated_at: string;
  recipient?: {
    id: string;
    full_name: string;
    employee_code: string;
  } | null;
}

export interface NotificationDeliveryAttemptRecord {
  id: string;
  notification_id: string;
  channel: DeliveryChannel;
  attempt_number: number;
  status: DeliveryStatus;
  provider: string;
  provider_response?: Record<string, any> | null;
  error_message?: string | null;
  next_retry_at?: string | null;
  attempted_at: string;
  completed_at?: string | null;
  created_at: string;
}

export interface CreateNotificationPayload {
  recipient_id: string;
  notification_type: NotificationType;
  title: string;
  message: string;
  severity?: NotificationSeverity;
  reporting_period_start?: string;
  reporting_period_end?: string;
  compliance_evaluation_id?: string;
  action_url?: string;
  idempotency_key: string;
}

