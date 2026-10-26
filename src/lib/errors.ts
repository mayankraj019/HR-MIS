/**
 * Centralised Domain Error Classes for BAIF HR MIS
 * Standardises client, network, authentication, and database error handling.
 */

export class AppError extends Error {
  public readonly code: string;
  public readonly statusCode: number;
  public readonly isOperational: boolean;
  public readonly details?: Record<string, unknown>;

  constructor(message: string, code = "APP_ERROR", statusCode = 500, details?: Record<string, unknown>) {
    super(message);
    this.name = this.constructor.name;
    this.code = code;
    this.statusCode = statusCode;
    this.isOperational = true;
    this.details = details;

    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, this.constructor);
    }
  }
}

export class AuthError extends AppError {
  constructor(message = "Authentication required or session expired", details?: Record<string, unknown>) {
    super(message, "AUTH_ERROR", 401, details);
  }
}

export class PermissionError extends AppError {
  constructor(message = "You do not have permission to perform this action", details?: Record<string, unknown>) {
    super(message, "PERMISSION_DENIED", 403, details);
  }
}

export class NetworkError extends AppError {
  constructor(message = "Network connection unavailable", details?: Record<string, unknown>) {
    super(message, "NETWORK_ERROR", 503, details);
  }
}

export class ValidationError extends AppError {
  constructor(message: string, details?: Record<string, unknown>) {
    super(message, "VALIDATION_ERROR", 422, details);
  }
}

export class SyncConflictError extends AppError {
  constructor(message = "Conflict detected with server state during synchronization", details?: Record<string, unknown>) {
    super(message, "SYNC_CONFLICT", 409, details);
  }
}

export class DatabaseError extends AppError {
  constructor(message: string, details?: Record<string, unknown>) {
    super(message, "DATABASE_ERROR", 500, details);
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Requested resource not found", details?: Record<string, unknown>) {
    super(message, "NOT_FOUND", 404, details);
  }
}

export class ConflictError extends AppError {
  constructor(message = "Conflict detected with existing record", details?: Record<string, unknown>) {
    super(message, "CONFLICT", 409, details);
  }
}

/**
 * Normalises an unknown thrown error into an AppError instance.
 */
export function normalizeError(error: unknown): AppError {
  if (error instanceof AppError) {
    return error;
  }

  if (error instanceof Error) {
    return new AppError(error.message, "UNEXPECTED_ERROR", 500, {
      originalName: error.name,
    });
  }

  return new AppError(
    typeof error === "string" ? error : "An unexpected error occurred",
    "UNKNOWN_ERROR",
    500
  );
}
