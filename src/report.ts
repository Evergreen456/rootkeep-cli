import type { CheckReport } from "./check.js";
import type { ExtendResult } from "./extend.js";
import { formatDuration } from "./ttl.js";

export function formatCheckJson(report: CheckReport): string {
  return JSON.stringify(report, null, 2);
}

export function formatCheckTable(report: CheckReport): string {
  const header = ["CONTRACT", "KIND", "ENTRY", "LIVE UNTIL", "REMAINING", "STATUS"];
  const rows = report.entries.map((e) => [
    `${e.contract.slice(0, 6)}...${e.contract.slice(-4)}`,
    e.kind,
    e.label,
    e.liveUntilLedger === null ? "-" : String(e.liveUntilLedger),
    e.remainingSeconds === null ? "-" : formatDuration(e.remainingSeconds),
    e.status.toUpperCase(),
  ]);
  const widths = header.map((h, i) => Math.max(h.length, ...rows.map((r) => (r[i] ?? "").length)));
  const line = (cells: string[]) => cells.map((c, i) => c.padEnd(widths[i] ?? 0)).join("  ").trimEnd();
  const { ok, warn, expired, missing } = report.summary;
  return [
    `Current ledger: ${report.currentLedger}`,
    line(header),
    ...rows.map(line),
    `${ok} ok, ${warn} warn, ${expired} expired, ${missing} missing/archived`,
  ].join("\n");
}

export function formatExtendResults(results: ExtendResult[], dryRun: boolean): string {
  if (results.length === 0) return "Nothing to extend: all entries already live long enough.";
  return results
    .map((r, i) => {
      const fee = r.estimatedFee === null ? "n/a" : `${r.estimatedFee} stroops`;
      const tail = r.txHash ? ` tx ${r.txHash}` : r.error ? ` (${r.error})` : "";
      return `batch ${i + 1}: ${r.keys} entries, est. fee ${fee}, ${r.status}${tail}`;
    })
    .concat(dryRun ? ["Dry run: no transaction was submitted."] : [])
    .join("\n");
}
