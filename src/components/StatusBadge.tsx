const STYLES: Record<string, string> = {
  processed: "bg-signal-soft text-signal",
  received: "bg-signal-soft text-signal",
  duplicate: "bg-caution-soft text-caution",
  rejected: "bg-fault-soft text-fault",
  failed: "bg-fault-soft text-fault",
};

export default function StatusBadge({ status }: { status: string }) {
  const style = STYLES[status] ?? "bg-line text-ink-soft";
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-mono font-medium uppercase tracking-wide ${style}`}
    >
      {status}
    </span>
  );
}
