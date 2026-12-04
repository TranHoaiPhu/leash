import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import dotenv from "dotenv";
import { createPublicClient, createWalletClient, http, type Address, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { chainById } from "../../shared/chains.ts";

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
export const ENV_FILE = resolve(ROOT, process.env.ENV_FILE ?? ".env");
dotenv.config({ path: ENV_FILE, quiet: true } as any);

export interface Deployment {
  chainId: number;
  deployedAtBlock: number;
  token: Address;
  registry: Address;
  invoiceBook: Address;
  vault: Address;
}

export function loadDeployment(chainId: number): Deployment {
  const p = resolve(ROOT, "deployments", `${chainId}.json`);
  if (!existsSync(p)) throw new Error(`No deployment for chain ${chainId} at ${p}. Deploy first.`);
  return JSON.parse(readFileSync(p, "utf8"));
}

export function env(name: string, fallback?: string): string {
  const v = process.env[name] ?? fallback;
  if (v === undefined || v === "") throw new Error(`Missing env var ${name} (see .env.example)`);
  return v;
}

export function clients(chainId = Number(env("CHAIN_ID", "44005")), pk?: Hex) {
  const chain = chainById(chainId);
  const transport = http(process.env.RPC_URL || chain.rpcUrls.default.http[0], { retryCount: 4, retryDelay: 750 });
  const publicClient = createPublicClient({ chain, transport, pollingInterval: 1_000 });
  const account = pk ? privateKeyToAccount(pk) : undefined;
  const walletClient = account ? createWalletClient({ chain, transport, account }) : undefined;
  return { chain, publicClient, walletClient, account };
}
