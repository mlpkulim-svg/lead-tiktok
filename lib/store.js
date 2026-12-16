// Simpanan dalam Upstash Redis (Vercel Marketplace) melalui REST API.
// Vercel menetapkan KV_REST_API_URL dan KV_REST_API_TOKEN bila pangkalan data disambung ke projek.
const URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

export const storeReady = () => Boolean(URL && TOKEN);

export async function redis(cmd) {
  const r = await fetch(URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(cmd),
  });
  const j = await r.json();
  if (!r.ok || j.error) throw new Error(j.error || `Redis ${r.status}`);
  return j.result;
}

function table(KEY) {
  return {
    async list() {
      const flat = (await redis(["HGETALL", KEY])) || [];
      const out = [];
      for (let i = 0; i < flat.length; i += 2) {
        try { out.push(JSON.parse(flat[i + 1])); } catch {}
      }
      return out;
    },
    async get(id) {
      const v = await redis(["HGET", KEY, id]);
      return v ? JSON.parse(v) : null;
    },
    async put(items) {
      if (!items.length) return;
      const cmd = ["HSET", KEY];
      for (const x of items) cmd.push(x.id, JSON.stringify(x));
      await redis(cmd);
    },
    async del(id) {
      await redis(["HDEL", KEY, id]);
    },
  };
}

export const leadsTable = table("leads");
export const projectsTable = table("projects");

// Bekas lama (masih dipakai oleh api/leads.js)
export const listLeads = () => leadsTable.list();
export const getLead = (id) => leadsTable.get(id);
export const putLeads = (l) => leadsTable.put(l);
export const deleteLead = (id) => leadsTable.del(id);

// Had permintaan ringkas: maks `max` kali bagi setiap `key` dalam `seconds` saat.
export async function rateLimit(key, max, seconds) {
  const n = await redis(["INCR", "rl:" + key]);
  if (n === 1) await redis(["EXPIRE", "rl:" + key, seconds]);
  return n <= max;
}
