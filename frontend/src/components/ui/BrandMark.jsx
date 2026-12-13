/**
 * ClearLedger brand mark. Reused across Sidebar, ConnectPage, and CheckoutPage.
 */
export default function BrandMark({ size = "md", className = "" }) {
  const sizes = {
    sm: { box: "h-7 w-7 rounded-md", svg: 14 },
    md: { box: "h-8 w-8 rounded-lg", svg: 16 },
    lg: { box: "h-9 w-9 rounded-lg", svg: 18 },
  };
  const { box, svg } = sizes[size] || sizes.md;

  return (
    <span
      className={`grid ${box} shrink-0 place-items-center bg-[#2563EB] text-[#FFFFFF] border border-[#059669] shadow-[inset_0_1px_0_0_rgba(167,187,166,0.28)] dark:bg-[#3B82F6] dark:text-[#0B1120] dark:border-[#60A5FA]/70 ${className}`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        width={svg}
        height={svg}
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M6 3h12" />
        <path d="M6 8h12" />
        <path d="m6 13 8.5 8" />
        <path d="M6 13h3" />
        <path d="M9 13c6.667 0 6.667-10 0-10" />
      </svg>
    </span>
  );
}
