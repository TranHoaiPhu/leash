import { createPublicClient, http, type Address } from "viem";
import { chainById } from "../../shared/chains.ts";

export interface Deployment {
  chainId: number;
  deployedAtBlock: number;
  token: Address;
  registry: Address;
  invoiceBook: Address;
  vault: Address;
}

const files = import.meta.glob("../../deployments/*.json", { eager: true, import: "default" }) as Record<string, Deployment>;
const all = Object.values(files);
const wanted = Number(import.meta.env.VITE_CHAIN_ID ?? 44005);

export const deployment: Deployment | undefined = all.find((d) => d.chainId === wanted) ?? all.find((d) => d.chainId === 44005) ?? all[0];
export const chain = chainById(deployment?.chainId ?? 44005);
export const publicClient = createPublicClient({ chain, transport: http(undefined, { retryCount: 3 }), pollingInterval: 1_500 });
export const isAevum = chain.id === 44005;
export const txUrl = (h: string) => (isAevum ? `https://explorer-test.qday.info/tx/${h}` : undefined);
export const addrUrl = (a: string) => (isAevum ? `https://explorer-test.qday.info/address/${a}` : undefined);
