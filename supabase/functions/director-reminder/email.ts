// Shared look for every Field Team email, matching the app.
// brand: 'backwoods' | 'legends' for ambassador mail, 'director' for Derek / Nathan / Trent mail.
// Copy this file next to a function's index.ts when deploying (import from './email.ts').

export const SITE = 'https://fieldteam.jandjbagging.com';
export const FROM = 'fieldteam@fieldteam.jandjbagging.com';
export type Brand = 'backwoods' | 'legends' | 'director';

export const THEMES = {
  backwoods: { name: 'Backwoods', team: 'Backwoods Field Team', bg: '#0f100f', panel: '#1c1e1c', card: '#262825', ink: '#F2F1EC', mute: '#a9a99f', line: '#33352f', accent: '#FFD100', onAccent: '#1c1e1c' },
  legends: { name: 'Legends', team: 'Legends Field Team', bg: '#000000', panel: '#1A1A1A', card: '#242424', ink: '#F5F2E9', mute: '#a9a498', line: '#2f2f2f', accent: '#23B1BD', onAccent: '#1C1C1C' },
  director: { name: 'J&J Field Team', team: 'J&J Field Team Director', bg: '#0e0e0e', panel: '#1b1b1b', card: '#252525', ink: '#F2F1EC', mute: '#a7a59d', line: '#303030', accent: '#D6D2C4', onAccent: '#1c1c1c' },
} as const;

export const fromName = (b: Brand) => THEMES[b].team;
export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
export const num = (x: number) => Number(x || 0).toLocaleString('en-US');
export const usd = (x: number) => '$' + Number(x || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const HF = "'EB Garamond',Garamond,Georgia,'Times New Roman',serif";
const BF = "Montserrat,'Segoe UI',Arial,Helvetica,sans-serif";
const img = (file: string, alt: string, w: number) => `<img src="${SITE}/icons/${file}" alt="${alt}" width="${w}" style="display:block;width:${w}px;max-width:100%;height:auto;border:0;outline:none">`;

function head(b: Brand) {
  const t = THEMES[b];
  if (b === 'backwoods') return `${img('backwoods-logo-white.png', 'Backwoods', 230)}<div style="margin-top:10px;color:${t.accent};font:italic 15px ${HF};letter-spacing:.04em">Settling Is Not An Option&trade;</div>`;
  if (b === 'legends') return `${img('legends-logo-light.png', 'Legends', 150)}<div style="margin-top:8px">${img('legends-tagline.png', 'Fuel Your Legend', 190)}</div>`;
  return `<table role="presentation" cellspacing="0" cellpadding="0"><tr><td style="padding-right:16px;vertical-align:middle">${img('backwoods-logo-white.png', 'Backwoods', 160)}</td><td style="border-left:1px solid ${t.line};padding-left:16px;vertical-align:middle">${img('legends-logo-light.png', 'Legends', 84)}</td></tr></table>
<div style="margin-top:12px;color:${t.ink};font:bold 20px ${HF};letter-spacing:.03em">J&amp;J Field Team Director</div><div style="color:${t.accent};font:italic 15px ${HF}">Time to Move the Needle</div>`;
}

/** A big button in the brand accent. */
export const button = (b: Brand, label: string, url: string) => { const t = THEMES[b];
  return `<table role="presentation" cellspacing="0" cellpadding="0" style="margin:20px 0 8px"><tr><td style="background:${t.accent};border-radius:10px"><a href="${url}" style="display:inline-block;padding:13px 24px;color:${t.onAccent};font:bold 15px ${BF};text-decoration:none">${esc(label)}</a></td></tr></table>`; };

/** Label / value rows. */
export const rows = (b: Brand, items: [string, string][]) => { const t = THEMES[b];
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="font:14px ${BF};color:${t.ink};margin:6px 0">${items.map(([k, v], i) => `<tr><td style="padding:9px 0;color:${t.mute};${i ? `border-top:1px solid ${t.line};` : ''}">${k}</td><td style="padding:9px 0;text-align:right;${i ? `border-top:1px solid ${t.line};` : ''}">${v}</td></tr>`).join('')}</table>`; };

/** Two-across stat tiles: [big, label, small][] */
export const stats = (b: Brand, items: [string, string, string][]) => { const t = THEMES[b];
  const cell = ([big, label, sub]: [string, string, string]) => `<td width="50%" style="padding:5px;vertical-align:top"><div style="background:${t.card};border:1px solid ${t.line};border-radius:12px;padding:12px 14px"><div style="font:bold 24px ${HF};color:${t.ink}">${esc(big)}</div><div style="font:14px ${BF};color:${t.ink}">${esc(label)}</div><div style="font:12px ${BF};color:${t.mute}">${esc(sub)}</div></div></td>`;
  let out = ''; for (let i = 0; i < items.length; i += 2) out += `<tr>${cell(items[i])}${items[i + 1] ? cell(items[i + 1]) : '<td></td>'}</tr>`;
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:4px -5px 8px">${out}</table>`; };

export const p = (b: Brand, html: string, small = false) => `<p style="margin:0 0 14px;font:${small ? '13px' : '15px'}/1.55 ${BF};color:${small ? THEMES[b].mute : THEMES[b].ink}">${html}</p>`;
export const h2 = (b: Brand, text: string) => `<div style="font:bold 19px ${HF};color:${THEMES[b].ink};margin:18px 0 8px">${esc(text)}</div>`;
export const list = (b: Brand, items: string[], ordered = true) => { const tag = ordered ? 'ol' : 'ul';
  return `<${tag} style="margin:0 0 8px;padding-left:22px;font:15px/1.55 ${BF};color:${THEMES[b].ink}">${items.map((x) => `<li style="margin-bottom:7px">${x}</li>`).join('')}</${tag}>`; };

/** Whole email. body is HTML built with the helpers above. */
export function page(b: Brand, o: { title: string; preheader?: string; body: string; footer?: string }) {
  const t = THEMES[b];
  return `<!DOCTYPE html><html><head><meta name="color-scheme" content="dark light"><meta name="supported-color-schemes" content="dark light"></head><body style="margin:0;padding:0;background:${t.bg}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(o.preheader || '')}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:${t.bg}"><tr><td align="center" style="padding:18px 10px">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:580px">
<tr><td style="padding:26px 26px 22px;background:${t.bg};border:1px solid ${t.line};border-bottom:3px solid ${t.accent};border-radius:14px 14px 0 0">${head(b)}</td></tr>
<tr><td style="padding:24px 26px 20px;background:${t.panel};border:1px solid ${t.line};border-top:0;border-radius:0 0 14px 14px">
<div style="font:bold 26px/1.2 ${HF};color:${t.ink};margin:0 0 12px">${esc(o.title)}</div>${o.body}</td></tr>
<tr><td style="padding:14px 8px;text-align:center;font:12px/1.5 ${BF};color:${t.mute}">${o.footer ?? `${esc(t.team)} &middot; J&amp;J Bagging<br>Questions? Just reply to this email.`}</td></tr>
</table></td></tr></table></body></html>`;
}
