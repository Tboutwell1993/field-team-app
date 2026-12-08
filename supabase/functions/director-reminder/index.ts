// Twice-monthly "Time to Move the Needle" email to the Field Team director(s), in the director look.
// Called by pg_cron with header x-reminder-key (value in app_secrets.reminder_key).
// Body may include {"to": "<admin email>"} to send one sample instead.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { SITE, FROM, THEMES, fromName, esc, num, usd, page, p, h2, list, stats, rows, button } from './email.ts';

const R = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data: sec } = await sb.from('app_secrets').select('value').eq('name', 'reminder_key').maybeSingle();
  if (!sec?.value || req.headers.get('x-reminder-key') !== sec.value) return R({ error: 'no' }, 404);
  const body = await req.json().catch(() => ({}));
  // Same list as the director page's To-Do tab (rpc director_todo), so the two always match.
  const { data: T, error } = await sb.rpc('director_todo');
  if (error) return R({ error: error.message }, 500);
  const d = T.digest;
  let to: string[] = d.recipients;
  if (body?.to) {
    const { data: a } = await sb.from('admins').select('email').eq('email', String(body.to).toLowerCase()).maybeSingle();
    if (!a) return R({ error: 'sample recipient must be an admin' }, 400);
    to = [a.email];
  }
  if (!to.length) return R({ error: 'no director to send to' }, 400);

  const pend = T.pending;
  const oldDays = T.old_days;
  const sinceNew = T.since_new;
  const days = (k: number) => `${k} day${k === 1 ? '' : 's'}`;
  const tiles: [string, string, string][] = [
    [num(pend), 'waiting for your review', pend ? `${d.pending_tasks} tasks, ${d.pending_receipts} receipts${oldDays ? `; oldest ${days(oldDays)}` : ''}` : 'all caught up'],
    [usd(d.owed_total), 'owed to ambassadors', d.owed_count ? `${d.owed_count} payouts${d.owed_unsent ? `, ${d.owed_unsent} not sent to Nathan yet` : ', all sent to Nathan'}` : 'nothing owed'],
    [`${num(d.active_30)} of ${num(d.ambassadors)}`, 'ambassadors active in 30 days', `${num(d.quiet_count)} quiet`],
    [num(d.active_missions), 'open tasks', sinceNew !== null ? `newest added ${days(sinceNew)} ago` : 'none yet'],
  ];
  const TAB: Record<string, string> = { review: 'Review', payouts: 'Payouts', tasks: 'Tasks', ambassadors: 'Team Members', dealers: 'Dealers', social: 'Social', kits: 'Welcome Kits' };
  const items = T.items as { lead?: string; text: string; tab?: string; list?: string }[];
  const todo: string[] = items.map((i) => `${i.lead ? `<b>${esc(i.lead)}</b> ` : ''}${esc(i.text)}${i.tab && TAB[i.tab] ? ` <span style="font-size:12px;color:${THEMES.director.mute}">(${TAB[i.tab]} tab)</span>` : ''}`);
  const recap = `Last 15 days: ${num(d.approved_15)} submissions approved, ${num(d.points_15)} points earned, ${usd(d.paid_15)} paid out.`;
  const link = `${SITE}/director/`;
  const today = new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'America/Chicago' });
  const html = page('director', {
    title: `Your Field Team check-in for ${today}`, preheader: `${pend} to review, ${usd(d.owed_total)} owed, ${todo.length} things to do.`,
    body: stats('director', tiles) + h2('director', 'Your to-do list') + list('director', todo)
      + (d.dealer_drops.length ? h2('director', 'Dealers to visit') + p('director', 'Branded sales, last 12 months vs the 12 before.', true) + rows('director', d.dealer_drops.map((x: any) => [`${esc(x.dealer)}<br><span style="font-size:12px">${esc(x.amb || '')}</span>`, `${usd(x.cur)}<br><span style="font-size:12px;color:#e07a6a">${Math.round((x.cur / x.prior - 1) * 100)}% vs ${usd(x.prior)}</span>`])) : '')
      + (d.dealer_gaps.length ? h2('director', 'Busy dealers with no ambassador') + rows('director', d.dealer_gaps.map((x: any) => [esc(x.dealer), `${usd(x.cur)} / 12 mo`])) : '') + button('director', 'Open your To-Do list', link) + p('director', esc(recap), true),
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
