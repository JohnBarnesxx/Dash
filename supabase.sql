-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.
create table if not exists public.dash_state (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  key text not null,
  value text,
  updated_at timestamptz not null default now(),
  primary key (user_id, key)
);

-- Each signed-in user can see and change only their own rows.
alter table public.dash_state enable row level security;

drop policy if exists "own rows" on public.dash_state;
create policy "own rows" on public.dash_state
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Visitors who are not signed in get no access at all.
revoke all on public.dash_state from anon;
grant select, insert, update, delete on public.dash_state to authenticated;

-- Progress photos: private bucket, signed-in access only.
insert into storage.buckets (id, name, public)
values ('progress-photos', 'progress-photos', false)
on conflict (id) do update set public = false;

drop policy if exists "anon upload progress-photos" on storage.objects;
drop policy if exists "anon read progress-photos"   on storage.objects;
drop policy if exists "anon delete progress-photos" on storage.objects;
drop policy if exists "own upload progress-photos" on storage.objects;
drop policy if exists "own read progress-photos"   on storage.objects;
drop policy if exists "own delete progress-photos" on storage.objects;

-- New photos go in a folder named after your user id. Photos uploaded before
-- the login existed have no folder, so any signed-in user may read or delete
-- them. Keep new sign-ups turned off.
create policy "own upload progress-photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'progress-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "own read progress-photos" on storage.objects for select to authenticated
  using (bucket_id = 'progress-photos' and
    (cardinality(storage.foldername(name)) = 0 or (storage.foldername(name))[1] = (select auth.uid())::text));
create policy "own delete progress-photos" on storage.objects for delete to authenticated
  using (bucket_id = 'progress-photos' and
    (cardinality(storage.foldername(name)) = 0 or (storage.foldername(name))[1] = (select auth.uid())::text));

-- The old shared table is no longer used. Make sure visitors cannot reach it.
do $$ begin
  if to_regclass('public.app_state') is not null then
    revoke all on public.app_state from anon;
  end if;
end $$;
