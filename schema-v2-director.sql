-- v2: director side. Directors (admins) sign in with the same email code and manage everything.
create table if not exists admins(email text primary key, name text, role text not null default 'director');
alter table admins enable row level security;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.admins where lower(email)=lower(auth.jwt()->>'email')) $$;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

alter table ambassadors add column if not exists paypal text, add column if not exists phone text,
  add column if not exists location text, add column if not exists dealer_id text,
  add column if not exists leg_dealer_id text, add column if not exists notes text, add column if not exists joined date;
alter table missions add column if not exists due date, add column if not exists auto_approve boolean not null default false,
  add column if not exists created_at timestamptz not null default now();
alter table submissions add column if not exists rebate_amount numeric, add column if not exists reviewed_by text;

create table if not exists payouts(
  id uuid primary key default gen_random_uuid(),
  ambassador_id text not null references ambassadors(id),
  amount numeric not null, source text, note text,
  status text not null default 'owed' check (status in ('owed','paid','cancelled')),
  submission_id uuid unique references submissions(id),
  created_at timestamptz not null default now(), paid_at timestamptz);
create index if not exists payouts_amb_idx on payouts(ambassador_id);
alter table payouts enable row level security;

create table if not exists dealer_sales(
  dealer_id text primary key, name text,
  bw_12 numeric default 0, bw_prior numeric default 0, lg_12 numeric default 0, lg_prior numeric default 0,
  updated_at timestamptz not null default now());
alter table dealer_sales enable row level security;

create table if not exists settings(id int primary key default 1 check (id=1),
  rebate_points int not null default 4500, rebate_rate int not null default 30);
insert into settings(id) values (1) on conflict do nothing;
alter table settings enable row level security;

-- Directors can do everything; ambassadors keep their existing narrow rules.
create policy adm_all on admins for all to authenticated using ((select is_admin())) with check ((select is_admin()));
create policy adm_all on ambassadors for all to authenticated using ((select is_admin())) with check ((select is_admin()));
create policy adm_all on missions for all to authenticated using ((select is_admin())) with check ((select is_admin()));
create policy adm_all on submissions for all to authenticated using ((select is_admin())) with check ((select is_admin()));
create policy adm_all on history for all to authenticated using ((select is_admin())) with check ((select is_admin()));
create policy adm_all on payouts for all to authenticated using ((select is_admin())) with check ((select is_admin()));
create policy adm_all on dealer_sales for all to authenticated using ((select is_admin())) with check ((select is_admin()));
create policy adm_all on settings for all to authenticated using ((select is_admin())) with check ((select is_admin()));
create policy set_read on settings for select to authenticated using (true);
create policy pay_read on payouts for select to authenticated using (ambassador_id = (select my_ambassador_id()));
create policy proof_admin on storage.objects for select to authenticated using (bucket_id='proofs' and (select public.is_admin()));

-- Checks on every new submission: task limits, rebate eligibility. Then auto-approve routine tasks.
create or replace function public.sub_before() returns trigger
language plpgsql security definer set search_path=public as $$
declare m missions; a ambassadors; n int;
begin
  select * into a from ambassadors where id=new.ambassador_id;
  if new.kind='task' then
    select * into m from missions where id=new.mission_id;
    if m.id is null or not m.active then raise exception 'That task is closed.'; end if;
    if m.limit_rule in ('once','week','month') then
      select count(*) into n from submissions s where s.ambassador_id=new.ambassador_id and s.mission_id=m.id and s.status<>'rejected'
        and (m.limit_rule='once' or s.created_at>=date_trunc(case m.limit_rule when 'week' then 'week' else 'month' end, now()));
      if n>0 then raise exception '%', case m.limit_rule when 'once' then 'You already did this task.' when 'week' then 'You already did this task this week.' else 'You already did this task this month.' end; end if;
    end if;
  else
    if a.staff is not null then raise exception 'Staff accounts don''t earn rebates.'; end if;
    if a.points_balance < a.rebate_points then raise exception 'You need % points before sending a receipt.', a.rebate_points; end if;
    select count(*) into n from submissions where ambassador_id=new.ambassador_id and kind='receipt' and status='pending';
    if n>0 then raise exception 'You already have a receipt waiting for review.'; end if;
  end if;
  return new;
end $$;

create trigger sub_before before insert on submissions for each row execute function sub_before();

create or replace function public.sub_after() returns trigger
language plpgsql security definer set search_path=public as $$
declare m missions;
begin
  if new.kind='task' then
    select * into m from missions where id=new.mission_id;
    if m.auto_approve then
      update submissions set status='approved', points=m.points, reviewed_at=now(), reviewed_by='auto' where id=new.id;
      update ambassadors set points_balance=points_balance+m.points, lifetime_points=lifetime_points+m.points, updated_at=now() where id=new.ambassador_id;
    end if;
  end if;
  return null;
