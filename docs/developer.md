# Developer guide

## Requirements

- Node.js 22.12 or later (CI uses 24).
- For the testnet script: Rust with the `wasm32v1-none` target (`rustup target add wasm32v1-none`).

## Commands

| Command | What it does |
|---|---|
| `npm ci` | Install from the lockfile |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | eslint |
| `npm test` | Unit tests, no network |
| `npm run build` | Compile to `dist/` |
| `npm run test:integration` | Build, then run `examples/testnet-demo.mjs` |

## Testnet end-to-end run

```sh
cargo build --release --locked --target wasm32v1-none --manifest-path test/fixtures/ttl-fixture/Cargo.toml
npm run test:integration
```

The script creates a throwaway key, funds it with Friendbot, deploys the fixture contract, then runs `check`, `extend --dry-run`, a capped `extend`, a real `extend` and `check` again. The key is never printed or written to disk.

## Environment variables

| Name | Used by | Meaning |
|---|---|---|
| `STELLAR_RPC_URL` | CLI, testnet script | RPC endpoint (the script defaults to the public testnet RPC) |
| `ROOTKEEP_SECRET` | `extend` | Signing key; the name can be changed with `--source-secret-env` |
| `CARGO_TARGET_DIR` | testnet script | Where to look for the fixture Wasm |

`.env.example` lists the names. The CLI does not load `.env` files; export the variables in your shell.

## Layout

| File | Content |
|---|---|
| `src/config.ts` | YAML schema and validation |
| `src/keys.ts` | Ledger key construction |
| `src/rpc.ts` | Batched RPC reads and the `LedgerReader` interface |
| `src/check.ts` | Status and exit codes |
| `src/extend.ts` | Planning, simulation, signing, submission |
| `src/cli.ts` | Command definitions |
