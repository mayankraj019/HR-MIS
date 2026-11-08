/**
 * BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
 * Phase 13: HR Documents Domain Types
 */

export type HRDocumentCategory =
  | "CONTRACT"
  | "CERTIFICATE"
  | "TRAINING_RECORD"
  | "APPRAISAL"
  | "ONBOARDING"
  | "EXIT_CLEARANCE"
  | "OTHER";

export type HRDocumentStatus = "ACTIVE" | "ARCHIVED" | "REPLACED";

export interface HRDocumentRecord {
  id: string;
  employee_id: string;
  document_category: HRDocumentCategory;
  title: string;
  description: string | null;
  storage_path: string;
  original_filename: string;
  file_size_bytes: number;
  mime_type: string;
  version_number: number;
  parent_document_id: string | null;
  is_current_version: boolean;
  status: HRDocumentStatus;
  expiry_date: string | null;
  uploaded_by_id: string;
  uploaded_at: string;
  archived_at: string | null;
  archived_by_id: string | null;
  client_mutation_id?: string | null;
  created_at: string;
  updated_at: string;
  // Joined relation metadata
  employee?: {
    id: string;
    employee_code: string;
    full_name: string;
    designation: string;
    primary_role: string;
  };
  uploader?: {
    id: string;
    full_name: string;
    employee_code: string;
  };
  archiver?: {
    id: string;
    full_name: string;
    employee_code: string;
  };
}

export interface UploadHRDocumentPayload {
  employee_id: string;
  document_category: HRDocumentCategory;
  title: string;
  description?: string;
  file: File | { name: string; size: number; type: string; buffer?: ArrayBuffer };
  expiry_date?: string;
  client_mutation_id?: string;
}

export interface ReplaceHRDocumentPayload {
  original_document_id: string;
  title?: string;
  description?: string;
  file: File | { name: string; size: number; type: string; buffer?: ArrayBuffer };
  expiry_date?: string;
  client_mutation_id?: string;
}

export interface ArchiveHRDocumentPayload {
  document_id: string;
  reason?: string;
}

export interface HRDocumentFilters {
  employee_id?: string;
  document_category?: HRDocumentCategory;
  status?: HRDocumentStatus;
  is_current_version?: boolean;
  search?: string;
}

export interface SignedUrlResponse {
  signedUrl: string;
  expiresInSeconds: number;
  storagePath: string;
}

