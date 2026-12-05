# How Leash Works

Leash separates vault custody from autonomous AI-agent execution on **QDay Aevum Testnet (`44005`)** using `tUSD8` (6 decimals).

## Four-Actor Settlement Flow

1. **Owner (Treasury Wallet):** Deposits `tUSD8` into `MandateVault`, defines spending guardrails, approves escalated payments, and can revoke a mandate or freeze all agents in a single transaction.
2. **MandateVault (`MandateVault.sol`):** Holds owner liquidity and unconditionally enforces per-payment hard caps, rolling period budgets, auto-pay thresholds, maximum 90-day expiry, payee allowlists, and per-payment idempotency keys (`refUsed`).
3. **Agent Session Key:** Holds `0 tUSD8` (gas-only `tQDAY`). Evaluates incoming invoices off-chain (address book + prompt-injection memo scanner) and calls `agentPayInvoice` / `agentPay` with an explicit `expectedPayeeId`.
4. **Verified Payee (`PayeeRegistry` + `InvoiceBook`):** Merchants claim an ASCII handle (`3–32` lowercase letters, digits, dashes) bound to a receiving wallet. `InvoiceBook` enforces one-shot `Open → Paid` settlement and re-verifies payee wallet ownership on settlement.

## On-Chain Enforcement Matrix

| Control | Enforced By | Contract Behavior | Failure Mode Prevented |
| --- | --- | --- | --- |
| **Hard cap & rolling budget** | `MandateVault` | Reverts above `perTxCap`; escalates above `periodBudget` | Single-tx drain or runaway payment loops |
| **Auto-pay threshold** | `MandateVault` | Moves funds from `balanceOf` to `reservedOf` until owner approves or rejects | Unusual renewals settling without human review |
| **Confirmation of Payee** | `PayeeRegistry` + `InvoiceBook` | Agent supplies `expectedPayeeId`; settlement re-checks handle → wallet binding and `verified` flag | Look-alike handles (`acme-cl0ud`) or mid-flight wallet swaps |
| **Idempotency key (`ref`)** | `MandateVault.refUsed` | Single-use 32-byte `ref` per mandate + one-shot invoice status lock | Double payments on network retries or reorgs |
| **Prompt-injection isolation** | Agent policy + `MandateVault` | Memos live only in event logs and are scanned as untrusted input; contracts never parse memos | Malicious invoice memos redirecting funds to attacker wallets |
| **Instant revoke & freeze** | `revokeMandate` / `setFrozen` | Disables one session key or freezes every mandate for the owner on the next block | Compromised agent keys or rogue runtimes |

## Preview Mode vs Live QDay Aevum

- **Preview mode:** Active automatically when no `deployments/*.json` is present or no wallet is connected. Uses realistic QDay Aevum (`44005`) sample state so judges can test approving, rejecting, topping up, creating mandates, revoking, freezing, and inspecting the audit timeline without a wallet.
- **Live mode:** Connect any EIP-1193 wallet (MetaMask, Rabby, etc.) or inspect an owner address read-only once a deployment manifest exists in `deployments/`. Claim testnet `tQDAY` and `tUSD8` at [faucet.qday.info](https://faucet.qday.info/en).

## Local End-to-End Reproduction

Run the full smart-contract, invoice, HTTP 402 paid API, rogue-agent revert proof, owner approval, and revocation demo locally on Anvil in one command:

```bash
bash scripts/demo-local.sh
```
