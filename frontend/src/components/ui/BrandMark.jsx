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
      className={`grid ${box} shrink-0 place-items-center bg-gradient-to-br from-[#1E1B4B] via-[#3730A3] to-[#4F46E5] text-white border border-[#6366F1]/45 shadow-[0_2px_8px_-2px_rgba(67,56,202,0.45)] ${className}`}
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
