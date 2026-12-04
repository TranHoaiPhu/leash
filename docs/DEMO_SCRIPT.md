# Leash: 4-minute demo script (Demo Day, live)

**Setup before the call:** Aevum deployment seeded (`npm -w agent run seed`), web console open on the Owner tab with the owner wallet connected, a terminal in the repo root with `.env` pointing to 44005, explorer tab open.

| Time | Show | Say |
|---|---|---|
| 0:00–0:30 | Landing hero | "Agents are starting to pay bills. Give them a wallet and one prompt injection drains it; keep a human on every bill and the agent is pointless. Leash gives the agent a *mandate*: a session key with caps, a budget, an expiry and a payee allowlist, enforced on Aevum in tUSD8." |
| 0:30–1:00 | Owner tab: vault and mandate card | "I've deposited tUSD8 and granted my ops agent: auto-pay up to 2, hard cap 4, budget 6 a day, verified payees only, expires in 30 days. The agent's key holds zero tUSD8." |
| 1:00–1:50 | Terminal: `npm -w agent run agent -- --once` | Narrate the four outcomes: paid hosting bill (open the explorer link), escalated 3 tUSD8 renewal, refused look-alike `acme-cl0ud`, flagged prompt-injection memo. |
| 1:50–2:20 | Terminal: `npm -w agent run x402` | "Agents also buy API calls. The API answers 402; the agent pays 0.25 through the same mandate; the server verifies the on-chain receipt before answering." |
| 2:20–2:50 | Terminal: `npm -w agent run rogue` | "What if the agent itself is compromised? Here it skips every policy and calls the contract directly. Aevum says no: PayeeMismatch, PayeeNotAllowed, OverPerTxCap." |
| 2:50–3:30 | Owner tab: Approval inbox → Approve & pay; then Revoke now | "The renewal waits for me, with the verified payee, its wallet and the memo marked untrusted. Approve, done on-chain. Now revoke." Rerun the agent: "Mandate revoked, agent stopping." |
| 3:30–4:00 | Audit trail tab | "Every grant, payment, escalation, approval and revocation, straight from Aevum logs. Next: session-key modules on QDay smart accounts, the stablecoin paymaster so agents need no gas, and QDay's x402 facilitator. Business model: a small fee on autonomous payments plus paid merchant verification." |

**Fallback:** if the testnet is slow, run `bash scripts/demo-local.sh` (same story on a local chain, about 15 s).

**Edge cases to mention if asked:** retries are idempotent (`RefAlreadyUsed`), cancelled invoices can't be approved (funds are refunded on reject), the pending queue is capped at 5, and freeze-all stops every agent at once.
