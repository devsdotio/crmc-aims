"use client";

export interface ListPaginationFooterProps {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  className?: string;
}

export function ListPaginationFooter({
  page,
  limit,
  total,
  totalPages,
  onPageChange,
  className = "",
}: ListPaginationFooterProps) {
  if (totalPages <= 1 && total <= limit) return null;

  const from = total === 0 ? 0 : (page - 1) * limit + 1;
  const to = Math.min(page * limit, total);

  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-3 px-4 md:px-6 py-3 border-t border-border bg-bg shrink-0 ${className}`}
    >
      <span className="text-xs text-text-secondary">
        Showing{" "}
        <span className="font-semibold text-text">{from}</span>–
        <span className="font-semibold text-text">{to}</span> of{" "}
        <span className="font-semibold text-text">{total}</span>
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onPageChange(Math.max(1, page - 1))}
          disabled={page <= 1}
          className="px-3 py-1.5 text-xs font-medium text-text bg-bg border border-border rounded-md hover:bg-bg-subtle disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          Previous
        </button>
        <span className="text-xs text-text-secondary tabular-nums">
          Page {page} of {Math.max(1, totalPages)}
        </span>
        <button
          type="button"
          onClick={() => onPageChange(Math.min(totalPages, page + 1))}
          disabled={page >= totalPages}
          className="px-3 py-1.5 text-xs font-medium text-text bg-bg border border-border rounded-md hover:bg-bg-subtle disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          Next
        </button>
      </div>
    </div>
  );
}