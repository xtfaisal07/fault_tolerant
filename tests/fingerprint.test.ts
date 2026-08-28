import { describe, it, expect } from "vitest";
import { computeFingerprint } from "../src/lib/fingerprint";

const base = { client_id: "client_A", metric: "value", amount: 1200, timestamp: new Date("2024-01-01T00:00:00Z") };

describe("computeFingerprint", () => {
  it("is deterministic for identical content", () => {
    const a = computeFingerprint(base, {});
    const b = computeFingerprint(base, {});
    expect(a.fingerprint).toBe(b.fingerprint);
    expect(a.strategy).toBe("content-hash");
  });

  it("prefers an explicit id when the client provides one", () => {
    const withId = computeFingerprint(base, { event_id: "evt-123" });
    expect(withId.strategy).toBe("explicit-id");
  });

  it("gives two different clients different fingerprints for identical content", () => {
    const a = computeFingerprint({ ...base, client_id: "client_A" }, {});
    const b = computeFingerprint({ ...base, client_id: "client_B" }, {});
    expect(a.fingerprint).not.toBe(b.fingerprint);
  });

  it("namespaces explicit ids by client, so two clients can't collide", () => {
    const a = computeFingerprint({ ...base, client_id: "client_A" }, { id: "same-id" });
    const b = computeFingerprint({ ...base, client_id: "client_B" }, { id: "same-id" });
    expect(a.fingerprint).not.toBe(b.fingerprint);
  });

  it("treats sub-second timestamp differences as the same event", () => {
    const a = computeFingerprint(base, {});
    const b = computeFingerprint({ ...base, timestamp: new Date("2024-01-01T00:00:00.900Z") }, {});
    expect(a.fingerprint).toBe(b.fingerprint);
  });
});
