# Zarpe (export tracker)

Web app for equipment exporters to track every unit (reefer trailers, dry vans, trucks) by VIN, from purchase to the destination port. Built for JES International Group (Miami); being turned into a paid product for other exporters.

The owner is non-technical: keep explanations short and plain, and do the work rather than giving instructions.

## Live

- App: https://export-tracker-xi.vercel.app
- Vercel: team `team_AMySMD28Nw70rwvyUuvpIrvj`, project `prj_Z1r9XE50EAFsNcS2mrnUHZizTdsx` (name `export-tracker`). Deploy with production target, Node 22.x, framework nextjs.
- Supabase project id `fplsndjahntfglylztji` (us-east-1). Free tier: it pauses after about a week idle; restore it before database work.
- Environment variables are set on Vercel: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`. Copy them into `.env.local` for local work (see `.env.example`).

## Stack

Next.js 14 App Router, TypeScript, Tailwind 3, Supabase (auth, Postgres with row-level security, storage bucket `unit-docs`), lucide-react, date-fns, read-excel-file. Fonts are self-hosted with @fontsource (Karla body, Spectral headings) because builds can't reach Google Fonts.

## Layout

- `app/page.tsx`: public sales page (English and Spanish, pricing, free trial button).
- `app/(app)/`: the signed-in app. `layout.tsx` handles sign-in, joining a company by invite, and wraps pages in `PlanGate` (trial countdown and lock).
  - `dashboard` (Overview), `units`, `shipments`, `clients`, `settings`, `billing`.
- `app/s/[token]/page.tsx`: client status page, Spanish by default, reads the `client_portal` database function. Never shows cost, supplier, invoice or notes.
- `components/`: `AppShell` (top menu and search), `UnitDrawer`, `ShipmentDrawer`, `ImportModal` (any spreadsheet with column matching), `Modals` (update by VIN, clean up statuses, shipment dialogs), `ui.tsx`.
- `lib/`: `api.ts` (all database calls), `store.tsx` (app state), `importPagos.ts` (JES's own PAGOS A PROVEEDOR sheet), `importGeneric.ts` (any other sheet), `config.ts` (plans, prices, contact email, Stripe links), `labels.ts` (statuses), `vin.ts` (VIN check digit).
- `supabase/*.sql`: the database setup, already applied to the live project, kept for reference.
- `scripts/make-demo.ts` and `public/demo*.json`: demo data for local screenshots only. Never deploy `public/demo*.json` or `data/`.

## Design

Bloomberg-terminal look (owner asked for it on 2026-12-23): black canvas `#000`, panels `#0A0A0A` (`bg-panel`, never `bg-white`), lines `#262626`, ink `#E8E8E8`, amber accent `#FF9F1C` (`route`, `brand-600`; text on amber is `text-onbrand`, black). Green `emerald` is good, red `rose` is bad. IBM Plex Sans for text, IBM Plex Mono for headings, figures, VINs and table headers (`font-serif` now maps to the mono, kept for the big figures). Square corners. Number keys 1 to 9 switch screens, `A` opens Ask AI, `/` focuses search. Colors live in `tailwind.config.ts`; the slate/amber/sky/violet/emerald/rose scales are inverted there so low numbers are dark tints and high numbers are light text.

## AI

- `app/api/ai/read` (document reader) and `app/api/ai/ask` (Ask Zarpe) call Claude (`claude-opus-5-6`, structured outputs, server-side fallbacks) with the server-only `ANTHROPIC_API_KEY`. Without the key they answer "AI is not switched on yet" (demo mode returns canned answers from `lib/ai/demo.ts`).
- Both routes check the Supabase session token. The assistant gets a compact copy of what the person already sees (`lib/ai/client.ts` `summarize`), never database access. Changes it suggests, and drafts from documents, are applied only after the person confirms.

## Business

- Plans in `lib/config.ts`: Starter $149/month, Team $299/month, 14-day free trial.
- `orgs.plan` is `trial`, `starter`, `team` or `founder`. JES is `founder` (free). A database trigger stops customers changing their own plan.
- Stripe is not connected yet. Once the owner has a Stripe account: create Payment Links for both plans, put them in `NEXT_PUBLIC_STRIPE_STARTER_LINK` / `NEXT_PUBLIC_STRIPE_TEAM_LINK`, and add a webhook that sets `orgs.plan` from `client_reference_id` (the org id).

## Open items

- Supabase Auth Site URL must be `https://export-tracker-xi.vercel.app`, otherwise confirmation emails link to localhost.
- Most JES units still show "Purchased"; the owner should run Clean up statuses.
- Starter's 3-member limit and owner-only invites are in the app; `supabase/v3-invites.sql` enforces them in the database but is not applied yet.
- `ZZ TEST ORG` in the database is test data and can be deleted with the owner's OK.

## Local testing

`npm install`, then `npm run dev`. For a demo with fake data and no sign-in: `NEXT_PUBLIC_DEMO=1 npm run dev` (needs `public/demo.json`).
