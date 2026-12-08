// "Send PayPal File To Nathan": emails the payout CSV with a "Mark these paid" link, in the director look.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { SITE, FROM, fromName, esc, usd, page, p, rows, button } from './email.ts';

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, 'Content-Type': 'application/json' } });
const b64 = (s: string) => { const b = new TextEncoder().encode(s); let x = ''; for (const c of b) x += String.fromCharCode(c); return btoa(x); };

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const key = Deno.env.get('RESEND_API_KEY');
    if (!key) return json({ error: 'Email is not set up yet (RESEND_API_KEY secret missing).' }, 500);
    const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } });
    const { data: isAdmin } = await sb.rpc('is_admin');
    if (!isAdmin) return json({ error: 'Only directors can send the PayPal file.' }, 403);
    const { data: { user } } = await sb.auth.getUser();
    const { ids } = await req.json();
    if (!Array.isArray(ids) || !ids.length) return json({ error: 'Select at least one payout.' }, 400);
    const { data: st } = await sb.from('admin_settings').select('payout_email').eq('id', 1).maybeSingle();
    const to = st?.payout_email;
    if (!to) return json({ error: 'No payout email is set in Settings.' }, 400);
    const { data: pays, error } = await sb.from('payouts').select('*').in('id', ids).eq('status', 'owed');
    if (error) throw error;
    if (!pays?.length) return json({ error: 'None of those payouts are still owed.' }, 400);
    const { data: ambs } = await sb.from('ambassadors').select('id,name,paypal').in('id', pays.map((x) => x.ambassador_id));
    const A = new Map((ambs ?? []).map((a) => [a.id, a]));
    if (pays.some((x) => !A.get(x.ambassador_id)?.paypal)) return json({ error: 'Some selected people have no PayPal email.' }, 400);
    const { data: batch, error: be } = await sb.rpc('create_payout_batch', { ids: pays.map((x) => x.id), sent_to: to });
    if (be) throw be;
    const link = `${SITE}/paid/?b=${batch.id}#t=${batch.token}`;
    const clean = (s: string) => String(s ?? '').replace(/[,"\n\r]/g, ' ');
    const csv = pays.map((x) => [A.get(x.ambassador_id)!.paypal, Number(x.amount).toFixed(2), 'USD', String(x.id).slice(0, 30), clean(x.source || 'J&J Field Team payout')].join(',')).join('\n');
    const total = pays.reduce((t, x) => t + Number(x.amount), 0);
    const day = new Date().toISOString().slice(0, 10);
    const sender = user?.email ?? 'the Field Team director';
    const s = pays.length > 1 ? 's' : '';
    const html = page('director', {
      title: `${pays.length} payout${s} to send: ${usd(total)}`, preheader: `Field Team payout file, ${usd(total)} total.`,
      body: p('director', `Hi Nathan, here is the Field Team payout file. The CSV is attached.`)
        + rows('director', pays.map((x) => [`${esc(A.get(x.ambassador_id)!.name)}<br><span style="font-size:12px">${esc(A.get(x.ambassador_id)!.paypal)}</span>`, usd(x.amount)] as [string, string]).concat([['<b>Total</b>', `<b>${usd(total)}</b>`]]))
        + p('director', 'To pay: in PayPal go to Pay &amp; Get Paid, then Payouts, and upload the attached CSV.')
        + p('director', `Once they're paid, click the button. It marks exactly these ${pays.length} as paid in the Field Team app.`)
        + button('director', 'Mark these paid', link)
        + p('director', `Sent by ${esc(sender)} from the director page. Reply to reach them.`, true),
    });
    const text = `J&J Field Team Director\n\nHi Nathan,\n\nHere is the Field Team payout file: ${pays.length} payout${s}, ${usd(total)} total.\n\n${pays.map((x) => `${A.get(x.ambassador_id)!.name} (${A.get(x.ambassador_id)!.paypal}): ${usd(x.amount)}`).join('\n')}\n\nTo pay: in PayPal go to Pay & Get Paid, then Payouts, and upload the attached CSV.\n\nOnce they're paid, open this link to mark exactly these ${pays.length} as paid:\n${link}\n\nSent by ${sender} from the director page. Reply to reach them.`;
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: `${fromName('director')} <${FROM}>`, to: [to], reply_to: user?.email ? [user.email] : undefined, subject: `Field Team payouts to send: ${pays.length} for ${usd(total)} (${day})`, html, text, attachments: [{ filename: `field-team-payouts-${day}.csv`, content: b64(csv) }] }),
    });
    const out = await r.json().catch(() => ({}));
    if (!r.ok) return json({ error: 'Email failed: ' + (out?.message ?? r.status) }, 502);
    return json({ ok: true, to, count: pays.length, total, batch: batch.id });
  } catch (e) {
    return json({ error: String((e as Error)?.message ?? e) }, 500);
  }
});
