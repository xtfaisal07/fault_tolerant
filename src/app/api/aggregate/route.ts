import { NextResponse } from "next/server";
import { sql } from "@/lib/db";

/**
 * GET /api/aggregate?client=&from=&to=
 *
 * Deliberately its own route, reading only from `events` (never from
 * raw_events or rejected_events) — ingestion and aggregation don't share any
 * code path, so a future change to how events are ingested can't silently
 * change what a total means, and vice versa.
 *
 * Filters are optional and combine with AND. Uses the standard
 * `(col = $1 OR $1 IS NULL)` pattern so the query stays a single static,
 * fully parameterized statement regardless of which filters are present —
 * no dynamic SQL string-building.
 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const client = searchParams.get("client") || null;
  const from = searchParams.get("from") || null;
  const to = searchParams.get("to") || null;

  try {
    const overallRows = await sql`
      SELECT COUNT(*)::int AS count, COALESCE(SUM(amount), 0)::float8 AS total
      FROM events
      WHERE (${client}::text IS NULL OR client_id = ${client})
        AND (${from}::timestamptz IS NULL OR event_timestamp >= ${from}::timestamptz)
        AND (${to}::timestamptz IS NULL OR event_timestamp <= ${to}::timestamptz)
    `;

    const byClient = await sql`
      SELECT client_id, COUNT(*)::int AS count, COALESCE(SUM(amount), 0)::float8 AS total
      FROM events
      WHERE (${from}::timestamptz IS NULL OR event_timestamp >= ${from}::timestamptz)
        AND (${to}::timestamptz IS NULL OR event_timestamp <= ${to}::timestamptz)
      GROUP BY client_id
      ORDER BY total DESC
    `;

    const byMetric = await sql`
      SELECT metric, COUNT(*)::int AS count, COALESCE(SUM(amount), 0)::float8 AS total
      FROM events
      WHERE (${client}::text IS NULL OR client_id = ${client})
        AND (${from}::timestamptz IS NULL OR event_timestamp >= ${from}::timestamptz)
        AND (${to}::timestamptz IS NULL OR event_timestamp <= ${to}::timestamptz)
      GROUP BY metric
      ORDER BY total DESC
    `;

    return NextResponse.json({
      overall: overallRows[0] ?? { count: 0, total: 0 },
      byClient,
      byMetric,
    });
  } catch {
    return NextResponse.json({ error: "Failed to compute aggregates" }, { status: 500 });
  }
}
