import { Address, Keypair, StrKey, xdr } from "@stellar/stellar-sdk";
import { contractInstanceKey, keyId } from "../src/keys.js";
import type { LedgerEntryInfo, LedgerReader } from "../src/rpc.js";

export const CONTRACT_ID = StrKey.encodeContract(Buffer.alloc(32, 7));
export const WASM_HASH = Buffer.alloc(32, 9);
export const OTHER_ACCOUNT = Keypair.fromRawEd25519Seed(Buffer.alloc(32, 1)).publicKey();

export function instanceEntry(liveUntil: number): LedgerEntryInfo {
  const val = xdr.ScVal.scvContractInstance(
    new xdr.ScContractInstance({
      executable: xdr.ContractExecutable.contractExecutableWasm(WASM_HASH),
      storage: null,
    }),
  );
  return {
    key: contractInstanceKey(CONTRACT_ID),
    val: xdr.LedgerEntryData.contractData(
      new xdr.ContractDataEntry({
        ext: xdr.ExtensionPoint.v0(),
        contract: new Address(CONTRACT_ID).toScAddress(),
        key: xdr.ScVal.scvLedgerKeyContractInstance(),
        durability: xdr.ContractDataDurability.persistent,
        val,
      }),
    ),
    liveUntilLedgerSeq: liveUntil,
  };
}

export function withTtl(key: xdr.LedgerKey, liveUntil: number): LedgerEntryInfo {
  // The check logic only reads the TTL and instance executable, so a void value is enough here.
  return {
    key,
    val: xdr.LedgerEntryData.contractData(
      new xdr.ContractDataEntry({
        ext: xdr.ExtensionPoint.v0(),
        contract: new Address(CONTRACT_ID).toScAddress(),
        key: xdr.ScVal.scvVoid(),
        durability: xdr.ContractDataDurability.persistent,
        val: xdr.ScVal.scvVoid(),
      }),
    ),
    liveUntilLedgerSeq: liveUntil,
  };
}

export function fakeReader(currentLedger: number, entries: LedgerEntryInfo[]): LedgerReader & { calls: number } {
  const map = new Map(entries.map((e) => [keyId(e.key), e]));
  const reader = {
    calls: 0,
    getLatestLedger: async () => currentLedger,
    getLedgerEntries: async (keys: xdr.LedgerKey[]) => {
      reader.calls += 1;
      return keys.flatMap((k) => {
        const e = map.get(keyId(k));
        return e ? [e] : [];
      });
    },
  };
  return reader;
}
