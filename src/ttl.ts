/** Default average ledger close time in seconds (Protocol 28 and later target 5s). */
export const DEFAULT_LEDGER_SECONDS = 5;

export type Status = "ok" | "warn" | "expired";

export function daysToLedgers(days: number, ledgerSeconds = DEFAULT_LEDGER_SECONDS): number {
  return Math.ceil((days * 86_400) / ledgerSeconds);
}

export function ledgersToSeconds(ledgers: number, ledgerSeconds = DEFAULT_LEDGER_SECONDS): number {
  return ledgers * ledgerSeconds;
}

/** Ledgers left before the entry expires. Negative or zero means already expired. */
export function remainingLedgers(liveUntilLedgerSeq: number, currentLedger: number): number {
  return liveUntilLedgerSeq - currentLedger;
}

export function classify(remaining: number, warnLedgers: number): Status {
  if (remaining <= 0) return "expired";
  if (remaining < warnLedgers) return "warn";
  return "ok";
}

/** Human-readable duration such as "29d 4h", "3h 20m" or "45s". */
export function formatDuration(totalSeconds: number): string {
  const negative = totalSeconds < 0;
  let s = Math.floor(Math.abs(totalSeconds));
  const d = Math.floor(s / 86_400);
  s -= d * 86_400;
  const h = Math.floor(s / 3_600);
  s -= h * 3_600;
  const m = Math.floor(s / 60);
  s -= m * 60;
  let out: string;
  if (d > 0) out = `${d}d ${h}h`;
  else if (h > 0) out = `${h}h ${m}m`;
  else if (m > 0) out = `${m}m ${s}s`;
  else out = `${s}s`;
  return negative ? `-${out}` : out;
}
