-- Ambassador phone app: Supabase schema and access rules.
-- Ambassador HQ (Derek's app) owns the roster, missions and points, and copies them here.
-- Ambassadors can only read their own rows and add their own pending submissions.

create table if not exists ambassadors(
  id text primary key,                 -- same id as Ambassador HQ (bc00...)
  email text unique not null,
  name text not null,
  teams text[] not null default '{}',  -- {'backwoods'}, {'legends'} or both
  path text,                           -- dealer | online
  dealer text, leg_dealer text,
  staff text,
  status text not null default 'active',
  points_balance int not null default 0,
  lifetime_points int not null default 0,
  rebate_points int not null default 4500, rebate_rate int not null default 30,
  updated_at timestamptz not null default now());

create table if not exists missions(
  id text primary key, title text not null, description text, type text,
  points int not null default 0, limit_rule text, active boolean not null default true,
  teams text[] not null default '{}'); -- empty = both teams

create table if not exists submissions(
  id uuid primary key default gen_random_uuid(),
  ambassador_id text not null references ambassadors(id),
  kind text not null check (kind in ('task','receipt')),
  mission_id text, link text, note text,
  dealer text, branded_total numeric, receipt_date date,
  proof_path text,
  status text not null default 'pending',  -- pending | approved | rejected (set by HQ)
  points int, review_note text,
  created_at timestamptz not null default now(), reviewed_at timestamptz,
  hq_id text);                              -- set once HQ has pulled it in

create table if not exists history(          -- approved activity, rebates, payouts, copied from HQ
  id text primary key, ambassador_id text not null references ambassadors(id),
  date date, label text, points int, amount numeric, status text);

create or replace function public.my_ambassador_id() returns text
language sql stable security definer set search_path=public as $$
  select id from ambassadors where lower(email)=lower(auth.jwt()->>'email') and status='active' limit 1 $$;
revoke execute on function public.my_ambassador_id() from public, anon;
grant execute on function public.my_ambassador_id() to authenticated;

alter table ambassadors enable row level security;
alter table missions enable row level security;
alter table submissions enable row level security;
alter table history enable row level security;

create policy amb_self on ambassadors for select to authenticated using (id = my_ambassador_id());
create policy mis_read on missions for select to authenticated using (active and my_ambassador_id() is not null);
create policy sub_read on submissions for select to authenticated using (ambassador_id = my_ambassador_id());
create policy sub_add on submissions for insert to authenticated with check (
  ambassador_id = my_ambassador_id() and status='pending' and points is null and reviewed_at is null and hq_id is null
  and (proof_path is null or proof_path like auth.uid()::text || '/%'));
create policy his_read on history for select to authenticated using (ambassador_id = my_ambassador_id());

-- Proof photos: private bucket, each person writes and reads only their own folder.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('proofs','proofs',false,10485760,array['image/jpeg','image/png','image/webp','image/heic','image/heif','application/pdf'])
on conflict (id) do nothing;
create policy proof_add on storage.objects for insert to authenticated
  with check (bucket_id='proofs' and (storage.foldername(name))[1]=auth.uid()::text and my_ambassador_id() is not null);
create policy proof_read on storage.objects for select to authenticated
  using (bucket_id='proofs' and (storage.foldername(name))[1]=auth.uid()::text);
