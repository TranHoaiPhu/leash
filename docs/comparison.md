# Leash vs. Agent Wallet & Spending-Policy Alternatives

> *Note on accuracy: capabilities described below reflect publicly documented architectures as of late 2026. Several platforms offer both off-chain policy engines and optional smart-contract modules; this comparison distinguishes where enforcement lives when an agent runtime or signing key is compromised.*

## Executive Summary

Most production AI-agent wallet stacks enforce spending policies inside an **off-chain or enclave-hosted signer** (checking rules before producing a signature). That works well when the policy service itself is trusted and available, and allows rich off-chain rules (fiat rails, oracle price lookups, KYC/KYB checks). However, if the agent holds a funded EOA or an unconstrained signing credential, any policy bypass immediately puts the full wallet balance at risk.

**Leash** takes a contract-enforced custody approach built natively for **QDay Aevum (`44005`)** and `tUSD8`:

1. **Zero-balance agent key:** Funds remain in `MandateVault` under the owner's balance (`balanceOf[owner]`); the agent key holds gas only and `0 tUSD8`.
2. **On-chain rolling & per-tx caps:** `MandateVault` enforces `perTxCap`, rolling `periodBudget`, expiry (`≤ 90 days`), idempotency (`refUsed`), and a bounded approval-escalation queue (`reservedOf`, max 5 pending) directly in EVM bytecode.
3. **On-chain Confirmation of Payee (`PayeeRegistry` + `InvoiceBook`):** Strict ASCII handles (`[a-z0-9-]{3,32}`) and `expectedPayeeId` checks reject look-alike merchants (`acme-cl0ud`) and swapped wallets at settlement time.
4. **One-transaction kill switch:** `revokeMandate` or `setFrozen(true)` stops compromised agent keys in one block without rotating owner custody.

---

## Architecture Comparison

| Platform | Primary Enforcement Layer | Rolling Spend Cap | Recipient / Payee Allowlist | Survives Compromised Agent Runtime / Key | Human-Approval Escrow | Native Confirmation of Payee |
|---|---|---|---|---|---|---|
| **Leash** (`MandateVault` + `PayeeRegistry`) | **On-chain smart contracts** (EVM) | On-chain (`perTxCap` + rolling `periodBudget`) | On-chain handle allowlist + verifier attestation | **Yes** — agent key holds `0 tUSD8` and cannot exceed mandate | **Yes** — on-chain `reservedOf` queue + owner sign-off | **Yes** — ASCII handles + `PayeeMismatch` check |
| **Coinbase CDP Policies / Spend Permissions** | Server policy engine (MPC/enclave) **and** optional on-chain `SpendPermissionManager` | On-chain period allowance (Spend Permissions); policy engine caps for server wallets | Supported via CDP Wallet Policies; Spend Permissions scope `spender`, `token`, `allowance`, `period` | Depends on mode: **Yes** for on-chain Spend Permissions; enclave-protected for CDP server wallets | Via custom application workflow / policy rules | Address-based (no built-in handle CoP registry) |
| **Privy (Policy Engine)** | **Secure-enclave signer policy** evaluated prior to signing | Policy rules / transaction value limits enforced in enclave | Contract, method, and recipient allowlists/denylists in policy engine | Protects keys inside Privy enclaves; enforcement relies on Privy signer rather than an on-chain vault | Maker-checker / quorum approvals supported in policy layer | Address/calldata-based |
| **Turnkey (Policy Engine)** | **AWS Nitro Enclave policy engine** (+ optional Verifiable Cloud sidecars) | Transaction limits and custom oracle/velocity checks inside enclaves | Address/contract allowlists via JSON policy language | Enclave-enforced before signing; if a delegated key were externalized outside Turnkey, chain does not enforce limits | Multi-user consensus / quorum policies | Address/calldata-based |
| **Safe Allowance Module** | **On-chain smart-account module** (`AllowanceModule.sol`) | On-chain periodic resettable token allowance per delegate | Delegate-scoped; recipient restrictions require additional Guard / module logic | **Yes** — delegate EOA cannot exceed Safe allowance | Safe multisig threshold for non-allowance tx (no automatic threshold-to-escrow escalation) | Address-based |
| **Crossmint (Agent Wallets)** | **On-chain smart-wallet delegations** + API orchestration | On-chain spend caps and time windows on delegated signers | Allowed counterparties / contracts configurable on smart wallet | **Yes** — root custody stays with user/owner; delegated signer revocable | Application / owner approval flows | Address / merchant checkout abstractions |
| **Payman AI** | **Off-chain API & compliance ledger** | API-enforced budgets, velocity limits, and spend controls | Managed payee directory and compliance rules off-chain | Enforced by Payman's API boundary rather than an EVM smart-contract vault | Built-in human-in-the-loop approval thresholds | Off-chain payee onboarding |
| **Skyfire** | **KYA identity + tokenized payment rail** (API & settlement network) | Wallet balance / token budgets managed via Skyfire rail | Merchant / service verification via KYA tokens | Bounded by funded agent budget / token credential rather than owner-custodied EVM mandate vault | Configurable policy / budget controls | KYA merchant & agent identity tokens |

---

## Tradeoffs & When to Choose What

- **When an off-chain / enclave policy engine (Privy, Turnkey, Coinbase CDP server policies) fits better:** Multi-chain institutional custody, arbitrary contract calldata inspection, off-chain AML/oracle checks before signing, or fiat/card orchestration (Payman, Skyfire, Crossmint).
- **When on-chain contract enforcement (Leash, Safe Allowance Module, Coinbase Spend Permissions, Crossmint smart-wallet delegations) fits better:** Transparent, auditable stablecoin treasuries where anyone—owners, auditors, or merchants—can verify caps, allowlists, and revocations directly on-chain with zero reliance on a centralized policy server remaining online or uncompromised.
- **What differentiates Leash specifically:** Rather than stopping at a raw token allowance (like `AllowanceModule` or `SpendPermissionManager`), Leash combines (1) a two-tier threshold (`auto-pay ≤ threshold`, `escalate to on-chain escrow` up to `perTxCap`, `revert` above cap), (2) human-readable ASCII Confirmation of Payee (`PayeeRegistry` + `InvoiceBook`) immune to Unicode homoglyphs and prompt-injected memos, and (3) native HTTP 402 pay-per-call settlement routed through the exact same mandate bounds on QDay Aevum.

---

## Primary Documentation Sources

- **Coinbase Developer Platform (Spend Permissions & Agentic Wallets):** [docs.cdp.coinbase.com](https://docs.cdp.coinbase.com/) · [github.com/coinbase/spend-permissions](https://github.com/coinbase/spend-permissions)
- **Privy Wallet Policy Engine:** [docs.privy.io](https://docs.privy.io/)
- **Turnkey Policy Engine:** [docs.turnkey.com](https://docs.turnkey.com/)
- **Safe Allowance Module (`safe-modules`):** [github.com/safe-global/safe-modules](https://github.com/safe-global/safe-modules)
- **Crossmint Agent Wallets:** [docs.crossmint.com](https://docs.crossmint.com/)
- **Payman AI:** [docs.paymanai.com](https://docs.paymanai.com/)
- **Skyfire:** [docs.skyfire.xyz](https://docs.skyfire.xyz/)
