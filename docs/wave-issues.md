# Wave issues

Scoped tasks, each sized to be completed and verified within one Wave. `scripts/create-issues.sh` turns each `##` section into a GitHub issue. Complexity: trivial (100), medium (150), high (200).

## 1. feat(discover): list storage keys from recent transaction footprints

- Complexity: high
- Type: feature

### Summary

Teams do not always know every persistent key a contract has written. The footprints of recent invocations reveal them. Add `rootkeep discover --contract C... --ledgers N`, which pages through RPC `getTransactions`, reads the footprint of each transaction, keeps the contract-data keys of the given contract and prints them once each.

Affected files: new `src/discover.ts`, `src/cli.ts`, `src/index.ts`, new `test/discover.test.ts`.

### Acceptance Criteria

- [ ] The command prints unique keys with their durability and can emit them as `rootkeep.yaml` key items.
- [ ] Pagination cursors are followed and the RPC retention window is respected, with a warning when `--ledgers` is larger than it.
- [ ] Unit tests use fixture transactions and a fake reader; no network is needed.
- [ ] README, `docs/reference/cli.md` and CHANGELOG are updated.
- [ ] `npm run typecheck && npm run lint && npm test` passes.

### Tech Stack

TypeScript, `@stellar/stellar-sdk` (`rpc.Server.getTransactions`, XDR), vitest.

## 2. feat(restore): restore archived persistent entries

- Complexity: high
- Type: feature

### Summary

`check` reports an archived persistent entry as `missing`. Add `rootkeep restore`, which builds `Operation.restoreFootprint` for configured persistent keys (plus the instance and code entries), simulates, enforces `--max-fee`, signs and submits.

Affected files: new `src/restore.ts` (reusing the batching in `src/extend.ts`), `src/cli.ts`, tests.

### Acceptance Criteria

- [ ] Keys are placed in the read-write footprint and temporary keys are excluded.
- [ ] `--dry-run`, `--max-fee` and `--source-secret-env` behave as they do for `extend`.
- [ ] Tests cover key selection, the fee cap and dry run with a fake `rpc.Server`.
- [ ] README and `docs/reference/cli.md` are updated.
- [ ] `npm run typecheck && npm run lint && npm test` passes.

### Tech Stack

TypeScript, `@stellar/stellar-sdk`, vitest.

## 3. feat(cost): forecast extension fees without signing

- Complexity: medium
- Type: feature

### Summary

`extend --dry-run` needs a signing key to build its transaction. Add `rootkeep cost --contract C... --to-days N`, which takes only a public source account (`--source G...`), simulates each batch and prints the total minimum resource fee in stroops and XLM.

Affected files: `src/extend.ts` (split out a shared simulate step), `src/cli.ts`, `src/report.ts`, tests.

### Acceptance Criteria

- [ ] No secret is read at any point.
- [ ] Table and `--format json` output show per-batch and total fees.
- [ ] Tests cover fee aggregation and formatting with a fake server.
- [ ] `npm run typecheck && npm run lint && npm test` passes.

### Tech Stack

TypeScript, `@stellar/stellar-sdk`, vitest.

## 4. feat(extend): split batches that exceed resource limits

- Complexity: medium
- Type: feature

### Summary

`extend` groups a fixed `MAX_KEYS_PER_TX = 30` entries per transaction. When simulation reports that a footprint or resource limit is exceeded, split the batch and retry so large key sets still succeed.

Affected files: `src/extend.ts`, `test/extend.test.ts`.

### Acceptance Criteria

- [ ] A batch rejected for size is bisected until it succeeds or holds one entry.
- [ ] Other simulation errors are reported without retrying.
- [ ] A fake server that rejects large footprints covers both paths.
- [ ] `npm run typecheck && npm run lint && npm test` passes.

### Tech Stack

TypeScript, vitest.

## 5. feat(config): per-key warn and target days

- Complexity: medium
- Type: feature

### Summary

`warnDays` and `targetDays` are set per contract. Wasm code, long-lived data and short-lived temporary data often need different horizons. Allow both fields on a key item (`{ persistent: ..., warnDays: 7 }`).

Affected files: `src/config.ts`, `src/check.ts`, `src/extend.ts`, tests.

### Acceptance Criteria

- [ ] A key-level value overrides the contract value; `--warn-days` and `--to-days` override both.
- [ ] Schema, check and planning tests cover the precedence.
- [ ] `docs/reference/configuration.md` is updated.
- [ ] `npm run typecheck && npm run lint && npm test` passes.

### Tech Stack

TypeScript, zod, vitest.

## 6. test(integration): run the end-to-end script against local Quickstart

- Complexity: medium
- Type: test

### Summary

`examples/testnet-demo.mjs` runs against testnet. Let it also run against a local `stellar/quickstart` container (RPC URL, network passphrase and Friendbot URL from the environment) and add a CI job that does so on every pull request.

Affected files: `examples/testnet-demo.mjs`, `.github/workflows/ci.yml`, `docs/developer.md`.

### Acceptance Criteria

- [ ] The script keeps testnet as its default.
- [ ] The CI job passes using a Quickstart service container.
- [ ] `docs/developer.md` shows how to run it locally.

### Tech Stack

Node.js, Docker, `stellar/quickstart`, GitHub Actions.

## 7. fix(extend): retry when the RPC answers TRY_AGAIN_LATER

- Complexity: trivial
- Type: bug

### Summary

`extendBatch` in `src/extend.ts` reports any `sendTransaction` status other than `PENDING` or `DUPLICATE` as a failed batch. A `TRY_AGAIN_LATER` answer means the transaction was not queued and can usually be sent again a moment later. Resubmit a limited number of times with a short delay before reporting the failure.

Affected files: `src/extend.ts`, `test/extend.test.ts`.

### Acceptance Criteria

- [ ] `TRY_AGAIN_LATER` is retried a bounded number of times, then reported with a clear message.
- [ ] `DUPLICATE` continues to be polled.
- [ ] Tests cover both statuses with a fake server (`test/extend.test.ts` already has a fake `sendTransaction`).
- [ ] `npm run typecheck && npm run lint && npm test` passes.

### Tech Stack

TypeScript, vitest.

## 8. feat(report): show the estimated expiry date

- Complexity: trivial
- Type: feature

### Summary

The table shows time remaining. Add an `--absolute-time` flag to `check` that adds an estimated `EXPIRES (UTC)` column.

Affected files: `src/report.ts`, `src/cli.ts`, tests.

### Acceptance Criteria

- [ ] The formatter takes the clock as a parameter and is tested with a fixed time.
- [ ] Missing entries show `-`.
- [ ] README and `docs/reference/cli.md` are updated.
- [ ] `npm run typecheck && npm run lint && npm test` passes.

### Tech Stack

TypeScript, vitest.
