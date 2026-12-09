// Pulls recent comments, Instagram posts that tag us (kind "tag", left for director review) and Facebook reactions (where Meta says who reacted) on the
// connected Backwoods / Legends accounts, stores them in social_engagements, then runs
// social_match() to credit ambassadors. Called every 15 minutes by pg_cron with the
// x-sync-key header (app_secrets.social_sync_key), or by a director's "Sync now" button (their sign-in token).
import { createClient } from "jsr:@supabase/supabase-js@2";

const G = "https://graph.facebook.com/v24.0";
const DAYS = 7;
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-sync-key" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

async function g(path: string, token: string, params: Record<string, string> = {}) {
  const u = new URL(path.startsWith("http") ? path : G + path);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  if (!u.searchParams.has("access_token")) u.searchParams.set("access_token", token);
  const r = await fetch(u);
  const b = await r.json();
  if (!r.ok || b.error) throw new Error(b.error?.message || `Graph ${r.status}`);
  return b;
}
async function all(path: string, token: string, params: Record<string, string>, max = 500) {
  const out: any[] = [];
  let b = await g(path, token, params);
  while (true) {
    out.push(...(b.data || []));
    if (!b.paging?.next || out.length >= max) break;
    b = await g(b.paging.next, token);
  }
  return out;
}

type Row = Record<string, unknown>;

async function syncInstagram(acc: any): Promise<Row[]> {
  const since = Date.now() - DAYS * 864e5;
  const media = await g(`/${acc.account_id}/media`, acc.token, { fields: "id,caption,permalink,timestamp", limit: "15" });
  const rows: Row[] = [];
  for (const p of media.data || []) {
    const cs = await all(`/${p.id}/comments`, acc.token, { fields: "id,text,timestamp,username,from,replies{id,text,timestamp,username,from}", limit: "50" });
    const flat = cs.flatMap((c: any) => [c, ...(c.replies?.data || [])]);
    for (const c of flat) {
      const handle = c.username || c.from?.username;
      if (!handle || handle.toLowerCase() === (acc.name || "").toLowerCase()) continue;
      if (new Date(c.timestamp).getTime() < since) continue;
      rows.push({ id: `instagram:comment:${c.id}`, platform: "instagram", brand: acc.brand, kind: "comment", post_id: p.id, post_url: p.permalink,
        post_text: (p.caption || "").slice(0, 200), author_id: c.from?.id || null, author_handle: handle.toLowerCase(), text: c.text, at: c.timestamp });
    }
  }
  // Posts by other people that tag our account in the photo/video or as a collaborator.
  // (Caption @mentions need Meta webhooks, which come after app approval.)
  try {
    const tagged = await g(`/${acc.account_id}/tags`, acc.token, { fields: "id,caption,permalink,timestamp,username,media_type,media_url,thumbnail_url", limit: "50" });
    for (const t of tagged.data || []) {
      if (!t.username || new Date(t.timestamp).getTime() < since) continue;
      rows.push({ id: `instagram:tag:${t.id}`, platform: "instagram", brand: acc.brand, kind: "tag", post_id: t.id, post_url: t.permalink,
        post_text: (t.caption || "").slice(0, 200), author_handle: t.username.toLowerCase(), text: (t.caption || "").slice(0, 500),
        media_url: t.media_type === "VIDEO" ? t.thumbnail_url || null : t.media_url || null, at: t.timestamp });
    }
  } catch (e) { console.error("instagram tags", acc.id, (e as Error).message); }
  return rows;
}

