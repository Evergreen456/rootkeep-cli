# Guide: contract operators

## 1. Build the CLI

```sh
git clone https://github.com/Evergreen456/rootkeep-cli && cd rootkeep-cli
npm ci && npm run build
npm link            # optional: puts `rootkeep` on your PATH
```

Without `npm link`, replace `rootkeep` below with `node dist/cli.js`.

## 2. List what you want to keep alive

`check` always includes the contract instance and, for Wasm contracts, the code entry. Data entries have to be named, because RPC cannot list a contract's keys:

```yaml
# rootkeep.yaml
network: testnet
rpcUrl: ${STELLAR_RPC_URL}
contracts:
  - id: C...               # your contract
    warnDays: 30
    targetDays: 180
    keys:
      - persistent: { symbol: "Config" }
      - persistent: { vec: [{ symbol: "Balance" }, { address: "G..." }] }
      - temporary: { symbol: "Nonce" }
```

A Rust enum variant such as `DataKey::Counter(7)` is stored as a vector: `{ vec: [{ symbol: "Counter" }, { u32: 7 }] }`. A unit variant `DataKey::Admin` is `{ vec: [{ symbol: "Admin" }] }`.

## 3. Check

```sh
export STELLAR_RPC_URL=https://soroban-testnet.stellar.org
rootkeep check --config rootkeep.yaml
```

The exit code is `0` when every entry is healthy, `1` when one is below its warn threshold and `2` when one is expired or not live.

## 4. Extend

```sh
export ROOTKEEP_SECRET=S...     # dedicated, low-balance key
rootkeep extend --config rootkeep.yaml --dry-run
rootkeep extend --config rootkeep.yaml --max-fee 50000000
```

The dry run simulates and prints the minimum resource fee per batch. `--max-fee` is compared with that figure; the default is `100000` stroops (0.01 XLM), so large extensions need a higher cap. The inclusion fee is paid on top.

## Entries reported as `missing`

RPC returns only live entries. `missing` means the entry is archived, deleted or never existed. Check the key spelling first. Archived persistent entries can be restored with `stellar contract restore`; an Rootkeep `restore` command is an [open task](../wave-issues.md).
