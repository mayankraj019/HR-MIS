"use client";

import React, { useState, useEffect, useCallback } from "react";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/context/AuthContext";
import { Card, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import {
  FolderLock,
  FileText,
  Upload,
  Download,
  Search,
  RefreshCw,
  Archive,
  Layers,
  AlertCircle,
  CheckCircle2,
  FileCheck,
} from "lucide-react";
import { HRDocumentService } from "@/lib/services/hrDocumentService";
import {
  HRDocumentRecord,
  HRDocumentCategory,
  HRDocumentStatus,
} from "@/types/hrDocument";

const ALL_CATEGORIES: HRDocumentCategory[] = [
  "CONTRACT",
  "CERTIFICATE",
  "TRAINING_RECORD",
  "APPRAISAL",
  "ONBOARDING",
  "EXIT_CLEARANCE",
  "OTHER",
];

const RESTRICTED_FOR_EMPLOYEES: HRDocumentCategory[] = ["CONTRACT", "APPRAISAL"];

const MANAGER_ROLES = new Set([
  "SUPER_ADMIN",
  "PROGRAMME_MANAGER",
  "STATE_MANAGER",
  "DISTRICT_MANAGER",
  "BLOCK_MANAGER",
]);

export default function HRDocumentsPage() {
  const { employee, role, activeRole } = useAuth();
  const currentRole = (activeRole || role || "EMPLOYEE") as string;
  const isManager = MANAGER_ROLES.has(currentRole);

  const [documents, setDocuments] = useState<HRDocumentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Filters
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [selectedStatus, setSelectedStatus] = useState<string>("ACTIVE");
  const [searchQuery, setSearchQuery] = useState("");

  // Modals
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [isReplaceModalOpen, setIsReplaceModalOpen] = useState(false);
  const [selectedDocForAction, setSelectedDocForAction] = useState<HRDocumentRecord | null>(null);

  // Upload Form State
  const [uploadTitle, setUploadTitle] = useState("");
  const [uploadCategory, setUploadCategory] = useState<HRDocumentCategory>("CERTIFICATE");
  const [uploadDescription, setUploadDescription] = useState("");
  const [uploadTargetEmployeeId, setUploadTargetEmployeeId] = useState("");
  const [uploadExpiryDate, setUploadExpiryDate] = useState("");
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  const loadDocuments = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const filters: any = {};
      if (selectedCategory !== "ALL") {
        filters.document_category = selectedCategory as HRDocumentCategory;
      }
      if (selectedStatus !== "ALL") {
        filters.status = selectedStatus as HRDocumentStatus;
      }
      if (searchQuery.trim()) {
        filters.search = searchQuery.trim();
      }
      if (!isManager && employee?.id) {
        filters.employee_id = employee.id;
      }

      const docs = await HRDocumentService.getDocuments(filters);
      setDocuments(docs);
    } catch (err: any) {
      setError(err.message || "Failed to load documents.");
    } finally {
      setLoading(false);
    }
  }, [selectedCategory, selectedStatus, searchQuery, isManager, employee?.id]);

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);

  // Handle Download / Signed URL Request
  const handleDownload = async (doc: HRDocumentRecord) => {
    try {
      setActionLoading(true);
      setError(null);
      const res = await HRDocumentService.getSignedUrl(doc.id, 60);
      window.open(res.signedUrl, "_blank", "noopener,noreferrer");
    } catch (err: any) {
      setError(err.message || "Failed to generate secure download link.");
    } finally {
      setActionLoading(false);
    }
  };

  // Handle Document Upload
  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadFile) {
      setError("Please select a file to upload.");
      return;
    }
    const targetEmpId = isManager && uploadTargetEmployeeId.trim() ? uploadTargetEmployeeId.trim() : employee?.id;
    if (!targetEmpId) {
      setError("Target employee ID is required.");
      return;
    }

    try {
      setActionLoading(true);
      setError(null);
      await HRDocumentService.uploadDocument({
        employee_id: targetEmpId,
        document_category: uploadCategory,
        title: uploadTitle.trim(),
        description: uploadDescription.trim() || undefined,
        file: uploadFile,
        expiry_date: uploadExpiryDate || undefined,
      });

      setSuccessMsg("Document uploaded successfully to private vault.");
      setIsUploadModalOpen(false);
      resetUploadForm();
      loadDocuments();
    } catch (err: any) {
      setError(err.message || "Failed to upload document.");
    } finally {
      setActionLoading(false);
    }
  };

  // Handle Document Replacement
  const handleReplaceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDocForAction || !uploadFile) {
      setError("Please select a replacement file.");
      return;
    }

    try {
      setActionLoading(true);
      setError(null);
      await HRDocumentService.replaceDocument({
        original_document_id: selectedDocForAction.id,
        title: uploadTitle.trim() || selectedDocForAction.title,
        description: uploadDescription.trim() || undefined,
        file: uploadFile,
        expiry_date: uploadExpiryDate || undefined,
      });

      setSuccessMsg(`Document replaced with version ${selectedDocForAction.version_number + 1}.`);
      setIsReplaceModalOpen(false);
      resetUploadForm();
      loadDocuments();
    } catch (err: any) {
      setError(err.message || "Failed to replace document.");
    } finally {
      setActionLoading(false);
    }
  };

  // Handle Archival
  const handleArchive = async (doc: HRDocumentRecord) => {
    if (!confirm(`Are you sure you want to archive "${doc.title}"? Once archived, the record cannot be modified.`)) {
      return;
    }
    try {
      setActionLoading(true);
      setError(null);
      await HRDocumentService.archiveDocument({ document_id: doc.id });
      setSuccessMsg("Document archived successfully.");
      loadDocuments();
    } catch (err: any) {
      setError(err.message || "Failed to archive document.");
    } finally {
      setActionLoading(false);
    }
  };

  const resetUploadForm = () => {
    setUploadTitle("");
    setUploadCategory("CERTIFICATE");
    setUploadDescription("");
    setUploadTargetEmployeeId("");
    setUploadExpiryDate("");
    setUploadFile(null);
    setSelectedDocForAction(null);
  };

  return (
    <ProtectedRoute allowedRoles={["EMPLOYEE", "SUPER_ADMIN", "PROGRAMME_MANAGER", "STATE_MANAGER", "DISTRICT_MANAGER", "BLOCK_MANAGER"]}>
      <AppShell>
        <div className="p-6 space-y-6 max-w-7xl mx-auto">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-gray-200">
            <div>
              <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                <FolderLock className="w-7 h-7 text-indigo-600" />
                HR Document Vault
              </h1>
              <p className="text-sm text-gray-600 mt-1">
                Encrypted private document repository with verified access control, versioning, and signed download tokens.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <Button
                variant="outline"
                size="sm"
                onClick={loadDocuments}
                disabled={loading}
                className="flex items-center gap-1.5"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
                Refresh
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  resetUploadForm();
                  setIsUploadModalOpen(true);
                }}
                className="flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white"
              >
                <Upload className="w-4 h-4" />
                Upload Document
              </Button>
            </div>
          </div>

          {/* Alerts */}
          {error && (
            <div className="p-4 bg-red-50 border border-red-200 rounded-lg flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-red-600 mt-0.5 shrink-0" />
              <div className="flex-1 text-sm text-red-700">{error}</div>
              <button onClick={() => setError(null)} className="text-red-400 hover:text-red-600">×</button>
            </div>
          )}
          {successMsg && (
            <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-lg flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 mt-0.5 shrink-0" />
              <div className="flex-1 text-sm text-emerald-700">{successMsg}</div>
              <button onClick={() => setSuccessMsg(null)} className="text-emerald-400 hover:text-emerald-600">×</button>
            </div>
          )}

          {/* Filters Bar */}
          <Card>
            <CardContent className="p-4 space-y-3 sm:space-y-0 sm:flex sm:items-center sm:gap-4">
              <div className="relative flex-1">
                <Search className="w-4 h-4 absolute left-3 top-3 text-gray-400" />
                <Input
                  type="text"
                  placeholder="Search documents by title..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9 text-sm"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value)}
                  className="px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="ALL">All Categories</option>
                  {ALL_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat.replace("_", " ")}
                    </option>
                  ))}
                </select>

                <select
                  value={selectedStatus}
                  onChange={(e) => setSelectedStatus(e.target.value)}
                  className="px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="ACTIVE">Active Versions</option>
                  <option value="REPLACED">Replaced (Historical)</option>
                  <option value="ARCHIVED">Archived</option>
                </select>
              </div>
            </CardContent>
          </Card>

          {/* Documents Table */}
          <div className="bg-white border border-gray-200 rounded-lg shadow-sm overflow-hidden">
            {loading ? (
              <div className="p-12 text-center text-gray-500 flex flex-col items-center gap-3">
                <RefreshCw className="w-8 h-8 animate-spin text-indigo-500" />
                <span>Loading secure document index...</span>
              </div>
            ) : documents.length === 0 ? (
              <div className="p-12 text-center text-gray-500 space-y-2">
                <FileText className="w-10 h-10 mx-auto text-gray-400" />
                <p className="font-medium text-gray-700">No documents found</p>
                <p className="text-sm">Try adjusting your filters or upload a new record.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm text-gray-600">
                  <thead className="bg-gray-50 text-xs uppercase font-semibold text-gray-700 border-b border-gray-200">
                    <tr>
                      <th className="px-4 py-3">Document Title</th>
                      <th className="px-4 py-3">Category</th>
                      <th className="px-4 py-3">Employee</th>
                      <th className="px-4 py-3">Version</th>
                      <th className="px-4 py-3">File Size</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Uploaded</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {documents.map((doc) => (
                      <tr key={doc.id} className="hover:bg-gray-50 transition-colors">
                        <td className="px-4 py-3 font-medium text-gray-900">
                          <div className="flex items-center gap-2">
                            <FileCheck className="w-4 h-4 text-indigo-500 shrink-0" />
                            <div>
                              <span>{doc.title}</span>
                              {doc.description && (
                                <p className="text-xs text-gray-500 font-normal line-clamp-1">
                                  {doc.description}
                                </p>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-indigo-50 text-indigo-700 border border-indigo-200">
                            {doc.document_category}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs">
                          {doc.employee ? (
                            <div>
                              <div className="font-medium text-gray-900">{doc.employee.full_name}</div>
                              <div className="text-gray-500">{doc.employee.employee_code}</div>
                            </div>
                          ) : (
                            <span className="text-gray-400">Self</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-flex items-center gap-1 text-xs font-mono px-2 py-0.5 bg-gray-100 rounded text-gray-700">
                            <Layers className="w-3 h-3 text-gray-500" />
                            v{doc.version_number}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs">
                          {(doc.file_size_bytes / 1024).toFixed(0)} KB
                        </td>
                        <td className="px-4 py-3">
                          {doc.status === "ACTIVE" ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-emerald-800">
                              Active
                            </span>
                          ) : doc.status === "REPLACED" ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-800">
                              Replaced
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-700">
                              Archived
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs text-gray-500">
                          {new Date(doc.uploaded_at).toLocaleDateString()}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleDownload(doc)}
                              disabled={actionLoading}
                              title="Download via Signed Token"
                              className="h-8 px-2 text-xs text-indigo-600 hover:text-indigo-700 border-indigo-200"
                            >
                              <Download className="w-3.5 h-3.5 mr-1" />
                              Download
                            </Button>

                            {isManager && doc.status === "ACTIVE" && (
                              <>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => {
                                    resetUploadForm();
                                    setSelectedDocForAction(doc);
                                    setUploadTitle(doc.title);
                                    setUploadDescription(doc.description || "");
                                    setIsReplaceModalOpen(true);
                                  }}
                                  disabled={actionLoading}
                                  title="Upload New Version"
                                  className="h-8 px-2 text-xs"
                                >
                                  <Layers className="w-3.5 h-3.5 mr-1" />
                                  Replace
                                </Button>

                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => handleArchive(doc)}
                                  disabled={actionLoading}
                                  title="Archive Document"
                                  className="h-8 px-2 text-xs text-amber-600 hover:text-amber-700 border-amber-200"
                                >
                                  <Archive className="w-3.5 h-3.5" />
                                </Button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Upload Modal */}
          {isUploadModalOpen && (
            <Modal isOpen={isUploadModalOpen} onClose={() => setIsUploadModalOpen(false)} title="Upload HR Document">
              <form onSubmit={handleUploadSubmit} className="space-y-4">
                {isManager && (
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">
                      Target Employee ID (UUID or leave empty for self)
                    </label>
                    <Input
                      type="text"
                      placeholder="e.g. 20000000-0000-0000-0000-000000000001"
                      value={uploadTargetEmployeeId}
                      onChange={(e) => setUploadTargetEmployeeId(e.target.value)}
                      className="text-sm"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Document Title *
                  </label>
                  <Input
                    type="text"
                    required
                    placeholder="e.g. Employment Contract 2026"
                    value={uploadTitle}
                    onChange={(e) => setUploadTitle(e.target.value)}
                    className="text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Document Category *
                  </label>
                  <select
                    value={uploadCategory}
                    onChange={(e) => setUploadCategory(e.target.value as HRDocumentCategory)}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    {ALL_CATEGORIES.map((cat) => {
                      if (!isManager && RESTRICTED_FOR_EMPLOYEES.includes(cat)) return null;
                      return (
                        <option key={cat} value={cat}>
                          {cat.replace("_", " ")}
                        </option>
                      );
                    })}
                  </select>
                  {!isManager && (
                    <p className="text-xs text-gray-500 mt-1">
                      Contracts and Appraisal records require HR administrator upload.
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Description / Notes
                  </label>
                  <Input
                    type="text"
                    placeholder="Optional notes or details"
                    value={uploadDescription}
                    onChange={(e) => setUploadDescription(e.target.value)}
                    className="text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Select File (PDF, JPEG, PNG, WEBP, DOCX, max 10MB) *
                  </label>
                  <input
                    type="file"
                    required
                    accept=".pdf,.jpg,.jpeg,.png,.webp,.docx"
                    onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                    className="w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-4 border-t border-gray-100">
                  <Button type="button" variant="outline" onClick={() => setIsUploadModalOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={actionLoading} className="bg-indigo-600 hover:bg-indigo-700 text-white">
                    {actionLoading ? "Uploading..." : "Upload Document"}
                  </Button>
                </div>
              </form>
            </Modal>
          )}

          {/* Replace Modal */}
          {isReplaceModalOpen && selectedDocForAction && (
            <Modal
              isOpen={isReplaceModalOpen}
              onClose={() => setIsReplaceModalOpen(false)}
              title={`Replace Document (v${selectedDocForAction.version_number + 1})`}
            >
              <form onSubmit={handleReplaceSubmit} className="space-y-4">
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800">
                  Replacing &quot;{selectedDocForAction.title}&quot; will preserve version {selectedDocForAction.version_number} in the audit history and set the new upload as the active current version.
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Title</label>
                  <Input
                    type="text"
                    value={uploadTitle}
                    onChange={(e) => setUploadTitle(e.target.value)}
                    className="text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Select New Version File *</label>
                  <input
                    type="file"
                    required
                    accept=".pdf,.jpg,.jpeg,.png,.webp,.docx"
                    onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                    className="w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-4 border-t border-gray-100">
                  <Button type="button" variant="outline" onClick={() => setIsReplaceModalOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={actionLoading} className="bg-indigo-600 hover:bg-indigo-700 text-white">
                    {actionLoading ? "Uploading New Version..." : "Confirm Replacement"}
                  </Button>
                </div>
              </form>
            </Modal>
          )}
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}
