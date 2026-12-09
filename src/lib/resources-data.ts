export type Article = {
  slug: string;
  category: string;
  title: string;
  description: string;
  readTime: string;
  body: string[];
};

export const categories = [
  "MSME Payment Management",
  "Invoice Management",
  "Accounts Receivable",
  "Cash-Flow Management",
  "Payment Follow-Up Strategies",
  "Business Finance Operations",
];

export const articles: Article[] = [
  {
    slug: "reduce-overdue-invoices-msme",
    category: "MSME Payment Management",
    title: "5 Practical Ways Indian MSMEs Can Reduce Overdue Invoices",
    description:
      "Simple process changes — from credit terms to structured follow-up — that help MSMEs reduce how long invoices stay unpaid.",
    readTime: "6 min read",
    body: [
      "For most Indian MSMEs selling on credit, overdue invoices are less about customers refusing to pay and more about process gaps — unclear credit terms, inconsistent follow-up, and no visibility into which accounts need attention first.",
      "Start by formalising payment terms in writing on every invoice and purchase order, even for long-standing customers. Ambiguity about 'the usual 30 days' is one of the most common causes of informal delay.",
      "Second, build a weekly rhythm for reviewing receivables ageing, rather than only looking at outstanding amounts at month-end. Catching an invoice at 10 days overdue is far easier to resolve than at 60 days overdue.",
      "Third, standardise your reminder cadence — for example, a reminder three days before the due date, on the due date, and then escalating reminders at 7, 15 and 30 days overdue. Consistency matters more than tone.",
      "Fourth, document every customer commitment, especially promise-to-pay dates, so your team can follow up on broken promises rather than re-starting the conversation from scratch.",
      "Finally, separate genuine disputes from delay tactics early. A documented dispute process with clear categories (quantity, quality, rate) prevents disputes from being used as an indefinite reason not to pay.",
    ],
  },
  {
    slug: "invoice-ageing-report-guide",
    category: "Invoice Management",
    title: "How to Read and Act on an Invoice Ageing Report",
    description:
      "A plain-language guide to ageing buckets, what they mean for your cash position, and what action each bucket calls for.",
    readTime: "5 min read",
    body: [
      "An invoice ageing report groups your outstanding invoices by how long they've been due — typically buckets like 0-15 days, 16-30 days, 31-60 days and 60+ days overdue.",
      "The 0-15 day bucket usually reflects normal payment cycle variation and needs only a standard reminder. The 16-30 day bucket is where a phone call, not just an email, tends to be more effective.",
      "Invoices in the 31-60 day bucket deserve a named owner on your accounts team and a documented next action — whether that's a structured follow-up call, a site visit, or flagging a possible dispute.",
      "The 60+ day bucket is where most businesses should assess whether a dispute, a cash-flow issue on the customer's side, or a credit-limit breach is at play, and adjust future credit terms accordingly.",
      "Reviewing the ageing report by customer, not just in aggregate, usually reveals that a small number of accounts make up a disproportionate share of your overdue amount — these are the accounts worth prioritising first.",
    ],
  },
  {
    slug: "payment-reminder-templates-that-work",
    category: "Payment Follow-Up Strategies",
    title: "Writing Payment Reminders That Get Replies, Not Silence",
    description:
      "What separates a reminder that gets a response from one that gets ignored — tone, specificity and timing.",
    readTime: "4 min read",
    body: [
      "A payment reminder that simply says 'please pay at the earliest' is easy to ignore because it's generic. Reminders that reference the specific invoice number, amount and due date are harder to set aside.",
      "Tone matters as much as content. A pre-due-date reminder should read as a helpful heads-up, not a warning — something like a short note confirming the invoice and due date, with contact details for any query.",
      "Once an invoice is overdue, acknowledge that directly rather than repeating the same soft language. State the number of days overdue and ask for a specific response — a payment date, or a reason for delay.",
      "Always make it easy for the customer to raise a dispute if one genuinely exists, rather than leaving them to just not respond. A simple 'let us know if there's a discrepancy with this invoice' line does this.",
      "Finally, track what actually works. If WhatsApp reminders get faster responses than email for a given customer segment, let your reminder scheduling reflect that rather than using one channel for everyone.",
    ],
  },
];
