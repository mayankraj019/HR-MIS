"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function TrainingRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/performance");
  }, [router]);

  return (
    <div className="flex h-screen items-center justify-center text-slate-500 text-sm">
      Loading Capacity Building & Training Catalog...
    </div>
  );
}

