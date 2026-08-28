import { FIELD_ALIASES, CanonicalFieldName } from "./config";
import type { CanonicalDraft, NormalizationResult } from "./types";

/**
 * Figures out which part of the raw body holds the actual fields, and where
 * the client identifier lives.
 *
 * Supports the brief's documented shape — `{ source: "client_A", payload: {...} }`
 * — but degrades gracefully to treating the whole body as a flat event if a
 * client ever sends fields at the top level instead. Nothing here is specific
 * to any one client; it's a generic "does this envelope exist or not" check.
 */
function getPayloadShape(rawBody: unknown): { clientHint: unknown; fields: Record<string, unknown> } {
  const body = (rawBody ?? {}) as Record<string, unknown>;
  const nested = body.payload;

  if (nested && typeof nested === "object" && !Array.isArray(nested)) {
    return {
      clientHint: body.source ?? body.client ?? body.client_id ?? body.clientId,
      fields: nested as Record<string, unknown>,
    };
  }
  return {
    clientHint: body.source ?? body.client ?? body.client_id ?? body.clientId,
    fields: body,
  };
}

function findField(
  fields: Record<string, unknown>,
  canonicalName: CanonicalFieldName
): { value: unknown; matchedKey: string | null } {
  for (const alias of FIELD_ALIASES[canonicalName]) {
    const v = fields[alias];
    if (v !== undefined && v !== null && v !== "") {
      return { value: v, matchedKey: alias };
    }
  }
  return { value: undefined, matchedKey: null };
}

function coerceAmount(raw: unknown): { value: number | null; issue?: string } {
  if (typeof raw === "number") {
    return Number.isFinite(raw) ? { value: raw } : { value: null, issue: `amount was a non-finite number (${raw})` };
  }
  if (typeof raw === "string") {
    const cleaned = raw.replace(/[,\s]/g, "");
    const n = Number(cleaned);
    if (cleaned.length > 0 && Number.isFinite(n)) {
      return { value: n, issue: `amount coerced from string "${raw}"` };
    }
  }
  return {
    value: null,
    issue: raw === undefined ? "amount was missing" : `amount could not be parsed from ${JSON.stringify(raw)}`,
  };
}

/**
 * Tries a sequence of explicit, unambiguous date formats before ever falling
 * back to the platform's native Date parsing. This matters more than it looks:
 * `new Date("2024/01/01")` is parsed in the *local* timezone by JS engines,
 * so the same string would resolve to a different instant on a server in India
 * than one in UTC. Checking our own UTC-anchored regexes first keeps behavior
 * identical regardless of where this code happens to run.
 */
function tryParseDate(raw: string): Date | null {
  let m = raw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (m) return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));

  // Ambiguous slash format with a 4-digit year last — assumed MM/DD/YYYY.
  // (Documented as an assumption in the README; a real system would make
  // this per-client configurable once it's actually observed in the wild.)
  m = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) return new Date(Date.UTC(+m[3], +m[1] - 1, +m[2]));

  if (/^\d{10}$/.test(raw)) return new Date(Number(raw) * 1000); // unix seconds
  if (/^\d{13}$/.test(raw)) return new Date(Number(raw)); // unix milliseconds

  // Fall back to native parsing for full ISO 8601 datetimes (with a T and a
  // zone/offset) — those are unambiguous and safe to hand to the platform.
  const native = new Date(raw);
  if (!isNaN(native.getTime())) return native;

  return null;
}

function coerceTimestamp(raw: unknown): { value: Date; issue?: string } {
  if (raw instanceof Date && !isNaN(raw.getTime())) return { value: raw };

  if (typeof raw === "number") {
    const d = raw > 1e12 ? new Date(raw) : new Date(raw * 1000);
    return { value: d };
  }

  if (typeof raw === "string" && raw.trim().length > 0) {
    const trimmed = raw.trim();
    const parsed = tryParseDate(trimmed);
    if (parsed) {
      const isIso = /^\d{4}-\d{2}-\d{2}T/.test(trimmed);
      return isIso ? { value: parsed } : { value: parsed, issue: `timestamp reformatted from "${raw}"` };
    }
  }

  return {
    value: new Date(),
    issue: `timestamp was missing or unparseable (received ${JSON.stringify(raw)}); defaulted to ingestion time`,
  };
}

export function normalize(rawBody: unknown): NormalizationResult {
  const issues: string[] = [];
  const { clientHint, fields } = getPayloadShape(rawBody);

  // client_id has no nested-field aliases by design (see config.ts) — the brief's
  // own example payload puts it at the top level, so if there's no top-level
  // hint, it genuinely could not be determined from anywhere else.
  const client_id = clientHint ? String(clientHint) : null;
  if (!client_id) issues.push("client_id could not be determined from the payload");

  const metricField = findField(fields, "metric");
  const metric = metricField.value !== undefined ? String(metricField.value) : null;
  if (!metric) issues.push("metric could not be determined from the payload");

  const amountField = findField(fields, "amount");
  const { value: amount, issue: amountIssue } = coerceAmount(amountField.value);
  if (amountIssue) issues.push(amountIssue);

  const tsField = findField(fields, "timestamp");
  const { value: timestamp, issue: tsIssue } = coerceTimestamp(tsField.value);
  if (tsIssue) issues.push(tsIssue);

  // Anything not recognized as one of our canonical fields is preserved
  // verbatim rather than dropped — this is how "clients may add extra fields
  // without notice" stops being a breaking change.
  const recognized = new Set<string>([...Object.values(FIELD_ALIASES).flat(), "source", "client", "client_id", "clientId"]);
  const extra: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(fields)) {
    if (!recognized.has(k)) extra[k] = v;
  }

  return {
    canonical: { client_id, metric, amount, timestamp, extra },
    issues,
  };
}
