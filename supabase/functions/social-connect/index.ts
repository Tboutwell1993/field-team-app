// Director-only. Finishes "Connect Facebook & Instagram": swaps the Facebook Login code for a
// long-lived token, then saves each Page (and its linked Instagram business account) with a
// Page token, which does not expire. Also: set_brand, enable, disconnect.
// Secrets: META_APP_ID, META_APP_SECRET, YOUTUBE_API_KEY. add_youtube saves a channel by its @handle.
import { createClient } from "jsr:@supabase/supabase-js@2";

const G = "https://graph.facebook.com/v24.0";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
async function g(path: string, params: Record<string, string>) {
  const u = new URL(G + path);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  const r = await fetch(u); const b = await r.json();
  if (!r.ok || b.error) throw new Error(b.error?.message || `Graph ${r.status}`);
  return b;
}
const guessBrand = (s: string) => /legend/i.test(s) ? "legends" : /backwoods/i.test(s) ? "backwoods" : null;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const url = Deno.env.get("SUPABASE_URL")!;
  const user = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") || "" } } });
  const { data: ok } = await user.rpc("is_admin");
  if (!ok) return json({ error: "Directors only." }, 403);
  const db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const body = await req.json().catch(() => ({}));
  try {
    if (body.action === "set_brand") {
      if (!["backwoods", "legends"].includes(body.brand)) throw new Error("Unknown brand.");
      await db.from("social_accounts").update({ brand: body.brand }).eq("id", body.id);
      return json({ ok: true });
    }
    if (body.action === "enable") {
      await db.from("social_accounts").update({ active: true }).eq("id", body.id).not("token", "is", null);
      return json({ ok: true });
    }
    if (body.action === "add_youtube") {
      const key = Deno.env.get("YOUTUBE_API_KEY");
      if (!key) throw new Error("The YouTube API key isn't saved in Supabase yet.");
      if (!["backwoods", "legends"].includes(body.brand)) throw new Error("Pick Backwoods or Legends.");
      const h = String(body.handle || "").trim().replace(/^https?:\/\/(www\.)?youtube\.com\//, "").replace(/^@?/, "@");
      const r = await fetch(`https://www.googleapis.com/youtube/v3/channels?part=id,snippet&forHandle=${encodeURIComponent(h)}&key=${key}`);
      const b = await r.json();
      if (!r.ok || b.error) throw new Error(b.error?.message || `YouTube ${r.status}`);
      const ch = b.items?.[0];
      if (!ch) throw new Error(`No YouTube channel found for ${h}.`);
      const up = await db.from("social_accounts").upsert({ id: `youtube:${ch.id}`, platform: "youtube", brand: body.brand, account_id: ch.id, name: ch.snippet?.title || h,
        token: "api-key", active: true, connected_at: new Date().toISOString(), last_error: null });
      if (up.error) throw new Error(up.error.message);
      return json({ connected: [{ id: `youtube:${ch.id}`, platform: "youtube", name: ch.snippet?.title || h, brand: body.brand, active: true }] });
    }
    if (body.action === "disconnect") {
      await db.from("social_accounts").update({ active: false, token: null }).eq("id", body.id);
      return json({ ok: true });
    }
    if (body.action !== "exchange") throw new Error("Unknown action.");
    const appId = Deno.env.get("META_APP_ID"), secret = Deno.env.get("META_APP_SECRET");
    if (!appId || !secret) throw new Error("The Meta app keys aren't saved in Supabase yet.");
    const short = await g("/oauth/access_token", { client_id: appId, client_secret: secret, redirect_uri: body.redirect_uri, code: body.code });
    const long = await g("/oauth/access_token", { grant_type: "fb_exchange_token", client_id: appId, client_secret: secret, fb_exchange_token: short.access_token });
    const tok = long.access_token, PF = "id,name,access_token,instagram_business_account{id,username}";
    const list: any[] = [...((await g("/me/accounts", { access_token: tok, fields: PF, limit: "100" })).data || [])];
    // Pages held through a business portfolio may not show under /me/accounts.
    try {
      const biz = await g("/me/businesses", { access_token: tok, fields: "id,name", limit: "50" });
      for (const b of biz.data || []) for (const edge of ["owned_pages", "client_pages"]) {
        try { const r = await g(`/${b.id}/${edge}`, { access_token: tok, fields: PF, limit: "100" }); list.push(...(r.data || [])); } catch (_) { /* no access */ }
      }
    } catch (_) { /* no business access */ }
    const seen = new Set<string>(), pages = { data: list.filter((p) => p.access_token && !seen.has(p.id) && seen.add(p.id)) };
    const rows: any[] = [];
    for (const p of pages.data || []) {
      // Pages that aren't clearly Backwoods or Legends are saved switched off.
      const guess = guessBrand(p.name + " " + (p.instagram_business_account?.username || "")), brand = guess || "backwoods", active = !!guess;
      rows.push({ id: `facebook:${p.id}`, platform: "facebook", brand, account_id: p.id, name: p.name, page_id: p.id, token: p.access_token, active, connected_at: new Date().toISOString(), last_error: null });
      const ig = p.instagram_business_account;
      if (ig?.id) rows.push({ id: `instagram:${ig.id}`, platform: "instagram", brand, account_id: ig.id, name: ig.username, page_id: p.id, token: p.access_token, active, connected_at: new Date().toISOString(), last_error: null });
    }
    if (!rows.length) {
      let perms = "";
      try { perms = ((await g("/me/permissions", { access_token: tok })).data || []).filter((x: any) => x.status === "granted").map((x: any) => x.permission).join(", "); } catch (_) { /* ignore */ }
      throw new Error(`No Facebook Pages came back (found ${list.length} without page access). Permissions granted: ${perms || "none"}.`);
    }
    // Keep a brand the director already set
    const { data: old } = await db.from("social_accounts").select("id,brand,active").in("id", rows.map((r) => r.id));
    for (const r of rows) { const o = old?.find((x) => x.id === r.id); if (o) { r.brand = o.brand; r.active = o.active || r.active; } }
    const up = await db.from("social_accounts").upsert(rows);
    if (up.error) throw new Error(up.error.message);
    return json({ connected: rows.map((r) => ({ id: r.id, platform: r.platform, name: r.name, brand: r.brand, active: r.active })) });
  } catch (e) {
    return json({ error: (e as Error).message }, 400);
  }
});
