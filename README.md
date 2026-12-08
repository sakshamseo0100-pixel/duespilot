# DuesPilot

Receivables management & operations platform for Indian MSMEs — marketing website + interactive
demo dashboard, built with Next.js (App Router), TypeScript, Tailwind CSS v4 and Recharts.

## Getting started

```bash
npm install
npm run dev
```

Open http://localhost:3000.

## Structure

- `src/app` — all routes (marketing pages + `/dashboard/*` + `/api/demo-request`)
- `src/components` — shared UI (`ui/`), layout (`layout/`), marketing sections (`marketing/`),
  dashboard chrome and data context (`dashboard/`)
- `src/lib` — mock data generators, solutions/resources content, formatting utilities, CSV export
- `docs/` — proposed database schema and deployment/configuration notes for turning this into a
  production system

## Important

The dashboard at `/dashboard` runs entirely on generated, in-memory **demo data** — nothing is
persisted, no messages are actually sent, and there is no real authentication. See
`docs/DEPLOYMENT.md` for exactly what's real vs. illustrative, and what's needed to go to
production.
