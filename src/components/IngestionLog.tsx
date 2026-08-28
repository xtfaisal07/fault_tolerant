"use client";

import StatusBadge from "./StatusBadge";

export interface RawRow {
  id: number;
  received_at: string;
  outcome: string;
  fingerprint: string | null;
  simulate_failure: boolean;
  error: string | null;
}

const DOT: Record<string, string> = {
  processed: "bg-signal",
  duplicate: "bg-caution",
  rejected: "bg-fault",
  failed: "bg-fault",
  received: "bg-ink-soft",
};

export default function IngestionLog({ rows }: { rows: RawRow[] }) {
  return (
    <section className="rounded-lg border border-line bg-ink p-5">
      <h2 className="font-mono text-sm font-semibold uppercase tracking-wide text-paper/70">
        Ingestion ledger <span className="text-paper/40">— every request, as it happened</span>
      </h2>
      <div className="mt-3 max-h-80 overflow-auto rounded-md bg-black/20 p-3 font-mono text-xs">
        {rows.length === 0 && <p className="text-paper/50">No requests logged yet.</p>}
        {rows.map((r) => (
          <div key={r.id} className="row-in flex items-center gap-3 border-b border-paper/10 py-1.5 last:border-0">
            <span className={`h-2 w-2 shrink-0 rounded-full ${DOT[r.outcome] ?? "bg-paper/40"}`} />
            <span className="shrink-0 text-paper/50">
              {new Date(r.received_at).toISOString().slice(11, 19)}
            </span>
            <span className="shrink-0">
              <StatusBadge status={r.outcome} />
            </span>
            <span className="truncate text-paper/60">
              {r.fingerprint ? `${r.fingerprint.slice(0, 12)}…` : "—"}
            </span>
            {r.error && <span className="truncate text-paper/40">{r.error}</span>}
          </div>
        ))}
      </div>
    </section>
  );
}
