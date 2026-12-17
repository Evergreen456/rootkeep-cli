# Rootkeep

Rootkeep tracks the time-to-live (TTL) of Soroban contract storage, warns before entries are archived and extends them.

It is made of two parts:

| Part | Use it for |
|---|---|
| [rootkeep-cli](https://github.com/Evergreen456/rootkeep-cli) | A command-line tool and TypeScript library: `check` and `extend` |
| [rootkeep-actions](https://github.com/Evergreen456/rootkeep-actions) | GitHub Actions that run those commands on a schedule |

Nothing is hosted: you bring your own Stellar RPC URL and, for extensions, your own signing key.

## Where to start

- New to TTL and archival: [Concepts](concepts.md).
- You operate deployed contracts: [Contract operators](guides/operators.md).
- You want a scheduled job: [GitHub Actions](guides/github-actions.md).
- You are building your own tooling: [Library](guides/library.md).

## Status

Version 0.1.0, not yet published to npm: build from source. `check` and `extend` work; `discover`, `restore` and `cost` are [open tasks](wave-issues.md).
