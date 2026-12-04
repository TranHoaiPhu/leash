# Leash security model

## Assets and actors
| Actor | Holds | Can |
|---|---|---|
| Owner | vault balance (tUSD8) | deposit/withdraw, create/revoke mandates, freeze, approve/reject escalations |
| Agent session key | gas (tQDAY) only | `agentPayInvoice`, `agentPay` within its mandate |
| Merchant | a payee handle | issue/cancel invoices, receive payments |
| Verifier | verifier role | mark payees verified/unverified |
| Registry/InvoiceBook admin | Ownable2Step owner | add verifiers, wire the vault as trusted payer |

## Threats and mitigations
| Threat | Mitigation | Test |
|---|---|---|
| Agent key stolen | caps, budget, expiry, allowlist; owner `revokeMandate` / `setFrozen`; key holds no tUSD8 | `test_RevokeIsInstant`, `test_FreezeAllAgents`, `test_Expiry` |
| Prompt injection via invoice memo | memo never used for decisions; injection scanner; LLM can only veto; on-chain payee check | `policy.test.ts`, `rogue.ts` |
| Look-alike merchant (`acme-cl0ud`) | strict ASCII handles; agent passes `expectedPayeeId`; allowlist; verified-only | `test_ConfirmationOfPayeeMismatch`, `test_UnverifiedPayeeBlocked`, `test_AllowlistEnforced`, `test_RejectsBadHandles` |
| Payee wallet swapped after invoicing | one handle per wallet, no rotation; `InvoiceBook.pay` re-checks `walletOf(payeeId) == merchant` | defensive check (unreachable while wallet rotation is disabled) |
| Runaway loop / many small payments | rolling period budget → escalation; max 5 pending requests per mandate | `test_BudgetOverflowEscalatesAndRollsOver`, `test_PendingQueueIsBounded`, `testFuzz_AutonomousSpendBounded` |
| Double payment on retry / reorg | deterministic `ref` + `refUsed`; invoice `Open → Paid` once | `test_IdempotentRef`, `test_InvoiceCannotBePaidTwice` |
| Paying someone else's bill | `billTo` must be the mandate owner; only trusted vault may pay on behalf | `test_InvoiceForSomeoneElse`, `test_WrongPayerAndSpoofedOnBehalf` |
| Owner withdraws funds promised to an approval | escalations move funds to `reservedOf` | `test_OverThresholdEscalatesThenApprove` |
| Merchant cancels after escalation | approve reverts, reject refunds | `test_ApproveFailsIfMerchantCancelled` |
| Reentrancy / weird tokens | ReentrancyGuard, SafeERC20, balance-delta deposits, allowance reset to 0 | `test_AgentPaysInvoiceUnderThreshold` (allowance == 0) |
| 402 replay | single-use server `ref`, receipt must contain matching `PaymentExecuted` | `demo-x402.ts` |

## Fuzzed invariant
`testFuzz_AutonomousSpendBounded`: for any sequence of 8 agent payments, autonomous spend ≤ period budget, each autonomous payment ≤ threshold, and `vault.balance + reserved + paid == deposited`.

## Out of scope / residual risk
- Verifier honesty (single verifier in the demo).
- An owner approving a bad escalation. The UI shows payee, verification, wallet and a flagged memo to help, but the final decision is human.
- Gas griefing of the agent key (gas only, bounded by its tQDAY).
- Not audited. Testnet only.
