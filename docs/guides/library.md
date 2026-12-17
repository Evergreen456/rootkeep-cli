# Guide: using the library

The package exports the same functions the CLI uses. It is not on npm yet; build it from source and depend on the local folder or a packed tarball (`npm pack`).

```ts
import { rpc } from "@stellar/stellar-sdk";
import { createReader, exitCodeFor, parseConfig, runCheck } from "rootkeep";

const config = parseConfig(`
rpcUrl: https://soroban-testnet.stellar.org
contracts:
  - id: CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC
`);
const reader = createReader(new rpc.Server(config.rpcUrl));
const report = await runCheck(reader, config.contracts, { ledgerSeconds: config.ledgerSeconds });
console.log(report.summary, exitCodeFor(report));
```

| Function | Purpose |
|---|---|
| `parseConfig`, `loadConfig` | Validate YAML and expand `${ENV}` values |
| `createReader(server)` | Batched reads over `rpc.Server` (200 keys per request) |
| `runCheck(reader, contracts, options)` | Build a [report](../reference/json-output.md) |
| `planExtensions(entries, contracts, options)` | Group entries by target lifetime |
| `extendEntries(server, entries, keypair, options)` | Simulate, sign and submit `ExtendFootprintTTL` |

`LedgerReader` is a two-method interface (`getLatestLedger`, `getLedgerEntries`), so you can test against your own fake.
