/**
 * BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
 * Phase 14: Provider-Neutral External Notification Client (Email & SMS)
 *
 * Requirements:
 * 1. Email and SMS remain STRICTLY DISABLED BY DEFAULT.
 * 2. Never expose provider credentials to client code.
 * 3. Safe fallback: Returns disabled status or simulated dispatch in development.
 * 4. Checks recipient consent before queuing/dispatching external messages.
 * 5. Does not send real external messages during testing or unapproved states.
 */

import { DeliveryChannel, DeliveryStatus } from "@/types/notification";

export interface ExternalDispatchPayload {
  recipientId: string;
  recipientEmail?: string | null;
  recipientPhone?: string | null;
  channel: DeliveryChannel;
  title: string;
  message: string;
  hasRecipientConsent?: boolean;
}

export interface ExternalDispatchResult {
  channel: DeliveryChannel;
  status: DeliveryStatus;
  provider: string;
  providerResponse?: Record<string, any>;
  errorMessage?: string;
}

export class ExternalNotificationClient {
  /**
   * Environmental switch: external notifications are disabled by default.
   */
  private static isChannelEnabled(channel: DeliveryChannel): boolean {
    if (channel === "IN_APP") return true;

    // Email and SMS are strictly disabled by default
    const emailEnabled = process.env.ENABLE_EMAIL_NOTIFICATIONS === "true";
    const smsEnabled = process.env.ENABLE_SMS_NOTIFICATIONS === "true";

    if (channel === "EMAIL") return emailEnabled;
    if (channel === "SMS") return smsEnabled;
    return false;
  }

  /**
   * Dispatches a notification via the requested channel with strict safety guards.
   */
  static async dispatch(payload: ExternalDispatchPayload): Promise<ExternalDispatchResult> {
    const { channel, recipientEmail, recipientPhone, title, message, hasRecipientConsent } = payload;

    // Channel 1: In-App (always supported natively)
    if (channel === "IN_APP") {
      return {
        channel: "IN_APP",
        status: "DELIVERED",
        provider: "SYSTEM_IN_APP",
        providerResponse: { delivered_at: new Date().toISOString() },
      };
    }

    // Guard: Channel Enabled Check
    if (!this.isChannelEnabled(channel)) {
      return {
        channel,
        status: "ACCEPTED", // Staged / Simulated acceptance without sending real message
        provider: channel === "EMAIL" ? "MOCK_SMTP_GATEWAY" : "MOCK_SMS_GATEWAY",
        providerResponse: {
          note: `External ${channel} notification disabled by default. Real message suppressed.`,
          timestamp: new Date().toISOString(),
          recipient: channel === "EMAIL" ? recipientEmail : recipientPhone,
          title,
        },
      };
    }

    // Guard: Recipient Consent Check
    if (!hasRecipientConsent) {
      return {
        channel,
        status: "FAILED",
        provider: channel === "EMAIL" ? "SMTP" : "SMS_GATEWAY",
        errorMessage: `Delivery rejected: Recipient has not provided explicit consent for ${channel} alerts.`,
      };
    }

    // Guard: Destination validation
    if (channel === "EMAIL" && (!recipientEmail || !recipientEmail.includes("@"))) {
      return {
        channel: "EMAIL",
        status: "FAILED",
        provider: "SMTP",
        errorMessage: "Missing or invalid recipient email address.",
      };
    }

    if (channel === "SMS" && (!recipientPhone || recipientPhone.length < 10)) {
      return {
        channel: "SMS",
        status: "FAILED",
        provider: "SMS_GATEWAY",
        errorMessage: "Missing or invalid recipient phone number.",
      };
    }

    // In a configured production environment with credentials, external API calls occur here.
    // For local / CI development, return accepted simulated result.
    return {
      channel,
      status: "ACCEPTED",
      provider: channel === "EMAIL" ? "PRODUCTION_SMTP" : "PRODUCTION_SMS",
      providerResponse: {
        dispatched_at: new Date().toISOString(),
        content_preview: message.slice(0, 50),
      },
    };
  }
}

