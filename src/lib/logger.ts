/**
 * Centralised Structured Logger for BAIF HR MIS
 * Provides uniform JSON logging with levels, timestamps, context tagging, and automatic PII sanitization.
 */

import { env } from "@/config/env";

export type LogLevel = "debug" | "info" | "warn" | "error";

interface LogEntry {
  level: LogLevel;
  message: string;
  timestamp: string;
  environment: string;
  target: "web" | "mobile";
  context?: Record<string, unknown>;
  error?: {
    name: string;
    message: string;
    stack?: string;
  };
}

const SENSITIVE_KEYS = [
  "password",
  "token",
  "secret",
  "authorization",
  "anonkey",
  "servicerolekey",
  "creditcard",
  "jwt",
  "cookie",
];

/**
 * Recursively redacts sensitive keys from log metadata to prevent credential leaks.
 */
function sanitizeMetadata(data: unknown): unknown {
  if (data === null || data === undefined) return data;
  if (typeof data !== "object") return data;

  if (Array.isArray(data)) {
    return data.map((item) => sanitizeMetadata(item));
  }

  const sanitized: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(data as Record<string, unknown>)) {
    const isSensitive = SENSITIVE_KEYS.some((s) => key.toLowerCase().includes(s));
    if (isSensitive) {
      sanitized[key] = "[REDACTED]";
    } else if (typeof val === "object" && val !== null) {
      sanitized[key] = sanitizeMetadata(val);
    } else {
      sanitized[key] = val;
    }
  }

  return sanitized;
}

const LEVEL_PRIORITY: Record<LogLevel, number> = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
};

class StructuredLogger {
  private minLevel: LogLevel = (process.env.NEXT_PUBLIC_LOG_LEVEL as LogLevel) || "info";

  private shouldLog(level: LogLevel): boolean {
    return LEVEL_PRIORITY[level] >= LEVEL_PRIORITY[this.minLevel];
  }

  private write(level: LogLevel, message: string, context?: Record<string, unknown>, err?: unknown) {
    if (!this.shouldLog(level)) return;

    const entry: LogEntry = {
      level,
      message,
      timestamp: new Date().toISOString(),
      environment: env.env,
      target: env.target,
      context: context ? (sanitizeMetadata(context) as Record<string, unknown>) : undefined,
    };

    if (err instanceof Error) {
      entry.error = {
        name: err.name,
        message: err.message,
        stack: env.isProduction ? undefined : err.stack,
      };
    }

    const jsonOutput = JSON.stringify(entry);

    switch (level) {
      case "error":
        console.error(jsonOutput);
        break;
      case "warn":
        console.warn(jsonOutput);
        break;
      case "info":
        console.info(jsonOutput);
        break;
      case "debug":
        console.debug(jsonOutput);
        break;
    }
  }

  debug(message: string, context?: Record<string, unknown>) {
    this.write("debug", message, context);
  }

  info(message: string, context?: Record<string, unknown>) {
    this.write("info", message, context);
  }

  warn(message: string, context?: Record<string, unknown>, err?: unknown) {
    this.write("warn", message, context, err);
  }

  error(message: string, err?: unknown, context?: Record<string, unknown>) {
    this.write("error", message, context, err);
  }
}

export const logger = new StructuredLogger();
