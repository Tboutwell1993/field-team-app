-- Welcome package: a shirt, a hat of their choice, a window decal and a koozie for members who finish probation.
-- Derek manages the hat choices and tracks each kit (eligible -> chosen -> shipped -> received) on the director page.

alter table settings add column if not exists welcome jsonb not null default
 '{"days":90,"points":1000,"since":"2026-12-08","sizes":["S","M","L","XL","2XL","3XL"],"show_prelaunch":true,"auto":true}'::jsonb;
-- days/points = probation rule. since = only members who joined on or after this date qualify on their own;
-- members from before it (the BrandChamp roster) are added by Derek from the Welcome Kits tab.

create table if not exists welcome_hats(
  id uuid primary key default gen_random_uuid(),
  name text not null,
  team text check (team in ('backwoods','legends')),   -- null = both teams
  photo_path text,                                       -- public bucket "kit"
  active boolean not null default true,
  sort int not null default 0,
  created_at timestamptz not null default now());
alter table welcome_hats enable row level security;
create policy adm_all on welcome_hats for all to authenticated using ((select is_admin())) with check ((select is_admin()));
create policy hat_read on welcome_hats for select to authenticated using (active and (select my_ambassador_id()) is not null);

create table if not exists welcome_kits(
  ambassador_id text primary key references ambassadors(id) on delete cascade,
  team text not null check (team in ('backwoods','legends')),
  status text not null default 'eligible' check (status in ('eligible','chosen','shipped','received','skipped')),
  source text not null default 'probation',              -- probation | legacy | manual
  hat_id uuid references welcome_hats(id) on delete set null, hat_name text, shirt_size text,
  ship_name text, ship_line1 text, ship_line2 text, ship_city text, ship_state text, ship_zip text, ship_phone text,
  tracking text, notes text,
  eligible_at timestamptz not null default now(), chosen_at timestamptz, shipped_at timestamptz, received_at timestamptz,
  updated_at timestamptz not null default now());
alter table welcome_kits enable row level security;
create policy adm_all on welcome_kits for all to authenticated using ((select is_admin())) with check ((select is_admin()));
create policy kit_self on welcome_kits for select to authenticated using (ambassador_id = (select my_ambassador_id()));

-- Who has finished probation and has no kit yet. Staff never qualify on their own.
create or replace function welcome_due(only_amb text default null) returns setof ambassadors
language sql stable security definer set search_path=public as $$
  select a.* from ambassadors a, settings s
  where s.id=1 and coalesce((s.welcome->>'auto')::boolean,true)
    and (only_amb is null or a.id=only_amb)
    and a.status='active' and a.staff is null and cardinality(a.teams)>0
    and a.joined is not null and a.joined >= coalesce((s.welcome->>'since')::date,'2000-01-01')
    and a.joined <= current_date - coalesce((s.welcome->>'days')::int,90)
    and a.lifetime_points >= coalesce((s.welcome->>'points')::int,0)
    and not exists (select 1 from welcome_kits k where k.ambassador_id=a.id) $$;
revoke all on function welcome_due(text) from public, anon, authenticated;

create or replace function welcome_refresh() returns int
language plpgsql security definer set search_path=public as $$
declare n int;
begin
  if auth.uid() is not null and not is_admin() then raise exception 'not allowed'; end if;
  insert into welcome_kits(ambassador_id,team,source)
    select id, case when 'backwoods'=any(teams) then 'backwoods' else 'legends' end, 'probation' from welcome_due()
  on conflict do nothing;
  get diagnostics n = row_count; return n;
end $$;
revoke all on function welcome_refresh() from public, anon;
grant execute on function welcome_refresh() to authenticated;

-- Ambassador: my kit (creates it the moment probation is done).
create or replace function my_welcome_kit() returns welcome_kits
language plpgsql security definer set search_path=public as $$
declare me text := my_ambassador_id(); k welcome_kits;
begin
  if me is null then return null; end if;
  insert into welcome_kits(ambassador_id,team,source)
    select id, case when 'backwoods'=any(teams) then 'backwoods' else 'legends' end, 'probation' from welcome_due(me)
  on conflict do nothing;
  select * into k from welcome_kits where ambassador_id=me; return k;
end $$;
revoke all on function my_welcome_kit() from public, anon;
grant execute on function my_welcome_kit() to authenticated;

