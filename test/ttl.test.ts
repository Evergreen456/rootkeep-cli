import { describe, expect, it } from "vitest";
import { classify, daysToLedgers, formatDuration, ledgersToSeconds, remainingLedgers } from "../src/ttl.js";

describe("ttl math", () => {
  it("converts days to ledgers at 5s", () => {
    expect(daysToLedgers(1)).toBe(17_280);
    expect(daysToLedgers(30)).toBe(518_400);
  });
  it("honours a custom ledger time", () => {
    expect(daysToLedgers(1, 1)).toBe(86_400);
    expect(ledgersToSeconds(10, 0.5)).toBe(5);
  });
  it("computes remaining ledgers", () => {
    expect(remainingLedgers(1_000, 400)).toBe(600);
    expect(remainingLedgers(100, 400)).toBe(-300);
  });
  it("classifies at the boundaries", () => {
    expect(classify(0, 100)).toBe("expired");
    expect(classify(-5, 100)).toBe("expired");
    expect(classify(99, 100)).toBe("warn");
    expect(classify(100, 100)).toBe("ok");
  });
  it("formats durations", () => {
    expect(formatDuration(45)).toBe("45s");
    expect(formatDuration(125)).toBe("2m 5s");
    expect(formatDuration(3 * 3600 + 20 * 60)).toBe("3h 20m");
    expect(formatDuration(29 * 86_400 + 4 * 3600)).toBe("29d 4h");
    expect(formatDuration(-60)).toBe("-1m 0s");
  });
});
