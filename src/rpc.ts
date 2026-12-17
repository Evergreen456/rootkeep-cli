import { rpc, xdr } from "@stellar/stellar-sdk";
import { keyId } from "./keys.js";

export interface LedgerEntryInfo {
  key: xdr.LedgerKey;
  val: xdr.LedgerEntryData;
  liveUntilLedgerSeq?: number;
}

/** The slice of Stellar RPC that Rootkeep needs. Tests supply a fake. */
export interface LedgerReader {
  getLatestLedger(): Promise<number>;
  /** Returns only entries that exist and are live. Archived or missing keys are absent. */
  getLedgerEntries(keys: xdr.LedgerKey[]): Promise<LedgerEntryInfo[]>;
}

/** Stellar RPC accepts at most 200 keys per getLedgerEntries call. */
export const MAX_KEYS_PER_REQUEST = 200;

export function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

export function createReader(server: rpc.Server): LedgerReader {
  return {
    async getLatestLedger() {
      return (await server.getLatestLedger()).sequence;
    },
    async getLedgerEntries(keys) {
      const out: LedgerEntryInfo[] = [];
      for (const batch of chunk(keys, MAX_KEYS_PER_REQUEST)) {
        const res = await server.getLedgerEntries(...batch);
        for (const e of res.entries) {
          out.push({ key: e.key, val: e.val, liveUntilLedgerSeq: e.liveUntilLedgerSeq });
        }
      }
      return out;
    },
  };
}

export function indexByKey(entries: LedgerEntryInfo[]): Map<string, LedgerEntryInfo> {
  return new Map(entries.map((e) => [keyId(e.key), e]));
}
