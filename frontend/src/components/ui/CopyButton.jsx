import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { copyToClipboard } from "../../lib/format.js";

/** Copy-to-clipboard button with an inline success state. */
export default function CopyButton({
  value,
  label = "Copy",
  className = "",
  onCopied,
  showLabel = true,
  title,
}) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef(null);

  useEffect(() => () => clearTimeout(timerRef.current), []);

  async function handleCopy() {
    const ok = await copyToClipboard(value ?? "");
    if (!ok) return;
    setCopied(true);
    onCopied?.(value);
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setCopied(false), 1800);
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      title={title || label}
      aria-label={title || label}
      className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-xs font-medium transition-colors ${
        copied
          ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-400"
          : "border-slate-200 bg-slate-100 text-slate-600 hover:border-slate-300 hover:bg-slate-200/80 hover:text-slate-900 dark:border-[#282A30] dark:bg-[#16171A] dark:text-[#8E8E93] dark:hover:border-[#363840] dark:hover:bg-[#1C1D21] dark:hover:text-[#FFFFFF]"
      } ${className}`}
    >
      {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
      {showLabel && (copied ? "Copied" : label)}
    </button>
  );
}
