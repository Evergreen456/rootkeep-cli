import { readFileSync } from "node:fs";
import { StrKey } from "@stellar/stellar-sdk";
import { parse } from "yaml";
import { z } from "zod";

export type ScValSpec =
  | { symbol: string }
  | { string: string }
  | { bool: boolean }
  | { u32: number }
  | { i32: number }
  | { u64: string | number }
  | { i64: string | number }
  | { u128: string | number }
  | { i128: string | number }
  | { address: string }
  | { bytes: string }
  | { vec: ScValSpec[] }
  | { void: true };

/** An integer of `bits` width. Large values must be quoted so YAML does not round them. */
function wideInt(bits: 64 | 128, signed: boolean) {
  const max = (1n << BigInt(signed ? bits - 1 : bits)) - 1n;
  const min = signed ? -(1n << BigInt(bits - 1)) : 0n;
  return z
    .union([z.string(), z.number()])
    .refine((v) => {
      if (typeof v === "number" ? !Number.isSafeInteger(v) : !/^-?\d+$/.test(v)) return false;
      const n = BigInt(v);
      return n >= min && n <= max;
    }, `expected a ${signed ? "i" : "u"}${bits} integer (quote values above 2^53)`);
}

const isAddress = (v: string): boolean => StrKey.isValidEd25519PublicKey(v) || StrKey.isValidContract(v);

export const scValSpecSchema: z.ZodType<ScValSpec> = z.lazy(() =>
  z.union([
    z.strictObject({ symbol: z.string().regex(/^[a-zA-Z0-9_]{0,32}$/, "symbols are up to 32 of a-z A-Z 0-9 _") }),
    z.strictObject({ string: z.string() }),
    z.strictObject({ bool: z.boolean() }),
    z.strictObject({ u32: z.number().int().min(0).max(4_294_967_295) }),
    z.strictObject({ i32: z.number().int().min(-2_147_483_648).max(2_147_483_647) }),
    z.strictObject({ u64: wideInt(64, false) }),
    z.strictObject({ i64: wideInt(64, true) }),
    z.strictObject({ u128: wideInt(128, false) }),
    z.strictObject({ i128: wideInt(128, true) }),
    z.strictObject({ address: z.string().refine(isAddress, "expected a G... or C... address") }),
    z.strictObject({ bytes: z.string().regex(/^([0-9a-fA-F]{2})*$/, "expected hex") }),
    z.strictObject({ vec: z.array(scValSpecSchema) }),
    z.strictObject({ void: z.literal(true) }),
  ]),
);

export interface KeySpec {
  durability: "persistent" | "temporary";
  key: ScValSpec;
}

/** One YAML key item: `{ persistent: <ScValSpec> }` or `{ temporary: <ScValSpec> }`. */
const keyItemSchema = z
  .union([
    z.strictObject({ persistent: scValSpecSchema }),
    z.strictObject({ temporary: scValSpecSchema }),
  ])
  .transform((item): KeySpec =>
    "persistent" in item
      ? { durability: "persistent", key: item.persistent }
      : { durability: "temporary", key: item.temporary },
  );

export const contractIdSchema = z.string().refine((v) => StrKey.isValidContract(v), "expected a C... contract id");

export const configSchema = z.strictObject({
  network: z.enum(["testnet", "mainnet", "custom"]).default("testnet"),
  rpcUrl: z.url({ protocol: /^https?$/ }),
  networkPassphrase: z.string().min(1).optional(),
  ledgerSeconds: z.number().positive().default(5),
  contracts: z
    .array(
      z.strictObject({
        id: contractIdSchema,
        keys: z.array(keyItemSchema).default([]),
        warnDays: z.number().positive().optional(),
        targetDays: z.number().positive().optional(),
      }),
    )
    .default([]),
});

export type RootkeepConfig = z.infer<typeof configSchema>;
export type ContractConfig = RootkeepConfig["contracts"][number];

export const NETWORK_PASSPHRASES = {
  testnet: "Test SDF Network ; September 2015",
  mainnet: "Public Global Stellar Network ; September 2015",
} as const;

export function resolvePassphrase(cfg: Pick<RootkeepConfig, "network" | "networkPassphrase">): string {
  if (cfg.networkPassphrase) return cfg.networkPassphrase;
  if (cfg.network === "custom") throw new Error("network: custom requires networkPassphrase");
  return NETWORK_PASSPHRASES[cfg.network];
}

/** Replace `${NAME}` with env values. Throws when a referenced variable is unset. */
export function interpolateEnv(text: string, env: NodeJS.ProcessEnv = process.env): string {
  return text.replace(/\$\{([A-Za-z_][A-Za-z0-9_]*)\}/g, (_m, name: string) => {
    const v = env[name];
    if (v === undefined || v === "") throw new Error(`Environment variable ${name} referenced in config is not set`);
    return v;
  });
}

/** Interpolate string values after YAML parsing, so comments and env contents cannot change the structure. */
function interpolateValues(value: unknown, env: NodeJS.ProcessEnv): unknown {
  if (typeof value === "string") return interpolateEnv(value, env);
  if (Array.isArray(value)) return value.map((v) => interpolateValues(v, env));
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, interpolateValues(v, env)]));
  }
  return value;
}

export function parseConfig(text: string, env: NodeJS.ProcessEnv = process.env): RootkeepConfig {
  const raw = interpolateValues(parse(text), env);
  const result = configSchema.safeParse(raw);
  if (!result.success) {
    const msg = result.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`).join("; ");
    throw new Error(`Invalid config: ${msg}`);
  }
  return result.data;
}

export function loadConfig(path: string, env: NodeJS.ProcessEnv = process.env): RootkeepConfig {
  return parseConfig(readFileSync(path, "utf8"), env);
}
