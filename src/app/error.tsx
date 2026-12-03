"use client";

import { useEffect } from "react";
import { AlertCircle, RefreshCw } from "lucide-react";

export default function RootErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[Root Application Error]:", error);
  }, [error]);

  return (
    <div className="flex h-screen w-screen flex-col items-center justify-center p-6 bg-[#F8F9FA] text-[#1E2548]">
      <div className="w-full max-w-md p-6 bg-white rounded-xl border border-[#E3E5EC] shadow-md space-y-4 text-center">
        <div className="w-12 h-12 rounded-full bg-red-100 text-red-600 flex items-center justify-center mx-auto">
          <AlertCircle className="w-6 h-6" />
        </div>
        <div>
          <h2 className="text-base font-bold text-[#1E2548]">Application Error</h2>
          <p className="text-xs text-[#6B7280] mt-1">
            {error.message || "An unexpected error occurred in the application."}
          </p>
          {error.digest && (
            <p className="text-[10px] font-mono text-[#6B7280] mt-1">
              Digest: {error.digest}
            </p>
          )}
        </div>
        <button
          onClick={() => reset()}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#2A3260] hover:bg-[#1E2548] rounded-lg transition-colors cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Reload Application</span>
        </button>
      </div>
    </div>
  );
}
