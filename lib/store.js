// Simpanan data. Guna Supabase jika SUPABASE_URL & SUPABASE_SERVICE_ROLE_KEY ditetapkan,
// jika tidak guna Upstash Redis (KV_REST_API_URL & KV_REST_API_TOKEN).
const SB_URL = (process.env.SUPABASE_URL || "").replace(/\/$/, "");
const SB_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
const KV_URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const KV_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

const useSupabase = Boolean(SB_URL && SB_KEY);
export const storeReady = () => useSupabase || Boolean(KV_URL && KV_TOKEN);

/* ---------- Supabase (PostgREST) ---------- */
async function sb(path, opts = {}) {
  const r = await fetch(`${SB_URL}/rest/v1/${path}`, {
    ...opts,
    headers: {
      apikey: SB_KEY,
      Authorization: `Bearer ${SB_KEY}`,
      "Content-Type": "application/json",
      ...(opts.headers || {}),
    },
  });
  const text = await r.text();
  if (!r.ok) throw new Error(`Supabase ${r.status}: ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : null;
}

function sbTable(name) {
  return {
    async list() {
      const out = [];
      for (let from = 0; ; from += 1000) {
        const rows = await sb(`${name}?select=data&order=id`, { headers: { Range: `${from}-${from + 999}` } });
        out.push(...rows.map((r) => r.data));
        if (rows.length < 1000) return out;
      }
    },
    async get(id) {
      const rows = await sb(`${name}?select=data&id=eq.${encodeURIComponent(id)}`);
      return rows[0]?.data || null;
    },
    async put(items) {
      if (!items.length) return;
      const now = new Date().toISOString();
      await sb(name, {
        method: "POST",
        headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
        body: JSON.stringify(items.map((x) => ({ id: x.id, data: x, updated_at: now }))),
      });
    },
    async del(id) {
      await sb(`${name}?id=eq.${encodeURIComponent(id)}`, { method: "DELETE" });
    },
  };
}

/* ---------- Upstash Redis ---------- */
export async function redis(cmd) {
  const r = await fetch(KV_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${KV_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(cmd),
  });
  const j = await r.json();
  if (!r.ok || j.error) throw new Error(j.error || `Redis ${r.status}`);
  return j.result;
}

function kvTable(KEY) {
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

export const leadsTable = useSupabase ? sbTable("leads") : kvTable("leads");
export const projectsTable = useSupabase ? sbTable("projects") : kvTable("projects");

// Had permintaan ringkas: maks `max` kali bagi setiap `key` dalam `seconds` saat.
export async function rateLimit(key, max, seconds) {
  if (useSupabase) {
    return await sb("rpc/hit_rate_limit", {
      method: "POST",
      body: JSON.stringify({ p_key: key, p_max: max, p_seconds: seconds }),
    });
  }
  const n = await redis(["INCR", "rl:" + key]);
  if (n === 1) await redis(["EXPIRE", "rl:" + key, seconds]);
  return n <= max;
}
