# JSON output

`rootkeep check --format json` prints:

| Field | Type | Meaning |
|---|---|---|
| `schemaVersion` | `1` | Changes only with a breaking change to this shape |
| `currentLedger` | number | Ledger the report was computed against |
| `warnDays` | number | Default threshold of the run (a contract's `warnDays` or `--warn-days` may differ) |
| `entries[]` | array | One per tracked entry |
| `summary` | `{ ok, warn, expired, missing }` | Counts |

Each entry:

| Field | Type | Meaning |
|---|---|---|
| `contract` | string | `C...` id |
| `kind` | `instance`, `code`, `persistent`, `temporary` | |
| `label` | string | Human-readable key |
| `keyXdr` | string | Base64 `LedgerKey` |
| `liveUntilLedger` | number or `null` | |
| `remainingLedgers` | number or `null` | |
| `remainingSeconds` | number or `null` | `remainingLedgers * ledgerSeconds` |
| `status` | `ok`, `warn`, `expired`, `missing` | `missing`: not returned by RPC |
