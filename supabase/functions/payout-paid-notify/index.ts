// Emails an ambassador when one of their payouts is marked paid, in their team's look.
// Called by the payouts_paid_notify trigger (pg_net) with header x-notify-key = app_secrets.notify_key.
// Body {payout_id} for a real send, or {sample_to, team, amount} to send a sample to an admin.
// Skips staff, and skips everything while settings.prelaunch is on.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { SITE, FROM, THEMES, fromName, esc, num, usd, page, p, rows, button } from './email.ts';

const R = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'Content-Type': 'application/json' } });
const DEFAULT_TIERS = [{ min: 0, name: 'Member' }, { min: 2500, name: 'Bronze' }, { min: 10000, name: 'Silver' }, { min: 25000, name: 'Gold' }, { min: 75000, name: 'Black' }];

Deno.serve(async (req) => {
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data: sec } = await sb.from('app_secrets').select('value').eq('name', 'notify_key').maybeSingle();
  if (!sec?.value || req.headers.get('x-notify-key') !== sec.value) return R({ error: 'no' }, 404);
  const body = await req.json().catch(() => ({}));
  const { data: st } = await sb.from('settings').select('prelaunch,tiers').eq('id', 1).maybeSingle();

  let a: any, pay: any, to: string;
  if (body.sample_to) {
    const { data: adm } = await sb.from('admins').select('email,name').eq('email', String(body.sample_to).toLowerCase()).maybeSingle();
    if (!adm) return R({ error: 'sample recipient must be an admin' }, 400);
    const { data: me } = await sb.from('ambassadors').select('*').ilike('email', adm.email).maybeSingle();
    a = { ...(me ?? {}), name: me?.name || adm.name || 'Trent', teams: [body.team || 'backwoods'], lifetime_points: me?.lifetime_points || 12700, points_balance: me?.points_balance || 8200, paypal: me?.paypal || adm.email };
    pay = { amount: body.amount || 157, source: 'Rebate 30% at your dealer' };
    to = adm.email;
  } else {
    const { data: x } = await sb.from('payouts').select('*').eq('id', body.payout_id).maybeSingle();
    if (!x || x.status !== 'paid') return R({ skipped: 'not paid' });
    if (st?.prelaunch) return R({ skipped: 'prelaunch' });
    const { data: amb } = await sb.from('ambassadors').select('*').eq('id', x.ambassador_id).maybeSingle();
    if (!amb?.email) return R({ skipped: 'no email' });
    if (amb.staff) return R({ skipped: 'staff' });
    a = amb; pay = x; to = amb.email;
  }

  const teams: string[] = a.teams ?? [];
  const b = teams.includes('backwoods') || !teams.includes('legends') ? 'backwoods' : 'legends';
  const t = THEMES[b];
  const T = (Array.isArray(st?.tiers) && st!.tiers.length ? st!.tiers : DEFAULT_TIERS).filter((x: any) => x?.name).sort((x: any, y: any) => x.min - y.min);
  let i = 0; T.forEach((x: any, k: number) => { if ((a.lifetime_points || 0) >= x.min) i = k; });
  const tier = T[i], next = T[i + 1];
  const first = String(a.name || '').split(' ')[0] || 'there';
  const what = /rebate/i.test(pay.source || '') ? 'rebate' : 'payout';
  const link = `${SITE}/${b}/`;
  const rankLine = `${tier.name}, rank ${i + 1} of ${T.length}`;
  const nextLine = next ? `${num(next.min - (a.lifetime_points || 0))} lifetime points to ${next.name}` : 'Top rank. Thanks for all you do.';
  const title = `Your ${what} has been paid`;

  const html = page(b, {
    title, preheader: `${usd(pay.amount)} sent to your PayPal.`,
    body: p(b, `Hi ${esc(first)}, we sent <b style="color:${t.accent}">${usd(pay.amount)}</b> to your PayPal${a.paypal ? ` (${esc(a.paypal)})` : ''}. It should already be in your account. Thanks for repping ${t.name}.`)
      + rows(b, [['For', esc(pay.source || 'Field Team payout')], ['Points balance', num(a.points_balance)], ['Your rank', `<b>${esc(rankLine)}</b><br><span style="color:${t.mute};font-size:12px">${esc(nextLine)}</span>`]])
      + button(b, 'See your points', link),
  });
  const text = `${t.team}\n\n${title}\n\nHi ${first}, we sent ${usd(pay.amount)} to your PayPal${a.paypal ? ` (${a.paypal})` : ''}. It should already be in your account. Thanks for repping ${t.name}.\n\nFor: ${pay.source || 'Field Team payout'}\nPoints balance: ${num(a.points_balance)}\nYour rank: ${rankLine} (${nextLine})\n\nSee your points: ${link}\n\nQuestions? Just reply to this email.`;
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${Deno.env.get('RESEND_API_KEY')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: `${fromName(b)} <${FROM}>`, to: [to], reply_to: ['bigdrock38@gmail.com'], subject: `${body.sample_to ? 'SAMPLE: ' : ''}Your ${t.name} ${what} of ${usd(pay.amount)} has been paid`, html, text }),
  });
  return R({ status: r.status, to, team: b, resend: await r.json().catch(() => null) }, r.ok ? 200 : 502);
});
