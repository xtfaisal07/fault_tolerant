import { describe, it, expect } from "vitest";
import { normalize } from "../src/lib/normalize";

describe("normalize", () => {
  it("parses the brief's own example payload", () => {
    const { canonical } = normalize({
      source: "client_A",
      payload: { metric: "value", amount: "1200", timestamp: "2024/01/01" },
    });
    expect(canonical.client_id).toBe("client_A");
    expect(canonical.metric).toBe("value");
    expect(canonical.amount).toBe(1200);
    expect(canonical.timestamp.getUTCFullYear()).toBe(2024);
    expect(canonical.timestamp.getUTCMonth()).toBe(0);
    expect(canonical.timestamp.getUTCDate()).toBe(1);
  });

  it("maps a completely different set of field names for another client", () => {
    const { canonical } = normalize({
      source: "client_B",
      payload: { metric_name: "usage", amt: 42, date: "2024-02-15T00:00:00Z" },
    });
    expect(canonical.client_id).toBe("client_B");
    expect(canonical.metric).toBe("usage");
    expect(canonical.amount).toBe(42);
  });

  it("flags, but does not throw on, a missing amount", () => {
    const { canonical, issues } = normalize({
      source: "client_C",
      payload: { metric: "usage", timestamp: "2024-03-01T00:00:00Z" },
    });
    expect(canonical.amount).toBeNull();
    expect(issues.some((i) => i.includes("amount"))).toBe(true);
  });

  it("preserves unrecognized fields instead of dropping them", () => {
    const { canonical } = normalize({
      source: "client_D",
      payload: { metric: "value", amount: 10, timestamp: "2024-01-01T00:00:00Z", region: "eu-west", weird_flag: true },
    });
    expect(canonical.extra).toEqual({ region: "eu-west", weird_flag: true });
  });

  it("is not fooled by server timezone for slash-formatted dates", () => {
    // Same input string, parsed the same way regardless of where the process runs.
    const { canonical: a } = normalize({ source: "x", payload: { metric: "m", amount: 1, timestamp: "2024/06/15" } });
    expect(a.timestamp.toISOString()).toBe("2024-06-15T00:00:00.000Z");
  });
});
