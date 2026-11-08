/**
 * BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
 * Phase 15: Data Export & Audit Service
 *
 * Implements:
 * 1. Formula Injection Defense (CWE-1236) sanitization for CSV and Spreadsheet outputs
 * 2. RFC 4180 compliant CSV export with UTF-8 BOM (\uFEFF)
 * 3. Printable PDF / HTML generation with official BAIF SSP 2.0 styling
 * 4. Immutable export audit logging via fn_audit_report_export
 */

import { supabase } from "@/lib/supabase/client";
import { ExportColumnDef, ReportExportRequest } from "@/types/reports";

/**
 * Characters that trigger formula execution in Excel, LibreOffice Calc, and Google Sheets.
 */
const FORMULA_INJECTION_PREFIXES = ["=", "+", "-", "@", "\t", "\r"];

/**
 * Sanitizes any cell value for spreadsheet / CSV export to defend against
 * Formula Injection (CSV Injection / CWE-1236).
 *
 * If a string begins with dangerous prefix characters (even after leading whitespace),
 * a single quote (') is prepended so spreadsheet engines parse it as literal text.
 */
export function sanitizeForSpreadsheet(val: unknown): string {
  if (val === null || val === undefined) {
    return "";
  }
  if (typeof val === "boolean") {
    return val ? "TRUE" : "FALSE";
  }
  if (typeof val === "number") {
    if (Number.isNaN(val)) return "0";
    return String(val);
  }

  let str = String(val);
  const trimmed = str.trimStart();

  if (trimmed.length > 0) {
    const firstChar = trimmed[0];
    if (FORMULA_INJECTION_PREFIXES.includes(firstChar)) {
      str = "'" + str;
    }
  }

  return str;
}

/**
 * Sanitizes any raw value into HTML entity encoded text to prevent Stored / DOM XSS (CWE-79).
 */
