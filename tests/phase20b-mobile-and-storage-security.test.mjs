/**
 * BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
 * Phase 20B: Mobile CI/CD Pipeline & Storage Security Hardening Integration Tests
 *
 * Verifies:
 * 1. StorageSecurityService filename sanitization and traversal prevention
 * 2. Extension vs MIME type coherence validation
 * 3. Deep binary magic-byte inspection for all permitted document formats
 * 4. Active detection and immediate blocking of malicious executable payloads (ELF, PE/EXE, scripts, Mach-O)
 * 5. HRDocumentService validation pipeline integration with magic byte checking
 * 6. Mobile CI/CD GitHub Actions release pipeline configuration integrity
 * 7. Storage Antivirus Edge Function specification & quarantine logic
 */

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { StorageSecurityService } from "../src/lib/services/storageSecurity.ts";
import { HRDocumentService } from "../src/lib/services/hrDocumentService.ts";

test("1. Storage Security: Filename Sanitization & Directory Traversal Prevention", () => {
  // Test path traversal stripping
  const traversal1 = StorageSecurityService.sanitizeFilename("../../etc/passwd");
  assert.ok(!traversal1.includes(".."), "Must strip directory traversal ..");
  assert.ok(!traversal1.includes("/"), "Must strip forward slashes");

  const traversal2 = StorageSecurityService.sanitizeFilename("..\\..\\windows\\system32\\cmd.exe");
  assert.ok(!traversal2.includes(".."), "Must strip backslash traversal ..");
  assert.ok(!traversal2.includes("\\"), "Must strip backslashes");

  // Test control characters and hidden dot files
  const hiddenDot = StorageSecurityService.sanitizeFilename(".env.local");
  assert.ok(!hiddenDot.startsWith("."), "Must strip leading dot from hidden files");

  const controlChars = StorageSecurityService.sanitizeFilename("test\x00\x1f\x7ffile.pdf");
  assert.ok(!controlChars.includes("\x00"), "Must strip null bytes");
  assert.ok(!controlChars.includes("\x1f"), "Must strip control characters");

  // Test dangerous shell metacharacters
  const dangerousShell = StorageSecurityService.sanitizeFilename("invoice;rm -rf /;$(whoami).pdf");
  assert.ok(!dangerousShell.includes(";"), "Must replace semicolons");
  assert.ok(!dangerousShell.includes("$"), "Must replace shell expansion symbols");
  assert.ok(!dangerousShell.includes("("), "Must replace parentheses");
  assert.ok(!dangerousShell.includes(" "), "Must replace whitespace");
  assert.ok(dangerousShell.endsWith(".pdf"), "Must preserve legitimate file extension");

  // Test empty and fallback
  const empty = StorageSecurityService.sanitizeFilename("");
  assert.equal(empty, "unnamed_attachment");
});

test("2. Storage Security: Extension vs MIME Type Coherence Validation", () => {
  // Valid pairings must pass without throwing
  assert.doesNotThrow(() => {
    StorageSecurityService.validateExtensionMimeCoherence("offer_letter.pdf", "application/pdf");
    StorageSecurityService.validateExtensionMimeCoherence("photo.jpg", "image/jpeg");
    StorageSecurityService.validateExtensionMimeCoherence("photo.jpeg", "image/jpeg");
    StorageSecurityService.validateExtensionMimeCoherence("id_proof.png", "image/png");
    StorageSecurityService.validateExtensionMimeCoherence("scan.webp", "image/webp");
    StorageSecurityService.validateExtensionMimeCoherence(
      "contract.docx",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    );
  });

  // Mismatched pairings must throw ValidationError
  assert.throws(
    () => {
      StorageSecurityService.validateExtensionMimeCoherence("malicious.pdf", "image/png");
    },
    /MIME type mismatch/,
    "Must throw error on extension-mimetype mismatch"
  );

  // Unsupported extensions must throw ValidationError
  assert.throws(
    () => {
      StorageSecurityService.validateExtensionMimeCoherence("exploit.sh", "application/x-sh");
    },
    /File extension "\.sh" is not supported/,
    "Must reject unsupported extensions"
  );
});

test("3. Storage Security: Binary Magic-Byte Inspection for Permitted Formats", () => {
  // 1. Canonical PDF: %PDF-1.4
  const pdfBytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2D, 0x31, 0x2E, 0x34]);
  const pdfRes = StorageSecurityService.verifyMagicBytes(pdfBytes, "application/pdf");
  assert.equal(pdfRes.isValid, true);
  assert.equal(pdfRes.detectedMimeType, "application/pdf");

  // 2. Canonical PNG: \x89PNG\r\n\x1a\n
  const pngBytes = new Uint8Array([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00]);
  const pngRes = StorageSecurityService.verifyMagicBytes(pngBytes, "image/png");
  assert.equal(pngRes.isValid, true);
  assert.equal(pngRes.detectedMimeType, "image/png");

  // 3. Canonical JPEG: 0xFF, 0xD8, 0xFF, 0xE0
  const jpegBytes = new Uint8Array([0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46]);
  const jpegRes = StorageSecurityService.verifyMagicBytes(jpegBytes, "image/jpeg");
  assert.equal(jpegRes.isValid, true);
  assert.equal(jpegRes.detectedMimeType, "image/jpeg");

  // 4. Canonical WEBP: RIFF....WEBP
  const webpBytes = new Uint8Array([
    0x52, 0x49, 0x46, 0x46, // RIFF
    0x24, 0x00, 0x00, 0x00, // length
    0x57, 0x45, 0x42, 0x50, // WEBP
    0x56, 0x50, 0x38, 0x20  // VP8
  ]);
  const webpRes = StorageSecurityService.verifyMagicBytes(webpBytes, "image/webp");
  assert.equal(webpRes.isValid, true);
  assert.equal(webpRes.detectedMimeType, "image/webp");

  // 5. Canonical DOCX (Zip archive PK\x03\x04):
  const docxBytes = new Uint8Array([0x50, 0x4B, 0x03, 0x04, 0x14, 0x00, 0x06, 0x00]);
  const docxRes = StorageSecurityService.verifyMagicBytes(
    docxBytes,
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  );
  assert.equal(docxRes.isValid, true);
});