end $$;

create trigger sub_after after insert on submissions for each row execute function sub_after();
revoke execute on function public.sub_before() from public, anon, authenticated;
revoke execute on function public.sub_after() from public, anon, authenticated;

-- Director actions. All checked for director access inside.
create or replace function public.review_submission(sid uuid, approve boolean, pts int default null, amount numeric default null, note text default null)
returns submissions language plpgsql security definer set search_path=public as $$
declare s submissions; a ambassadors; amt numeric;
begin
  if not is_admin() then raise exception 'Directors only.'; end if;
  select * into s from submissions where id=sid for update;
  if s.id is null then raise exception 'Not found.'; end if;
  if s.status<>'pending' then raise exception 'Already reviewed.'; end if;
  select * into a from ambassadors where id=s.ambassador_id for update;
  if not approve then
    update submissions set status='rejected', review_note=note, reviewed_at=now(), reviewed_by=auth.jwt()->>'email' where id=sid returning * into s;
    return s;
  end if;
  if s.kind='task' then
    pts := coalesce(pts,(select points from missions where id=s.mission_id),0);
    update submissions set status='approved', points=pts, review_note=note, reviewed_at=now(), reviewed_by=auth.jwt()->>'email' where id=sid returning * into s;
    update ambassadors set points_balance=points_balance+pts, lifetime_points=lifetime_points+greatest(pts,0), updated_at=now() where id=a.id;
  else
    if a.staff is not null then raise exception 'Staff accounts don''t earn rebates.'; end if;
    if a.points_balance < a.rebate_points then raise exception '% has % points; a rebate needs %.', a.name, a.points_balance, a.rebate_points; end if;
    amt := round(coalesce(amount, s.branded_total*a.rebate_rate/100.0),2);
    update submissions set status='approved', points=-a.rebate_points, rebate_amount=amt, review_note=note, reviewed_at=now(), reviewed_by=auth.jwt()->>'email' where id=sid returning * into s;
    update ambassadors set points_balance=points_balance-a.rebate_points, updated_at=now() where id=a.id;
    insert into payouts(ambassador_id,amount,source,submission_id) values (a.id, amt, 'Rebate '||a.rebate_rate||'% at '||coalesce(s.dealer,'dealer'), s.id);
  end if;
  return s;
end $$;

create or replace function public.adjust_points(amb text, delta int, reason text)
returns ambassadors language plpgsql security definer set search_path=public as $$
declare a ambassadors;
begin
  if not is_admin() then raise exception 'Directors only.'; end if;
  update ambassadors set points_balance=points_balance+delta, lifetime_points=lifetime_points+greatest(delta,0), updated_at=now() where id=amb returning * into a;
  if a.id is null then raise exception 'Not found.'; end if;
  insert into history(id,ambassador_id,date,label,points,status) values ('adj_'||gen_random_uuid(), amb, current_date, coalesce(nullif(reason,''),'Points adjustment'), delta, 'adjustment');
  return a;
end $$;

create or replace function public.set_payout_status(ids uuid[], new_status text)
returns int language plpgsql security definer set search_path=public as $$
declare n int;
begin
  if not is_admin() then raise exception 'Directors only.'; end if;
  if new_status not in ('owed','paid','cancelled') then raise exception 'Bad status.'; end if;
  update payouts set status=new_status, paid_at=case when new_status='paid' then now() else null end where id=any(ids);
  get diagnostics n = row_count; return n;
end $$;

create or replace function public.set_rebate_rule(pts int, rate int)
returns settings language plpgsql security definer set search_path=public as $$
declare s settings;
begin
  if not is_admin() then raise exception 'Directors only.'; end if;
  update settings set rebate_points=pts, rebate_rate=rate where id=1 returning * into s;
  update ambassadors set rebate_points=pts, rebate_rate=rate;
  return s;
end $$;

revoke execute on function public.review_submission(uuid,boolean,int,numeric,text) from public, anon;
revoke execute on function public.adjust_points(text,int,text) from public, anon;
revoke execute on function public.set_payout_status(uuid[],text) from public, anon;
revoke execute on function public.set_rebate_rule(int,int) from public, anon;
grant execute on function public.review_submission(uuid,boolean,int,numeric,text) to authenticated;
grant execute on function public.adjust_points(text,int,text) to authenticated;
grant execute on function public.set_payout_status(uuid[],text) to authenticated;
grant execute on function public.set_rebate_rule(int,int) to authenticated;

insert into admins(email,name,role) values ('bigdrock38@gmail.com','Derek Eaves','director'),('trent@jandjbagging.com','Trent Boutwell','owner') on conflict do nothing;
