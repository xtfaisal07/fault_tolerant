/**
 * Field-alias configuration for the normalization layer.
 *
 * This is the one place that knows different clients call the same thing by
 * different names. Adding a new client whose only quirk is field naming means
 * adding a string to a list here — never an if/else branch keyed on client ID
 * anywhere in the ingestion code. That's the whole point of this file existing.
 *
 * "client_id" is deliberately NOT listed here: per the brief's own example
 * payload (`{ "source": "client_A", "payload": {...} }`), the client identifier
 * lives at the top level of the request, not inside the nested fields object.
 * See getPayloadShape() in normalize.ts for how the top-level identifier and
 * these nested-field aliases fit together.
 */
export const FIELD_ALIASES = {
  metric: ["metric", "metric_name", "metricName", "type", "event_type", "eventType", "name"],
  amount: ["amount", "value", "amt", "total", "quantity", "qty"],
  timestamp: ["timestamp", "time", "date", "ts", "occurred_at", "occurredAt", "created_at", "createdAt"],
} as const;

export type CanonicalFieldName = keyof typeof FIELD_ALIASES;

/**
 * Fields inside the nested payload that identify a specific event instance,
 * checked in this order. If a client provides one, we trust it for dedup
 * instead of falling back to a content hash — see fingerprint.ts.
 */
export const EXPLICIT_ID_FIELDS = ["event_id", "eventId", "id", "idempotency_key", "idempotencyKey", "uuid"];

/**
 * How strictly the pipeline treats "soft" normalization issues — values that
 * were present but had to be coerced (a string amount) or reformatted (a
 * non-ISO date). Hard failures (a field that's missing or unparseable
 * entirely) are always rejected regardless of this setting; see validate.ts.
 *
 * Configurable via NORMALIZATION_STRICTNESS so this trade-off doesn't require
 * a code change or redeploy to flip.
 */
export const STRICTNESS: "lenient" | "strict" =
  process.env.NORMALIZATION_STRICTNESS === "strict" ? "strict" : "lenient";
