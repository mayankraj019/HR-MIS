"use client";

import React, { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Textarea } from "@/components/ui/Textarea";
import { Check, X, RotateCcw, AlertCircle } from "lucide-react";

interface ApprovalControlsProps {
  recordTitle?: string;
  onApprove: (comments?: string) => Promise<void> | void;
  onReject: (rejectionReason: string) => Promise<void> | void;
  onRequestClarification?: (notes: string) => Promise<void> | void;
  isLoading?: boolean;
}

export function ApprovalControls({
  recordTitle = "this submission",
  onApprove,
  onReject,
  onRequestClarification,
  isLoading = false,
}: ApprovalControlsProps) {
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");
  const [rejectionError, setRejectionError] = useState<string | null>(null);

  const handleConfirmReject = async () => {
    if (!rejectionReason.trim()) {
      setRejectionError("Per organizational policy (BR-04), a rejection reason is strictly mandatory.");
      return;
    }
    setRejectionError(null);
    await onReject(rejectionReason.trim());
    setRejectModalOpen(false);
    setRejectionReason("");
  };

  return (
    <>
      <div className="flex flex-wrap items-center gap-2.5">
        <Button
          type="button"
          variant="success"
          size="sm"
          isLoading={isLoading}
          icon={<Check className="w-3.5 h-3.5" />}
          onClick={() => onApprove()}
        >
          Approve
        </Button>

        <Button
          type="button"
          variant="danger"
          size="sm"
          isLoading={isLoading}
          icon={<X className="w-3.5 h-3.5" />}
          onClick={() => setRejectModalOpen(true)}
        >
          Reject...
        </Button>

        {onRequestClarification && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            isLoading={isLoading}
            icon={<RotateCcw className="w-3.5 h-3.5" />}
            onClick={() => onRequestClarification("Needs clarification")}
          >
            Request Revision
          </Button>
        )}
      </div>

      {/* Mandatory Rejection Reason Modal (BR-04) */}
      <Modal
        isOpen={rejectModalOpen}
        onClose={() => setRejectModalOpen(false)}
        title="Reject Submission"
        description={`Provide an auditable reason for rejecting ${recordTitle}.`}
        footer={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setRejectModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              size="sm"
              onClick={handleConfirmReject}
              isLoading={isLoading}
            >
              Confirm Rejection
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <div className="p-3 bg-[#EFF6FF] border border-[#BFDBFE] rounded-lg text-xs text-[#1D4ED8] flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-[#1D4ED8] mt-0.5" />
            <span>
              This decision will be permanently logged in the system audit trail (BR-04) and notified to the submitter.
            </span>
          </div>

          <Textarea
            label="Rejection Reason"
            requiredIndicator
            placeholder="Specify reason (e.g., 'Dates conflict with scheduled training', 'Incomplete field visit deliverables')..."
            rows={3}
            value={rejectionReason}
            onChange={(e) => {
              setRejectionReason(e.target.value);
              if (rejectionError) setRejectionError(null);
            }}
            error={rejectionError || undefined}
          />
        </div>
      </Modal>
    </>
  );
}