async function syncFacebook(acc: any): Promise<Row[]> {
  const since = Date.now() - DAYS * 864e5;
  const posts = await g(`/${acc.account_id}/posts`, acc.token, { fields: "id,message,permalink_url,created_time", limit: "15" });
  const rows: Row[] = [];
  for (const p of posts.data || []) {
    const cs = await all(`/${p.id}/comments`, acc.token, { fields: "id,message,created_time,from", filter: "stream", limit: "100" });
    for (const c of cs) {
      if (c.from?.id === acc.account_id) continue;
      if (new Date(c.created_time).getTime() < since) continue;
      rows.push({ id: `facebook:comment:${c.id}`, platform: "facebook", brand: acc.brand, kind: "comment", post_id: p.id, post_url: p.permalink_url,
        post_text: (p.message || "").slice(0, 200), author_id: c.from?.id || null, author_name: c.from?.name || null, text: c.message, at: c.created_time });
    }
    // Reactions: Meta may or may not say who reacted. Record them only when it does.
    if (new Date(p.created_time).getTime() >= since) {
      try {
        const rs = await all(`/${p.id}/reactions`, acc.token, { fields: "id,name,type", limit: "100" });
        for (const r of rs) if (r.id && r.name && r.id !== acc.account_id)
          rows.push({ id: `facebook:like:${p.id}:${r.id}`, platform: "facebook", brand: acc.brand, kind: "like", post_id: p.id, post_url: p.permalink_url,
            post_text: (p.message || "").slice(0, 200), author_id: r.id, author_name: r.name, text: r.type, at: new Date().toISOString() });
      } catch (_) { /* not available: likes stay on screenshots */ }
    }
  }
  return rows;
}

// YouTube: public comments, read with an API key (secret YOUTUBE_API_KEY). account_id = channel id.
async function syncYouTube(acc: any): Promise<Row[]> {
  const key = Deno.env.get("YOUTUBE_API_KEY");
  if (!key) throw new Error("YouTube API key isn't saved in Supabase yet.");
  const since = Date.now() - DAYS * 864e5;
  const u = new URL("https://www.googleapis.com/youtube/v3/commentThreads");
  u.search = new URLSearchParams({ part: "snippet,replies", allThreadsRelatedToChannelId: acc.account_id, maxResults: "100", order: "time", key }).toString();
  const r = await fetch(u); const b = await r.json();
  if (!r.ok || b.error) throw new Error(b.error?.message || `YouTube ${r.status}`);
  const rows: Row[] = [];
  for (const t of b.items || []) {
    const vid = t.snippet.videoId;
    for (const c of [t.snippet.topLevelComment, ...(t.replies?.comments || [])]) {
      const s = c.snippet, ch = s.authorChannelId?.value;
      if (!ch || ch === acc.account_id || new Date(s.publishedAt).getTime() < since) continue;
      rows.push({ id: `youtube:comment:${c.id}`, platform: "youtube", brand: acc.brand, kind: "comment", post_id: vid, post_url: `https://www.youtube.com/watch?v=${vid}`,
        post_text: null, author_id: ch, author_handle: String(s.authorDisplayName || "").replace(/^@/, "").toLowerCase(), author_name: s.authorDisplayName, text: s.textOriginal, at: s.publishedAt });
    }
  }
  return rows;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const url = Deno.env.get("SUPABASE_URL")!, svc = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const db = createClient(url, svc);
  // Auth: cron key, or a signed-in director
  const key = req.headers.get("x-sync-key");
  const { data: sk } = await db.from("app_secrets").select("value").eq("name", "social_sync_key").maybeSingle();
  if (!(key && sk?.value && key === sk.value)) {
    const auth = req.headers.get("Authorization") || "";
    const user = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
    const { data: ok } = await user.rpc("is_admin");
    if (!ok) return json({ error: "Directors only." }, 403);
  }
  const { data: accs, error } = await db.from("social_accounts").select("*").eq("active", true);
  if (error) return json({ error: error.message }, 500);
  const report: any[] = [];
  for (const acc of accs || []) {
    try {
      const rows = acc.platform === "instagram" ? await syncInstagram(acc) : acc.platform === "facebook" ? await syncFacebook(acc)
        : acc.platform === "youtube" ? await syncYouTube(acc) : [];
      if (rows.length) {
        const r = await db.from("social_engagements").upsert(rows, { onConflict: "id", ignoreDuplicates: true });
        if (r.error) throw new Error(r.error.message);
      }
      await db.from("social_accounts").update({ last_sync: new Date().toISOString(), last_error: null }).eq("id", acc.id);
      report.push({ account: acc.id, found: rows.length });
    } catch (e) {
      await db.from("social_accounts").update({ last_error: String((e as Error).message).slice(0, 300) }).eq("id", acc.id);
      report.push({ account: acc.id, error: (e as Error).message });
    }
  }
  const m = await db.rpc("social_match");
  return json({ accounts: report, credited: m.data ?? 0, matchError: m.error?.message });
});
