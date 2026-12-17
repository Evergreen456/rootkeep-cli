import {
  BASE_FEE,
  Keypair,
  Operation,
  SorobanDataBuilder,
  TransactionBuilder,
  rpc,
  xdr,
} from "@stellar/stellar-sdk";
import type { EntryReport } from "./check.js";
import type { ContractConfig } from "./config.js";
import { chunk, type LedgerReader } from "./rpc.js";
import { daysToLedgers } from "./ttl.js";

export const DEFAULT_TARGET_DAYS = 180;

/** Keep each transaction's footprint well inside network limits. */
export const MAX_KEYS_PER_TX = 30;

export interface ExtendOptions {
  /** Ledgers each selected entry should live for, counted from the current ledger. */
  extendToLedgers: number;
  /** Abort a transaction when its simulated min resource fee (stroops) exceeds this. */
  maxFee: number;
  dryRun: boolean;
  networkPassphrase: string;
}

export interface ExtendResult {
  keys: number;
  /** Simulated minimum resource fee in stroops, if simulation succeeded. */
  estimatedFee: number | null;
  status: "dry-run" | "submitted" | "skipped-over-budget" | "failed";
  txHash?: string;
  error?: string;
}

/**
 * Entries that need work: live entries with fewer remaining ledgers than the target.
 * Expired entries are left out: an archived persistent entry must be restored before it can be
 * extended, and an expired temporary entry is gone, so either would make the whole batch fail.
 */
export function selectEntriesToExtend(entries: EntryReport[], extendToLedgers: number): EntryReport[] {
  return entries.filter(
    (e) =>
      (e.status === "ok" || e.status === "warn") &&
      e.remainingLedgers !== null &&
      e.remainingLedgers < extendToLedgers,
  );
}

/**
 * Read the network's maximum entry TTL from its state archival config setting.
 * Returns undefined when the RPC does not provide it.
 */
export async function readMaxEntryTtl(reader: LedgerReader): Promise<number | undefined> {
  const key = xdr.LedgerKey.configSetting(
    new xdr.LedgerKeyConfigSetting({
      configSettingId: xdr.ConfigSettingId.configSettingStateArchival,
    }),
  );
  const [entry] = await reader.getLedgerEntries([key]);
  if (!entry || entry.val.type !== "configSetting") return undefined;
  const setting = entry.val.configSetting;
  if (setting.type !== "configSettingStateArchival") return undefined;
  return setting.stateArchivalSettings.maxEntryTtl;
}

export interface ExtensionPlan {
  extendToLedgers: number;
  /** True when the requested target was above the network maximum. */
  clamped: boolean;
  entries: EntryReport[];
}

/**
 * Group entries by target lifetime. `toDays` overrides each contract's `targetDays`.
 * A key shared by several contracts (the same Wasm code) is listed once, with the longest target.
 */
export function planExtensions(
  entries: EntryReport[],
  contracts: ContractConfig[],
  opts: { toDays?: number; ledgerSeconds: number; maxEntryTtl?: number },
): ExtensionPlan[] {
  const wanted = new Map<string, { entry: EntryReport; ledgers: number }>();
  for (const contract of contracts) {
    const days = opts.toDays ?? contract.targetDays ?? DEFAULT_TARGET_DAYS;
    const ledgers = daysToLedgers(days, opts.ledgerSeconds);
    for (const entry of entries.filter((e) => e.contract === contract.id)) {
      const previous = wanted.get(entry.keyXdr);
      if (!previous || previous.ledgers < ledgers) wanted.set(entry.keyXdr, { entry, ledgers });
    }
  }

  // The network accepts at most maxEntryTtl - 1 ledgers beyond the current one.
  const ceiling = opts.maxEntryTtl === undefined ? Infinity : opts.maxEntryTtl - 1;
  const plans = new Map<number, ExtensionPlan>();
  for (const { entry, ledgers } of wanted.values()) {
    const extendToLedgers = Math.min(ledgers, ceiling);
    if (selectEntriesToExtend([entry], extendToLedgers).length === 0) continue;
    const plan = plans.get(extendToLedgers) ?? { extendToLedgers, clamped: false, entries: [] };
    plan.clamped ||= ledgers > ceiling;
    plan.entries.push(entry);
    plans.set(extendToLedgers, plan);
  }
  return [...plans.values()];
}

export function readSecret(envName: string, env: NodeJS.ProcessEnv = process.env): Keypair {
  const value = env[envName];
  if (!value) throw new Error(`Environment variable ${envName} is not set`);
  try {
    return Keypair.fromSecret(value);
  } catch {
    // Never echo the value.
    throw new Error(`Environment variable ${envName} does not contain a valid Stellar secret key`);
  }
}

/** Remove anything that looks like a Stellar secret seed from a message. */
export function redact(text: string): string {
  return text.replace(/S[A-Z2-7]{55}/g, "S***REDACTED***");
}

export async function extendEntries(
  server: rpc.Server,
  entries: EntryReport[],
  keypair: Keypair,
  opts: ExtendOptions,
): Promise<ExtendResult[]> {
  const results: ExtendResult[] = [];
  for (const group of chunk(entries, MAX_KEYS_PER_TX)) {
    results.push(await extendBatch(server, group, keypair, opts));
  }
  return results;
}

async function extendBatch(
  server: rpc.Server,
  group: EntryReport[],
  keypair: Keypair,
  opts: ExtendOptions,
): Promise<ExtendResult> {
  try {
    const account = await server.getAccount(keypair.publicKey());
    const readOnly = group.map((e) => xdr.LedgerKey.fromXDR(e.keyXdr, "base64"));
    const sorobanData = new SorobanDataBuilder().setReadOnly(readOnly).build();
    const tx = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: opts.networkPassphrase })
      .setSorobanData(sorobanData)
      .addOperation(Operation.extendFootprintTtl({ extendTo: opts.extendToLedgers }))
      .setTimeout(60)
      .build();

    const sim = await server.simulateTransaction(tx);
    if (rpc.Api.isSimulationError(sim)) {
      return { keys: group.length, estimatedFee: null, status: "failed", error: redact(sim.error) };
    }
    const estimatedFee = Number(sim.minResourceFee);
    if (estimatedFee > opts.maxFee) {
      return {
        keys: group.length,
        estimatedFee,
        status: "skipped-over-budget",
        error: `estimated fee ${estimatedFee} stroops exceeds --max-fee ${opts.maxFee}`,
      };
    }
    if (opts.dryRun) return { keys: group.length, estimatedFee, status: "dry-run" };

    const prepared = rpc.assembleTransaction(tx, sim).build();
    prepared.sign(keypair);
    const sent = await server.sendTransaction(prepared);
    if (sent.status !== "PENDING" && sent.status !== "DUPLICATE") {
      return {
        keys: group.length,
        estimatedFee,
        status: "failed",
        txHash: sent.hash,
        error: `transaction not accepted by RPC (${sent.status})`,
      };
    }
    const final = await server.pollTransaction(sent.hash, { attempts: 30 });
    if (final.status !== rpc.Api.GetTransactionStatus.SUCCESS) {
      return { keys: group.length, estimatedFee, status: "failed", txHash: sent.hash, error: `transaction ${final.status}` };
    }
    return { keys: group.length, estimatedFee, status: "submitted", txHash: sent.hash };
  } catch (err) {
    return { keys: group.length, estimatedFee: null, status: "failed", error: redact(err instanceof Error ? err.message : String(err)) };
  }
}
