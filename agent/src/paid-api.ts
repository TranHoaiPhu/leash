/**
 * A tiny pay-per-call API that speaks HTTP 402 and settles through Leash mandates on Aevum.
 * x402-style flow: 402 + requirements → agent pays via MandateVault.agentPay(ref) → retry with
 * the tx hash → server verifies the PaymentExecuted log on-chain (payee, amount, single-use ref).
 */
import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import { decodeEventLog, parseUnits, type Hex } from "viem";
import { mandateVaultAbi } from "../../shared/abi.ts";
import { clients, env, loadDeployment } from "./config.ts";
import { handleId, type PaymentRequired } from "./leash.ts";

export function startPaidApi(opts: { chainId: number; port: number; payeeHandle: string; price: string }) {
  const dep = loadDeployment(opts.chainId);
  const { publicClient: pc } = clients(opts.chainId);
  const payeeId = handleId(opts.payeeHandle);
  const amount = parseUnits(opts.price, 6);
  const issued = new Map<Hex, number>(); // ref -> expiry
  const consumed = new Set<Hex>();

  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://x");
    if (url.pathname !== "/v1/infer") return void res.writeHead(404).end();
    const tx = req.headers["x-payment-tx"] as Hex | undefined;
    const ref = req.headers["x-payment-ref"] as Hex | undefined;
    if (!tx || !ref) {
      const r = ("0x" + randomBytes(32).toString("hex")) as Hex;
      const expiresAt = Math.floor(Date.now() / 1000) + 300;
      issued.set(r, expiresAt);
      const body: PaymentRequired = { scheme: "leash-mandate-v1", chainId: opts.chainId, vault: dep.vault, payeeHandle: opts.payeeHandle, payeeId, amount: amount.toString(), ref: r, expiresAt, resource: url.pathname };
      return void res.writeHead(402, { "content-type": "application/json" }).end(JSON.stringify(body));
    }
    try {
      const exp = issued.get(ref);
      if (!exp || exp < Date.now() / 1000) throw new Error("unknown or expired ref");
      if (consumed.has(ref)) throw new Error("ref already redeemed");
      const rcpt = await pc.getTransactionReceipt({ hash: tx });
      const ok = rcpt.status === "success" && rcpt.logs.some((l) => {
        if (l.address.toLowerCase() !== dep.vault.toLowerCase()) return false;
        try {
          const ev = decodeEventLog({ abi: mandateVaultAbi, data: l.data, topics: l.topics });
          return ev.eventName === "PaymentExecuted" && ev.args.ref === ref && ev.args.payeeId === payeeId && ev.args.amount >= amount && ev.args.invoiceId === 0n;
        } catch { return false; }
      });
      if (!ok) throw new Error("no matching PaymentExecuted log");
      consumed.add(ref);
      res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ answer: `inference result for "${url.searchParams.get("q") ?? ""}"`, receipt: tx }));
    } catch (e: any) {
      res.writeHead(402, { "content-type": "application/json" }).end(JSON.stringify({ error: e.message }));
    }
  });
  return new Promise<typeof server>((r) => server.listen(opts.port, () => r(server)));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const port = Number(process.env.PAID_API_PORT ?? 8402);
  await startPaidApi({ chainId: Number(env("CHAIN_ID", "44005")), port, payeeHandle: env("PAID_API_PAYEE_HANDLE", "gpu-minutes"), price: env("PAID_API_PRICE", "0.25") });
  console.log(`paid API on http://localhost:${port}/v1/infer`);
}
