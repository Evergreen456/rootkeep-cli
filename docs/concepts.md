# Concepts

## TTL and archival

Every Soroban ledger entry has a `liveUntilLedgerSeq`. Its TTL is that number minus the current ledger.

| Entry | When the TTL runs out |
|---|---|
| Contract instance, Wasm code, persistent data | Archived: it must be restored before use, for a fee |
| Temporary data | Deleted for good |

## Ledgers and days

TTL is counted in ledgers. Rootkeep converts with `ledgerSeconds` (default 5):

`ledgers = days * 86,400 / ledgerSeconds`

| Days | Ledgers at 5 s |
|---|---|
| 1 | 17,280 |
| 30 (default warn threshold) | 518,400 |
| 45 | 777,600 |
| 180 (default target) | 3,110,400 |

The day figures are estimates: if ledgers close faster or slower, change `ledgerSeconds`.

## Status

For each entry, `remaining = liveUntilLedger - currentLedger`.

| Condition | Status |
|---|---|
| `remaining <= 0` | `expired` |
| `remaining < warn ledgers` | `warn` |
| otherwise | `ok` |
| RPC does not return the entry | `missing` |

## A worked run on testnet

These figures come from one run of `examples/testnet-demo.mjs` on testnet (protocol 30, December 2026). Fees change with network settings, so treat them as an illustration.

A freshly deployed fixture contract, with a 30 day threshold:

| Entry | Remaining | Status |
|---|---|---|
| instance, code and three persistent keys | 6d 23h | `warn` |
| one temporary key | 59m 50s | `warn` |

Extending all six entries to 45 days (`extendTo = 777,600`):

- Simulated minimum resource fee: 36,368,236 stroops, about 3.64 XLM (1 XLM = 10,000,000 stroops).
- With `--max-fee 1`, the batch is reported as `skipped-over-budget` and nothing is sent.
- After submitting, the next `check` shows 777,597 ledgers remaining on each entry (three ledgers had closed) and exits `0`.

The default `--max-fee` is 100,000 stroops (0.01 XLM), a deliberately low cap. Run `--dry-run` first and set the cap a little above the printed fee.

## The network maximum

A TTL cannot exceed the network's `maxEntryTtl`. Rootkeep reads it from the state archival setting and caps the target at `maxEntryTtl - 1`, with a warning. On testnet at the time of the run it was 3,110,400 ledgers, so the default 180 day target is capped at 3,110,399.
