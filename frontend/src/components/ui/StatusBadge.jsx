import { statusStyle } from "../../lib/constants.js";

/**
 * Reusable accessible status badge with optional leading dot.
 * Accepts either a style `map` + `status`, or explicit `label` + `className`.
 */
export default function StatusBadge({ map, status, label, className = "", dot = false, dotClass = "" }) {
  const resolved = map ? statusStyle(map, status) : { label: label || status || "Unknown", className: "" };
  return (
    <span className={`chip ${resolved.className} ${className}`}>
      {dot && <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${dotClass || "bg-current"}`} />}
      {label || resolved.label}
    </span>
  );
}
