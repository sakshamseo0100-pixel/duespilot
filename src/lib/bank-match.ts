// Matching bank credits to customers and open invoices.
//
// The owner uploads a statement; this works out, for each credit line, who
// paid and which bills it clears. It never books anything on its own — it
// proposes, the owner confirms. A wrong auto-booking is worse than no
// booking: it marks a bill paid that was never paid, and the chasing stops.
//
// Confidence is reported honestly so the review screen can sort the easy
// ones to the bottom and put the guesses in front of the owner.

import type { BankTxn } from "@/lib/bank-statement";

export type MatchCandidate = {
  customerId: string;
  businessName: string;
  /** 0-1. Only the reason that won is reported, not an opaque total. */
  confidence: number;
  reason: string;
};

export type InvoiceSuggestion = {
  invoiceId: string;
  invoiceNumber: string;
  outstanding: number;
  allocate: number;
};

export type MatchedTxn = BankTxn & {
  /** Set when this exact reference is already on a recorded payment. */
  duplicateOfPaymentId: string | null;
  best: MatchCandidate | null;
  alternatives: MatchCandidate[];
  suggestedAllocations: InvoiceSuggestion[];
  /** True when the amount exactly clears one or more of that customer's bills. */
  exactInvoiceMatch: boolean;
  /** Two or more customers fit equally well; the owner has to choose. */
  ambiguous: boolean;
  /** Credit minus what the suggested allocations settle. */
  unallocated: number;
  /**
   * A disputed bill of the matched customer whose balance equals this credit.
   * Disputed bills are deliberately not settled by an import, but a customer
   * paying one exactly is the single most useful thing to tell the owner —
   * it usually means the dispute is over and nobody has closed it.
   */
  disputedExactMatch: { invoiceNumber: string; outstanding: number } | null;
};

export type MatchCustomer = {
  id: string;
  businessName: string;
  customerCode: string | null;
  openInvoices: { id: string; invoiceNumber: string; outstanding: number; dueDate: string }[];
  /** Open bills held back from allocation because they are under dispute. */
  disputedInvoices?: { invoiceNumber: string; outstanding: number }[];
};

// Words that appear in almost every Indian company name and so carry no
// signal — matching on "PRIVATE" would tie every customer to every credit.
const STOPWORDS = new Set([
  "pvt", "private", "ltd", "limited", "llp", "inc", "co", "company", "and", "the",
  "india", "indian", "enterprises", "enterprise", "industries", "industry",
  "trading", "traders", "sons", "bros", "brothers", "corp", "corporation",
  "works", "group", "agency", "agencies", "sales", "services", "service",
]);

function tokens(s: string): string[] {
  return s
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 3 && !STOPWORDS.has(t.toLowerCase()));
}

/**
 * How many of this org's customers use each name token.
 *
 * Without this, a customer named "Jindal" scores a perfect hit on any
 * narration containing "JINDAL" — including one that belongs to "Jindal
 * Components". Shared tokens are near-worthless evidence; a token unique to
 * one customer is almost conclusive. This is the ordinary IDF idea, applied
 * to the customer list rather than a corpus.
 */
function buildTokenFrequency(customers: MatchCustomer[]): Map<string, number> {
  const freq = new Map<string, number>();
  for (const c of customers) {
    for (const t of new Set(tokens(c.businessName))) {
      freq.set(t, (freq.get(t) ?? 0) + 1);
    }
  }
  return freq;
}

/**
 * How much of the customer's distinctive name appears in the narration.
 *
 * Bank narrations mangle names ("ACME TRADERS PVT LTD" becomes "ACMETRADERS"
 * or "ACME TRD"), so we check both whole-token hits and a squashed
 * substring. Each hit is weighted by how rare that token is across the
 * customer base, and the score is measured against the weight the full name
 * could have earned — so matching the one shared word of a two-word name
 * scores far below matching both.
 */
