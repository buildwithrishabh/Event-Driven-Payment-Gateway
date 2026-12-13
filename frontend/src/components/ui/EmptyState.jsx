export default function EmptyState({ icon: Icon, title, description, action, className = "" }) {
  return (
    <div
      className={`relative flex flex-col items-center justify-center rounded-xl px-6 py-14 text-center overflow-hidden ${className}`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-dot-texture bg-dots-16 opacity-60 dark:opacity-100"
      />
      <div className="relative z-10 flex flex-col items-center">
        {Icon && (
          <span className="mb-3.5 grid h-10 w-10 place-items-center rounded-lg border border-fin-border bg-fin-card text-fin-secondary shadow-xs dark:bg-fin-navActive">
            <Icon className="h-5 w-5" />
          </span>
        )}
        <h3 className="text-sm font-semibold text-fin-primary">{title}</h3>
        {description && (
          <p className="mt-1 max-w-sm text-xs leading-relaxed text-fin-secondary">{description}</p>
        )}
        {action && <div className="mt-5 flex flex-wrap items-center justify-center gap-2">{action}</div>}
      </div>
    </div>
  );
}
