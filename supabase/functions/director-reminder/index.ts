// Twice-monthly "Time to Move the Needle" email to the Field Team director(s), in the director look.
// Called by pg_cron with header x-reminder-key (value in app_secrets.reminder_key).
// Body may include {"to": "<admin email>"} to send one sample instead.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { SITE, FROM, THEMES, fromName, esc, num, usd, page, p, h2, list, stats, rows, button } from './email.ts';

const E = (x: string) => esc(x);
const R = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'Content-Type': 'application/json' } });
const ago = (d: string | null) => d ? Math.floor((Date.now() - new Date(d).getTime()) / 86400000) : null;
const md = (d: string) => new Date(d + (d.length === 10 ? 'T12:00:00' : '')).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/Chicago' });

Deno.serve(async (req) => {
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data: sec } = await sb.from('app_secrets').select('value').eq('name', 'reminder_key').maybeSingle();
  if (!sec?.value || req.headers.get('x-reminder-key') !== sec.value) return R({ error: 'no' }, 404);
  const body = await req.json().catch(() => ({}));
  const { data: d, error } = await sb.rpc('director_digest');
  if (error) return R({ error: error.message }, 500);
  let to: string[] = d.recipients;
  if (body?.to) {
    const { data: a } = await sb.from('admins').select('email').eq('email', String(body.to).toLowerCase()).maybeSingle();
    if (!a) return R({ error: 'sample recipient must be an admin' }, 400);
    to = [a.email];
  }
  if (!to.length) return R({ error: 'no director to send to' }, 400);

  const pend = d.pending_tasks + d.pending_receipts;
  const oldDays = ago(d.oldest_pending);
  const sinceNew = ago(d.last_new_mission);
  const days = (k: number) => `${k} day${k === 1 ? '' : 's'}`;
  const tiles: [string, string, string][] = [
    [num(pend), 'waiting for your review', pend ? `${d.pending_tasks} tasks, ${d.pending_receipts} receipts${oldDays ? `; oldest ${days(oldDays)}` : ''}` : 'all caught up'],
    [usd(d.owed_total), 'owed to ambassadors', d.owed_count ? `${d.owed_count} payouts${d.owed_unsent ? `, ${d.owed_unsent} not sent to Nathan yet` : ', all sent to Nathan'}` : 'nothing owed'],
    [`${num(d.active_30)} of ${num(d.ambassadors)}`, 'ambassadors active in 30 days', `${num(d.quiet_count)} quiet`],
    [num(d.active_missions), 'open tasks', sinceNew !== null ? `newest added ${days(sinceNew)} ago` : 'none yet'],
  ];
  // Facebook field staff group video, louder in key months (settings.video_months, editable in director Settings)
  const month = Number(new Date().toLocaleString('en-US', { month: 'numeric', timeZone: 'America/Chicago' }));
  const vm = d.video_months || {};
  const SEASON: Record<string, Record<number, string>> = {
    backwoods: { 3: 'food plot and mineral season', 4: 'food plot and mineral season', 5: 'food plot and mineral season', 8: 'pre-season', 9: 'pre-season', 10: 'openers and the rut', 11: 'openers and the rut' },
    legends: { 9: 'duck season', 10: 'duck season', 11: 'duck season', 12: 'duck season', 1: 'duck season' },
  };
  const hot = ['backwoods', 'legends'].filter((k) => (vm[k] || []).includes(month)).map((k) => `${SEASON[k][month] || 'a key month'} for ${k === 'backwoods' ? 'Backwoods' : 'Legends'}`);
  const video = hot.length
    ? `<b>It's ${esc(hot.join(' and '))}.</b> Post at least one video or go live in the Facebook field staff group this week. Hype the team up, call out what's working, and push the slower movers to jump in.`
    : 'Post at least one video or go live in the Facebook field staff group: encourage the team, share a win, and nudge the slower movers.';
  const top = d.top3 as { name: string; points: number }[];
  const todo: string[] = [video];
  if (top.length) todo.push(`Shout out your top performers in the group: ${esc(top.map((x) => `${x.name} (${num(x.points)} pts)`).join(', '))}.`);
  if (pend) todo.push(E(`Review the ${pend} submission${pend > 1 ? 's' : ''} waiting${oldDays && oldDays > 3 ? ` (the oldest has waited ${days(oldDays)})` : ''}.`));
  if (d.owed_unsent) todo.push(E(`Send the PayPal file to Nathan for ${d.owed_unsent} owed payout${d.owed_unsent > 1 ? 's' : ''}.`));
  todo.push(E(sinceNew !== null && sinceNew >= 14 ? `Add a new task or two. The newest one is ${days(sinceNew)} old, so give the team something fresh.` : 'Add a new task or two so the team has something fresh to do.'));
  const due = d.due_soon as { title: string; due: string }[];
  if (due.length) todo.push(E(`Check tasks ending soon: ${due.map((m) => `${m.title} (${md(m.due)})`).join(', ')}. Extend or close them.`));
  if (d.stale_missions.length) todo.push(E(`Rework or close tasks nobody did in 30 days: ${d.stale_missions.slice(0, 6).join(', ')}${d.stale_missions.length > 6 ? ` and ${d.stale_missions.length - 6} more` : ''}.`));
  else todo.push(E('Look over the open tasks: are the points and limits still right?'));
  if (d.quiet_count) todo.push(E(`Check in with quiet ambassadors (${num(d.quiet_count)} with nothing in 30 days)${d.quiet_names.length ? `, starting with ${d.quiet_names.join(', ')}` : ''}.`));
  if (d.new_signups.length) todo.push(E(`Welcome your new sign-up${d.new_signups.length > 1 ? 's' : ''} with a quick call or text: ${d.new_signups.join(', ')}.`));
  todo.push(E(`Refresh the seasonal tasks so they match what's selling this month${hot.length ? ` (${hot.join(', ')})` : ''}: plots, minerals, feeders or dog food.`));
  if (d.no_social) todo.push(E(`Add social handles for ${num(d.no_social)} ambassador${d.no_social > 1 ? 's' : ''} so their comments get credited automatically.`));
  if (d.unmatched_comments) todo.push(E(`Match ${num(d.unmatched_comments)} social comment${d.unmatched_comments > 1 ? 's' : ''} from people the app didn't recognize (Social tab).`));
  if (d.rebate_ready) todo.push(E(`${num(d.rebate_ready)} ambassador${d.rebate_ready > 1 ? 's have' : ' has'} enough points for a rebate. Remind them to buy at their dealer and send the receipt.`));
  if (d.dealer_drops.length) todo.push(E(`Visit the dealers below whose branded sales dropped, with their ambassador.`));
  if (d.dealer_gaps.length) todo.push(E(`Recruit an ambassador for one of the busy dealers below that has none.`));
  todo.push(E('Save the best photos and videos ambassadors posted and send them to marketing.'));

  const recap = `Last 15 days: ${num(d.approved_15)} submissions approved, ${num(d.points_15)} points earned, ${usd(d.paid_15)} paid out.`;
  const link = `${SITE}/director/`;
  const today = new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'America/Chicago' });
  const html = page('director', {
    title: `Your Field Team check-in for ${today}`, preheader: `${pend} to review, ${usd(d.owed_total)} owed, ${todo.length} things to do.`,
    body: stats('director', tiles) + h2('director', 'Your to-do list') + list('director', todo)
      + (d.dealer_drops.length ? h2('director', 'Dealers to visit') + p('director', 'Branded sales, last 12 months vs the 12 before.', true) + rows('director', d.dealer_drops.map((x: any) => [`${esc(x.dealer)}<br><span style="font-size:12px">${esc(x.amb || '')}</span>`, `${usd(x.cur)}<br><span style="font-size:12px;color:#e07a6a">${Math.round((x.cur / x.prior - 1) * 100)}% vs ${usd(x.prior)}</span>`])) : '')
      + (d.dealer_gaps.length ? h2('director', 'Busy dealers with no ambassador') + rows('director', d.dealer_gaps.map((x: any) => [esc(x.dealer), `${usd(x.cur)} / 12 mo`])) : '') + button('director', 'Open the director page', link) + p('director', esc(recap), true),
    footer: 'J&amp;J Field Team Director &middot; Sent on the 1st and 15th of each month',
  });
  const text = `J&J FIELD TEAM DIRECTOR - TIME TO MOVE THE NEEDLE\nYour Field Team check-in for ${today}\n\n${tiles.map(([b, l, s]) => `- ${b} ${l} (${s})`).join('\n')}\n\nYour to-do list:\n${todo.map((t, i) => `${i + 1}. ${t.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&#39;|&quot;/g, "'")}`).join('\n')}${d.dealer_drops.length ? `\n\nDealers to visit (12 mo vs prior):\n${d.dealer_drops.map((x: any) => `- ${x.dealer} (${x.amb}): ${usd(x.cur)} vs ${usd(x.prior)}`).join('\n')}` : ''}${d.dealer_gaps.length ? `\n\nBusy dealers with no ambassador:\n${d.dealer_gaps.map((x: any) => `- ${x.dealer}: ${usd(x.cur)}`).join('\n')}` : ''}\n\nOpen the director page: ${link}\n\n${recap}\n\nSent on the 1st and 15th of each month by the J&J Field Team app.`;
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${Deno.env.get('RESEND_API_KEY')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: `${fromName('director')} <${FROM}>`, to, reply_to: ['trent@jandjbagging.com'], subject: `Time to Move the Needle: ${pend ? `${pend} to review, ` : ''}${todo.length} things for the Field Team`, html, text }),
  });
  return R({ status: r.status, to, resend: await r.json().catch(() => null) }, r.ok ? 200 : 502);
});
