# Changelog

All notable changes are documented here. The format follows Keep a Changelog and the project uses semantic versioning.

## [Unreleased]

### Added
- `rootkeep check`: instance, Wasm code and configured keys, table or JSON output, warn exit codes.
- `rootkeep extend`: simulation, fee cap, dry-run, batching of keys per transaction.
- YAML configuration validated with zod, `${ENV}` interpolation after parse (including `u128` / `i128` keys).
- End-to-end testnet script (`examples/testnet-demo.mjs`) with a fixture contract.

### Changed
- An explicit `--warn-days` overrides per-contract `warnDays`.
- `extend` skips expired entries as well as missing ones, so one archived entry no longer fails a whole batch.
- `extend` reports a send with status `TRY_AGAIN_LATER` or `ERROR` as a failed batch with its hash.
- Compatible with `@stellar/stellar-sdk` 17.5 typed XDR (property-style unions/enums).
