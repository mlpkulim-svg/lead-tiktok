// Simpanan lead dalam Upstash Redis (Vercel Marketplace) melalui REST API.
// Vercel menetapkan KV_REST_API_URL dan KV_REST_API_TOKEN bila pangkalan data disambung ke projek.
const URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const KEY = "leads";

export const storeReady = () => Boolean(URL && TOKEN);

async function redis(cmd) {
  const r = await fetch(URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(cmd),
  });
  const j = await r.json();
  if (!r.ok || j.error) throw new Error(j.error || `Redis ${r.status}`);
  return j.result;
}

export async function listLeads() {
  const flat = (await redis(["HGETALL", KEY])) || [];
  const out = [];
  for (let i = 0; i < flat.length; i += 2) {
    try { out.push(JSON.parse(flat[i + 1])); } catch {}
  }
  return out;
}
export async function getLead(id) {
  const v = await redis(["HGET", KEY, id]);
  return v ? JSON.parse(v) : null;
}
export async function putLeads(leads) {
  if (!leads.length) return;
  const cmd = ["HSET", KEY];
  for (const l of leads) cmd.push(l.id, JSON.stringify(l));
  await redis(cmd);
}
export async function deleteLead(id) {
  await redis(["HDEL", KEY, id]);
}
