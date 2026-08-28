"use client";

export interface RejectedRow {
  id: number;
  received_at: string;
  payload: Record<string, unknown> | string;
  reasons: string[] | string;
}

function parseMaybeJson<T>(raw: T | string, fallback: T): T {
  if (typeof raw !== "string") return raw;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function RejectedTable({ rows }: { rows: RejectedRow[] }) {
  return (
    <section className="rounded-lg border border-line bg-white/60 p-5">
      <h2 className="font-mono text-sm font-semibold uppercase tracking-wide text-ink-soft">Rejected events</h2>
      <div className="mt-3 max-h-80 space-y-2 overflow-auto">
        {rows.length === 0 && <p className="py-6 text-center text-sm text-ink-soft">Nothing rejected yet.</p>}
        {rows.map((r) => {
          const reasons = parseMaybeJson<string[]>(r.reasons, []);
          const payload = parseMaybeJson<Record<string, unknown>>(r.payload, {});
          return (
            <div key={r.id} className="rounded-md border border-fault/20 bg-fault-soft/40 p-3 text-sm">
              <div className="flex items-center justify-between text-xs text-ink-soft">
                <span className="font-mono">{new Date(r.received_at).toISOString().slice(0, 16).replace("T", " ")}</span>
              </div>
              <ul className="mt-1 list-inside list-disc text-fault">
                {reasons.map((reason, i) => (
                  <li key={i}>{reason}</li>
                ))}
              </ul>
              <pre className="mt-2 overflow-x-auto rounded bg-white/60 p-2 font-mono text-xs text-ink-soft">
                {JSON.stringify(payload)}
              </pre>
            </div>
          );
        })}
      </div>
    </section>
  );
}
