interface BarDatum {
  label: string;
  value: number;
}

export default function MiniBarChart({ data }: { data: BarDatum[] }) {
  if (data.length === 0) {
    return <p className="text-sm text-ink-soft">No data yet — submit an event below to see totals appear here.</p>;
  }
  const max = Math.max(1, ...data.map((d) => d.value));

  return (
    <div className="space-y-2.5">
      {data.map((d) => (
        <div key={d.label} className="flex items-center gap-3">
          <div className="w-24 shrink-0 truncate text-sm text-ink-soft" title={d.label}>
            {d.label}
          </div>
          <div className="h-3 flex-1 overflow-hidden rounded-full bg-line/60">
            <div
              className="h-3 rounded-full bg-signal transition-[width] duration-500 motion-reduce:transition-none"
              style={{ width: `${(d.value / max) * 100}%` }}
            />
          </div>
          <div className="w-20 shrink-0 text-right font-mono text-sm tabular-nums text-ink">
            {d.value.toLocaleString(undefined, { maximumFractionDigits: 2 })}
          </div>
        </div>
      ))}
    </div>
  );
}
