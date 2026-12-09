export default function EmptyState({ icon: Icon, title, description, action, className = "" }) {
  return (
    <div
      className={`flex flex-col items-center justify-center rounded-xl bg-dot-texture bg-dots-16 px-6 py-14 text-center ${className}`}
    >
      {Icon && (
        <span className="mb-3.5 grid h-10 w-10 place-items-center rounded-lg border border-fin-border bg-fin-navActive text-fin-secondary shadow-fin-card">
          <Icon className="h-5 w-5" />
        </span>
      )}
      <h3 className="text-sm font-semibold text-fin-primary">{title}</h3>
      {description && (
        <p className="mt-1 max-w-sm text-xs leading-relaxed text-fin-secondary">{description}</p>
      )}
      {action && <div className="mt-5 flex flex-wrap items-center justify-center gap-2">{action}</div>}
    </div>
  );
}
