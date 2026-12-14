// The integrations gallery.
//
// Clicking a platform here sets up the connection and shows the steps for
// that platform specifically. A generic "paste this URL somewhere" screen
// is the thing people bounce off — the menu path in their own software is
// what they actually need.
//
// Everything here routes through one of two mechanisms that already exist:
// an inbound URL (they push to us) or the public API (their developer
// pulls). Nothing needs us to register an app with each vendor, so these
// work today rather than after someone's review queue.

export type SetupStep = { text: string; note?: string };

export type IntegrationKind =
  | "inbound" // we give them a URL to paste
  | "builtin" // already part of the product (file import)
  | "api"; // for their developer

export type Integration = {
  slug: string;
  name: string;
  category: "CRM" | "Accounting" | "Automation" | "Banking" | "Other";
  /** One line: what connecting this actually gets you. */
  summary: string;
  kind: IntegrationKind;
  /** For inbound ones: what the payloads should create. */
  creates?: "CUSTOMER" | "INVOICE";
  /** Where this goes instead, for builtin ones. */
  href?: string;
  steps: SetupStep[];
  /** Stated plainly rather than discovered halfway through setup. */
  requirement?: string;
  /**
   * When set, this platform also has a one-click OAuth connect (pulling
   * contacts via its API) in addition to the webhook steps below — see
   * src/lib/hubspot-oauth.ts / zoho-oauth.ts. Shown as the recommended path;
   * the webhook steps stay available underneath for push-based/real-time
   * setups and for anyone already using one.
   */
  oauthProvider?: "HUBSPOT" | "ZOHO";
  /**
   * Marks the "Customer list from any CRM" entry as the single front door
   * for bringing customer data in — CSV upload and CRM connect side by
   * side, rather than someone having to find the right card among several.
   * Rendered by ImportHubBody in the integrations page instead of the
   * generic builtin numbered-steps body. See ImportHubBody for the CRM
   * logos and import-type list this adds.
   */
  importHub?: boolean;
};

const PASTE_URL: SetupStep = {
  text: "Paste the URL shown here as the destination, with method POST.",
};
const SEND_TEST: SetupStep = {
  text: "Send one test record, then come back here and map its fields.",
  note: "Nothing is created until you have mapped the fields and switched the connection on.",
};

