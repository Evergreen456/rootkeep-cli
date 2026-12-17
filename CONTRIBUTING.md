# Contributing

Thanks for helping keep Soroban data alive.

## Setup

```sh
npm ci
npm run typecheck && npm run lint && npm test
```

Node 22.12 or later is required (CI uses Node 24).

## Workflow

1. Pick an issue (see `docs/wave-issues.md` for the starter backlog) and comment that you are working on it.
2. Branch from `main`, make small focused commits using Conventional Commits (`feat:`, `fix:`, `docs:`, `test:`, `chore:`, `ci:`).
3. Add or update tests. Core logic takes an injected `LedgerReader`, so most tests need no network.
4. Run typecheck, lint, test and build locally.
5. Open a pull request that says `Closes #<issue>`.

## Rules

- No secrets in code, tests, fixtures or logs. Testnet and local networks only.
- Never accept secrets as CLI arguments.
- Keep the public JSON output (`schemaVersion`) backwards compatible, or bump the version and document it.
