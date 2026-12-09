import { useState, useId } from "react";
import { ChevronDown, Lock, Search } from "lucide-react";
import { API_BASE_URL } from "../lib/api.js";
import { IMPLEMENTED_ENDPOINTS, PLANNED_ENDPOINTS } from "../lib/constants.js";
import PageHeader from "../components/ui/PageHeader.jsx";
import CopyButton from "../components/ui/CopyButton.jsx";
import { Card, CardBody } from "../components/ui/Card.jsx";

const METHODS = {
  GET: "border-sky-500/25 bg-sky-500/10 text-[#38BDF8]",
  POST: "border-emerald-500/25 bg-emerald-500/10 text-[#34D399]",
  PATCH: "border-amber-500/25 bg-amber-500/10 text-[#FBBF24]",
  DELETE: "border-rose-500/25 bg-rose-500/10 text-[#FB7185]",
  WEBHOOK: "border-violet-500/25 bg-violet-500/10 text-[#A78BFA]",
};

function Method({ method }) {
  return (
    <span
      className={`rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold tracking-wide ${
        METHODS[method] || "border-[#26282E] bg-[#16171A] text-zinc-300"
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
        className="flex w-full flex-wrap items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-white/[0.02]"
      >
        <Method method={endpoint.method} />
        <code className="min-w-0 flex-1 break-all font-mono text-sm font-semibold text-fin-primary">
          {endpoint.path}
        </code>
        <span className="inline-flex items-center gap-1.5 text-xs text-fin-secondary">
          <Lock className="h-3 w-3 text-fin-muted" />
          {endpoint.auth}
        </span>
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#3B82F6] hover:text-[#60A5FA] transition-colors">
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
            <pre className="overflow-x-auto text-xs leading-relaxed text-zinc-300 font-mono">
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
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Gateway Base URL (v1)
              </p>
            </div>
            <code className="block break-all font-mono text-sm font-semibold text-[#F4F4F5]">
              {API_BASE_URL}
            </code>
          </div>
          <CopyButton value={API_BASE_URL} label="Copy Base URL" />
        </CardBody>
      </Card>

      {/* Search endpoints */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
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
          <h2 id="implemented-endpoints" className="text-sm font-semibold text-zinc-200">
            Available Endpoints ({filteredImplemented.length})
          </h2>
          <span className="font-mono text-xs text-zinc-500">Authenticated with x-api-key</span>
        </div>
        {filteredImplemented.length ? (
          <div className="space-y-3">
            {filteredImplemented.map((endpoint) => (
              <EndpointRow key={`${endpoint.method}-${endpoint.path}`} endpoint={endpoint} />
            ))}
          </div>
        ) : (
          <Card>
            <CardBody className="py-8 text-center text-xs text-zinc-400">
              No implemented endpoints match &ldquo;{query}&rdquo;
            </CardBody>
          </Card>
        )}
      </section>

      {/* Planned Endpoints */}
      <details className="group rounded-xl border border-[#232529] bg-[#16171A] p-4 transition-colors">
        <summary className="flex cursor-pointer items-center justify-between text-xs font-semibold text-zinc-300 select-none">
          <span>Roadmap & Planned Endpoints ({planned.length})</span>
          <span className="text-zinc-500 transition group-open:rotate-180">▾</span>
        </summary>
        <div className="mt-3.5 space-y-2 text-xs text-zinc-400">
          <p className="text-zinc-400">Upcoming capabilities currently under development in the payment engine:</p>
          <ul className="mt-3 divide-y divide-[#232529]">
            {planned.map((endpoint) => (
              <li
                key={`${endpoint.method}-${endpoint.path}`}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5"
              >
                <div className="flex items-center gap-2.5">
                  <Method method={endpoint.method} />
                  <code className="font-mono text-xs font-medium text-zinc-200">
                    {endpoint.path}
                  </code>
                </div>
                <span className="text-xs text-zinc-400">{endpoint.purpose}</span>
              </li>
            ))}
          </ul>
        </div>
      </details>
    </div>
  );
}
