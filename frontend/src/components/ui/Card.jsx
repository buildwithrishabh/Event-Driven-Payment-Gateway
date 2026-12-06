export function Card({ className = "", interactive = false, children, ...props }) {
  return (
    <section className={`card ${interactive ? "card-hover" : ""} ${className}`} {...props}>
      {children}
    </section>
  );
}

export function CardHeader({ title, description, action, icon: Icon, className = "" }) {
  return (
    <div
      className={`flex flex-col gap-3 border-b border-[#222429] px-5 py-4 sm:flex-row sm:items-center sm:justify-between ${className}`}
    >
      <div className="flex items-center gap-3">
        {Icon && (
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-[#1A1C21] text-[#A1A1AA] border border-[#26282E]">
            <Icon className="h-3.5 w-3.5" />
          </span>
        )}
        <div>
          <h2 className="text-sm font-semibold tracking-tight text-[#F4F4F5]">{title}</h2>
          {description && <p className="mt-0.5 text-xs text-[#8E8E93]">{description}</p>}
        </div>
      </div>
      {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
    </div>
  );
}

export function CardBody({ className = "", children }) {
  return <div className={`p-5 ${className}`}>{children}</div>;
}

export default Card;
