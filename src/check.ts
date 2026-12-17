import { xdr } from "@stellar/stellar-sdk";
import type { ContractConfig } from "./config.js";
import { contractCodeKey, contractInstanceKey, dataKey, keyId, scValFromSpec } from "./keys.js";
import { indexByKey, type LedgerReader } from "./rpc.js";
import {
  DEFAULT_LEDGER_SECONDS,
  classify,
  daysToLedgers,
  ledgersToSeconds,
  remainingLedgers,
  type Status,
} from "./ttl.js";

export const DEFAULT_WARN_DAYS = 30;

export type EntryKind = "instance" | "code" | "persistent" | "temporary";

export interface EntryReport {
  contract: string;
  kind: EntryKind;
  label: string;
  /** Base64 XDR of the LedgerKey, usable to extend this entry. */
  keyXdr: string;
  liveUntilLedger: number | null;
  remainingLedgers: number | null;
  remainingSeconds: number | null;
  /** "missing" means not live: archived (persistent) or deleted/expired (temporary), or never existed. */
  status: Status | "missing";
}

export interface CheckReport {
  schemaVersion: 1;
  currentLedger: number;
  warnDays: number;
  entries: EntryReport[];
  /** Highest severity: 0 ok, 1 warn, 2 expired or missing. */
  summary: { ok: number; warn: number; expired: number; missing: number };
}

export interface CheckOptions {
  warnDays?: number;
  ledgerSeconds?: number;
}

function describeScVal(v: xdr.ScVal): string {
  switch (v.type) {
    case "scvSymbol":
      return v.value;
    case "scvString":
      return JSON.stringify(v.value);
    case "scvVec":
      return `[${(v.vec ?? []).map(describeScVal).join(", ")}]`;
    case "scvU32":
      return String(v.u32);
    case "scvI32":
      return String(v.i32);
    case "scvBool":
      return String(v.b);
    default:
      return v.type.replace(/^scv/, "").toLowerCase();
  }
}

export async function checkContract(
  reader: LedgerReader,
  contract: ContractConfig,
  currentLedger: number,
  opts: CheckOptions = {},
): Promise<EntryReport[]> {
  const ledgerSeconds = opts.ledgerSeconds ?? DEFAULT_LEDGER_SECONDS;
  const warnDays = contract.warnDays ?? opts.warnDays ?? DEFAULT_WARN_DAYS;
  const warnLedgers = daysToLedgers(warnDays, ledgerSeconds);

  const instanceKey = contractInstanceKey(contract.id);
  const [instance] = await reader.getLedgerEntries([instanceKey]);

  const planned: { kind: EntryKind; label: string; key: xdr.LedgerKey }[] = [
    { kind: "instance", label: "contract instance", key: instanceKey },
  ];

  let codeHash: Buffer | undefined;
  if (instance?.val.type === "contractData") {
    const scVal = instance.val.contractData.val;
    if (scVal.type === "scvContractInstance") {
      const executable = scVal.instance.executable;
      if (executable.type === "contractExecutableWasm") {
        codeHash = Buffer.from(executable.wasmHash.value);
      }
    }
  }
  if (codeHash) {
    planned.push({ kind: "code", label: `wasm ${codeHash.toString("hex").slice(0, 12)}`, key: contractCodeKey(codeHash) });
  }
  for (const spec of contract.keys) {
    planned.push({
      kind: spec.durability,
      label: `${spec.durability}: ${describeScVal(scValFromSpec(spec.key))}`,
      key: dataKey(contract.id, spec),
    });
  }

  const rest = planned.filter((p) => p.kind !== "instance");
  const fetched = await reader.getLedgerEntries(rest.map((p) => p.key));
  const byKey = indexByKey([...(instance ? [instance] : []), ...fetched]);

  return planned.map((p) => {
    const id = keyId(p.key);
    const entry = byKey.get(id);
    const live = entry?.liveUntilLedgerSeq;
    if (!entry || live === undefined) {
      return {
        contract: contract.id,
        kind: p.kind,
        label: p.label,
        keyXdr: id,
        liveUntilLedger: null,
        remainingLedgers: null,
        remainingSeconds: null,
        status: "missing" as const,
      };
    }
    const remaining = remainingLedgers(live, currentLedger);
    return {
      contract: contract.id,
      kind: p.kind,
      label: p.label,
      keyXdr: id,
      liveUntilLedger: live,
      remainingLedgers: remaining,
      remainingSeconds: ledgersToSeconds(remaining, ledgerSeconds),
      status: classify(remaining, warnLedgers),
    };
  });
}

export async function runCheck(
  reader: LedgerReader,
  contracts: ContractConfig[],
  opts: CheckOptions = {},
): Promise<CheckReport> {
  const currentLedger = await reader.getLatestLedger();
  const entries: EntryReport[] = [];
  for (const c of contracts) entries.push(...(await checkContract(reader, c, currentLedger, opts)));
  const summary = { ok: 0, warn: 0, expired: 0, missing: 0 };
  for (const e of entries) summary[e.status] += 1;
  return {
    schemaVersion: 1,
    currentLedger,
    warnDays: opts.warnDays ?? DEFAULT_WARN_DAYS,
    entries,
    summary,
  };
}

/** Exit code: 0 all ok, 1 at least one warn, 2 at least one expired or missing. */
export function exitCodeFor(report: CheckReport): 0 | 1 | 2 {
  if (report.summary.expired > 0 || report.summary.missing > 0) return 2;
  if (report.summary.warn > 0) return 1;
  return 0;
}
