import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { normalize } from "@/lib/normalize";
import { validateCanonical } from "@/lib/validate";
import { computeFingerprint } from "@/lib/fingerprint";
import { STRICTNESS } from "@/lib/config";

/**
 * POST /api/events
 *
 * Reproduces the brief's exact failure scenario on purpose:
 *   1. event is received       -> logged to raw_events immediately, before
 *                                  anything else can go wrong
 *   2. event is validated      -> normalize() + validateCanonical()
 *   3. database write fails    -> either a real error, or simulateFailure:true
 *                                  injected right before the commit
 *   4. client retries          -> same payload -> same fingerprint -> the
 *                                  unique constraint guarantees exactly one
 *                                  row ever exists for it, no matter how many
 *                                  times the retry happens
 */
export async function POST(req: Request) {
  let parsedBody: unknown;
  try {
    parsedBody = await req.json();
  } catch {
    return NextResponse.json({ status: "rejected", reasons: ["Request body is not valid JSON"] }, { status: 400 });
  }

  // A client is only unreliable about field names, not about sending an
  // object at all — but we still don't trust that. `null`, an array, or a
  // bare string/number are all valid JSON that would otherwise crash the
  // destructure below; folding them to {} lets normalize()/validate() reject
  // them with a clear reason instead of a raw 500.
  const body: Record<string, unknown> =
    parsedBody && typeof parsedBody === "object" && !Array.isArray(parsedBody)
      ? (parsedBody as Record<string, unknown>)
      : {};

  const simulateFailure = Boolean(body.simulateFailure);
  // Strip our own testing flag before it's treated as part of the client's
  // payload — otherwise it would show up in "extra" fields in the canonical event.
  const { simulateFailure: _simulateFailureFlag, ...payload } = body;

  // Step 1: append-only audit log. Independent of everything downstream —
  // this write succeeding is what lets us say "no request is ever silently
  // lost," even if every step after this one fails.
  let rawId: number;
  try {
    const [rawRow] = await sql`
      INSERT INTO raw_events (payload, simulate_failure, outcome)
      VALUES (${JSON.stringify(payload)}, ${simulateFailure}, 'received')
      RETURNING id
    `;
    rawId = rawRow.id as number;
  } catch {
    return NextResponse.json(
      { status: "failed", message: "Could not reach the database to log this event. Safe to retry." },
      { status: 503 }
    );
  }

  try {
    // Step 2: normalize, then validate.
    const { canonical, issues } = normalize(payload);
    const result = validateCanonical(canonical);

    if (!result.valid) {
      await sql`INSERT INTO rejected_events (payload, reasons) VALUES (${JSON.stringify(payload)}, ${JSON.stringify(result.reasons)})`;
      await sql`UPDATE raw_events SET outcome = 'rejected', error = ${result.reasons.join("; ")} WHERE id = ${rawId}`;
      return NextResponse.json({ status: "rejected", reasons: result.reasons }, { status: 422 });
    }

    if (STRICTNESS === "strict" && issues.length > 0) {
      await sql`INSERT INTO rejected_events (payload, reasons) VALUES (${JSON.stringify(payload)}, ${JSON.stringify(issues)})`;
      await sql`UPDATE raw_events SET outcome = 'rejected', error = ${issues.join("; ")} WHERE id = ${rawId}`;
      return NextResponse.json(
        { status: "rejected", reasons: issues, note: "Rejected because NORMALIZATION_STRICTNESS=strict" },
        { status: 422 }
      );
    }

    const { fingerprint, strategy } = computeFingerprint(result.data, payload);

    // Step 3: the simulated failure. Deliberately placed AFTER validation but
    // BEFORE the events table write, matching the brief's scenario precisely.
    // Nothing has touched the events table yet, so a retry is always safe.
    if (simulateFailure) {
      await sql`UPDATE raw_events SET outcome = 'failed', error = 'simulated failure', fingerprint = ${fingerprint} WHERE id = ${rawId}`;
      return NextResponse.json(
        {
          status: "failed",
          message: "Simulated database failure. No row was written — resubmit the same payload (with the toggle off) to see it succeed exactly once.",
        },
        { status: 500 }
      );
    }

    // Step 4: the atomic, idempotent write. ON CONFLICT DO NOTHING means a
    // retry can never create a second row for the same fingerprint — there is
    // no "check if it exists, then insert" gap for a concurrent retry to land in.
    const inserted = await sql`
      INSERT INTO events (fingerprint, dedup_strategy, client_id, metric, amount, event_timestamp, raw_extra, normalization_issues)
      VALUES (
        ${fingerprint}, ${strategy}, ${result.data.client_id}, ${result.data.metric}, ${result.data.amount},
        ${result.data.timestamp.toISOString()}, ${JSON.stringify(result.data.extra ?? {})}, ${JSON.stringify(issues)}
      )
      ON CONFLICT (fingerprint) DO NOTHING
      RETURNING *
    `;

    if (inserted.length > 0) {
      await sql`UPDATE raw_events SET outcome = 'processed', fingerprint = ${fingerprint} WHERE id = ${rawId}`;
      return NextResponse.json({ status: "processed", event: inserted[0], issues }, { status: 201 });
    }

    await sql`UPDATE raw_events SET outcome = 'duplicate', fingerprint = ${fingerprint} WHERE id = ${rawId}`;
    return NextResponse.json(
      { status: "duplicate", message: "Already processed earlier — not counted again.", fingerprint },
      { status: 200 }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    try {
      await sql`UPDATE raw_events SET outcome = 'failed', error = ${message} WHERE id = ${rawId}`;
    } catch {
      // If even this write fails, the request still gets a clean response below —
      // we don't want a logging failure to turn into an unhandled 500.
    }
    return NextResponse.json(
      { status: "failed", message: "Unexpected failure while processing. Safe to retry with the same payload." },
      { status: 500 }
    );
  }
}

/**
 * GET /api/events?status=processed|rejected|raw&limit=50
 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status");
  const limitParam = Number(searchParams.get("limit"));
  const limit = Number.isFinite(limitParam) && limitParam > 0 ? Math.min(limitParam, 200) : 50;

  if (status === "rejected") {
    const rows = await sql`SELECT * FROM rejected_events ORDER BY received_at DESC LIMIT ${limit}`;
    return NextResponse.json(rows);
  }
  if (status === "raw") {
    const rows = await sql`SELECT * FROM raw_events ORDER BY received_at DESC LIMIT ${limit}`;
    return NextResponse.json(rows);
  }
  const rows = await sql`SELECT * FROM events ORDER BY processed_at DESC LIMIT ${limit}`;
  return NextResponse.json(rows);
}
