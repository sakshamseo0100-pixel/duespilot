// Single source of truth for the site's public URL — used by the root
// layout's metadataBase/OG tags, sitemap.ts and robots.ts so they can never
// drift apart again. Defaults to the domain actually attached to the
// Vercel project today; once a custom domain (e.g. duespilot.in) is
// verified and attached in Vercel, set SITE_URL in the environment and
// every one of these updates from this one place.
export const SITE_URL = process.env.SITE_URL ?? "https://duespilot-nine.vercel.app";
