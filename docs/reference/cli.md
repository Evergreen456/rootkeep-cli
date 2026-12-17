# CLI reference

## Common options

| Option | Meaning |
|---|---|
| `--config <path>` | `rootkeep.yaml` to read |
| `--contract <C...>` | Limit the run to one contract (works without a config) |
| `--rpc-url <url>` | Stellar RPC URL; overrides the config. Without a config, defaults to `STELLAR_RPC_URL` |
| `--network testnet\|mainnet` | Network when no config is used (default `testnet`) |

## `rootkeep check`

| Option | Default | Meaning |
|---|---|---|
| `--warn-days <n>` | config `warnDays`, else `30` | Warn threshold; overrides the config |
| `--format table\|json` | `table` | Output format |

Exit codes: `0` all healthy, `1` at least one below the threshold, `2` expired, missing or error.

## `rootkeep extend`

| Option | Default | Meaning |
|---|---|---|
| `--to-days <n>` | config `targetDays`, else `180` | Target lifetime from now, capped at the network maximum |
| `--source-secret-env <name>` | `ROOTKEEP_SECRET` | Environment variable holding the signing key |
| `--max-fee <stroops>` | `100000` | Skip a batch whose simulated minimum resource fee is higher |
| `--dry-run` | off | Simulate only |

`extend` needs the secret even for a dry run. Entries are sent 30 per transaction. Expired, archived and missing entries are skipped with a warning (restore archived persistent entries first). A send that the RPC does not accept counts as a failed batch. Exit code `2` if any batch fails or is over the cap.
