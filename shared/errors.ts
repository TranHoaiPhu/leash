/** Plain-language explanations for every custom error, shown by the agent and the web app. */
export const humanErrors: Record<string, string> = {
  ZeroAmount: "Amount must be greater than zero.",
  InsufficientBalance: "Not enough tUSD8 in the vault. Deposit more or lower the amount.",
  InvalidMandate:
    "Mandate settings are invalid: the agent must differ from you, budget ≥ per-payment cap, approval threshold ≤ cap, expiry within 90 days.",
  NotOwner: "Only the vault owner can do this.",
  NotAgent: "This key is not the agent of that mandate.",
  MandateRevokedErr: "The mandate was revoked by its owner.",
  MandateExpired: "The mandate's session key has expired.",
  OwnerFrozen: "The owner has frozen all agents.",
  RefAlreadyUsed: "Already processed (idempotency key used) — nothing was paid twice.",
  PayeeNotAllowed: "This payee is not on the mandate's allowlist.",
  PayeeNotVerified: "This payee is not verified in the PayeeRegistry.",
  PayeeMismatch: "Confirmation of Payee failed: the invoice's payee is not the one expected.",
  UnknownPayee: "That payee handle is not registered.",
  OverPerTxCap: "Amount exceeds the mandate's hard per-payment cap.",
  InvoiceNotOpen: "Invoice is already paid or cancelled.",
  InvoiceNotForOwner: "This invoice is billed to someone else.",
  TooManyPending: "Too many payments are waiting for approval. Approve or reject some first.",
  RequestNotPending: "That request was already approved or rejected.",
  NotOpen: "Invoice is already paid or cancelled.",
  NotMerchant: "Only the issuing merchant can do this.",
  WrongPayer: "This invoice is billed to someone else.",
  PayeeChanged: "The payee's wallet changed since the invoice was issued; payment blocked.",
  NotRegisteredPayee: "Register a payee handle before issuing invoices.",
  InvalidHandle: "Handles are 3–32 characters: lowercase letters, digits and dashes.",
  HandleTaken: "That handle is already registered.",
  WalletAlreadyRegistered: "This wallet already owns a handle.",
  NotVerifier: "Only an approved verifier can verify payees.",
};

export function explainError(e: unknown): string {
  const anyE = e as { walk?: (fn: (x: unknown) => boolean) => unknown; shortMessage?: string; message?: string };
  const inner = anyE?.walk?.((x: any) => x?.data?.errorName) as any;
  const name: string | undefined = inner?.data?.errorName;
  if (name) return humanErrors[name] ? `${humanErrors[name]} (${name})` : name;
  const msg = anyE?.shortMessage ?? anyE?.message ?? String(e);
  if (/User rejected|denied/i.test(msg)) return "You cancelled the request in your wallet.";
  if (/insufficient funds/i.test(msg)) return "Not enough tQDAY for gas. Get some from https://faucet.qday.info/en";
  return msg.split("\n")[0];
}
