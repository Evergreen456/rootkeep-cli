import { Account, Keypair, SorobanDataBuilder, rpc, xdr } from "@stellar/stellar-sdk";
import { describe, expect, it, vi } from "vitest";
import type { EntryReport } from "../src/check.js";
import {
  extendEntries,
  planExtensions,
  readMaxEntryTtl,
  readSecret,
  redact,
  selectEntriesToExtend,
} from "../src/extend.js";
import { contractInstanceKey } from "../src/keys.js";
import { CONTRACT_ID, fakeReader } from "./helpers.js";

const entry = (over: Partial<EntryReport>): EntryReport => ({
  contract: "C",
  kind: "instance",
  label: "x",
  keyXdr: "AAAA",
  liveUntilLedger: 100,
  remainingLedgers: 50,
  remainingSeconds: 250,
  status: "warn",
  ...over,
});

describe("extend selection", () => {
  it("selects only live entries below the target", () => {
    const picked = selectEntriesToExtend(
      [
        entry({ label: "low", remainingLedgers: 10 }),
        entry({ label: "high", remainingLedgers: 5_000 }),
        entry({ label: "gone", status: "missing", remainingLedgers: null }),
        entry({ label: "archived", status: "expired", remainingLedgers: -5 }),
      ],
      1_000,
    );
    expect(picked.map((e) => e.label)).toEqual(["low"]);
  });
});

describe("secret handling", () => {
  it("reads a valid secret from the named env var", () => {
    const kp = Keypair.random();
    expect(readSecret("K", { K: kp.secret() }).publicKey()).toBe(kp.publicKey());
  });
  it("never echoes an invalid secret", () => {
    expect(() => readSecret("K", { K: "not-a-secret-value" })).toThrow(/valid Stellar secret/);
    try {
      readSecret("K", { K: "not-a-secret-value" });
    } catch (e) {
      expect(String(e)).not.toContain("not-a-secret-value");
    }
  });
  it("errors when unset", () => {
    expect(() => readSecret("MISSING", {})).toThrow(/MISSING/);
  });
  it("redacts seeds in messages", () => {
    const secret = Keypair.random().secret();
    expect(redact(`oops ${secret} here`)).toBe("oops S***REDACTED*** here");
  });
});

describe("extendEntries (fake server)", () => {
  const kp = Keypair.random();
  const e = (): EntryReport => entry({ keyXdr: contractInstanceKey(CONTRACT_ID).toXDR("base64") });
  const fake = (minResourceFee: string, sendStatus = "PENDING") => {
    const sendTransaction = vi.fn(async () => ({ status: sendStatus, hash: "ab" }));
    const server = {
      getAccount: async () => new Account(kp.publicKey(), "1"),
      simulateTransaction: async () => ({ minResourceFee, transactionData: new SorobanDataBuilder().build(), latestLedger: 1 }),
      sendTransaction,
    };
    return { server: server as unknown as rpc.Server, sendTransaction };
  };
  const base = { extendToLedgers: 1000, maxFee: 500, networkPassphrase: "Test SDF Network ; September 2015" };

  it("dry run simulates and does not submit", async () => {
    const { server, sendTransaction } = fake("100");
    const res = await extendEntries(server, [e()], kp, { ...base, dryRun: true });
    expect(res[0]).toMatchObject({ status: "dry-run", estimatedFee: 100, keys: 1 });
    expect(sendTransaction).not.toHaveBeenCalled();
  });

  it("refuses batches over the fee cap", async () => {
    const { server, sendTransaction } = fake("9999");
    const res = await extendEntries(server, [e()], kp, { ...base, dryRun: false });
    expect(res[0]?.status).toBe("skipped-over-budget");
    expect(sendTransaction).not.toHaveBeenCalled();
  });

  it("reports a send that the RPC does not accept as failed", async () => {
    const { server, sendTransaction } = fake("100", "TRY_AGAIN_LATER");
    const res = await extendEntries(server, [e()], kp, { ...base, dryRun: false });
    expect(sendTransaction).toHaveBeenCalledOnce();
    expect(res[0]).toMatchObject({ status: "failed", txHash: "ab" });
    expect(res[0]?.error).toMatch(/TRY_AGAIN_LATER/);
  });
});

describe("extension planning", () => {
  const contracts = [
    { id: "A", keys: [], targetDays: 1 },
    { id: "B", keys: [], targetDays: 2 },
  ];
  const entries = [
    entry({ contract: "A", keyXdr: "a", remainingLedgers: 10 }),
    entry({ contract: "A", keyXdr: "shared", remainingLedgers: 10 }),
    entry({ contract: "B", keyXdr: "shared", remainingLedgers: 10 }),
  ];

  it("uses per-contract targets and lists shared keys once", () => {
    const plans = planExtensions(entries, contracts, { ledgerSeconds: 5 });
    expect(plans.map((p) => [p.extendToLedgers, p.entries.map((e) => e.keyXdr)])).toEqual([
      [17_280, ["a"]],
      [34_560, ["shared"]],
    ]);
  });

  it("caps targets at the network maximum", () => {
    const plans = planExtensions(entries, contracts, { toDays: 365, ledgerSeconds: 5, maxEntryTtl: 1_000 });
    expect(plans).toHaveLength(1);
    expect(plans[0]).toMatchObject({ extendToLedgers: 999, clamped: true });
  });

  it("plans nothing when entries already live long enough", () => {
    expect(planExtensions(entries, contracts, { ledgerSeconds: 5, maxEntryTtl: 11 })).toEqual([]);
  });

  it("returns undefined when the RPC has no archival settings", async () => {
    expect(await readMaxEntryTtl(fakeReader(1, []))).toBeUndefined();
  });

  it("builds the state archival config key", async () => {
    const seen: xdr.LedgerKey[] = [];
    await readMaxEntryTtl({
      getLatestLedger: async () => 1,
      getLedgerEntries: async (keys) => {
        seen.push(...keys);
        return [];
      },
    });
    expect(seen[0]?.type).toBe("configSetting");
  });
});
