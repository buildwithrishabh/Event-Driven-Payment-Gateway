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
      className={`flex flex-col gap-3 border-b border-fin-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 ${className}`}
    >
      <div className="flex min-w-0 items-center gap-3">
        {Icon && (
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-fin-borderBtn/60 bg-gradient-to-b from-fin-card to-fin-inset text-fin-primary">
            <Icon className="h-4 w-4" />
          </span>
        )}
        <div className="min-w-0">
          <h2 className="text-sm font-semibold tracking-tight text-fin-primary">{title}</h2>
          {description && <p className="mt-0.5 text-xs text-fin-secondary">{description}</p>}
        </div>
      </div>
      {action && <div className="flex shrink-0 flex-wrap items-center gap-2">{action}</div>}
    </div>
  );
}

export function CardBody({ className = "", children }) {
  return <div className={`p-5 sm:p-6 ${className}`}>{children}</div>;
}

export default Card;
