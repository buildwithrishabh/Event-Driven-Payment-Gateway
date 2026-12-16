import { ChevronLeft, ChevronRight } from "lucide-react";
import Button from "./Button.jsx";

/**
 * Consistent table footer pagination for paginated API resources.
 */
export default function Pagination({
  page,
  totalPages,
  total,
  onPageChange,
  loading = false,
}) {
  if (!totalPages || totalPages <= 1) return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-fin-border bg-fin-inset/50 px-4 py-3 text-xs sm:px-5">
      <span className="text-fin-secondary tabular-nums">
        Page <strong className="font-semibold text-fin-primary">{page}</strong> of{" "}
        <strong className="font-semibold text-fin-primary">{totalPages}</strong>
        {typeof total === "number" && (
          <span className="text-fin-muted"> · {total} total</span>
        )}
      </span>
      <div className="flex w-full items-center justify-between gap-2 sm:w-auto sm:justify-start">
        <Button
          variant="secondary"
          size="sm"
          disabled={page <= 1 || loading}
          onClick={() => onPageChange(Math.max(1, page - 1))}
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          Previous
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={page >= totalPages || loading}
          onClick={() => onPageChange(page + 1)}
        >
          Next
          <ChevronRight className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}
