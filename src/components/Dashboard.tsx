"use client";

import { useCallback, useEffect, useState } from "react";
import EventSubmitForm from "./EventSubmitForm";
import AggregatePanel, { AggregateData } from "./AggregatePanel";
import ProcessedTable, { ProcessedRow } from "./ProcessedTable";
import RejectedTable, { RejectedRow } from "./RejectedTable";
import IngestionLog, { RawRow } from "./IngestionLog";

export default function Dashboard() {
  const [processed, setProcessed] = useState<ProcessedRow[]>([]);
  const [rejected, setRejected] = useState<RejectedRow[]>([]);
  const [raw, setRaw] = useState<RawRow[]>([]);
  const [aggregate, setAggregate] = useState<AggregateData | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const [processedRes, rejectedRes, rawRes, aggregateRes] = await Promise.all([
        fetch("/api/events?status=processed&limit=50"),
        fetch("/api/events?status=rejected&limit=50"),
        fetch("/api/events?status=raw&limit=50"),
        fetch("/api/aggregate"),
      ]);
      if (!processedRes.ok || !rejectedRes.ok || !rawRes.ok || !aggregateRes.ok) {
        throw new Error("One or more requests failed");
      }
      setProcessed(await processedRes.json());
      setRejected(await rejectedRes.json());
      setRaw(await rawRes.json());
      setAggregate(await aggregateRes.json());
      setError(null);
    } catch {
      setError("Could not load data from the API. Is DATABASE_URL configured and the schema applied?");
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return (
    <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <header className="mb-8">
        <p className="font-mono text-xs uppercase tracking-widest text-signal">Fault-tolerant pipeline</p>
        <h1 className="mt-1 text-2xl font-semibold text-ink sm:text-3xl">
          Ingestion, dedup &amp; aggregation for unreliable clients
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-ink-soft">
          Clients send whatever shape of JSON they want, whenever they want, sometimes twice. This pipeline
          normalizes it, refuses to double-count it, and stays honest about what happened to every request —
          submit one below to see the full path end to end.
        </p>
      </header>

      {error && (
        <div className="mb-6 rounded-md border border-fault/30 bg-fault-soft p-3 text-sm text-fault">{error}</div>
      )}

      <div className="space-y-6">
        <AggregatePanel data={aggregate} />
        <EventSubmitForm onSubmitted={refresh} />
        <ProcessedTable rows={processed} />
        <RejectedTable rows={rejected} />
        <IngestionLog rows={raw} />
      </div>
    </main>
  );
}
