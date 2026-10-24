import React from "react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { FileQuestion, Home } from "lucide-react";

export default function NotFound() {
  return (
    <div className="min-h-[70vh] flex items-center justify-center p-6 text-center">
      <div className="max-w-md w-full bg-white rounded-2xl border border-[#E2E8F0] p-8 shadow-sm space-y-5">
        <div className="w-14 h-14 rounded-full bg-[#EAF1F8] text-[#122F53] flex items-center justify-center mx-auto border border-[#CBD5E1]">
          <FileQuestion className="w-7 h-7" />
        </div>

        <div className="space-y-1.5">
          <h2 className="text-xl font-bold text-[#122F53]">Page Not Found</h2>
          <p className="text-xs text-[#64748B] leading-relaxed">
            The requested screen or module does not exist or has been moved within the Swayamshree portal.
          </p>
        </div>

        <div className="pt-2">
          <Link href="/">
            <Button className="gap-2 bg-[#122F53] text-white hover:bg-[#0D223D]">
              <Home className="w-4 h-4" />
              <span>Return to Dashboard</span>
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
