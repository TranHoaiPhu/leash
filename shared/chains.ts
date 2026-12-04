import { defineChain } from "viem";

/** QDay Aevum Testnet — values from https://qday.io/build and the official starter kit. */
export const aevumTestnet = defineChain({
  id: 44005,
  name: "QDay Aevum Testnet",
  nativeCurrency: { name: "tQDAY", symbol: "tQDAY", decimals: 18 },
  rpcUrls: { default: { http: ["https://rpc-test.qday.info"], webSocket: ["wss://rpc-test.qday.info"] } },
  blockExplorers: { default: { name: "QDay Explorer", url: "https://explorer-test.qday.info" } },
  testnet: true,
});

export const localAnvil = defineChain({
  id: 31337,
  name: "Local Anvil",
  nativeCurrency: { name: "ETH", symbol: "ETH", decimals: 18 },
  rpcUrls: { default: { http: ["http://127.0.0.1:8545"] } },
  testnet: true,
});

/** Official tUSD8 on Aevum (6 decimals). */
export const AEVUM_TUSD8 = "0x456569838f1d43009A91ebA4263147Afd7233483" as const;

export function chainById(id: number) {
  if (id === aevumTestnet.id) return aevumTestnet;
  if (id === localAnvil.id) return localAnvil;
  throw new Error(`Unsupported chain id ${id}`);
}

export function explorerTx(chainId: number, hash: string) {
  return chainId === aevumTestnet.id ? `https://explorer-test.qday.info/tx/${hash}` : `(local tx ${hash})`;
}

export function explorerAddress(chainId: number, addr: string) {
  return chainId === aevumTestnet.id ? `https://explorer-test.qday.info/address/${addr}` : `(local ${addr})`;
}