export function escapeHtml(val: unknown): string {
  if (val === null || val === undefined) {
    return "";
  }
  return String(val)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

/**
 * Formats a single value into an RFC 4180 compliant CSV cell.
 */
export function formatCsvCell(rawVal: unknown): string {
  const sanitized = sanitizeForSpreadsheet(rawVal);
  // If the cell contains quotes, commas, or newlines, wrap in quotes and escape internal quotes
  if (sanitized.includes('"') || sanitized.includes(",") || sanitized.includes("\n") || sanitized.includes("\r")) {
    return `"${sanitized.replace(/"/g, '""')}"`;
  }
  return sanitized;
}

/**
 * Generates an RFC 4180 compliant CSV string with a UTF-8 Byte Order Mark (BOM).
 */
export function generateCsvContent<T>(
  data: T[],
  columns: ExportColumnDef<T>[]
): string {
  const bom = "\uFEFF";
  const headerRow = columns.map((col) => formatCsvCell(col.header)).join(",");

  const dataRows = data.map((item) =>
    columns.map((col) => formatCsvCell(col.accessor(item))).join(",")
  );

  return [bom + headerRow, ...dataRows].join("\r\n");
}

/**
 * Initiates browser-side file download.
 */
export function triggerFileDownload(content: string, filename: string, mimeType: string): void {
  if (typeof window === "undefined") {
    return;
  }

  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

/**
 * Exports data to CSV with formula injection defense and UTF-8 BOM.
 */
export async function exportToCsv<T>(
  data: T[],
  columns: ExportColumnDef<T>[],
  filename: string,
  auditContext?: {
    category: string;
    filters: Record<string, unknown>;
    authorizedRole?: string;
    requestorEmployeeId?: string;
  }
): Promise<void> {
  const csvContent = generateCsvContent(data, columns);
  triggerFileDownload(csvContent, filename.endsWith(".csv") ? filename : `${filename}.csv`, "text/csv;charset=utf-8;");

  if (auditContext) {
    await logExportAudit({
      category: auditContext.category as any,
      format: "CSV",
      filters: auditContext.filters as any,
      authorizedRole: (auditContext.authorizedRole || "EMPLOYEE") as any,
      requestorEmployeeId: auditContext.requestorEmployeeId || "",
    }, data.length);
  }
}

export interface PdfReportMetadata {
  title: string;
  category: string;
  dateRange: string;
  generatedBy: string;
  role: string;
  filterSummary?: string;
}

/**
 * Generates a clean, print-ready document view for A4 PDF rendering
 * adhering strictly to the BAIF design system with zero raw database IDs exposed
 * and strict HTML entity encoding against Stored XSS (SEC-15-01).
 * Automatically logs export events to system_activity_logs (SEC-15-03).
 */
export async function openPrintableView<T>(
  data: T[],
  columns: ExportColumnDef<T>[],
  metadata: PdfReportMetadata,
  auditContext?: {
    category?: string;
    filters?: Record<string, unknown>;
    authorizedRole?: string;
    requestorEmployeeId?: string;
  }
): Promise<void> {
  if (typeof window === "undefined") {
    return;
  }

  // Record audit log for printable PDF report generation (SEC-15-03)
  const auditFilters: any = {
    dateRange: metadata.dateRange,
    filterSummary: metadata.filterSummary,
    ...(auditContext?.filters || {}),
  };

  await logExportAudit({
    category: (auditContext?.category || metadata.category) as any,
    format: "PDF",
    filters: auditFilters,
    authorizedRole: (auditContext?.authorizedRole || metadata.role || "EMPLOYEE") as any,
    requestorEmployeeId: auditContext?.requestorEmployeeId || "",
  }, data.length);

  const printWindow = window.open("", "_blank");
  if (!printWindow) {
    alert("Please allow popups to open the printable report.");
    return;
  }

  const tableHeaders = columns
    .map(
      (col) =>
        `<th style="padding: 8px 12px; text-align: left; border-bottom: 2px solid #047857; font-size: 11px; text-transform: uppercase; color: #064e3b; background-color: #ecfdf5;">${escapeHtml(
          col.header
        )}</th>`
    )
    .join("");

  const tableRows = data
    .map((item, index) => {
      const bg = index % 2 === 0 ? "#ffffff" : "#f9fafb";
      const cells = columns
        .map((col) => {
          const raw = col.accessor(item);
          const val = raw === null || raw === undefined ? "—" : escapeHtml(raw);
          return `<td style="padding: 8px 12px; border-bottom: 1px solid #e5e7eb; font-size: 12px; color: #1f2937;">${val}</td>`;
        })
        .join("");
      return `<tr style="background-color: ${bg};">${cells}</tr>`;
    })
    .join("");

  const safeTitle = escapeHtml(metadata.title);
  const safeDateRange = escapeHtml(metadata.dateRange);
  const safeGeneratedBy = escapeHtml(metadata.generatedBy);
  const safeRole = escapeHtml(metadata.role);
  const safeFilterSummary = metadata.filterSummary ? escapeHtml(metadata.filterSummary) : "";

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${safeTitle} - BAIF SSP 2.0</title>
  <style>
    @page {
      size: A4 landscape;
      margin: 12mm;
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      margin: 0;
      padding: 16px;
      color: #111827;
      background: #ffffff;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 3px solid #059669;
      padding-bottom: 12px;
      margin-bottom: 16px;
    }
    .title-block h1 {
      margin: 0 0 4px 0;
      font-size: 18px;
      color: #065f46;
      font-weight: 700;
    }
    .title-block p {
      margin: 0;
      font-size: 12px;
      color: #4b5563;
    }
    .meta-block {
      text-align: right;
      font-size: 11px;
      color: #6b7280;
    }
    .filter-summary {
      background-color: #f3f4f6;
      padding: 8px 12px;
      border-radius: 4px;
      font-size: 11px;
      margin-bottom: 14px;
      color: #374151;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 16px;
      page-break-inside: auto;
    }
    tr {
      page-break-inside: avoid;
      page-break-after: auto;
    }
    .footer {
      border-top: 1px solid #d1d5db;
      padding-top: 8px;
      font-size: 10px;
      color: #9ca3af;
      display: flex;
      justify-content: space-between;
    }
    .no-print {
      margin-bottom: 16px;
      display: flex;
      gap: 8px;
    }
    @media print {
      .no-print {
        display: none !important;
      }
    }
    .btn {
      background-color: #059669;
      color: white;
      border: none;
      padding: 6px 14px;
      border-radius: 4px;
      font-size: 12px;
      font-weight: 500;
      cursor: pointer;
    }
  </style>
</head>
<body>
  <div class="no-print">
    <button class="btn" onclick="window.print()">Print / Save as PDF</button>
    <button class="btn" style="background-color: #4b5563;" onclick="window.close()">Close</button>
  </div>
  <div class="header">
    <div class="title-block">
      <h1>BAIF Development Research Foundation</h1>
      <p>Swayamshree Project 2.0 (SSP 2.0) HR MIS &bull; <strong>${safeTitle}</strong></p>
    </div>
    <div class="meta-block">
      <div><strong>Reporting Window:</strong> ${safeDateRange}</div>
      <div><strong>Generated By:</strong> ${safeGeneratedBy} (${safeRole})</div>
      <div><strong>Generated On:</strong> ${new Date().toLocaleString()}</div>
    </div>
  </div>
  ${safeFilterSummary ? `<div class="filter-summary"><strong>Filters:</strong> ${safeFilterSummary} &bull; <strong>Total Records:</strong> ${data.length}</div>` : ""}
  <table>
    <thead>
      <tr>${tableHeaders}</tr>
    </thead>
    <tbody>
      ${tableRows.length > 0 ? tableRows : `<tr><td colspan="${columns.length}" style="text-align: center; padding: 24px; color: #6b7280;">No records found matching the specified parameters.</td></tr>`}
    </tbody>
  </table>
  <div class="footer">
    <div>CONFIDENTIAL &bull; For Official Internal BAIF HR MIS Use Only</div>
    <div>System Record Count: ${data.length}</div>
  </div>
</body>
</html>`;

  printWindow.document.open();
  printWindow.document.write(html);
  printWindow.document.close();
}

/**
 * Records an immutable export event into system_activity_logs via RPC fn_audit_report_export.
 */
export async function logExportAudit(
  request: ReportExportRequest,
  rowCount: number
): Promise<string | null> {
  try {
    const { data, error } = await (supabase as any).rpc("fn_audit_report_export", {
      p_report_type: request.category,
      p_export_format: request.format,
      p_filter_params: request.filters,
      p_row_count: rowCount,
    });

    if (error) {
      console.warn("Failed to record export audit log:", error.message);
      return null;
    }
    return data as string;
  } catch (err) {
    console.warn("Export audit logging encountered exception:", err);
    return null;
  }
}
