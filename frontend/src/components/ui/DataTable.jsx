import { SkeletonRows } from "./Skeleton.jsx";

/**
 * Reusable responsive data table wrapper used across ClearLedger console pages.
 * Renders a hairline-bordered table on md+ viewports and optional stacked cards
 * on smaller screens via `renderMobileCard`.
 */
export default function DataTable({
  columns = [],
  rows = [],
  keyExtractor = (row, index) => row?._id || row?.id || index,
  loading = false,
  skeletonRows = 5,
  emptyState = null,
  onRowClick,
  renderMobileCard,
  className = "",
}) {
  if (loading && rows.length === 0) {
    return (
      <div className={className}>
        <SkeletonRows rows={skeletonRows} />
      </div>
    );
  }

  if (!loading && rows.length === 0 && emptyState) {
    return <div className={className}>{emptyState}</div>;
  }

  return (
    <div className={className}>
      {renderMobileCard && (
        <div className="divide-y divide-fin-border md:hidden">
          {rows.map((row, index) => (
            <div key={keyExtractor(row, index)} className="p-4">
              {renderMobileCard(row, index)}
            </div>
          ))}
        </div>
      )}

      <div
        className={`overflow-x-auto ${renderMobileCard ? "hidden md:block" : "block"}`}
      >
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-fin-border bg-fin-inset/40">
              {columns.map((col) => (
                <th
                  key={col.key}
                  className={`px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-fin-muted ${
                    col.align === "right"
                      ? "text-right"
                      : col.align === "center"
                        ? "text-center"
                        : "text-left"
                  } ${col.headerClassName || ""}`}
                >
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-fin-border">
            {rows.map((row, index) => (
              <tr
                key={keyExtractor(row, index)}
                tabIndex={onRowClick ? 0 : undefined}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                onKeyDown={
                  onRowClick
                    ? (e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          onRowClick(row);
                        }
                      }
                    : undefined
                }
                className={
                  onRowClick
                    ? "cursor-pointer transition-colors hover:bg-fin-navActive/40 focus-visible:bg-fin-navActive/50 focus-visible:outline-none"
                    : "transition-colors hover:bg-fin-inset/40"
                }
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={`px-4 py-3.5 align-middle text-sm text-fin-secondary ${
                      col.align === "right"
                        ? "text-right tabular-nums"
                        : col.align === "center"
                          ? "text-center"
                          : "text-left"
                    } ${col.cellClassName || ""}`}
                  >
                    {col.render ? col.render(row, index) : row?.[col.key]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
