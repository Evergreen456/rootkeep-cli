#!/usr/bin/env node
import { Command, InvalidArgumentError, Option } from "commander";
import { rpc } from "@stellar/stellar-sdk";
import { DEFAULT_WARN_DAYS, exitCodeFor, runCheck } from "./check.js";
import {
  loadConfig,
  resolvePassphrase,
  type ContractConfig,
  type RootkeepConfig,
} from "./config.js";
import {
  extendEntries,
  planExtensions,
  readMaxEntryTtl,
  readSecret,
  redact,
  type ExtendResult,
} from "./extend.js";
import { formatCheckJson, formatCheckTable, formatExtendResults } from "./report.js";
import { createReader } from "./rpc.js";

interface CommonOpts {
  config?: string;
  contract?: string;
  rpcUrl?: string;
  network?: "testnet" | "mainnet";
}

/** Merge config file and flags into a config plus the contracts to operate on. */
function resolve(opts: CommonOpts): { cfg: RootkeepConfig; contracts: ContractConfig[] } {
  let cfg: RootkeepConfig;
  if (opts.config) {
    cfg = loadConfig(opts.config);
  } else {
    const rpcUrl = opts.rpcUrl ?? process.env["STELLAR_RPC_URL"];
    if (!rpcUrl) throw new Error("Provide --config or --rpc-url (or STELLAR_RPC_URL)");
    cfg = { network: opts.network ?? "testnet", rpcUrl, ledgerSeconds: 5, contracts: [] };
  }
  if (opts.rpcUrl) cfg = { ...cfg, rpcUrl: opts.rpcUrl };
  let contracts = cfg.contracts;
  if (opts.contract) {
    const existing = cfg.contracts.find((c) => c.id === opts.contract);
    contracts = [existing ?? { id: opts.contract, keys: [] }];
  }
  if (contracts.length === 0) throw new Error("No contracts to process: pass --contract or list contracts in the config");
  return { cfg, contracts };
}

function server(cfg: RootkeepConfig): rpc.Server {
  return new rpc.Server(cfg.rpcUrl, { allowHttp: new URL(cfg.rpcUrl).protocol === "http:" });
}

function addCommon(cmd: Command): Command {
  return cmd
    .option("--config <path>", "path to rootkeep.yaml")
    .option("--contract <id>", "contract id (C...); limits the run to this contract")
    .option("--rpc-url <url>", "Stellar RPC URL (overrides config, default env STELLAR_RPC_URL)")
    .addOption(new Option("--network <name>", "network when no config file is used").choices(["testnet", "mainnet"]));
}

/** Reject NaN, zero and negative numbers so a typo cannot disable the fee cap or warn threshold. */
function positiveNumber(value: string): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) throw new InvalidArgumentError("expected a positive number");
  return n;
}

const program = new Command();
program.name("rootkeep").description("Track and extend Soroban storage TTL").version("0.1.0");

addCommon(program.command("check").description("Report remaining TTL for contract entries"))
  .option("--warn-days <n>", "warn when fewer than n days remain", positiveNumber)
  .addOption(new Option("--format <fmt>", "output format").choices(["table", "json"]).default("table"))
  .action(async (opts: CommonOpts & { warnDays?: number; format: string }) => {
    const { cfg, contracts: configured } = resolve(opts);
    // An explicit --warn-days wins over per-contract `warnDays` from the config file.
    const override = opts.warnDays;
    const contracts = override === undefined ? configured : configured.map((c) => ({ ...c, warnDays: override }));
    const report = await runCheck(createReader(server(cfg)), contracts, {
      warnDays: opts.warnDays ?? DEFAULT_WARN_DAYS,
      ledgerSeconds: cfg.ledgerSeconds,
    });
    console.log(opts.format === "json" ? formatCheckJson(report) : formatCheckTable(report));
    process.exitCode = exitCodeFor(report);
  });

addCommon(program.command("extend").description("Extend TTL of entries that are running low"))
  .option("--to-days <n>", "extend entries to live this many days from now", positiveNumber)
  .option("--source-secret-env <name>", "env var holding the signing secret key", "ROOTKEEP_SECRET")
  .option("--max-fee <stroops>", "abort a batch whose simulated fee exceeds this", positiveNumber, 100_000)
  .option("--dry-run", "simulate only; do not submit", false)
  .action(
    async (opts: CommonOpts & { toDays?: number; sourceSecretEnv: string; maxFee: number; dryRun: boolean }) => {
      const { cfg, contracts } = resolve(opts);
      const srv = server(cfg);
      const reader = createReader(srv);
      const signer = readSecret(opts.sourceSecretEnv);
      const networkPassphrase = resolvePassphrase(cfg);
      const report = await runCheck(reader, contracts, { ledgerSeconds: cfg.ledgerSeconds });
      const notLive = report.summary.missing + report.summary.expired;
      if (notLive > 0) {
        console.error(
          `warning: ${notLive} entries are expired, archived or missing; they are skipped (restore archived persistent entries first)`,
        );
      }
      const plans = planExtensions(report.entries, contracts, {
        toDays: opts.toDays,
        ledgerSeconds: cfg.ledgerSeconds,
        maxEntryTtl: await readMaxEntryTtl(reader),
      });
      const results: ExtendResult[] = [];
      for (const plan of plans) {
        if (plan.clamped) {
          console.error(`warning: target capped at the network maximum of ${plan.extendToLedgers} ledgers`);
        }
        results.push(
          ...(await extendEntries(srv, plan.entries, signer, {
            extendToLedgers: plan.extendToLedgers,
            maxFee: opts.maxFee,
            dryRun: opts.dryRun,
            networkPassphrase,
          })),
        );
      }
      console.log(formatExtendResults(results, opts.dryRun));
      if (results.some((r) => r.status === "failed" || r.status === "skipped-over-budget")) process.exitCode = 2;
    },
  );

program.parseAsync().catch((err: unknown) => {
  console.error(`error: ${redact(err instanceof Error ? err.message : String(err))}`);
  process.exitCode = 2;
});
