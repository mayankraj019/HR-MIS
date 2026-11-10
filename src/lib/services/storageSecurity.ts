/**
 * BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
 * Phase 20B: Storage Security & Antivirus Validation Service
 *
 * Implements:
 * 1. Deep binary magic-byte inspection for permitted file types (PDF, JPEG, PNG, WEBP, DOCX)
 * 2. Detection and immediate rejection of executable payloads (ELF, PE/EXE, Mach-O, scripts)
 * 3. File extension vs MIME type coherence validation
 * 4. Path traversal and malicious filename sanitization
 * 5. Storage antivirus scanning integration interfaces
 */

import { ValidationError } from "@/lib/errors";

export interface MagicByteValidationResult {
  isValid: boolean;
  detectedMimeType?: string;
  errorMessage?: string;
}

export interface AntivirusScanResult {
  status: "CLEAN" | "INFECTED" | "ERROR" | "SKIPPED";
  threatName?: string;
  scannedAt: string;
  fileSizeBytes: number;
  engineVersion?: string;
}

// Canonical file signatures (magic bytes)
const MAGIC_NUMBERS = {
  PDF: [0x25, 0x50, 0x44, 0x46], // %PDF
  PNG: [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A], // \x89PNG\r\n\x1a\n
  JPEG: [0xFF, 0xD8, 0xFF], // JPEG SOI
  WEBP_RIFF: [0x52, 0x49, 0x46, 0x46], // RIFF
  WEBP_HEADER: [0x57, 0x45, 0x42, 0x50], // WEBP at offset 8
  DOCX_ZIP: [0x50, 0x4B, 0x03, 0x04], // PK\x03\x04
  // Dangerous executable signatures to actively block
  EXE_PE: [0x4D, 0x5A], // MZ (DOS / Windows PE executable)
  ELF: [0x7F, 0x45, 0x4C, 0x46], // \x7fELF (Linux / Unix executable)
  SHELL_SCRIPT: [0x23, 0x21], // #! (Shebang script)
  MACHO_32: [0xFE, 0xED, 0xFA, 0xCE],
  MACHO_64: [0xFE, 0xED, 0xFA, 0xCF],
  MACHO_FAT: [0xCA, 0xFE, 0xBA, 0xBE],
};

const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);

const EXTENSION_TO_MIME_MAP: Record<string, string> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

export class StorageSecurityService {
  /**
   * Sanitizes a filename, stripping directory traversal characters,
   * hidden file prefixes, control characters, and dangerous shell metacharacters.
   */
  static sanitizeFilename(filename: string): string {
    if (!filename || typeof filename !== "string") {
      return "unnamed_attachment";
    }

    // Strip leading path traversal patterns (../, ..\, /)
    let clean = filename.replace(/^(\.\.[\/\\])+/, "");
    // Remove all directory separators
    clean = clean.replace(/[\/\\]/g, "_");
    // Remove control characters (0x00 - 0x1F, 0x7F)
    clean = clean.replace(/[\x00-\x1F\x7F]/g, "");
    // Strip leading dots to prevent hidden files
    clean = clean.replace(/^\.+/, "");
    // Replace risky characters with underscores
    clean = clean.replace(/[^a-zA-Z0-9._-]/g, "_");

    if (clean.length === 0) {
      return "unnamed_attachment";
    }

    // Limit maximum length to 128 characters while preserving extension
    if (clean.length > 128) {
      const extIndex = clean.lastIndexOf(".");
      if (extIndex > 0) {
        const ext = clean.substring(extIndex);
        clean = clean.substring(0, 128 - ext.length) + ext;
      } else {
        clean = clean.substring(0, 128);
      }
    }

    return clean;
  }

  /**
   * Validates file extension against declared MIME type to prevent type-confusion exploits.
   */
  static validateExtensionMimeCoherence(filename: string, declaredMimeType: string): void {
    const ext = filename.split(".").pop()?.toLowerCase() || "";
    const expectedMime = EXTENSION_TO_MIME_MAP[ext];

    if (!expectedMime) {
      throw new ValidationError(
        `File extension ".${ext}" is not supported. Allowed extensions: .pdf, .jpg, .jpeg, .png, .webp, .docx`
      );
    }

    if (expectedMime !== declaredMimeType) {
      throw new ValidationError(
        `MIME type mismatch: Extension ".${ext}" expects "${expectedMime}", but received "${declaredMimeType}".`
      );
    }
  }

