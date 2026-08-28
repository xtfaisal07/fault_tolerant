"use client";

import { useState } from "react";
import { Send, AlertTriangle } from "lucide-react";

const SAMPLES: { label: string; json: object }[] = [
  {
    label: "Client A · standard",
    json: { source: "client_A", payload: { metric: "value", amount: "1200", timestamp: "2024/01/01" } },
  },
  {
    label: "Client B · different field names",
    json: { source: "client_B", payload: { metric_name: "usage", amt: 950, date: "2024-02-15T00:00:00Z" } },
  },
  {
    label: "Client C · missing amount",
    json: { source: "client_C", payload: { metric: "usage", timestamp: "2024-03-01T10:00:00Z" } },
  },
  {
    label: "Client A · with explicit id",
    json: { source: "client_A", payload: { metric: "value", amount: 42, timestamp: "2024-04-01T00:00:00Z", event_id: "evt-777" } },
  },
];

type SubmitResult = {
  ok: boolean;
  status: string;
  message: string;
  detail?: string[];
};

export default function EventSubmitForm({ onSubmitted }: { onSubmitted: () => void }) {
  const [text, setText] = useState(JSON.stringify(SAMPLES[0].json, null, 2));
  const [simulateFailure, setSimulateFailure] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<SubmitResult | null>(null);

  async function handleSubmit() {
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(text);
    } catch {
      setResult({ ok: false, status: "invalid json", message: "That's not valid JSON — check for a stray comma or quote." });
      return;
    }

    setSubmitting(true);
    setResult(null);
    try {
      const res = await fetch("/api/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...parsed, simulateFailure }),
      });
      const data = await res.json();
      setResult({
        ok: res.ok,
        status: data.status ?? String(res.status),
        message: data.message ?? (data.reasons ? "Rejected — see details." : "Done."),
        detail: data.reasons,
      });
      onSubmitted();
    } catch {
      setResult({ ok: false, status: "network error", message: "Could not reach the API." });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="rounded-lg border border-line bg-white/60 p-5">
      <h2 className="font-mono text-sm font-semibold uppercase tracking-wide text-ink-soft">Submit an event</h2>

      <div className="mt-3 flex flex-wrap gap-2">
        {SAMPLES.map((s) => (
          <button
            key={s.label}
            type="button"
            onClick={() => setText(JSON.stringify(s.json, null, 2))}
            className="rounded-full border border-line px-3 py-1 text-xs text-ink-soft transition-colors hover:border-signal hover:text-signal"
          >
            {s.label}
          </button>
        ))}
      </div>
      <p className="mt-2 text-xs text-ink-soft">
        Tip: to see deduplication or a retry-after-failure in action, just leave the editor untouched and hit submit
        again.
      </p>

      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={8}
        spellCheck={false}
        className="mt-3 w-full rounded-md border border-line bg-paper p-3 font-mono text-sm text-ink outline-none focus-visible:ring-2 focus-visible:ring-signal"
      />

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <label className="flex cursor-pointer items-center gap-2 text-sm text-ink-soft">
          <input
            type="checkbox"
            checked={simulateFailure}
            onChange={(e) => setSimulateFailure(e.target.checked)}
            className="h-4 w-4 accent-fault"
          />
          <AlertTriangle className="h-4 w-4" />
          Simulate a database failure after validation
        </label>

        <button
          type="button"
          onClick={handleSubmit}
          disabled={submitting}
          className="inline-flex items-center gap-2 rounded-md bg-ink px-4 py-2 text-sm font-medium text-paper transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          <Send className="h-4 w-4" />
          {submitting ? "Sending…" : "Submit event"}
        </button>
      </div>

      {result && (
        <div
          className={`mt-4 rounded-md border p-3 text-sm ${
            result.status === "processed"
              ? "border-signal/30 bg-signal-soft text-signal"
              : result.status === "duplicate"
                ? "border-caution/30 bg-caution-soft text-caution"
                : "border-fault/30 bg-fault-soft text-fault"
          }`}
        >
          <div className="font-mono font-semibold uppercase tracking-wide">{result.status}</div>
          <div className="mt-1">{result.message}</div>
          {result.detail && result.detail.length > 0 && (
            <ul className="mt-2 list-inside list-disc space-y-0.5">
              {result.detail.map((d, i) => (
                <li key={i}>{d}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
