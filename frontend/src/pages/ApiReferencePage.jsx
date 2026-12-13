import { useState, useId } from "react";
import { ChevronDown, Lock, Search } from "lucide-react";
import { API_BASE_URL } from "../lib/api.js";
import { IMPLEMENTED_ENDPOINTS, PLANNED_ENDPOINTS } from "../lib/constants.js";
import PageHeader from "../components/ui/PageHeader.jsx";
import CopyButton from "../components/ui/CopyButton.jsx";
import { Card, CardBody } from "../components/ui/Card.jsx";

const METHODS = {
  GET: "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-500/25 dark:bg-sky-500/10 dark:text-[#38BDF8]",
  POST: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-[#34D399]",
  PATCH: "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-[#FBBF24]",
  DELETE: "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-[#FB7185]",
  WEBHOOK: "border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-500/25 dark:bg-violet-500/10 dark:text-[#A78BFA]",
};

function Method({ method }) {
  return (
    <span
      className={`rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold tracking-wide ${
        METHODS[method] || "border-fin-border bg-fin-inset text-fin-secondary"
      }`}
    >
      {method}
    </span>
  );
}

function EndpointRow({ endpoint }) {
  const [open, setOpen] = useState(false);
  const sampleId = useId();

  return (
    <Card className="overflow-hidden">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={sampleId}
        onClick={() => setOpen((value) => !value)}
        className="flex w-full flex-wrap items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-fin-inset/60"
      >
        <Method method={endpoint.method} />
        <code className="min-w-0 flex-1 break-all font-mono text-sm font-semibold text-fin-primary">
          {endpoint.path}
        </code>
        <span className="inline-flex items-center gap-1.5 text-xs text-fin-secondary">
          <Lock className="h-3 w-3 text-fin-muted" />
          {endpoint.auth}
        </span>
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0D9488] hover:text-[#0F766E] dark:text-[#2DD4BF] dark:hover:text-[#5EEAD4] transition-colors">
          {open ? "Hide sample" : "View sample"}
          <ChevronDown className={`h-3.5 w-3.5 transition-transform duration-150 ${open ? "rotate-180" : ""}`} />
        </span>
      </button>
      <div id={sampleId} className="border-t border-fin-border bg-fin-chrome px-4 py-3.5">
        <p className="text-xs text-fin-secondary leading-relaxed">{endpoint.summary}</p>
        {open && (
          <div className="relative mt-3 rounded-xl border border-fin-border bg-fin-inset p-4">
            <div className="absolute right-2.5 top-2.5">
              <CopyButton
                value={endpoint.sample}
                showLabel={false}
                label="Copy request sample"
              />
            </div>
            <pre className="overflow-x-auto text-xs leading-relaxed text-fin-primary font-mono pr-8">
              <code>{endpoint.sample}</code>
            </pre>
          </div>
        )}
      </div>
    </Card>
  );
}

export default function ApiReferencePage() {
  const [query, setQuery] = useState("");
  const planned = Object.values(PLANNED_ENDPOINTS);

  const q = query.trim().toLowerCase();
  const filteredImplemented = IMPLEMENTED_ENDPOINTS.filter(
    (e) => !q || e.path.toLowerCase().includes(q) || e.summary.toLowerCase().includes(q) || e.method.toLowerCase().includes(q)
  );

  return (
    <div className="animate-fade-in space-y-6">
      <PageHeader
        title="API reference"
        description="Core REST endpoints, authentication headers, and request schemas."
      />

      {/* Base URL Card */}
      <Card>
        <CardBody className="flex flex-wrap items-center justify-between gap-4 p-5">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-emerald-500 dark:bg-emerald-400" />
              <p className="text-xs font-semibold uppercase tracking-wider text-fin-muted">
                Gateway Base URL (v1)
              </p>
            </div>
            <code className="block break-all font-mono text-sm font-semibold text-fin-primary">
              {API_BASE_URL}
            </code>
          </div>
          <CopyButton value={API_BASE_URL} label="Copy Base URL" />
        </CardBody>
      </Card>

      {/* Search endpoints */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-fin-muted" />
        <input
          className="input pl-9 text-xs sm:text-sm"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter endpoints by path, method, or keyword..."
        />
      </div>

      {/* Available Endpoints */}
      <section aria-labelledby="implemented-endpoints" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <h2 id="implemented-endpoints" className="text-sm font-semibold text-fin-primary">
            Available Endpoints ({filteredImplemented.length})
          </h2>
          <span className="font-mono text-xs text-fin-muted">Authenticated with x-api-key</span>
        </div>
        {filteredImplemented.length ? (
          <div className="space-y-3">
            {filteredImplemented.map((endpoint) => (
              <EndpointRow key={`${endpoint.method}-${endpoint.path}`} endpoint={endpoint} />
            ))}
          </div>
        ) : (
          <Card>
            <CardBody className="py-8 text-center text-xs text-fin-secondary">
              No implemented endpoints match &ldquo;{query}&rdquo;
            </CardBody>
          </Card>
        )}
      </section>

      {/* Planned Endpoints */}
      <details className="group rounded-xl border border-fin-border bg-fin-card p-4 transition-colors">
        <summary className="flex cursor-pointer items-center justify-between text-xs font-semibold text-fin-primary select-none">
          <span>Roadmap &amp; Planned Endpoints ({planned.length})</span>
          <span className="text-fin-muted transition group-open:rotate-180">▾</span>
        </summary>
        <div className="mt-3.5 space-y-2 text-xs text-fin-secondary">
          <p className="text-fin-secondary">Upcoming capabilities currently under development in the payment engine:</p>
          <ul className="mt-3 divide-y divide-fin-border">
            {planned.map((endpoint) => (
              <li
                key={`${endpoint.method}-${endpoint.path}`}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5"
              >
                <div className="flex items-center gap-2.5">
                  <Method method={endpoint.method} />
                  <code className="font-mono text-xs font-medium text-fin-primary">
                    {endpoint.path}
                  </code>
                </div>
                <span className="text-xs text-fin-secondary">{endpoint.purpose}</span>
              </li>
            ))}
          </ul>
        </div>
      </details>
    </div>
  );
}