function nameScore(
  businessName: string,
  narration: string,
  freq: Map<string, number>
): { score: number; sharedOnly: boolean } {
  const nameToks = [...new Set(tokens(businessName))];
  if (!nameToks.length) return { score: 0, sharedOnly: false };

  const narrUpper = narration.toUpperCase();
  const narrSquashed = narrUpper.replace(/[^A-Z0-9]/g, "");

  // The whole name, written out. "BHARAT ENGINEERING WORKS" is conclusive
  // even though every word in it is shared with some other customer — it is
  // the combination that identifies them. Scoring words independently misses
  // this, so check for the full name before falling back to tokens. Where
  // two customers really are called the same thing, the ambiguity check
  // downstream catches it.
  const fullSquashed = businessName.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (fullSquashed.length >= 8 && narrSquashed.includes(fullSquashed)) {
    return { score: 0.92, sharedOnly: false };
  }

  // A token on one customer is worth 1; shared by n customers, 1/n.
  const weightOf = (t: string) => 1 / (freq.get(t) ?? 1);

  let hitWeight = 0;
  let totalWeight = 0;
  const matched: string[] = [];
  for (const t of nameToks) {
    const w = weightOf(t);
    totalWeight += w;
    if (narrUpper.includes(t) || narrSquashed.includes(t)) { hitWeight += w; matched.push(t); }
  }
  if (!matched.length || totalWeight === 0) return { score: 0, sharedOnly: false };

  const ratio = hitWeight / totalWeight;
  // Cap below 1 so a name match alone never reads as certainty.
  const score = Math.min(0.45 + ratio * 0.45, 0.9);

  // Every word we matched on is one that other customers share too. The
  // narration may name this customer, but nothing in it rules out the
  // others — so this is a question for the owner, not a match.
  const sharedOnly = matched.every((t) => (freq.get(t) ?? 1) > 1);
  return { score: sharedOnly ? Math.min(score, 0.55) : score, sharedOnly };
}

/**
 * Greedily clear the oldest bills first with the amount received.
 *
 * Oldest-first is what collections teams do by hand and what the existing
 * manual reconciliation screen's auto-allocate does, so the two agree.
 */
