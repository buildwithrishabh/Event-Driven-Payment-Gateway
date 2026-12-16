/** Compact, consistent page heading with optional context and actions. */
export default function PageHeader({
  title,
  description,
  icon: Icon,
  breadcrumb,
  actions,
  children,
}) {
  return (
    <header className="flex flex-col gap-3.5 border-b border-fin-border pb-4 sm:flex-row sm:items-center sm:justify-between sm:pb-5">
      <div className="flex min-w-0 items-center gap-3">
        {Icon && (
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-fin-borderBtn/60 bg-gradient-to-b from-fin-card to-fin-inset text-fin-primary shadow-2xs">
            <Icon className="h-4 w-4" />
          </span>
        )}
        <div className="min-w-0">
          {breadcrumb && (
            <p className="mb-0.5 text-xs font-medium text-fin-muted">{breadcrumb}</p>
          )}
          <h1 className="text-lg font-semibold tracking-[-0.015em] text-fin-primary sm:text-[1.35rem]">
            {title}
          </h1>
          {description && (
            <p className="mt-0.5 max-w-2xl text-xs leading-relaxed text-fin-secondary">
              {description}
            </p>
          )}
          {children}
        </div>
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}
