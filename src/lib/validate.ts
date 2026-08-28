import type { CanonicalDraft, ValidationResult } from "./types";

/**
 * The only job of this function: decide whether a normalized draft has enough
 * to be a real event. Deliberately hand-rolled instead of a schema library —
 * the checks are simple enough that a dependency would add more risk (version
 * churn, unfamiliar error-formatting APIs) than it would save typing.
 *
 * Kept separate from normalize.ts on purpose: normalization always "succeeds"
 * (it does its best and reports issues), validation is what actually decides
 * accept vs. reject. That separation is what makes strictness configurable
 * without touching the parsing logic at all — see STRICTNESS in config.ts and
 * its usage in the ingest route.
 */
export function validateCanonical(c: CanonicalDraft): ValidationResult {
  const reasons: string[] = [];

  if (!c.client_id || c.client_id.trim().length === 0) {
    reasons.push("client_id is required but could not be determined from the payload");
  }
  if (!c.metric || c.metric.trim().length === 0) {
    reasons.push("metric is required but could not be determined from the payload");
  }
  if (c.amount === null || !Number.isFinite(c.amount)) {
    reasons.push("amount is required and must resolve to a finite number");
  }
  if (!c.timestamp || isNaN(c.timestamp.getTime())) {
    reasons.push("timestamp must resolve to a valid date");
  }

  if (reasons.length > 0) return { valid: false, reasons };

  return {
    valid: true,
    data: {
      client_id: c.client_id as string,
      metric: c.metric as string,
      amount: c.amount as number,
      timestamp: c.timestamp,
      extra: c.extra,
    },
  };
}
