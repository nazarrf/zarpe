-- v6: links for suppliers and forwarders. NOT YET APPLIED. Additive only, safe to re-run.
-- Needs v4 (costs, payments, cutoff) first.
-- A supplier sees only the units bought from them: VIN, description, purchase date,
-- status, and whether they've been paid in full. They can mark units ready for pickup
-- and say the title was sent. A forwarder sees the units assigned to them and their
-- shipments, and can mark units at port or shipped and fill in BL, vessel and dates.
-- Neither ever sees costs beyond their own, clients, sale prices or notes.

create table if not exists public.partner_links (
  id         uuid primary key default gen_random_uuid(),
  org_id     uuid not null references public.orgs(id) on delete cascade,
  kind       text not null check (kind in ('supplier','forwarder')),
  name       text not null,                                  -- matches units.supplier or units.forwarder
  token      text not null unique default encode(gen_random_bytes(18), 'hex'),
  revoked    boolean not null default false,
  created_at timestamptz not null default now(),
  unique (org_id, kind, name)
);
alter table public.partner_links enable row level security;
do $$ begin
  create policy "members all" on public.partner_links for all to authenticated
    using (public.is_member(org_id)) with check (public.is_member(org_id));
exception when duplicate_object then null; end $$;

create or replace function public.partner_portal(p_token text) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'org', o.name, 'kind', l.kind, 'name', l.name,
    'units', coalesce((
      select json_agg(json_build_object(
        'vin', u.vin, 'description', u.description, 'status', u.status, 'status_at', u.status_at,
        'purchase_date', case when l.kind = 'supplier' then u.purchase_date end,
        'price', case when l.kind = 'supplier' then coalesce((u.costs -> 'purchase' ->> 'act')::numeric, u.cost) end,
        'paid', case when l.kind = 'supplier' then coalesce((select sum((p ->> 'amount')::numeric) from jsonb_array_elements(u.payments) p), 0) end,
        'port', u.port,
        'shipment', case when sh.id is null or l.kind <> 'forwarder' then null else json_build_object(
          'id', sh.id, 'ref', sh.ref, 'vessel', sh.vessel, 'carrier', sh.carrier, 'origin_port', sh.origin_port,
          'dest_port', sh.dest_port, 'etd', sh.etd, 'eta', sh.eta, 'cutoff', sh.cutoff, 'status', sh.status) end,
        'partner_note', (select e.note from public.unit_events e where e.unit_id = u.id and e.note like '[' || l.kind || ']%' order by e.created_at desc limit 1)
      ) order by u.purchase_date desc nulls last, u.vin)
      from public.units u left join public.shipments sh on sh.id = u.shipment_id
      where u.org_id = l.org_id
        and ((l.kind = 'supplier' and upper(trim(u.supplier)) = upper(trim(l.name)))
          or (l.kind = 'forwarder' and upper(trim(u.forwarder)) = upper(trim(l.name))))
        and u.status <> 'delivered'), '[]'::json)
  )
  from public.partner_links l join public.orgs o on o.id = l.org_id
  where l.token = p_token and not l.revoked
$$;
revoke all on function public.partner_portal(text) from public;
grant execute on function public.partner_portal(text) to anon, authenticated;

-- Limited updates from a partner. Every change is written to unit history with the partner's name.
create or replace function public.partner_update(p_token text, p_vins text[], p_action text, p_note text default null,
  p_ref text default null, p_vessel text default null, p_etd date default null, p_eta date default null)
returns int language plpgsql security definer set search_path = '' as $$
declare l public.partner_links; u public.units; n int := 0; new_status text; sid uuid;
begin
  select * into l from public.partner_links where token = p_token and not revoked;
  if l.id is null then raise exception 'invalid link'; end if;
  if l.kind = 'supplier' and p_action not in ('ready','title_sent','note') then raise exception 'not allowed'; end if;
  if l.kind = 'forwarder' and p_action not in ('at_port','shipped','booking','note') then raise exception 'not allowed'; end if;
  new_status := case p_action when 'at_port' then 'at_port' when 'shipped' then 'shipped' when 'ready' then 'pickup' end;

  if p_action = 'booking' and p_ref is not null and length(trim(p_ref)) > 0 then
    insert into public.shipments (org_id, ref, carrier, vessel, etd, eta, status, notes)
    values (l.org_id, upper(trim(p_ref)), l.name, p_vessel, p_etd, p_eta, 'booked', 'Entered by forwarder ' || l.name)
    on conflict (org_id, ref) do update set vessel = coalesce(excluded.vessel, public.shipments.vessel),
      etd = coalesce(excluded.etd, public.shipments.etd), eta = coalesce(excluded.eta, public.shipments.eta)
    returning id into sid;
  end if;

  for u in select * from public.units where org_id = l.org_id and vin = any(p_vins)
    and ((l.kind = 'supplier' and upper(trim(supplier)) = upper(trim(l.name)))
      or (l.kind = 'forwarder' and upper(trim(forwarder)) = upper(trim(l.name)))) loop
    if sid is not null then update public.units set shipment_id = sid where id = u.id; end if;
    if new_status is not null and u.status in ('purchased','pickup','in_transit','at_port') and u.status <> new_status then
      update public.units set status = new_status where id = u.id;   -- units_log_status adds the history row
      update public.unit_events set note = '[' || l.kind || '] ' || l.name || ': ' || coalesce(nullif(trim(p_note), ''), p_action)
        where id = (select id from public.unit_events where unit_id = u.id order by created_at desc limit 1);
    else
      insert into public.unit_events (org_id, unit_id, status, note, user_id)
      values (l.org_id, u.id, u.status, '[' || l.kind || '] ' || l.name || ': ' || coalesce(nullif(trim(p_note), ''), p_action), null);
    end if;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.partner_update(text, text[], text, text, text, text, date, date) from public;
grant execute on function public.partner_update(text, text[], text, text, text, text, date, date) to anon, authenticated;
