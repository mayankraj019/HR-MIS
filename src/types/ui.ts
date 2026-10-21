export type WorkflowStatus =
  | "DRAFT"
  | "SUBMITTED"
  | "APPROVED"
  | "REJECTED"
  | "CANCELLED"
  | "CLOSED";

export type SyncStatus =
  | "SYNCED"
  | "PENDING_SYNC"
  | "SYNCING"
  | "OFFLINE"
  | "CONFLICT"
  | "FAILED";

export interface SyncState {
  status: SyncStatus;
  pendingCount: number;
  lastSyncedAt?: Date;
  errorMessage?: string;
}

export interface GPSCoordinate {
  latitude: number;
  longitude: number;
  accuracyMeters: number;
  timestamp: number;
  isMocked?: boolean;
}

export interface FileAttachment {
  id: string;
  fileName: string;
  fileSizeBytes: number;
  mimeType: string;
  previewUrl?: string;
  storagePath?: string;
}
