"use client";

import { useEffect } from "react";
import { AlertCircle, RefreshCw } from "lucide-react";

export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[Private Shell Error]:", error);
  }, [error]);

  return (
    <div className="flex h-full w-full flex-col items-center justify-center p-6 bg-bg-subtle text-text">
      <div className="w-full max-w-md p-6 bg-white rounded-xl border border-[#E3E5EC] shadow-md space-y-4 text-center">
        <div className="w-12 h-12 rounded-full bg-red-100 text-red-600 flex items-center justify-center mx-auto">
          <AlertCircle className="w-6 h-6" />
        </div>
        <div>
          <h2 className="text-base font-bold text-text">Something went wrong</h2>
          <p className="text-xs text-text-secondary mt-1">
            {error.message || "An unexpected error occurred while rendering this view."}
          </p>
          {error.digest && (
            <p className="text-[10px] font-mono text-text-secondary mt-1">
              Error Digest: {error.digest}
            </p>
          )}
        </div>
        <button
          onClick={() => reset()}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#2A3260] hover:bg-[#1E2548] rounded-lg transition-colors cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Try Again</span>
        </button>
      </div>
    </div>
  );
}
