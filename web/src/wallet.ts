import { createWalletClient, custom, type Address, type WalletClient } from "viem";
import { chain } from "./config.ts";

declare global {
  interface Window {
    ethereum?: any;
  }
}

export class NoWalletError extends Error {
  constructor() {
    super("NO_WALLET");
    this.name = "NoWalletError";
  }
}

export async function connect(): Promise<{ wallet: WalletClient; address: Address }> {
  if (!window.ethereum) throw new NoWalletError();
  const wallet = createWalletClient({ chain, transport: custom(window.ethereum) });
  const [address] = await wallet.requestAddresses();
  await ensureChain();
  return { wallet, address };
}

export async function ensureChain() {
  const hex = "0x" + chain.id.toString(16);
  const current = await window.ethereum.request({ method: "eth_chainId" });
  if (current?.toLowerCase() === hex) return;
  try {
    await window.ethereum.request({ method: "wallet_switchEthereumChain", params: [{ chainId: hex }] });
  } catch (e: any) {
    if (e?.code !== 4902) throw e;
    await window.ethereum.request({
      method: "wallet_addEthereumChain",
      params: [
        {
          chainId: hex,
          chainName: chain.name,
          nativeCurrency: chain.nativeCurrency,
          rpcUrls: chain.rpcUrls.default.http,
          blockExplorerUrls: chain.blockExplorers ? [chain.blockExplorers.default.url] : undefined,
        },
      ],
    });
  }
}