test("4. Storage Security: Immediate Rejection of Disguised Malicious Executables", () => {
  // Attack Case A: Linux ELF executable renamed to test.pdf
  const elfBytes = new Uint8Array([0x7F, 0x45, 0x4C, 0x46, 0x02, 0x01, 0x01, 0x00]);
  const elfRes = StorageSecurityService.verifyMagicBytes(elfBytes, "application/pdf");
  assert.equal(elfRes.isValid, false);
  assert.match(elfRes.errorMessage, /Linux\/Unix ELF binary header found/);

  // Attack Case B: Windows PE/MZ executable renamed to photo.png
  const peBytes = new Uint8Array([0x4D, 0x5A, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00]);
  const peRes = StorageSecurityService.verifyMagicBytes(peBytes, "image/png");
  assert.equal(peRes.isValid, false);
  assert.match(peRes.errorMessage, /Windows executable \(PE\/MZ\) binary header found/);

  // Attack Case C: Shell script renamed to document.docx
  const scriptBytes = new Uint8Array([0x23, 0x21, 0x2F, 0x62, 0x69, 0x6E, 0x2F, 0x73, 0x68]); // #!/bin/sh
  const scriptRes = StorageSecurityService.verifyMagicBytes(
    scriptBytes,
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  );
  assert.equal(scriptRes.isValid, false);
  assert.match(scriptRes.errorMessage, /Executable script \(Shebang #!\) header found/);

  // Attack Case D: Apple Mach-O binary renamed to scan.webp
  const machOBytes = new Uint8Array([0xFE, 0xED, 0xFA, 0xCF, 0x00, 0x00, 0x00, 0x01]);
  const machORes = StorageSecurityService.verifyMagicBytes(machOBytes, "image/webp");
  assert.equal(machORes.isValid, false);
  assert.match(machORes.errorMessage, /Apple Mach-O binary header found/);
});

test("5. HRDocumentService Integration: Deep Binary Inspection in Upload Validation Pipeline", async () => {
  // Test that HRDocumentService rejects a file when its buffer is an ELF binary
  const forgedPayload = {
    employee_id: "00000000-0000-0000-0000-000000000001",
    document_category: "CONTRACT",
    title: "Employment Agreement",
    file: {
      name: "contract.pdf",
      size: 1024,
      type: "application/pdf",
      buffer: new Uint8Array([0x7F, 0x45, 0x4C, 0x46, 0x02, 0x01, 0x01, 0x00]),
    },
  };

  await assert.rejects(
    async () => {
      await HRDocumentService.uploadDocument(forgedPayload);
    },
    (err) => {
      return (
        err.name === "ValidationError" &&
        err.message.includes("Linux/Unix ELF binary header found")
      );
    },
    "Must throw ValidationError on forged executable upload"
  );
});

test("6. Mobile Release Pipeline: GitHub Actions Workflow Verification", () => {
  const workflowPath = path.join(process.cwd(), ".github/workflows/mobile-release.yml");
  assert.ok(fs.existsSync(workflowPath), ".github/workflows/mobile-release.yml must exist");

  const workflowContent = fs.readFileSync(workflowPath, "utf-8");

  // Verify essential jobs and steps
  assert.ok(workflowContent.includes("build-android:"), "Must define build-android job");
  assert.ok(workflowContent.includes("build-ios:"), "Must define build-ios job");
  assert.ok(workflowContent.includes("npx cap sync android"), "Must sync Capacitor Android");
  assert.ok(workflowContent.includes("npx cap copy ios"), "Must copy Capacitor iOS assets");
  assert.ok(workflowContent.includes("./gradlew assembleRelease"), "Must build Android APK");
  assert.ok(workflowContent.includes("./gradlew bundleRelease"), "Must build Android App Bundle (AAB)");
  assert.ok(workflowContent.includes("pod install"), "Must install CocoaPods for iOS");
  assert.ok(workflowContent.includes("actions/upload-artifact@v4"), "Must archive release artifacts");
});

test("7. Storage Antivirus Edge Webhook: Specification & Quarantine Logic Verification", () => {
  const edgeFunctionPath = path.join(
    process.cwd(),
    "supabase/functions/storage-antivirus-scan/index.ts"
  );
  assert.ok(fs.existsSync(edgeFunctionPath), "Antivirus edge function must exist");

  const funcContent = fs.readFileSync(edgeFunctionPath, "utf-8");

  // Verify key security capabilities
  assert.ok(funcContent.includes("scanWithClamAV"), "Must implement ClamAV scanning integration");
  assert.ok(funcContent.includes("STORAGE_SCANNER_WEBHOOK_SECRET"), "Must support webhook authorization secret");
  assert.ok(funcContent.includes("quarantine"), "Must move infected payloads to quarantine");
  assert.ok(funcContent.includes("system_activity_logs"), "Must log forensic audit trail");
  assert.ok(funcContent.includes("SECURITY_EVENT"), "Must trigger SECURITY_EVENT on malware detection");
  assert.ok(funcContent.includes("EICAR-STANDARD-ANTIVIRUS-TEST-FILE"), "Must support standard EICAR test signature heuristics");
});
