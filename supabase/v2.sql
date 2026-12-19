-- Export Tracker v2: shipments, documents, team invites, client portal.
-- Additive only (no drops), safe to re-run.

-- ── Member emails (team list + "who changed this") ───────────────────────
alter table public.org_members add column if not exists email text;
update public.org_members m set email = u.email
  from auth.users u where u.id = m.user_id and m.email is null;

-- ── Shipments (one Bill of Lading / booking, many units) ─────────────────
create table if not exists public.shipments (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.orgs(id) on delete cascade,
  ref         text not null check (length(trim(ref)) > 0),   -- BL or booking number
  client      text,
  carrier     text,                                          -- shipping line / forwarder
  vessel      text,
  origin_port text,
  dest_port   text,
  etd         date,
  eta         date,
  status      text not null default 'booked' check (status in ('booked','loading','sailed','arrived')),
  notes       text,
  created_at  timestamptz not null default now(),
  unique (org_id, ref)
);
create index if not exists shipments_org_idx on public.shipments (org_id, created_at desc);

alter table public.units add column if not exists shipment_id uuid references public.shipments(id) on delete set null;
create index if not exists units_shipment_idx on public.units (shipment_id);

alter table public.shipments enable row level security;
do $$ begin
  create policy "members all" on public.shipments for all to authenticated
    using (public.is_member(org_id)) with check (public.is_member(org_id));
exception when duplicate_object then null; end $$;

-- ── Documents per unit (title, BL, photos…) ──────────────────────────────
create table if not exists public.unit_docs (
  id         uuid primary key default gen_random_uuid(),
  org_id     uuid not null references public.orgs(id) on delete cascade,
  unit_id    uuid not null references public.units(id) on delete cascade,
  kind       text not null default 'other' check (kind in ('title','bl','photo','invoice','other')),
  name       text not null,
  path       text not null unique,          -- <org_id>/<unit_id>/<random>-<name> in bucket unit-docs
  size       int,
  user_id    uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists unit_docs_unit_idx on public.unit_docs (unit_id, created_at desc);

alter table public.unit_docs enable row level security;
do $$ begin
  create policy "members all" on public.unit_docs for all to authenticated
    using (public.is_member(org_id)) with check (public.is_member(org_id));
exception when duplicate_object then null; end $$;

-- ── Team invites ─────────────────────────────────────────────────────────
create table if not exists public.org_invites (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.orgs(id) on delete cascade,
  email       text not null check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  role        text not null default 'member' check (role in ('owner','member')),
  invited_by  uuid default auth.uid(),
  accepted_at timestamptz,
  created_at  timestamptz not null default now(),
  unique (org_id, email)
);
alter table public.org_invites enable row level security;
do $$ begin
  create policy "members all" on public.org_invites for all to authenticated
    using (public.is_member(org_id)) with check (public.is_member(org_id));
exception when duplicate_object then null; end $$;

-- Joins every company that invited the signed-in user's email. Returns one org id (or null).
create or replace function public.accept_invites() returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_email text := lower(auth.jwt() ->> 'email'); v_org uuid; r record;
begin
  if v_uid is null or v_email is null then return null; end if;
  for r in select * from public.org_invites where lower(email) = v_email and accepted_at is null loop
    insert into public.org_members (org_id, user_id, role, email) values (r.org_id, v_uid, r.role, v_email)
      on conflict (org_id, user_id) do nothing;
    update public.org_invites set accepted_at = now() where id = r.id;
  end loop;
  select org_id into v_org from public.org_members where user_id = v_uid order by created_at limit 1;
  return v_org;
end $$;
revoke all on function public.accept_invites() from public, anon;
grant execute on function public.accept_invites() to authenticated;

-- create_org now records the owner's email too.
create or replace function public.create_org(p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_org uuid; v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'not signed in'; end if;
  select org_id into v_org from public.org_members where user_id = v_uid limit 1;
  if v_org is not null then return v_org; end if;
  insert into public.orgs (name) values (trim(p_name)) returning id into v_org;
  insert into public.org_members (org_id, user_id, role, email) values (v_org, v_uid, 'owner', lower(auth.jwt() ->> 'email'));
  return v_org;
end $$;
revoke all on function public.create_org(text) from public, anon;
grant execute on function public.create_org(text) to authenticated;

-- Owners can remove members (not themselves).
create or replace function public.remove_member(p_org uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.org_members where org_id = p_org and user_id = auth.uid() and role = 'owner') then
    raise exception 'only owners can remove members';
  end if;
  if p_user = auth.uid() then raise exception 'you cannot remove yourself'; end if;
  delete from public.org_members where org_id = p_org and user_id = p_user;
end $$;
revoke all on function public.remove_member(uuid, uuid) from public, anon;
grant execute on function public.remove_member(uuid, uuid) to authenticated;

-- ── Client portal (public, by share token). Never returns cost, supplier, invoice or notes. ──
create or replace function public.client_portal(p_token text) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'org', o.name,
    'client', s.client,
    'units', coalesce((
      select json_agg(json_build_object(
        'vin', u.vin, 'kind', u.kind, 'description', u.description, 'status', u.status,
        'status_at', u.status_at, 'port', u.port,
        'shipment', case when sh.id is null then null else json_build_object(
          'ref', sh.ref, 'vessel', sh.vessel, 'carrier', sh.carrier, 'dest_port', sh.dest_port,
          'etd', sh.etd, 'eta', sh.eta, 'status', sh.status) end,
        'history', (select json_agg(json_build_object('status', e.status, 'at', e.created_at) order by e.created_at)
                    from public.unit_events e where e.unit_id = u.id)
      ) order by u.status_at desc, u.vin)
      from public.units u left join public.shipments sh on sh.id = u.shipment_id
      where u.org_id = s.org_id and u.client = s.client), '[]'::json)
  )
  from public.shares s join public.orgs o on o.id = s.org_id
  where s.token = p_token and not s.revoked
$$;
revoke all on function public.client_portal(text) from public;
grant execute on function public.client_portal(text) to anon, authenticated;
