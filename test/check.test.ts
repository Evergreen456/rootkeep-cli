import { describe, expect, it } from "vitest";
import { exitCodeFor, runCheck } from "../src/check.js";
import { contractCodeKey, dataKey } from "../src/keys.js";
import { formatCheckJson, formatCheckTable } from "../src/report.js";
import { CONTRACT_ID, WASM_HASH, fakeReader, instanceEntry, withTtl } from "./helpers.js";

const contract = {
  id: CONTRACT_ID,
  keys: [
    { durability: "persistent" as const, key: { symbol: "Config" } },
    { durability: "temporary" as const, key: { symbol: "Gone" } },
  ],
};

describe("check", () => {
  const warnLedgers = 30 * 17_280;

  it("reports ok, warn and missing statuses", async () => {
    const now = 1_000_000;
    const reader = fakeReader(now, [
      instanceEntry(now + warnLedgers + 10),
      withTtl(contractCodeKey(WASM_HASH), now + 100),
      withTtl(dataKey(CONTRACT_ID, contract.keys[0]!), now + warnLedgers * 2),
    ]);
    const report = await runCheck(reader, [contract]);
    const byKind = Object.fromEntries(report.entries.map((e) => [e.kind, e]));
    expect(byKind["instance"]?.status).toBe("ok");
    expect(byKind["code"]?.status).toBe("warn");
    expect(byKind["code"]?.remainingSeconds).toBe(500);
    expect(byKind["persistent"]?.status).toBe("ok");
    expect(byKind["temporary"]?.status).toBe("missing");
    expect(report.summary).toEqual({ ok: 2, warn: 1, expired: 0, missing: 1 });
    expect(exitCodeFor(report)).toBe(2);
  });

  it("exits 0 when everything is healthy and 1 on warn only", async () => {
    const now = 500;
    const healthy = fakeReader(now, [
      instanceEntry(now + warnLedgers * 3),
      withTtl(contractCodeKey(WASM_HASH), now + warnLedgers * 3),
    ]);
    const ok = await runCheck(healthy, [{ id: CONTRACT_ID, keys: [] }]);
    expect(exitCodeFor(ok)).toBe(0);

    const low = fakeReader(now, [
      instanceEntry(now + 10),
      withTtl(contractCodeKey(WASM_HASH), now + warnLedgers * 3),
    ]);
    expect(exitCodeFor(await runCheck(low, [{ id: CONTRACT_ID, keys: [] }]))).toBe(1);
  });

  it("reports a missing instance without crashing", async () => {
    const report = await runCheck(fakeReader(10, []), [{ id: CONTRACT_ID, keys: [] }]);
    expect(report.entries).toHaveLength(1);
    expect(report.entries[0]?.status).toBe("missing");
  });

  it("honours per-contract warnDays and renders table and json", async () => {
    const now = 100;
    const reader = fakeReader(now, [
      instanceEntry(now + 10 * 17_280),
      withTtl(contractCodeKey(WASM_HASH), now + 10 * 17_280),
    ]);
    const report = await runCheck(reader, [{ id: CONTRACT_ID, keys: [], warnDays: 5 }]);
    expect(report.summary.ok).toBe(2);
    expect(formatCheckTable(report)).toContain("10d 0h");
    expect(JSON.parse(formatCheckJson(report)).schemaVersion).toBe(1);
  });
});
