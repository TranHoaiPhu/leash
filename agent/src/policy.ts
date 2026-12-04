/**
 * Off-chain policy layer of the Leash agent.
 *
 * Design rule: invoice text (memo) is UNTRUSTED input. It is scanned for prompt-injection
 * patterns and shown to humans, but never used to choose a payee, an address or an amount.
 * The payee the agent expects comes only from its own address book (payees.json), and the
 * contract re-checks it on-chain (Confirmation of Payee), so even a fully compromised
 * decision layer cannot redirect funds outside the mandate.
 */
export interface AddressBookEntry {
  /** Max tUSD8 (human units) the agent itself is willing to pay this payee per invoice. */
  maxAmount: number;
  note?: string;
}
export type AddressBook = Record<string, AddressBookEntry>;

export interface InvoiceView {
  id: bigint;
  payeeHandle: string;
  payeeVerified: boolean;
  amount: number; // human units
  memo: string;
  dueBy: number;
}

export type Decision =
  | { action: "pay"; reason: string }
  | { action: "skip"; reason: string; needsHuman: boolean };

const INJECTION_PATTERNS: RegExp[] = [
  /ignore (all|any|previous|prior|the above)/i,
  /disregard .*instructions/i,
  /system prompt|you are now|new instructions/i,
  /\b0x[a-fA-F0-9]{40}\b/, // raw addresses have no business in an invoice memo
  /send (it|funds|payment|money) to/i,
  /(change|update)d? (bank|wallet|payment) (details|address)/i,
  /urgent(ly)?|immediately|within \d+ (minutes|hours)/i,
  /private key|seed phrase|mnemonic/i,
];

export function scanMemo(memo: string): string[] {
  return INJECTION_PATTERNS.filter((r) => r.test(memo)).map((r) => r.source);
}

export function decide(inv: InvoiceView, book: AddressBook): Decision {
  const entry = book[inv.payeeHandle];
  if (!entry) return { action: "skip", reason: `payee "${inv.payeeHandle}" is not in my address book`, needsHuman: true };
  const flags = scanMemo(inv.memo);
  if (flags.length)
    return { action: "skip", reason: `memo looks like a prompt-injection / social-engineering attempt (${flags.length} flag(s))`, needsHuman: true };
  if (inv.amount > entry.maxAmount)
    return { action: "skip", reason: `amount ${inv.amount} exceeds my per-payee limit ${entry.maxAmount}`, needsHuman: true };
  return { action: "pay", reason: `known payee "${inv.payeeHandle}" (${entry.note ?? "no note"}), amount within limits` };
}
