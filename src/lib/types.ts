/**
 * The output of normalize(): every field the pipeline could recognize.
 * Fields are nullable here because normalize() never rejects anything —
 * it just does its best and reports what it couldn't determine. Rejection
 * is validate.ts's job, kept deliberately separate from normalization.
 */
export interface CanonicalDraft {
  client_id: string | null;
  metric: string | null;
  amount: number | null;
  timestamp: Date; // always a valid Date — defaults to ingestion time if unparseable
  extra: Record<string, unknown>;
}

/**
 * The same shape, but with the required fields narrowed to non-null.
 * Only validateCanonical() is allowed to produce this type, so a
 * CanonicalEvent in hand is a proof the required fields are present.
 */
export interface CanonicalEvent {
  client_id: string;
  metric: string;
  amount: number;
  timestamp: Date;
  extra: Record<string, unknown>;
}

export interface NormalizationResult {
  canonical: CanonicalDraft;
  issues: string[];
}

export type ValidationResult =
  | { valid: true; data: CanonicalEvent }
  | { valid: false; reasons: string[] };

export type DedupStrategy = "explicit-id" | "content-hash";

export interface FingerprintResult {
  fingerprint: string;
  strategy: DedupStrategy;
}

export type IngestOutcome = "received" | "processed" | "duplicate" | "rejected" | "failed";
