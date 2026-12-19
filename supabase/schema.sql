-- Export Tracker v1 schema (already applied). Run v2.sql and storage.sql after it.
create extension if not exists pgcrypto;

create table if not exists public.orgs (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (length(trim(name)) > 0),
  created_at timestamptz not null default now()
);

create table if not exists public.org_members (
  org_id     uuid not null references public.orgs(id) on delete cascade,
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  role       text not null default 'owner' check (role in ('owner','member')),
  created_at timestamptz not null default now(),
  primary key (org_id, user_id)
);
create index if not exists org_members_user_idx on public.org_members (user_id);

create or replace function public.is_member(p_org uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.org_members m where m.org_id = p_org and m.user_id = (select auth.uid()))
$$;
revoke all on function public.is_member(uuid) from public, anon;
grant execute on function public.is_member(uuid) to authenticated;

create table if not exists public.units (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references public.orgs(id) on delete cascade,
  vin           text not null,
  id_kind       text not null default 'vin' check (id_kind in ('vin','serial','none')),
  kind          text not null default 'other'
                check (kind in ('reefer','dry_van','trailer','rv','truck','reefer_unit','genset','other')),
  description   text,
  supplier      text,
  client        text,
  forwarder     text,
  port          text,
  invoice       text,
  purchase_date date,
  cost          numeric(14,2),
  status        text not null default 'purchased'
                check (status in ('purchased','pickup','in_transit','at_port','shipped','delivered','on_hold')),
  status_at     timestamptz not null default now(),
  notes         text,
  issues        text[] not null default '{}',
  source_row    int,
  created_at    timestamptz not null default now(),
  unique (org_id, vin)
);
create index if not exists units_org_status_idx on public.units (org_id, status);
create index if not exists units_org_client_idx on public.units (org_id, client);

create table if not exists public.unit_events (
  id         uuid primary key default gen_random_uuid(),
  org_id     uuid not null references public.orgs(id) on delete cascade,
  unit_id    uuid not null references public.units(id) on delete cascade,
  status     text not null,
  note       text,
  user_id    uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists unit_events_unit_idx on public.unit_events (unit_id, created_at desc);

create table if not exists public.shares (
  id         uuid primary key default gen_random_uuid(),
  org_id     uuid not null references public.orgs(id) on delete cascade,
  client     text not null,
  token      text not null unique default encode(gen_random_bytes(16), 'hex'),
  revoked    boolean not null default false,
  created_at timestamptz not null default now(),
  unique (org_id, client)
);

alter table public.orgs        enable row level security;
alter table public.org_members enable row level security;
alter table public.units       enable row level security;
alter table public.unit_events enable row level security;
alter table public.shares      enable row level security;

create policy "members read" on public.orgs for select to authenticated using (public.is_member(id));
create policy "owners update" on public.orgs for update to authenticated
  using (exists (select 1 from public.org_members m where m.org_id = id and m.user_id = (select auth.uid()) and m.role = 'owner'));
create policy "members read" on public.org_members for select to authenticated using (public.is_member(org_id));
create policy "members all" on public.units for all to authenticated
  using (public.is_member(org_id)) with check (public.is_member(org_id));
create policy "members all" on public.unit_events for all to authenticated
  using (public.is_member(org_id)) with check (public.is_member(org_id));
create policy "members all" on public.shares for all to authenticated
  using (public.is_member(org_id)) with check (public.is_member(org_id));

create or replace function public.units_before_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status is distinct from old.status then new.status_at := now(); end if;
  return new;
end $$;
create trigger units_before_update before update on public.units
  for each row execute function public.units_before_update();

create or replace function public.units_log_status() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into public.unit_events (org_id, unit_id, status, note)
    values (new.org_id, new.id, new.status,
            coalesce(nullif(current_setting('app.status_note', true), ''),
                     case when tg_op = 'INSERT' then 'Imported' else null end));
  end if;
  return null;
end $$;
create trigger units_log_status after insert or update of status on public.units
  for each row execute function public.units_log_status();

create or replace function public.set_status(
  p_org uuid, p_status text, p_note text default null, p_ids uuid[] default null, p_vins text[] default null
) returns json
language plpgsql set search_path = '' as $$
declare
  v_ids uuid[] := coalesce(p_ids, '{}');
  v_not_found text[] := '{}';
  v_ambiguous text[] := '{}';
  v text; v_match uuid[]; v_count int;
begin
  if not public.is_member(p_org) then raise exception 'not allowed'; end if;
  foreach v in array coalesce(p_vins, '{}') loop
    v := upper(regexp_replace(v, '\s', '', 'g'));
    continue when v = '';
    select array_agg(id) into v_match from public.units
      where org_id = p_org and (vin = v or (length(v) >= 6 and vin like '%' || v));
    if v_match is null then v_not_found := v_not_found || v;
    elsif array_length(v_match, 1) > 1 and not exists (select 1 from public.units where org_id = p_org and vin = v) then
      v_ambiguous := v_ambiguous || v;
    else
      v_ids := v_ids || (select id from public.units where org_id = p_org and (vin = v or vin like '%' || v)
                         order by (vin = v) desc limit 1);
    end if;
  end loop;

  perform set_config('app.status_note', coalesce(p_note, ''), true);
  update public.units set status = p_status
    where org_id = p_org and id = any(v_ids) and status is distinct from p_status;
  get diagnostics v_count = row_count;
  perform set_config('app.status_note', '', true);

  return json_build_object('updated', v_count, 'matched', cardinality(array(select distinct unnest(v_ids))),
                           'not_found', v_not_found, 'ambiguous', v_ambiguous);
end $$;
revoke all on function public.set_status(uuid, text, text, uuid[], text[]) from public, anon;
grant execute on function public.set_status(uuid, text, text, uuid[], text[]) to authenticated;

create or replace function public.create_org(p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_org uuid; v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'not signed in'; end if;
  select org_id into v_org from public.org_members where user_id = v_uid limit 1;
  if v_org is not null then return v_org; end if;
  insert into public.orgs (name) values (trim(p_name)) returning id into v_org;
  insert into public.org_members (org_id, user_id, role) values (v_org, v_uid, 'owner');
  return v_org;
end $$;
revoke all on function public.create_org(text) from public, anon;
grant execute on function public.create_org(text) to authenticated;

create or replace function public.client_status(p_token text)
returns table (org_name text, client text, vin text, kind text, description text,
               status text, status_at timestamptz, port text, purchase_date date)
language sql stable security definer set search_path = '' as $$
  select o.name, u.client, u.vin, u.kind, u.description, u.status, u.status_at, u.port, u.purchase_date
  from public.shares s
  join public.orgs o on o.id = s.org_id
  join public.units u on u.org_id = s.org_id and u.client = s.client
  where s.token = p_token and not s.revoked
  order by u.status_at desc, u.vin
$$;
revoke all on function public.client_status(text) from public;
grant execute on function public.client_status(text) to anon, authenticated;
