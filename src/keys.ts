import { Address, xdr, nativeToScVal } from "@stellar/stellar-sdk";
import type { KeySpec, ScValSpec } from "./config.js";

/** Convert a YAML value spec such as `{ symbol: "Config" }` into an ScVal. */
export function scValFromSpec(spec: ScValSpec): xdr.ScVal {
  if ("symbol" in spec) return xdr.ScVal.scvSymbol(spec.symbol);
  if ("string" in spec) return xdr.ScVal.scvString(spec.string);
  if ("bool" in spec) return xdr.ScVal.scvBool(spec.bool);
  if ("u32" in spec) return xdr.ScVal.scvU32(spec.u32);
  if ("i32" in spec) return xdr.ScVal.scvI32(spec.i32);
  if ("u64" in spec) return nativeToScVal(BigInt(spec.u64), { type: "u64" });
  if ("i64" in spec) return nativeToScVal(BigInt(spec.i64), { type: "i64" });
  if ("u128" in spec) return nativeToScVal(BigInt(spec.u128), { type: "u128" });
  if ("i128" in spec) return nativeToScVal(BigInt(spec.i128), { type: "i128" });
  if ("address" in spec) return new Address(spec.address).toScVal();
  if ("bytes" in spec) return xdr.ScVal.scvBytes(Buffer.from(spec.bytes, "hex"));
  if ("vec" in spec) return xdr.ScVal.scvVec(spec.vec.map(scValFromSpec));
  if ("void" in spec) return xdr.ScVal.scvVoid();
  const _exhaustive: never = spec;
  throw new Error(`unsupported ScVal spec: ${JSON.stringify(_exhaustive)}`);
}

export function contractInstanceKey(contractId: string): xdr.LedgerKey {
  return xdr.LedgerKey.contractData(
    new xdr.LedgerKeyContractData({
      contract: new Address(contractId).toScAddress(),
      key: xdr.ScVal.scvLedgerKeyContractInstance(),
      durability: xdr.ContractDataDurability.persistent,
    }),
  );
}

export function contractCodeKey(wasmHash: Buffer | Uint8Array): xdr.LedgerKey {
  return xdr.LedgerKey.contractCode(new xdr.LedgerKeyContractCode({ hash: wasmHash }));
}

export function dataKey(contractId: string, spec: KeySpec): xdr.LedgerKey {
  const durability =
    spec.durability === "temporary"
      ? xdr.ContractDataDurability.temporary
      : xdr.ContractDataDurability.persistent;
  return xdr.LedgerKey.contractData(
    new xdr.LedgerKeyContractData({
      contract: new Address(contractId).toScAddress(),
      key: scValFromSpec(spec.key),
      durability,
    }),
  );
}

/** Stable identifier for a ledger key (base64 XDR). */
export function keyId(key: xdr.LedgerKey): string {
  return key.toXDR("base64");
}
