import { describe, expect, it } from "vitest";
import { scValToNative, xdr } from "@stellar/stellar-sdk";
import { interpolateEnv, parseConfig, resolvePassphrase } from "../src/config.js";
import { dataKey, scValFromSpec } from "../src/keys.js";
import { CONTRACT_ID, OTHER_ACCOUNT } from "./helpers.js";

const yaml = `
network: testnet
rpcUrl: \${RPC}
contracts:
  - id: ${CONTRACT_ID}
    warnDays: 14
    keys:
      - persistent: { symbol: "Config" }
      - temporary: { vec: [{ symbol: "Balance" }, { address: "${OTHER_ACCOUNT}" }] }
`;

describe("config", () => {
  it("parses YAML and interpolates env", () => {
    const cfg = parseConfig(yaml, { RPC: "http://localhost:8000/rpc" });
    expect(cfg.rpcUrl).toBe("http://localhost:8000/rpc");
    expect(cfg.contracts[0]?.keys).toHaveLength(2);
    expect(cfg.contracts[0]?.keys[1]?.durability).toBe("temporary");
    expect(resolvePassphrase(cfg)).toContain("Test SDF");
  });
  it("fails on unset env variables", () => {
    expect(() => interpolateEnv("a: ${NOPE}", {})).toThrow(/NOPE/);
  });
  it("rejects bad contract ids with a path", () => {
    expect(() => parseConfig("rpcUrl: http://x.test\ncontracts: [{ id: abc }]", {})).toThrow(/contracts\.0\.id/);
  });
  it("rejects unknown fields", () => {
    expect(() => parseConfig("rpcUrl: http://x.test\nsecret: S123", {})).toThrow(/Invalid config/);
  });
  it("requires a passphrase for custom networks", () => {
    const cfg = parseConfig("network: custom\nrpcUrl: http://x.test", {});
    expect(() => resolvePassphrase(cfg)).toThrow(/networkPassphrase/);
  });
});

describe("key building", () => {
  it("builds ScVals from specs", () => {
    const sym = scValFromSpec({ symbol: "Config" });
    expect(sym.type).toBe("scvSymbol");
    if (sym.type === "scvSymbol") expect(sym.value).toBe("Config");

    const u32 = scValFromSpec({ u32: 7 });
    expect(u32.type).toBe("scvU32");
    if (u32.type === "scvU32") expect(u32.u32).toBe(7);

    expect(String(scValToNative(scValFromSpec({ u64: "18446744073709551615" })))).toBe("18446744073709551615");
    expect(String(scValToNative(scValFromSpec({ u128: "340282366920938463463374607431768211455" })))).toBe(
      "340282366920938463463374607431768211455",
    );
    expect(String(scValToNative(scValFromSpec({ i128: "-1" })))).toBe("-1");
    expect(scValFromSpec({ void: true }).type).toBe("scvVoid");

    const v = scValFromSpec({ vec: [{ symbol: "Balance" }, { address: OTHER_ACCOUNT }] });
    expect(v.type).toBe("scvVec");
    if (v.type === "scvVec") {
      expect(v.vec).toHaveLength(2);
      expect(v.vec?.[1]?.type).toBe("scvAddress");
    }
  });

  it("builds contract data keys with the right durability", () => {
    const k = dataKey(CONTRACT_ID, { durability: "temporary", key: { symbol: "X" } });
    expect(k.type).toBe("contractData");
    if (k.type === "contractData") {
      expect(k.contractData.durability).toEqual(xdr.ContractDataDurability.temporary);
    }
  });
});
