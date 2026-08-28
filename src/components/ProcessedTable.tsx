"use client";

export interface ProcessedRow {
  id: number;
  client_id: string;
  metric: string;
  amount: string | number;
  event_timestamp: string;
  dedup_strategy: string;
  normalization_issues: string[] | string;
  processed_at: string;
}

function parseIssues(raw: string[] | string): string[] {
  if (Array.isArray(raw)) return raw;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function ProcessedTable({ rows }: { rows: ProcessedRow[] }) {
  return (
    <section className="rounded-lg border border-line bg-white/60 p-5">
      <h2 className="font-mono text-sm font-semibold uppercase tracking-wide text-ink-soft">Processed events</h2>
      <div className="mt-3 max-h-80 overflow-auto">
        <table className="w-full text-left text-sm">
          <thead className="sticky top-0 bg-white/95 text-xs uppercase tracking-wide text-ink-soft">
            <tr>
              <th className="py-2 pr-3">Client</th>
              <th className="py-2 pr-3">Metric</th>
              <th className="py-2 pr-3 text-right">Amount</th>
              <th className="py-2 pr-3">Event time</th>
              <th className="py-2 pr-3">Dedup</th>
              <th className="py-2">Notes</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="py-6 text-center text-ink-soft">
                  Nothing processed yet.
                </td>
              </tr>
            )}
            {rows.map((r) => {
              const issues = parseIssues(r.normalization_issues);
              return (
                <tr key={r.id} className="border-t border-line">
                  <td className="py-2 pr-3 font-mono">{r.client_id}</td>
                  <td className="py-2 pr-3">{r.metric}</td>
                  <td className="py-2 pr-3 text-right font-mono tabular-nums">
                    {Number(r.amount).toLocaleString(undefined, { maximumFractionDigits: 2 })}
                  </td>
                  <td className="py-2 pr-3 font-mono text-ink-soft">{new Date(r.event_timestamp).toISOString().slice(0, 16).replace("T", " ")}</td>
                  <td className="py-2 pr-3 text-xs text-ink-soft">{r.dedup_strategy}</td>
                  <td className="py-2 text-xs text-caution">{issues.length > 0 ? issues.join("; ") : "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
