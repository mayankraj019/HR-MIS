/**
 * BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
 * Phase 13: HR Documents Management Service
 *
 * Implements:
 * 1. Private HR document uploads with strict MIME and size checks (max 10MB)
 * 2. Immutable version tracking and parent-child version replacement
 * 3. Short-lived signed URL generation (default 60s) with authorization gating
 * 4. Document archival without physical deletion
 * 5. Scope-aware querying and filtering
 */

import { supabase } from "@/lib/supabase/client";
import {
  HRDocumentRecord,
  UploadHRDocumentPayload,
  ReplaceHRDocumentPayload,
  ArchiveHRDocumentPayload,
  HRDocumentFilters,
  SignedUrlResponse,
} from "@/types/hrDocument";
import { ValidationError, DatabaseError, NotFoundError } from "@/lib/errors";
import { StorageSecurityService } from "@/lib/services/storageSecurity";

const ALLOWED_MIME_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export class HRDocumentService {
  /**
   * Sanitizes filename for secure storage paths, preventing directory traversal and control characters.
   */
  private static sanitizeFilename(filename: string): string {
    return StorageSecurityService.sanitizeFilename(filename);
  }

  /**
   * Validates file properties before storage upload:
   * - Size limits
   * - Supported MIME type
   * - Extension vs MIME type coherence
   * - Deep binary magic-byte inspection (when buffer is available)
   */
  private static validateFile(file: { name: string; size: number; type: string; buffer?: ArrayBuffer | Uint8Array }): void {
    if (!file) {
      throw new ValidationError("File payload is required.");
    }
    if (file.size <= 0) {
      throw new ValidationError("File size must be greater than zero bytes.");
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      throw new ValidationError(
        `File size (${(file.size / 1024 / 1024).toFixed(2)} MB) exceeds maximum allowed limit of 10 MB.`
      );
    }
    if (!ALLOWED_MIME_TYPES.includes(file.type)) {
      throw new ValidationError(
        `File MIME type "${file.type}" is not supported. Allowed types: PDF, JPEG, PNG, WEBP, DOCX.`
      );
    }

    // Check extension and MIME type coherence
    StorageSecurityService.validateExtensionMimeCoherence(file.name, file.type);

    // Deep binary magic byte verification if buffer is available
    if (file.buffer) {
      const magicCheck = StorageSecurityService.verifyMagicBytes(file.buffer, file.type);
      if (!magicCheck.isValid) {
        throw new ValidationError(magicCheck.errorMessage || "Binary file header validation failed.");
      }
    }
  }

  /**
   * Fetches HR documents according to authorized role and filters.
   */
  static async getDocuments(filters?: HRDocumentFilters): Promise<HRDocumentRecord[]> {
    try {
      let query = (supabase as any)
        .from("employee_hr_documents")
        .select(`
          id,
          employee_id,
          document_category,
          title,
          description,
          storage_path,
          original_filename,
          file_size_bytes,
          mime_type,
          version_number,
          parent_document_id,
          is_current_version,
          status,
          expiry_date,
          uploaded_by_id,
          uploaded_at,
          archived_at,
          archived_by_id,
          client_mutation_id,
          created_at,
          updated_at,
          employee:employees!employee_hr_documents_employee_id_fkey(
            id,
            employee_code,
            full_name,
            designation,
            primary_role
          ),
          uploader:employees!employee_hr_documents_uploaded_by_id_fkey(
            id,
            full_name,
            employee_code
          ),
          archiver:employees!employee_hr_documents_archived_by_id_fkey(
            id,
            full_name,
            employee_code
          )
        `)
        .order("uploaded_at", { ascending: false });

      if (filters?.employee_id) {
        query = query.eq("employee_id", filters.employee_id);
      }
      if (filters?.document_category) {
        query = query.eq("document_category", filters.document_category);
      }
      if (filters?.status) {
        query = query.eq("status", filters.status);
      }
      if (filters?.is_current_version !== undefined) {
        query = query.eq("is_current_version", filters.is_current_version);
      }
      if (filters?.search) {
        query = query.ilike("title", `%${filters.search}%`);
      }

      const { data, error } = await query;
      if (error) {
        throw new DatabaseError(error.message);
      }
      return (data || []) as HRDocumentRecord[];
    } catch (err: any) {
      if (err instanceof DatabaseError || err instanceof ValidationError) throw err;
      throw new DatabaseError(err.message || "Failed to fetch HR documents.");
    }
  }

  /**
   * Fetches a single HR document by ID.
   */
  static async getDocumentById(documentId: string): Promise<HRDocumentRecord> {
    try {
      const { data, error } = await (supabase as any)
        .from("employee_hr_documents")
        .select(`
          id,
          employee_id,
          document_category,
          title,
          description,
          storage_path,
          original_filename,
          file_size_bytes,
          mime_type,
          version_number,
          parent_document_id,
          is_current_version,
          status,
          expiry_date,
          uploaded_by_id,
          uploaded_at,
          archived_at,
          archived_by_id,
          client_mutation_id,
          created_at,
          updated_at,
          employee:employees!employee_hr_documents_employee_id_fkey(
            id,
            employee_code,
            full_name,
            designation,
            primary_role
          ),
          uploader:employees!employee_hr_documents_uploaded_by_id_fkey(
            id,
            full_name,
            employee_code
          )
        `)
        .eq("id", documentId)
        .single();

      if (error || !data) {
        throw new NotFoundError(`HR document not found: ${documentId}`);
      }
      return data as HRDocumentRecord;
    } catch (err: any) {
      if (err instanceof NotFoundError) throw err;
      throw new DatabaseError(err.message || "Failed to fetch HR document.");
    }
  }

  /**
   * Generates a short-lived signed URL for authorized download/preview.
   * Default expiration: 60 seconds.
   */
  static async getSignedUrl(
    documentId: string,
    expiresInSeconds: number = 60
  ): Promise<SignedUrlResponse> {
    try {
      // 1. Fetch document record to verify authorization via RLS
      const doc = await this.getDocumentById(documentId);

      // 2. Generate signed URL from private hr-documents bucket
      const { data, error } = await (supabase as any).storage
        .from("hr-documents")
        .createSignedUrl(doc.storage_path, expiresInSeconds);

      if (error || !data?.signedUrl) {
        throw new DatabaseError(error?.message || "Failed to create signed URL.");
      }

      return {
        signedUrl: data.signedUrl,
        expiresInSeconds,
        storagePath: doc.storage_path,
      };
    } catch (err: any) {
      if (err instanceof NotFoundError || err instanceof ValidationError) throw err;
      throw new DatabaseError(err.message || "Failed to generate signed download URL.");
    }
  }

  /**
   * Uploads a new HR document into the private repository.
   */
  static async uploadDocument(payload: UploadHRDocumentPayload): Promise<HRDocumentRecord> {
    try {
      if (!payload.employee_id) throw new ValidationError("Employee ID is required.");
      if (!payload.title || payload.title.trim().length < 3) {
        throw new ValidationError("Title must be at least 3 characters.");
      }
      if (!payload.document_category) throw new ValidationError("Document category is required.");
      this.validateFile(payload.file);

      // Get authenticated session user
      const { data: authData } = await supabase.auth.getUser();
      if (!authData?.user) {
        throw new ValidationError("User must be authenticated to upload documents.");
      }

      // Fetch employee id for session user
      const { data: empData, error: empErr } = await (supabase as any)
        .from("employees")
        .select("id")
        .eq("user_id", authData.user.id)
        .eq("is_active", true)
        .single();

      if (empErr || !empData) {
        throw new ValidationError("Active employee profile not found for session user.");
      }
      const uploaderId = empData.id;

      // Construct secure storage path: employee_id/category/timestamp_filename
      const sanitizedName = this.sanitizeFilename(payload.file.name);
      const timestamp = Date.now();
      const storagePath = `${payload.employee_id}/${payload.document_category}/${timestamp}_${sanitizedName}`;

      // Upload file to Supabase storage
      const fileData = (payload.file as any).buffer || payload.file;
      const { error: uploadError } = await (supabase as any).storage
        .from("hr-documents")
        .upload(storagePath, fileData, {
          contentType: payload.file.type,
          upsert: false,
        });

      if (uploadError) {
        throw new DatabaseError(`Storage upload failed: ${uploadError.message}`);
      }

      // Insert metadata into employee_hr_documents
      const insertRecord: any = {
        employee_id: payload.employee_id,
        document_category: payload.document_category,
        title: payload.title.trim(),
        description: payload.description?.trim() || null,
        storage_path: storagePath,
        original_filename: payload.file.name,
        file_size_bytes: payload.file.size,
        mime_type: payload.file.type,
        version_number: 1,
        is_current_version: true,
        status: "ACTIVE",
        expiry_date: payload.expiry_date || null,
        uploaded_by_id: uploaderId,
        client_mutation_id: payload.client_mutation_id || null,
      };

      const { data, error } = await (supabase as any)
        .from("employee_hr_documents")
        .insert(insertRecord)
        .select()
        .single();

      if (error) {
        // Attempt cleanup in storage if database insert failed
        await (supabase as any).storage.from("hr-documents").remove([storagePath]);
        throw new DatabaseError(error.message);
      }

      return data as HRDocumentRecord;
    } catch (err: any) {
      if (err instanceof ValidationError || err instanceof DatabaseError) throw err;
      throw new DatabaseError(err.message || "Failed to upload HR document.");
    }
  }

  /**
   * Replaces an existing document with a new version, preserving version history.
   */
  static async replaceDocument(payload: ReplaceHRDocumentPayload): Promise<HRDocumentRecord> {
    try {
      if (!payload.original_document_id) {
        throw new ValidationError("Original document ID is required for replacement.");
      }
      this.validateFile(payload.file);

      // 1. Fetch original document
      const original = await this.getDocumentById(payload.original_document_id);
      if (original.status === "ARCHIVED") {
        throw new ValidationError("Cannot replace an archived document.");
      }

      const { data: authData } = await supabase.auth.getUser();
      if (!authData?.user) {
        throw new ValidationError("User must be authenticated to replace documents.");
      }

      const { data: empData, error: empErr } = await (supabase as any)
        .from("employees")
        .select("id")
        .eq("user_id", authData.user.id)
        .eq("is_active", true)
        .single();

      if (empErr || !empData) {
        throw new ValidationError("Active employee profile not found for session user.");
      }
      const uploaderId = empData.id;

      // 2. Upload new version to storage
      const sanitizedName = this.sanitizeFilename(payload.file.name);
      const timestamp = Date.now();
      const nextVersion = original.version_number + 1;
      const storagePath = `${original.employee_id}/${original.document_category}/v${nextVersion}_${timestamp}_${sanitizedName}`;

      const fileData = (payload.file as any).buffer || payload.file;
      const { error: uploadError } = await (supabase as any).storage
        .from("hr-documents")
        .upload(storagePath, fileData, {
          contentType: payload.file.type,
          upsert: false,
        });

      if (uploadError) {
        throw new DatabaseError(`Storage upload failed: ${uploadError.message}`);
      }

      // 3. Mark original document as REPLACED and not current
      const { error: updateError } = await (supabase as any)
        .from("employee_hr_documents")
        .update({
          status: "REPLACED",
          is_current_version: false,
        })
        .eq("id", original.id);

      if (updateError) {
        await (supabase as any).storage.from("hr-documents").remove([storagePath]);
        throw new DatabaseError(updateError.message);
      }

      // 4. Insert new version record
      const insertRecord: any = {
        employee_id: original.employee_id,
        document_category: original.document_category,
        title: payload.title?.trim() || original.title,
        description: payload.description?.trim() || original.description,
        storage_path: storagePath,
        original_filename: payload.file.name,
        file_size_bytes: payload.file.size,
        mime_type: payload.file.type,
        version_number: nextVersion,
        parent_document_id: original.id,
        is_current_version: true,
        status: "ACTIVE",
        expiry_date: payload.expiry_date || original.expiry_date,
        uploaded_by_id: uploaderId,
        client_mutation_id: payload.client_mutation_id || null,
      };

      const { data, error: insertError } = await (supabase as any)
        .from("employee_hr_documents")
        .insert(insertRecord)
        .select()
        .single();

      if (insertError) {
        throw new DatabaseError(insertError.message);
      }

      return data as HRDocumentRecord;
    } catch (err: any) {
      if (err instanceof ValidationError || err instanceof DatabaseError || err instanceof NotFoundError) {
        throw err;
      }
      throw new DatabaseError(err.message || "Failed to replace HR document.");
    }
  }

  /**
   * Archives an HR document.
   */
  static async archiveDocument(payload: ArchiveHRDocumentPayload): Promise<HRDocumentRecord> {
    try {
      if (!payload.document_id) {
        throw new ValidationError("Document ID is required.");
      }

      const { data: authData } = await supabase.auth.getUser();
      if (!authData?.user) {
        throw new ValidationError("User must be authenticated.");
      }

      const { data: empData, error: empErr } = await (supabase as any)
        .from("employees")
        .select("id")
        .eq("user_id", authData.user.id)
        .eq("is_active", true)
        .single();

      if (empErr || !empData) {
        throw new ValidationError("Active employee profile not found for session user.");
      }

      const { data, error } = await (supabase as any)
        .from("employee_hr_documents")
        .update({
          status: "ARCHIVED",
          is_current_version: false,
          archived_at: new Date().toISOString(),
          archived_by_id: empData.id,
        })
        .eq("id", payload.document_id)
        .select()
        .single();

      if (error) {
        throw new DatabaseError(error.message);
      }

      return data as HRDocumentRecord;
    } catch (err: any) {
      if (err instanceof ValidationError || err instanceof DatabaseError) throw err;
      throw new DatabaseError(err.message || "Failed to archive document.");
    }
  }
}
