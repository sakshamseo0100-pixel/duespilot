// The 12 steps of the first-time interactive product tour. Each step names
// a real route and a real, stable element to spotlight there — never a
// fragile text/class selector, per data-tour attributes added directly to
// the Sidebar, Topbar and a couple of page components.
//
// `target.primary` is used when it exists and is actually visible (the
// desktop/tablet sidebar, which Tailwind hides below the `lg` breakpoint);
// `target.fallback` is used otherwise (the mobile case) and must therefore
// always be present and visible at every breakpoint. A couple of steps have
// no sidebar-link equivalent at all (Payments, Reconciliation both live on
// the same Reconciliation page) — those just set `fallback` to the real
// content card in question, which stacks to full width on mobile too.

export type TourStep = {
  id: string;
  title: string;
  body: string;
  route: string;
  target: { primary?: string; fallback: string };
};

export const TOUR_STEPS: TourStep[] = [
  {
    id: "overview",
    title: "Dashboard Overview",
    body: "This is your DuesPilot dashboard. Get a quick overview of outstanding receivables, overdue payments, collections performance and important activities.",
    route: "/dashboard",
    target: { fallback: '[data-tour="dashboard-stats"]' },
  },
  {
    id: "customers",
    title: "Customers",
    body: "Manage your business customers in one place. Open a customer profile to view invoices, payment history, follow-ups, disputes and other activities.",
    route: "/dashboard/customers",
    target: { primary: '[data-tour="nav-customers"]', fallback: '[data-tour="page-title"]' },
  },
  {
    id: "invoices",
    title: "Invoices",
    body: "Upload and manage your invoices. Track unpaid, partially paid, overdue and completed invoices.",
    route: "/dashboard/invoices",
    target: { primary: '[data-tour="nav-invoices"]', fallback: '[data-tour="page-title"]' },
  },
  {
    id: "payments",
    title: "Payments",
    body: "Record customer payments, including full and partial payments, and maintain accurate payment records.",
    route: "/dashboard/reconciliation",
    target: { fallback: '[data-tour="reconciliation-record-payment"]' },
  },
  {
    id: "collections",
    title: "Collections Worklist",
    body: "Identify which customer accounts require attention. Organise collection activities and track the next action for each customer.",
    route: "/dashboard/collections",
    target: { primary: '[data-tour="nav-collections"]', fallback: '[data-tour="page-title"]' },
  },
  {
    id: "followups",
    title: "Payment Follow-ups",
    body: "Manage customer follow-ups, record conversations and track promised payment dates.",
    route: "/dashboard/followups",
    target: { primary: '[data-tour="nav-followups"]', fallback: '[data-tour="page-title"]' },
  },
  {
    id: "reminders",
    title: "Reminders",
    body: "Manage payment reminder activities and review their status here — including whether email delivery is actually configured for your account.",
    route: "/dashboard/reminders",
    target: { primary: '[data-tour="nav-reminders"]', fallback: '[data-tour="page-title"]' },
  },
  {
    id: "reconciliation",
    title: "Reconciliation",
    body: "Match recorded payments against outstanding invoices and monitor remaining balances.",
    route: "/dashboard/reconciliation",
    target: { fallback: '[data-tour="reconciliation-payment-history"]' },
  },
  {
    id: "disputes",
    title: "Disputes",
    body: "Record invoice disputes, assign responsibility and track resolution progress.",
    route: "/dashboard/disputes",
    target: { primary: '[data-tour="nav-disputes"]', fallback: '[data-tour="page-title"]' },
  },
  {
    id: "reports",
    title: "Reports",
    body: "Review receivables ageing, collection activity and payment performance to understand how your business is performing.",
    route: "/dashboard/reports",
    target: { primary: '[data-tour="nav-reports"]', fallback: '[data-tour="page-title"]' },
  },
  {
    id: "settings",
    title: "Settings and Account",
    body: "Click your avatar for My Profile, organisation settings and your subscription. The sun/moon icon next to it switches light and dark mode.",
    route: "/dashboard/settings",
    // Settings and My Profile live in the avatar menu in the top bar.
    target: { primary: '[data-tour="account-menu"]', fallback: '[data-tour="page-title"]' },
  },
  {
    id: "support",
    title: "Help & Support",
    body: "Need assistance? Raise a support ticket and our team can help you resolve your issue.",
    route: "/dashboard/support",
    target: { primary: '[data-tour="nav-support"]', fallback: '[data-tour="page-title"]' },
  },
];
