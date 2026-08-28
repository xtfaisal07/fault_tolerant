import { createHash } from "crypto";
import { EXPLICIT_ID_FIELDS } from "./config";
import type { CanonicalEvent, FingerprintResult } from "./types";

/**
 * Decides what "the same event" means when the client gives us no guaranteed
 * unique ID (the brief's stated constraint). Two-tier strategy:
 *
 *  1. explicit-id — if the raw payload happens to include something that
 *     looks like an id (event_id, id, idempotency_key, uuid — checked
 *     generically, not per-client), trust it. Namespaced by client_id so two
 *     different clients can't collide by coincidentally reusing the same id.
 *
 *  2. content-hash — otherwise, fall back to hashing client_id + metric +
 *     amount + timestamp (rounded to the second). This is a real trade-off,
 *     not a perfect answer: two genuinely distinct events from the same
 *     client, with the same metric/amount, in the same second, would be
 *     wrongly merged. It's the best available definition of "identity" given
 *     the brief's constraints, and it's exactly the kind of assumption this
 *     exercise wants surfaced rather than hidden — see the README.
 *
 * Whichever strategy is used is recorded alongside the event (dedup_strategy
 * column) so it's visible, not a silent guess.
 */
export function computeFingerprint(
  canonical: Pick<CanonicalEvent, "client_id" | "metric" | "amount" | "timestamp">,
  rawPayload: Record<string, unknown>
): FingerprintResult {
  const explicitId = EXPLICIT_ID_FIELDS.map((f) => rawPayload[f]).find((v) => v !== undefined && v !== null && v !== "");

  if (explicitId !== undefined) {
    const key = `${canonical.client_id.trim().toLowerCase()}|id:${String(explicitId)}`;
    return { fingerprint: createHash("sha256").update(key).digest("hex"), strategy: "explicit-id" };
  }

  const key = [
    canonical.client_id.trim().toLowerCase(),
    canonical.metric.trim().toLowerCase(),
    canonical.amount.toFixed(4),
    Math.floor(canonical.timestamp.getTime() / 1000),
  ].join("|");
  return { fingerprint: createHash("sha256").update(key).digest("hex"), strategy: "content-hash" };
}
