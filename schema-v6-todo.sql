-- One source for the director's to-do list: the To-Do tab on the director page and the 1st/15th reminder email.
create or replace function director_todo() returns json
language plpgsql stable security definer set search_path=public as $$
declare
  d json; items jsonb := '[]'; m int := extract(month from (now() at time zone 'America/Chicago'))::int;
  vm jsonb; hot text[] := '{}'; s text; pend int; old_days int; since_new int; n int; t text;
  intro int; kits_ship int; kits_wait int; no_size int;
begin
  if auth.uid() is not null and not is_admin() then raise exception 'not allowed'; end if;
  d := director_digest();
  vm := coalesce((d->>'video_months')::jsonb, '{}');
  if coalesce(vm->'backwoods','[]') @> to_jsonb(m) then
    hot := hot || (case when m in (3,4,5) then 'food plot and mineral season' when m in (8,9) then 'pre-season' when m in (10,11) then 'openers and the rut' else 'a key month' end || ' for Backwoods'); end if;
  if coalesce(vm->'legends','[]') @> to_jsonb(m) then
    hot := hot || (case when m in (9,10,11,12,1) then 'duck season' else 'a key month' end || ' for Legends'); end if;

  -- 1. Facebook group video / live
  if cardinality(hot) > 0 then
    items := items || jsonb_build_object('key','video','urgent',true,'lead','It''s '||array_to_string(hot,' and ')||'.',
      'text','Post at least one video or go live in the Facebook field staff group this week. Hype the team up, call out what''s working, and push the slower movers to jump in.');
  else
    items := items || jsonb_build_object('key','video','text','Post at least one video or go live in the Facebook field staff group: encourage the team, share a win, and nudge the slower movers.');
  end if;
  -- 2. Top 3
  if json_array_length(d->'top3') > 0 then
    select string_agg(x->>'name'||' ('||to_char((x->>'points')::int,'FM999,999,999')||' pts)', ', ') into s from json_array_elements(d->'top3') x;
    items := items || jsonb_build_object('key','top3','tab','ambassadors','text','Shout out your top performers in the group: '||s||'.');
  end if;
  -- 3. Reviews
  pend := (d->>'pending_tasks')::int + (d->>'pending_receipts')::int;
  old_days := floor(extract(epoch from now() - (d->>'oldest_pending')::timestamptz)/86400);
  if pend > 0 then
    items := items || jsonb_build_object('key','review','tab','review','text','Review the '||pend||' submission'||case when pend>1 then 's' else '' end||' waiting'||
      case when old_days > 3 then ' (the oldest has waited '||old_days||' days)' else '' end||'.');
  end if;
  select count(*) into intro from submissions where status='pending' and mission_id='welcome_intro';
  if intro > 0 then
    items := items || jsonb_build_object('key','intro','tab','review','text','Approve '||intro||' Facebook intro post'||case when intro>1 then 's' else '' end||' so '||case when intro>1 then 'those members finish' else 'that member finishes' end||' probation and get'||case when intro>1 then '' else 's' end||' a welcome kit.');
  end if;
  -- 4. Payouts
  n := (d->>'owed_unsent')::int;
  if n > 0 then items := items || jsonb_build_object('key','payouts','tab','payouts','text','Send the PayPal file to Nathan for '||n||' owed payout'||case when n>1 then 's' else '' end||'.'); end if;
  -- 5. Welcome kits
  select count(*) filter (where status='chosen'), count(*) filter (where status='eligible') into kits_ship, kits_wait from welcome_kits;
  if kits_ship > 0 then items := items || jsonb_build_object('key','kits_ship','tab','kits','text','Ship '||kits_ship||' welcome kit'||case when kits_ship>1 then 's' else '' end||' (hat and size picked) and add tracking.'); end if;
  if kits_wait > 0 then items := items || jsonb_build_object('key','kits_wait','tab','kits','text','Nudge '||kits_wait||' member'||case when kits_wait>1 then 's' else '' end||' who earned a welcome kit but haven''t picked a hat and size yet.'); end if;
  select count(*) into no_size from ambassadors where status='active' and staff is null and coalesce(shirt_size,'')='';
  if no_size > 0 then items := items || jsonb_build_object('key','sizes','tab','kits','text','Get shirt sizes from '||no_size||' ambassador'||case when no_size>1 then 's' else '' end||' so the shirt order count is right.'); end if;
  -- 6. Tasks
  since_new := floor(extract(epoch from now() - (d->>'last_new_mission')::timestamptz)/86400);
  items := items || jsonb_build_object('key','new_task','tab','tasks','text', case when since_new >= 14 then 'Add a new task or two. The newest one is '||since_new||' days old, so give the team something fresh.' else 'Add a new task or two so the team has something fresh to do.' end);
  if json_array_length(d->'due_soon') > 0 then
    select string_agg((x->>'title')||' ('||to_char((x->>'due')::date,'Mon FMDD')||')', ', ') into s from json_array_elements(d->'due_soon') x;
    items := items || jsonb_build_object('key','due','tab','tasks','text','Check tasks ending soon: '||s||'. Extend or close them.');
  end if;
  n := json_array_length(d->'stale_missions');
  if n > 0 then
    select string_agg(x,', ') into s from (select json_array_elements_text(d->'stale_missions') x limit 6) q;
    items := items || jsonb_build_object('key','stale','tab','tasks','text','Rework or close tasks nobody did in 30 days: '||s||case when n>6 then ' and '||(n-6)||' more' else '' end||'.');
  else
    items := items || jsonb_build_object('key','stale','tab','tasks','text','Look over the open tasks: are the points and limits still right?');
  end if;
  items := items || jsonb_build_object('key','seasonal','tab','tasks','text','Refresh the seasonal tasks so they match what''s selling this month'||case when cardinality(hot)>0 then ' ('||array_to_string(hot,', ')||')' else '' end||': plots, minerals, feeders or dog food.');
  -- 7. People
  n := (d->>'quiet_count')::int;
  if n > 0 then
    select string_agg(x,', ') into s from json_array_elements_text(d->'quiet_names') x;
    items := items || jsonb_build_object('key','quiet','tab','ambassadors','text','Check in with quiet ambassadors ('||n||' with nothing in 30 days)'||coalesce(', starting with '||s,'')||'.');
  end if;
  n := json_array_length(d->'new_signups');
  if n > 0 then
    select string_agg(x,', ') into s from json_array_elements_text(d->'new_signups') x;
    items := items || jsonb_build_object('key','signups','tab','ambassadors','text','Welcome your new sign-up'||case when n>1 then 's' else '' end||' with a quick call or text: '||s||'.');
  end if;
  n := (d->>'no_social')::int;
  if n > 0 then items := items || jsonb_build_object('key','social','tab','ambassadors','text','Add social handles for '||n||' ambassador'||case when n>1 then 's' else '' end||' so their comments get credited automatically.'); end if;
  n := (d->>'unmatched_comments')::int;
  if n > 0 then items := items || jsonb_build_object('key','unmatched','tab','social','text','Match '||n||' social comment'||case when n>1 then 's' else '' end||' from people the app didn''t recognize.'); end if;
  n := (d->>'rebate_ready')::int;
  if n > 0 then items := items || jsonb_build_object('key','rebate','tab','ambassadors','text',n||' ambassador'||case when n>1 then 's have' else ' has' end||' enough points for a rebate. Remind them to buy at their dealer and send the receipt.'); end if;
  -- 8. Dealers
  if json_array_length(d->'dealer_drops') > 0 then items := items || jsonb_build_object('key','drops','tab','dealers','text','Visit the dealers whose branded sales dropped, with their ambassador.','list','dealer_drops'); end if;
  if json_array_length(d->'dealer_gaps') > 0 then items := items || jsonb_build_object('key','gaps','tab','dealers','text','Recruit an ambassador for one of the busy dealers that has none.','list','dealer_gaps'); end if;
  -- 9. Content
  items := items || jsonb_build_object('key','content','tab','review','text','Save the best photos and videos ambassadors posted and send them to marketing.');

  return json_build_object('items', items, 'hot', to_jsonb(hot), 'pending', pend, 'old_days', old_days, 'since_new', since_new,
    'dealer_drops', d->'dealer_drops', 'dealer_gaps', d->'dealer_gaps', 'digest', d);
end $$;
revoke all on function director_todo() from public, anon;
grant execute on function director_todo() to authenticated;
grant execute on function director_todo() to service_role;
