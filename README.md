# Rootkeep CLI

Track Soroban contract storage time-to-live (TTL), get warned before data is archived, and extend TTL automatically.

[![CI](https://github.com/Evergreen456/rootkeep-cli/actions/workflows/ci.yml/badge.svg)](https://github.com/Evergreen456/rootkeep-cli/actions/workflows/ci.yml)

## Why it matters for Stellar

Every Soroban ledger entry (contract instance, Wasm code, persistent and temporary data) has a `liveUntilLedgerSeq`.
When it passes, persistent data is archived and must be restored (extra fee, surprised users), and temporary data is deleted for good.
Protocol 23 added automatic restoration inside `InvokeHostFunction`, but you still pay for it. Extending proactively is cheaper and keeps the UX smooth.
Rootkeep is a drop-in tool for teams operating deployed contracts: bring your own RPC endpoint and key.

## Install

Rootkeep is not published to npm yet; build it from source. Requires Node 22.12 or later.

```sh
git clone https://github.com/Evergreen456/rootkeep-cli && cd rootkeep-cli
npm ci && npm run build
npm link            # optional: puts `rootkeep` on your PATH
```

Without `npm link`, use `node dist/cli.js` in place of `rootkeep`. The package name is `rootkeep`.

## 5-minute quick start (testnet)

```sh
export STELLAR_RPC_URL=https://soroban-testnet.stellar.org
rootkeep check --contract C... --warn-days 30
export ROOTKEEP_SECRET=S...      # dedicated low-balance testnet key
rootkeep extend --contract C... --to-days 180 --max-fee 50000000 --dry-run
rootkeep extend --contract C... --to-days 180 --max-fee 50000000
```

`--max-fee` caps the simulated minimum resource fee per batch, in stroops. The default is `100000` (0.01 XLM); read the dry run and set the cap just above it. In a testnet run, extending six entries to 45 days cost about 3.64 XLM ([worked numbers](docs/concepts.md#a-worked-run-on-testnet)). `check` always inspects the contract instance and its Wasm code entry. Add data keys with a config file (see `examples/rootkeep.yaml`).

To see the whole cycle on a freshly deployed contract, run the [testnet script](docs/developer.md#testnet-end-to-end-run).

## Documentation

Guides, concepts with worked numbers and reference pages are in [docs/](docs/README.md).

## CLI reference

```
rootkeep check  [--config rootkeep.yaml] [--contract C...] [--rpc-url URL] [--network testnet|mainnet] [--warn-days N] [--format table|json]
rootkeep extend [--config rootkeep.yaml] [--contract C...] [--rpc-url URL] [--to-days N]
                 [--source-secret-env NAME] [--max-fee STROOPS] [--dry-run]
```

Exit codes for `check`: `0` all entries healthy, `1` at least one entry below the warn threshold, `2` an entry is expired or not live (archived/missing). `extend` exits `2` if any batch failed or was over budget. Errors exit `2`.

`extend` re-checks the contract, picks the target lifetime (`--to-days`, else the contract's `targetDays`, else 180), caps it at the network maximum TTL read from the RPC, selects live entries with less than that remaining, groups them (30 entries per transaction), simulates `ExtendFootprintTTL`, refuses batches whose simulated minimum resource fee (the inclusion fee is extra) exceeds `--max-fee`, signs and submits. `--dry-run` stops after simulation.
Archived persistent entries are not live, so `extend` skips them; they need `RestoreFootprint` (roadmap).

## Configuration

| Field | Meaning | Default |
|---|---|---|
| `network` | `testnet`, `mainnet` or `custom` | `testnet` |
| `rpcUrl` | Stellar RPC URL; supports `${ENV_VAR}` | required |
| `networkPassphrase` | required for `custom` | derived |
| `ledgerSeconds` | average ledger close time used for wall-clock estimates | `5` |
| `contracts[].id` | `C...` contract id | required |
| `contracts[].keys[]` | `persistent:` or `temporary:` key, see below | `[]` |
| `contracts[].warnDays` / `targetDays` | per-contract warn threshold / extension target | 30 / 180 |

Key values: `symbol`, `string`, `bool`, `u32`, `i32`, `u64`, `i64`, `u128`, `i128`, `address`, `bytes` (hex), `vec` (nested), `void`.
Quote integers above `Number.MAX_SAFE_INTEGER` as strings. Unknown fields are rejected. `${NAME}` placeholders are expanded in string values after YAML parsing (not inside comments).

The signing secret is only read from the env var named by `--source-secret-env` (default `ROOTKEEP_SECRET`). It is never accepted as a flag value and is redacted from errors.

## JSON output

`--format json` prints `{ schemaVersion: 1, currentLedger, warnDays, entries: [...], summary }`; each entry has
`contract, kind (instance|code|persistent|temporary), label, keyXdr, liveUntilLedger, remainingLedgers, remainingSeconds, status (ok|warn|expired|missing)`.
`missing` means the entry is not live (archived, deleted or never existed): Stellar RPC does not return archived entries.

## Library use

```ts
import { rpc } from "@stellar/stellar-sdk";
import { createReader, runCheck, exitCodeFor } from "rootkeep";
const report = await runCheck(createReader(new rpc.Server(url)), [{ id: "C...", keys: [] }]);
```

## Compatibility

`@stellar/stellar-sdk` 17.5.0, Node >= 22.12, Stellar RPC with `getLedgerEntries`, `getLatestLedger`, `simulateTransaction`, `sendTransaction` and `getTransaction`. Testnet runs protocol 30. Mainnet can be selected by configuration and has not been tested.

## Testing and current limitations

- `npm test`: unit tests with fake RPC data for TTL math, key conversion, status and exit codes, extension planning and secret handling.
- `npm run test:integration`: deploys `test/fixtures/ttl-fixture` to testnet and runs `check` and `extend` against it. CI runs it weekly and on demand, not on pull requests.
- Data keys must be listed in the config; key discovery, `restore` and `cost` are not implemented. Alerts are the exit code and the job status. See [docs/wave-issues.md](docs/wave-issues.md).

## Related tools

The Stellar CLI's `stellar contract extend` and `stellar contract restore` act on entries you name on the command line. Rootkeep keeps that list in a config file and adds threshold checks with exit codes, JSON reports and scheduled runs.

## Security

See [SECURITY.md](SECURITY.md). Use a dedicated low-balance key, `--max-fee` and `--dry-run`.

## Contributing and license

[CONTRIBUTING.md](CONTRIBUTING.md), open tasks in [docs/wave-issues.md](docs/wave-issues.md). Licensed under Apache-2.0.

## Maintainer

[@Evergreen456](https://github.com/Evergreen456)

## Contributors

[![Contributors](https://contrib.rocks/image?repo=Evergreen456/rootkeep-cli)](https://github.com/Evergreen456/rootkeep-cli/graphs/contributors)