function suggestAllocations(
  amount: number,
  openInvoices: MatchCustomer["openInvoices"]
): { allocations: InvoiceSuggestion[]; exact: boolean } {
  const sorted = [...openInvoices].sort(
    (a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime()
  );

  // Prefer a single bill whose outstanding equals the credit exactly — that
  // is the common case (customer pays one invoice) and it is unambiguous.
  const exactOne = sorted.find((i) => Math.abs(i.outstanding - amount) < 0.01);
  if (exactOne) {
    return {
      allocations: [
        { invoiceId: exactOne.id, invoiceNumber: exactOne.invoiceNumber, outstanding: exactOne.outstanding, allocate: amount },
      ],
      exact: true,
    };
  }

  const allocations: InvoiceSuggestion[] = [];
  let remaining = amount;
  for (const inv of sorted) {
    if (remaining <= 0.01) break;
    const take = Math.min(remaining, inv.outstanding);
    if (take > 0.01) {
      allocations.push({ invoiceId: inv.id, invoiceNumber: inv.invoiceNumber, outstanding: inv.outstanding, allocate: round2(take) });
      remaining -= take;
    }
  }

  // "Exact" means the credit lands on bill boundaries: every bill it touches
  // is cleared in full, and nothing is left over. A part payment against one
  // large bill uses up the whole credit too, but that is not evidence of
  // anything — treating it as a match would make every customer with a big
  // unpaid bill look like the payer of every small credit.
  const clearsEveryBillItTouches = allocations.every(
    (a) => Math.abs(a.allocate - a.outstanding) < 0.01
  );
  const exact = allocations.length > 0 && remaining <= 0.01 && clearsEveryBillItTouches;
  return { allocations, exact };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function matchTransactions(
  txns: BankTxn[],
  customers: MatchCustomer[],
  /** reference (uppercased) -> existing payment id, to catch re-uploads. */
  existingReferences: Map<string, string>
): MatchedTxn[] {
  const freq = buildTokenFrequency(customers);

  return txns.map((txn) => {
    const dupId = txn.reference ? existingReferences.get(txn.reference.toUpperCase()) ?? null : null;

    type Scored = MatchCandidate & { exact: boolean; sharedOnly: boolean };
    const scored: Scored[] = [];

    for (const c of customers) {
      // A customer code quoted in the narration is deliberate and beats a
      // fuzzy name hit — someone typed it in on purpose.
      const codeHit =
        c.customerCode && c.customerCode.length >= 4 &&
        txn.narration.toUpperCase().includes(c.customerCode.toUpperCase());

      const { score, sharedOnly } = codeHit
        ? { score: 0.95, sharedOnly: false }
        : nameScore(c.businessName, txn.narration, freq);
      if (score <= 0) continue;

      const { exact } = suggestAllocations(txn.amount, c.openInvoices);
      scored.push({
        customerId: c.id,
        businessName: c.businessName,
        confidence: score,
        reason: codeHit ? `Customer code ${c.customerCode} is in the narration` : "Name appears in the narration",
        exact,
        sharedOnly,
      });
    }

    // Among candidates the narration cannot tell apart, the amount can: one
    // whose bills the credit clears exactly is the likelier payer. This is
    // what a human does with the same two options in front of them.
    for (const s of scored) {
      if (s.exact && s.confidence < 0.95) {
        s.confidence = Math.min(s.confidence + 0.15, 0.9);
        s.reason = `${s.reason}, and the amount clears a bill exactly`;
      }
    }

    scored.sort((a, b) => b.confidence - a.confidence);

    // Still too close to call: say so rather than picking one. 0.08 covers
    // the gap a single exact-amount boost opens, so a genuine discriminator
    // survives while a coin-flip does not. The scores stay as they are —
    // lowering the leader's below its own runner-up would read as broken —
    // and the ambiguity is carried as its own flag instead.
    const ambiguous =
      scored.length > 1 && scored[0].confidence - scored[1].confidence < 0.08;
    if (ambiguous) {
      // Two customers genuinely recorded under the same name is a different
      // problem from two different names that both fit, and saying "could be
      // X or X" would just look broken.
      const sameName = scored[0].businessName === scored[1].businessName;
      scored[0] = {
        ...scored[0],
        reason: sameName
          ? `Two customers are recorded as ${scored[0].businessName} — pick the right one`
          : `Could be ${scored[0].businessName} or ${scored[1].businessName} — the narration does not say which`,
      };
    }

    const best = scored[0] ?? null;
    const cust = best ? customers.find((c) => c.id === best.customerId) : undefined;
    const { allocations, exact } = cust
      ? suggestAllocations(txn.amount, cust.openInvoices)
      : { allocations: [], exact: false };

    return {
      ...txn,
      duplicateOfPaymentId: dupId,
      best: best ? { customerId: best.customerId, businessName: best.businessName, confidence: best.confidence, reason: best.reason } : null,
      alternatives: scored.slice(1, 4).map((s) => ({ customerId: s.customerId, businessName: s.businessName, confidence: s.confidence, reason: s.reason })),
      suggestedAllocations: allocations,
      exactInvoiceMatch: exact,
      ambiguous,
      unallocated: round2(Math.max(txn.amount - allocations.reduce((s, a) => s + a.allocate, 0), 0)),
      disputedExactMatch:
        cust?.disputedInvoices?.find((d) => Math.abs(d.outstanding - txn.amount) < 0.01) ?? null,
    };
  });
}

/** Review screens group on this: anything below "high" wants a human look. */
export function confidenceBand(m: MatchedTxn): "duplicate" | "high" | "low" | "none" {
  if (m.duplicateOfPaymentId) return "duplicate";
  if (!m.best) return "none";
  if (m.ambiguous) return "low";
  return m.best.confidence >= 0.8 ? "high" : "low";
}
