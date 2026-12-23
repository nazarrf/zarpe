-- v4: cost per unit (estimate vs actual), sale price, supplier payments, client payments received, and shipment deadlines.
-- NOT YET APPLIED to the live project. Additive only, safe to re-run.
-- The app already works without it: these fields just can't be saved until it runs.

-- Cost lines per unit, e.g. {"inland": {"est": 900, "act": 1050}, "freight": {"est": 2400}}.
-- Keys: purchase, inland, freight, fees, repairs, other. Purchase falls back to units.cost.
alter table public.units add column if not exists costs jsonb not null default '{}'::jsonb;
alter table public.units add column if not exists sale_price numeric(12,2);

-- Payments to the supplier for this unit, e.g. [{"date": "2026-12-01", "amount": 2500, "ref": "Wire 4471"}].
alter table public.units add column if not exists payments jsonb not null default '[]'::jsonb;

-- Payments received from the client for this unit, same shape as payments.
alter table public.units add column if not exists received jsonb not null default '[]'::jsonb;

-- Last day to deliver to the terminal, and when free time at destination ends.
alter table public.shipments add column if not exists cutoff date;
alter table public.shipments add column if not exists free_until date;

-- client_portal() lists columns explicitly, so cost and sale price stay private to the team.