-- Ambassador: pick the hat and shirt size and confirm the address. Editable until it ships.
create or replace function claim_welcome_kit(hat uuid, size text, nm text, line1 text, line2 text, city text, state text, zip text, phone text)
returns welcome_kits language plpgsql security definer set search_path=public as $$
declare me text := my_ambassador_id(); k welcome_kits; h welcome_hats; sz jsonb;
begin
  select * into k from welcome_kits where ambassador_id=me for update;
  if k.ambassador_id is null then raise exception 'Your welcome package is not ready yet.'; end if;
  if k.status not in ('eligible','chosen') then raise exception 'Your welcome package has already shipped.'; end if;
  select * into h from welcome_hats where id=hat and active and (team is null or team=k.team);
  if h.id is null then raise exception 'Pick one of the hats shown.'; end if;
  select welcome->'sizes' into sz from settings where id=1;
  if sz is not null and jsonb_array_length(sz)>0 and not (sz ? size) then raise exception 'Pick a shirt size.'; end if;
  if coalesce(trim(nm),'')='' or coalesce(trim(line1),'')='' or coalesce(trim(city),'')='' or coalesce(trim(state),'')='' or coalesce(trim(zip),'')='' then
    raise exception 'Fill in your full shipping address.'; end if;
  update welcome_kits set status='chosen', hat_id=h.id, hat_name=h.name, shirt_size=size,
    ship_name=trim(nm), ship_line1=trim(line1), ship_line2=nullif(trim(line2),''), ship_city=trim(city),
    ship_state=upper(trim(state)), ship_zip=trim(zip), ship_phone=nullif(trim(phone),''),
    chosen_at=coalesce(chosen_at,now()), updated_at=now()
  where ambassador_id=me returning * into k;
  return k;
end $$;
revoke all on function claim_welcome_kit(uuid,text,text,text,text,text,text,text,text) from public, anon;
grant execute on function claim_welcome_kit(uuid,text,text,text,text,text,text,text,text) to authenticated;

-- Ambassador: "It came"
create or replace function welcome_kit_received() returns welcome_kits
language plpgsql security definer set search_path=public as $$
declare k welcome_kits;
begin
  update welcome_kits set status='received', received_at=now(), updated_at=now()
   where ambassador_id=my_ambassador_id() and status='shipped' returning * into k;
  if k.ambassador_id is null then raise exception 'Nothing to confirm yet.'; end if;
  return k;
end $$;
revoke all on function welcome_kit_received() from public, anon;
grant execute on function welcome_kit_received() to authenticated;

-- Hat photos (public, Derek uploads).
insert into storage.buckets(id,name,public) values('kit','kit',true) on conflict (id) do nothing;
create policy kit_admin_add on storage.objects for insert to authenticated with check (bucket_id='kit' and (select is_admin()));
create policy kit_admin_upd on storage.objects for update to authenticated using (bucket_id='kit' and (select is_admin()));
create policy kit_admin_del on storage.objects for delete to authenticated using (bucket_id='kit' and (select is_admin()));

-- Follow-up task once the kit arrives (the app only shows it after "It came").
insert into missions(id,title,description,type,points,limit_rule,limit_count,active,teams,auto_approve)
values('welcome_gear','Post a photo in your new gear','Your welcome package came. Post a photo wearing the shirt or hat (at your dealer is even better) and send us the screenshot or link.','Content / photo',500,'once',1,true,'{}',false)
on conflict (id) do nothing;

-- Nightly check for newly eligible members.
select cron.schedule('welcome-refresh','10 8 * * *','select public.welcome_refresh()');

-- 2026-12-08 (Trent): probation also needs an approved intro post in the Facebook field staff group.
-- Applied as migration welcome_intro_post: settings.welcome.intro=true, mission welcome_intro (250 pts, once, Derek reviews),
-- welcome_due() requires the approved intro when intro is on, trigger welcome_on_intro creates the kit when the intro is approved.
-- Hat choices loaded from backwoodshunt.com/collections/apparel (22 Backwoods hats; photo_path holds the Shopify CDN URL).

-- 2026-12-08 (Trent): collect every member's shirt size up front, then order custom shirts by count + 10%.
-- Migration shirt_size_profile: ambassadors.shirt_size, rpc set_my_shirt_size(size), trigger welcome_kit_size_sync.