export const INTEGRATIONS: Integration[] = [
  {
    slug: "zapier",
    name: "Zapier",
    category: "Automation",
    summary: "Reaches thousands of apps. The easiest route if your platform is not listed here.",
    kind: "inbound",
    creates: "CUSTOMER",
    steps: [
      { text: "In Zapier, create a Zap and choose your own app as the trigger — for example a new row, a new deal, or a new form submission." },
      { text: 'Add an action and search for "Webhooks by Zapier", then choose "POST".' },
      PASTE_URL,
      { text: 'Set Payload Type to "json" and add the fields you want to send.' },
      SEND_TEST,
    ],
    requirement: "Works with every HubSpot plan and most other apps, but the Webhooks step itself needs a paid Zapier plan.",
  },
  {
    slug: "make",
    name: "Make (Integromat)",
    category: "Automation",
    summary: "Same idea as Zapier, often cheaper for high volumes.",
    kind: "inbound",
    creates: "CUSTOMER",
    steps: [
      { text: "Create a scenario and add your source app as the first module." },
      { text: 'Add an "HTTP → Make a request" module after it.' },
      PASTE_URL,
      { text: "Set the method to POST and the body type to JSON." },
      SEND_TEST,
    ],
  },
  {
    slug: "n8n",
    name: "n8n",
    category: "Automation",
    summary: "Self-hosted automation. No per-task cost once you run it yourself.",
    kind: "inbound",
    creates: "CUSTOMER",
    steps: [
      { text: "Add your source node, then an HTTP Request node after it." },
      { text: "Set Method to POST." },
      PASTE_URL,
      { text: "Set Body Content Type to JSON and map your fields into it." },
      SEND_TEST,
    ],
  },
  {
    slug: "hubspot",
    name: "HubSpot",
    category: "CRM",
    summary: "Push contacts or companies here as customers when they reach a stage in your pipeline.",
    kind: "inbound",
    creates: "CUSTOMER",
    oauthProvider: "HUBSPOT",
    requirement:
      "This step (a webhook workflow action) needs Data Hub Professional or Enterprise (previously called Operations Hub) — on a lower plan it does not appear at all. The one-click connect above works on every HubSpot plan instead, so use that unless you specifically want push-based, real-time delivery and already have the plan for it.",
    steps: [
      { text: "In HubSpot, go to Automation → Workflows and open or create a workflow." },
      { text: 'Click the + icon to add an action, and under "Data ops" choose "Send a webhook".' },
      { text: "Set the Method to POST." },
      { text: "Paste the URL shown here.", note: "HubSpot only accepts https URLs." },
      { text: 'Choose "Include all properties", or "Customize request body" to send only the fields you need.' },
      SEND_TEST,
    ],
  },
  {
    slug: "zoho",
    name: "Zoho CRM / Books",
    category: "CRM",
    summary: "Send accounts as customers, or invoices as they are raised.",
    kind: "inbound",
    creates: "INVOICE",
    oauthProvider: "ZOHO",
    steps: [
      { text: "In Zoho, open Setup → Automation → Workflow Rules." },
      { text: "Create a rule on the module you want — Accounts, Contacts or Invoices." },
      { text: 'Add an instant action of type "Webhook".' },
      PASTE_URL,
      { text: "Choose the fields to send in the body." },
      SEND_TEST,
    ],
  },
  {
    slug: "shopify",
    name: "Shopify",
    category: "Other",
    summary: "Turn orders into invoices for buyers you bill on credit.",
    kind: "inbound",
    creates: "INVOICE",
    steps: [
      { text: "In Shopify admin, go to Settings → Notifications → Webhooks." },
      { text: 'Create a webhook for the event you want, such as "Order creation".' },
      { text: "Set the format to JSON." },
      PASTE_URL,
      SEND_TEST,
    ],
  },
  {
    slug: "google-forms",
    name: "Google Forms / Sheets",
    category: "Other",
    summary: "Turn a form submission or a new sheet row into a customer.",
    kind: "inbound",
    creates: "CUSTOMER",
    steps: [
      { text: "In the sheet, open Extensions → Apps Script." },
      { text: "Add a function that posts the new row, using UrlFetchApp.fetch with the URL shown here." },
      { text: 'Add a trigger for "On form submit" or "On change".' },
      SEND_TEST,
    ],
    requirement: "Needs a few lines of Apps Script. Zapier does the same thing with no code.",
  },
  {
    slug: "tally",
    name: "Tally",
    category: "Accounting",
    summary: "Import sales vouchers exported from TallyPrime as XML.",
    kind: "builtin",
    href: "/dashboard/invoices/import",
    steps: [
      { text: "In TallyPrime, open the Day Book or Sales Register for the period you want." },
      { text: "Press Ctrl+E to export, and choose XML as the format." },
      { text: "Upload that file on the invoice import screen." },
    ],
    requirement:
      "Automatic sync is not available. Tally's gateway only listens on the computer it runs on, so live sync needs software installed there — see the note on this page.",
  },
  {
    slug: "tally-busy-export",
    name: "Export to Tally / Busy",
    category: "Accounting",
    summary: "Send your customers, invoices and payments the other way — out of DuesPilot and into your Tally or Busy books.",
    kind: "builtin",
    href: "/dashboard/settings/erp-export",
    steps: [
      { text: "Pick a date range on the export page and download the Tally XML or Busy Excel file." },
      { text: "In TallyPrime: Gateway of Tally → Import Data → XML, and select the downloaded file." },
      { text: "In Busy: Administration → Data Export/Import → Import Masters/Vouchers from Excel, then map the columns." },
      { text: "For Tally specifically, the same page also offers an optional automatic-sync script you run on your own computer instead of downloading each time." },
    ],
    requirement:
      "Growth plan and above. The manual download is a one-way file export, not a live sync — Tally and Busy only listen on the computer they run on, with no cloud API either one exposes to outside apps. The optional automatic-sync script works around this for Tally only, by running locally on that same computer.",
  },
  {
    slug: "customer-list",
    name: "Import customers",
    category: "CRM",
    summary: "Bring your existing customer data into DuesPilot — upload a file or connect your CRM directly.",
    kind: "builtin",
    href: "/dashboard/customers/import",
    importHub: true,
    steps: [
      { text: "In your CRM, export contacts or companies as CSV — every CRM can do this, including on free plans." },
      { text: "Upload it on the customer import screen." },
      { text: "Match their column names to ours — it guesses most of them for you." },
    ],
    requirement:
      "Include your own ID or customer code if the export has one: a second import of the same file then skips what is already here instead of creating duplicates.",
  },
  {
    slug: "busy-marg-vyapar",
    name: "Busy, Marg, Vyapar & others",
    category: "Accounting",
    summary: "Any accounting software that can export a spreadsheet.",
    kind: "builtin",
    href: "/dashboard/invoices/import",
    steps: [
      { text: "Export your sales register or outstanding report as CSV or Excel." },
      { text: "Upload it on the invoice import screen." },
      { text: "Match their column names to ours — it guesses most of them for you." },
    ],
  },
  {
    slug: "bank-statement",
    name: "Bank statement",
    category: "Banking",
    summary: "Match received payments against open bills instead of keying them in.",
    kind: "builtin",
    href: "/dashboard/reconciliation/bank-import",
    steps: [
      { text: "Download your account statement from netbanking as CSV or Excel." },
      { text: "Upload it on the bank import screen." },
      { text: "Review what it matched, then record the ones you are happy with." },
    ],
    requirement: "Export from netbanking rather than saving a PDF — PDFs cannot be read reliably.",
  },
  {
    slug: "custom",
    name: "Your own software",
    category: "Other",
    summary: "Anything that can send an HTTP request, or a developer who wants full read and write.",
    kind: "api",
    steps: [
      { text: "For sending data in: create an inbound connection and POST JSON to its URL." },
      { text: "For reading and writing: create an API key and use the REST endpoints." },
      { text: "To be told when something changes here: add a webhook endpoint." },
    ],
  },
];

export const CATEGORIES: Integration["category"][] = ["Automation", "CRM", "Accounting", "Banking", "Other"];

export function findIntegration(slug: string): Integration | undefined {
  return INTEGRATIONS.find((i) => i.slug === slug);
}
