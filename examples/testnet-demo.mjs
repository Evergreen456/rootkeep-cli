// End-to-end run on Stellar testnet: deploy the fixture contract, check its TTL, extend it, check again.
//
//   npm run build
//   stellar contract build --manifest-path test/fixtures/ttl-fixture/Cargo.toml
//   node examples/testnet-demo.mjs [path/to/rootkeep_ttl_fixture.wasm]
//
// A throwaway key is generated for each run and funded by Friendbot. It is held in memory, passed to
// the CLI through an environment variable and never printed or written to disk.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import {
  Address,
  BASE_FEE,
  Keypair,
  Networks,
  Operation,
  TransactionBuilder,
  rpc,
} from "@stellar/stellar-sdk";

const RPC_URL = process.env.STELLAR_RPC_URL ?? "https://soroban-testnet.stellar.org";
const root = fileURLToPath(new URL("..", import.meta.url));
const cli = join(root, "dist", "cli.js");
const targetDir = process.env.CARGO_TARGET_DIR ?? join(root, "test", "fixtures", "ttl-fixture", "target");
const wasmPath = process.argv[2] ?? join(targetDir, "wasm32v1-none", "release", "rootkeep_ttl_fixture.wasm");

const server = new rpc.Server(RPC_URL);
const keypair = Keypair.random();

async function submit(operation, label) {
  const account = await server.getAccount(keypair.publicKey());
  const tx = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: Networks.TESTNET })
    .addOperation(operation)
    .setTimeout(120)
    .build();
  const prepared = await server.prepareTransaction(tx);
  prepared.sign(keypair);
  const sent = await server.sendTransaction(prepared);
  assert.notEqual(sent.status, "ERROR", `${label} was rejected by the RPC`);
  const done = await server.pollTransaction(sent.hash, { attempts: 60 });
  assert.equal(done.status, "SUCCESS", `${label} failed: ${done.status}`);
  console.log(`${label}: ${sent.hash}`);
  return done;
}

async function rootkeep(args) {
  const env = { ...process.env, ROOTKEEP_SECRET: keypair.secret() };
  let result;
  try {
    const ok = await promisify(execFile)(process.execPath, [cli, ...args], { env });
    result = { code: 0, stdout: ok.stdout, stderr: ok.stderr };
  } catch (err) {
    result = { code: err.code, stdout: err.stdout, stderr: err.stderr };
  }
  console.log(`\n$ rootkeep ${args.join(" ")}\n${result.stdout}${result.stderr}(exit ${result.code})`);
  return result;
}

const wasm = readFileSync(wasmPath);
const friendbot = await server.requestAirdrop(keypair.publicKey());
assert.ok(friendbot, "Friendbot funding failed");
console.log(`funded throwaway account ${keypair.publicKey()}`);

await submit(Operation.uploadContractWasm({ wasm }), "upload wasm");
const created = await submit(
  Operation.createCustomContract({
    address: new Address(keypair.publicKey()),
    wasmHash: createHash("sha256").update(wasm).digest(),
    salt: randomBytes(32),
  }),
  "create contract",
);
const contractId = Address.fromScVal(created.returnValue).toString();
console.log(`contract ${contractId}`);
await submit(Operation.invokeContractFunction({ contract: contractId, function: "init", args: [] }), "init");

const dir = mkdtempSync(join(tmpdir(), "rootkeep-demo-"));
try {
  const config = join(dir, "rootkeep.yaml");
  writeFileSync(
    config,
    `network: testnet
rpcUrl: ${RPC_URL}
contracts:
  - id: ${contractId}
    warnDays: 30
    targetDays: 45
    keys:
      - persistent: { symbol: "Config" }
      - persistent: { vec: [{ symbol: "Admin" }] }
      - persistent: { vec: [{ symbol: "Counter" }, { u32: 7 }] }
      - temporary: { symbol: "Nonce" }
`,
  );

  const before = await rootkeep(["check", "--config", config]);
  assert.equal(before.code, 1, "fresh entries should be under the 30 day threshold");

  const dryRun = await rootkeep(["extend", "--config", config, "--max-fee", "200000000", "--dry-run"]);
  assert.equal(dryRun.code, 0);
  assert.match(dryRun.stdout, /dry-run/);

  const capped = await rootkeep(["extend", "--config", config, "--max-fee", "1"]);
  assert.equal(capped.code, 2, "a 1 stroop cap should stop the batch");
  assert.match(capped.stdout, /skipped-over-budget/);

  const extended = await rootkeep(["extend", "--config", config, "--max-fee", "200000000"]);
  assert.equal(extended.code, 0);
  assert.match(extended.stdout, /submitted/);

  const after = await rootkeep(["check", "--config", config, "--format", "json"]);
  assert.equal(after.code, 0, "all entries should be healthy after extending");
  assert.equal(JSON.parse(after.stdout).summary.ok, 6);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
console.log("\ntestnet demo passed");
