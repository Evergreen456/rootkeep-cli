# Configuration

| Field | Meaning | Default |
|---|---|---|
| `network` | `testnet`, `mainnet` or `custom` | `testnet` |
| `rpcUrl` | Stellar RPC URL | required |
| `networkPassphrase` | Required for `custom` | derived from `network` |
| `ledgerSeconds` | Average ledger close time used to convert days to ledgers | `5` |
| `contracts[].id` | `C...` contract id | required |
| `contracts[].keys[]` | `persistent:` or `temporary:` key | none |
| `contracts[].warnDays` | Warn threshold | `30` |
| `contracts[].targetDays` | Extension target | `180` |

## Key values

`symbol`, `string`, `bool`, `u32`, `i32`, `u64`, `i64`, `u128`, `i128`, `address` (`G...` or `C...`), `bytes` (hex), `vec` (nested list), `void`.

Quote integers above 2^53 so YAML does not round them. Unknown fields are rejected.

## Environment placeholders

`${NAME}` in any string value is replaced after YAML parsing. An unset variable is an error. Do not put secrets in the config: the signing key is read from the environment only.