  /**
   * Performs deep binary inspection on the file buffer header (magic bytes)
   * to guarantee the content actually matches the declared type, and guarantees
   * no malicious binaries (ELF, EXE, shell scripts) are disguised as safe documents.
   */
  static verifyMagicBytes(
    headerBytes: Uint8Array | ArrayBuffer | number[],
    declaredMimeType: string
  ): MagicByteValidationResult {
    const bytes = headerBytes instanceof Uint8Array
      ? headerBytes
      : new Uint8Array(headerBytes);

    if (bytes.length < 4) {
      return {
        isValid: false,
        errorMessage: "File content is too small to inspect binary header (less than 4 bytes).",
      };
    }

    // Check 1: Actively detect and reject executable binaries
    if (this.matchesSignature(bytes, MAGIC_NUMBERS.EXE_PE)) {
      return {
        isValid: false,
        errorMessage: "Malicious payload detected: Windows executable (PE/MZ) binary header found.",
      };
    }
    if (this.matchesSignature(bytes, MAGIC_NUMBERS.ELF)) {
      return {
        isValid: false,
        errorMessage: "Malicious payload detected: Linux/Unix ELF binary header found.",
      };
    }
    if (this.matchesSignature(bytes, MAGIC_NUMBERS.SHELL_SCRIPT)) {
      return {
        isValid: false,
        errorMessage: "Malicious payload detected: Executable script (Shebang #!) header found.",
      };
    }
    if (
      this.matchesSignature(bytes, MAGIC_NUMBERS.MACHO_32) ||
      this.matchesSignature(bytes, MAGIC_NUMBERS.MACHO_64) ||
      this.matchesSignature(bytes, MAGIC_NUMBERS.MACHO_FAT)
    ) {
      return {
        isValid: false,
        errorMessage: "Malicious payload detected: Apple Mach-O binary header found.",
      };
    }

    // Check 2: Verify against declared allowed MIME type
    if (!ALLOWED_MIME_TYPES.has(declaredMimeType)) {
      return {
        isValid: false,
        errorMessage: `Declared MIME type "${declaredMimeType}" is not permitted in secure document storage.`,
      };
    }

    switch (declaredMimeType) {
      case "application/pdf":
        if (this.matchesSignature(bytes, MAGIC_NUMBERS.PDF)) {
          return { isValid: true, detectedMimeType: "application/pdf" };
        }
        return {
          isValid: false,
          errorMessage: "File claims to be PDF but lacks the canonical %PDF binary header.",
        };

      case "image/png":
        if (this.matchesSignature(bytes, MAGIC_NUMBERS.PNG)) {
          return { isValid: true, detectedMimeType: "image/png" };
        }
        return {
          isValid: false,
          errorMessage: "File claims to be PNG image but lacks the canonical PNG binary header.",
        };

      case "image/jpeg":
        if (this.matchesSignature(bytes, MAGIC_NUMBERS.JPEG)) {
          return { isValid: true, detectedMimeType: "image/jpeg" };
        }
        return {
          isValid: false,
          errorMessage: "File claims to be JPEG image but lacks the canonical JPEG SOI header (0xFFD8FF).",
        };

      case "image/webp":
        if (bytes.length >= 12) {
          const hasRiff = this.matchesSignature(bytes, MAGIC_NUMBERS.WEBP_RIFF, 0);
          const hasWebp = this.matchesSignature(bytes, MAGIC_NUMBERS.WEBP_HEADER, 8);
          if (hasRiff && hasWebp) {
            return { isValid: true, detectedMimeType: "image/webp" };
          }
        }
        return {
          isValid: false,
          errorMessage: "File claims to be WEBP image but lacks RIFF....WEBP binary signatures.",
        };

      case "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
        if (this.matchesSignature(bytes, MAGIC_NUMBERS.DOCX_ZIP)) {
          return {
            isValid: true,
            detectedMimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          };
        }
        return {
          isValid: false,
          errorMessage: "File claims to be DOCX document but lacks ZIP container binary header (PK\x03\x04).",
        };

      default:
        return {
          isValid: false,
          errorMessage: `Unsupported MIME type: ${declaredMimeType}`,
        };
    }
  }

  /**
   * Helper to match bytes against a specific signature pattern at a given offset.
   */
  private static matchesSignature(
    bytes: Uint8Array,
    signature: number[],
    offset: number = 0
  ): boolean {
    if (bytes.length < offset + signature.length) {
      return false;
    }
    for (let i = 0; i < signature.length; i++) {
      if (bytes[offset + i] !== signature[i]) {
        return false;
      }
    }
    return true;
  }
}
