-- Private bucket for unit documents. Files live at <org_id>/<unit_id>/<file>.
insert into storage.buckets (id, name, public, file_size_limit)
values ('unit-docs', 'unit-docs', false, 26214400)
on conflict (id) do nothing;

do $$ begin
  create policy "unit-docs members read" on storage.objects for select to authenticated
    using (bucket_id = 'unit-docs' and (storage.foldername(name))[1] in
           (select m.org_id::text from public.org_members m where m.user_id = (select auth.uid())));
exception when duplicate_object then null; end $$;

do $$ begin
  create policy "unit-docs members upload" on storage.objects for insert to authenticated
    with check (bucket_id = 'unit-docs' and (storage.foldername(name))[1] in
           (select m.org_id::text from public.org_members m where m.user_id = (select auth.uid())));
exception when duplicate_object then null; end $$;

do $$ begin
  create policy "unit-docs members delete" on storage.objects for delete to authenticated
    using (bucket_id = 'unit-docs' and (storage.foldername(name))[1] in
           (select m.org_id::text from public.org_members m where m.user_id = (select auth.uid())));
exception when duplicate_object then null; end $$;
