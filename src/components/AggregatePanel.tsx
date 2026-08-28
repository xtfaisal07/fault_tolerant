"use client";

import MiniBarChart from "./MiniBarChart";

export interface AggregateData {
  overall: { count: number; total: number };
  byClient: { client_id: string; count: number; total: number }[];
  byMetric: { metric: string; count: number; total: number }[];
}

export default function AggregatePanel({ data }: { data: AggregateData | null }) {
  const overall = {
    count: Number(data?.overall?.count ?? 0),
    total: Number(data?.overall?.total ?? 0),
  };

  return (
    <section className="rounded-lg border border-line bg-white/60 p-5">
      <h2 className="font-mono text-sm font-semibold uppercase tracking-wide text-ink-soft">Aggregate results</h2>

      <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-2">
        <div className="rounded-md border border-line bg-paper p-4">
          <div className="text-xs uppercase tracking-wide text-ink-soft">Events processed</div>
          <div className="mt-1 font-mono text-3xl font-semibold tabular-nums">{overall.count.toLocaleString()}</div>
        </div>
        <div className="rounded-md border border-line bg-paper p-4">
          <div className="text-xs uppercase tracking-wide text-ink-soft">Total amount</div>
          <div className="mt-1 font-mono text-3xl font-semibold tabular-nums">
            {overall.total.toLocaleString(undefined, { maximumFractionDigits: 2 })}
          </div>
        </div>
      </div>

      <div className="mt-6 grid gap-6 sm:grid-cols-2">
        <div>
          <h3 className="mb-3 text-xs uppercase tracking-wide text-ink-soft">By client</h3>
          <MiniBarChart data={(data?.byClient ?? []).map((r) => ({ label: r.client_id, value: Number(r.total) }))} />
        </div>
        <div>
          <h3 className="mb-3 text-xs uppercase tracking-wide text-ink-soft">By metric</h3>
          <MiniBarChart data={(data?.byMetric ?? []).map((r) => ({ label: r.metric, value: Number(r.total) }))} />
        </div>
      </div>
    </section>
  );
}
