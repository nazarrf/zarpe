-- v5: activity log (who changed what), purchase orders, and the company profile
-- printed on invoices. NOT YET APPLIED to the live project. Additive only, safe to re-run.
-- Run v4-money-deadlines.sql first.

-- ── Activity log ─────────────────────────────────────────────────────────
-- Written only by triggers, so nobody can edit or fake history from the app.
create table if not exists public.activity (
  id         bigint generated always as identity primary key,
  org_id     uuid not null references public.orgs(id) on delete cascade,
  user_id    uuid default auth.uid(),
  email      text,
  entity     text not null,            -- unit, shipment, document, share, invite, purchase_order
  entity_id  uuid,
  label      text,                     -- VIN, BL number, file name… so the log reads well after a delete
  action     text not null,            -- created, changed, deleted
  changes    jsonb,                    -- {"field": [old, new]} for changes
  created_at timestamptz not null default now()
);
create index if not exists activity_org_idx on public.activity (org_id, created_at desc);
create index if not exists activity_entity_idx on public.activity (entity_id, created_at desc);

alter table public.activity enable row level security;
do $$ begin
  create policy "members read" on public.activity for select to authenticated using (public.is_member(org_id));
exception when duplicate_object then null; end $$;
-- No insert/update/delete policy: only the trigger below (security definer) writes.

create or replace function public.log_activity() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  r jsonb := to_jsonb(coalesce(new, old));
  o jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  n jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  diff jsonb := '{}'::jsonb;
  k text;
  skip text[] := array['id','org_id','created_at','status_at','source_row'];
begin
  if tg_op = 'UPDATE' then
    for k in select jsonb_object_keys(n) loop
      if not (k = any(skip)) and (o -> k) is distinct from (n -> k) then
        diff := diff || jsonb_build_object(k, jsonb_build_array(o -> k, n -> k));
      end if;
    end loop;
    if diff = '{}'::jsonb then return null; end if;
  end if;
  insert into public.activity (org_id, email, entity, entity_id, label, action, changes)
  values (
    (r ->> 'org_id')::uuid,
    (select auth.jwt() ->> 'email'),
    tg_argv[0],
    (r ->> 'id')::uuid,
    coalesce(r ->> 'vin', r ->> 'ref', r ->> 'name', r ->> 'client', r ->> 'email', r ->> 'number'),
    case tg_op when 'INSERT' then 'created' when 'UPDATE' then 'changed' else 'deleted' end,
    case when tg_op = 'UPDATE' then diff end
  );
  return null;
end $$;

do $$
declare t text[];
begin
  foreach t slice 1 in array array[
    array['units','unit'], array['shipments','shipment'], array['unit_docs','document'],
    array['shares','share'], array['org_invites','invite'], array['purchase_orders','purchase_order']
  ] loop
    if to_regclass('public.' || t[1]) is not null then
      execute format('drop trigger if exists log_activity on public.%I', t[1]);
      execute format('create trigger log_activity after insert or update or delete on public.%I for each row execute function public.log_activity(%L)', t[1], t[2]);
    end if;
  end loop;
end $$;

-- ── Purchase orders to suppliers ─────────────────────────────────────────
create table if not exists public.purchase_orders (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.orgs(id) on delete cascade,
  number      text not null,
  supplier    text not null,
  status      text not null default 'draft' check (status in ('draft','sent','confirmed','received','cancelled')),
  order_date  date not null default current_date,
  pickup_at   text,                    -- yard or address where the units are collected
  terms       text,
  notes       text,
  lines       jsonb not null default '[]'::jsonb,   -- [{"description","qty","price","vins":[]}]
  created_at  timestamptz not null default now(),
  unique (org_id, number)
);
alter table public.purchase_orders enable row level security;
do $$ begin
  create policy "members all" on public.purchase_orders for all to authenticated
    using (public.is_member(org_id)) with check (public.is_member(org_id));
exception when duplicate_object then null; end $$;

drop trigger if exists log_activity on public.purchase_orders;
create trigger log_activity after insert or update or delete on public.purchase_orders
  for each row execute function public.log_activity('purchase_order');

-- ── Company profile for invoices (legal name, address, tax id, bank, terms) ──
alter table public.orgs add column if not exists profile jsonb not null default '{}'::jsonb;
