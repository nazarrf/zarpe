-- v3: tighter team invites. NOT YET APPLIED to the live project.
-- Only owners can create, change or cancel invites; members can still see them.
-- Starter plans are capped at 3 people, counting pending invites.
-- Safe to re-run.

drop policy if exists "members all" on public.org_invites;
drop policy if exists "members read" on public.org_invites;
drop policy if exists "owners write" on public.org_invites;

create or replace function public.is_owner(p_org uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.org_members m
                 where m.org_id = p_org and m.user_id = (select auth.uid()) and m.role = 'owner')
$$;
revoke all on function public.is_owner(uuid) from public, anon;
grant execute on function public.is_owner(uuid) to authenticated;

create policy "members read" on public.org_invites for select to authenticated
  using (public.is_member(org_id));
create policy "owners write" on public.org_invites for all to authenticated
  using (public.is_owner(org_id)) with check (public.is_owner(org_id));

-- Enforce the Starter seat limit in the database, not only in the app.
create or replace function public.org_invites_seat_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_plan text; v_seats int;
begin
  select plan into v_plan from public.orgs where id = new.org_id;
  if v_plan = 'starter' then
    select (select count(*) from public.org_members where org_id = new.org_id)
         + (select count(*) from public.org_invites where org_id = new.org_id and accepted_at is null
              and lower(email) <> lower(new.email))
      into v_seats;
    if v_seats >= 3 then
      raise exception 'The Starter plan includes up to 3 team members. Upgrade to Team for more.';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists org_invites_seat_limit on public.org_invites;
create trigger org_invites_seat_limit before insert on public.org_invites
  for each row execute function public.org_invites_seat_limit();
