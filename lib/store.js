// Simpanan data. Tiga pilihan, ikut pembolehubah persekitaran yang ada:
// 1. Supabase + fungsi RPC berahsia: SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_RPC_SECRET
// 2. Supabase + service role:        SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
// 3. Upstash Redis:                  KV_REST_API_URL, KV_REST_API_TOKEN
const SB_URL = (process.env.SUPABASE_URL || "").replace(/\/$/, "");
const SB_PUB = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY;
const SB_SECRET = process.env.SUPABASE_RPC_SECRET;
const SB_SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
const KV_URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const KV_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

const MODE = SB_URL && SB_PUB && SB_SECRET ? "rpc" : SB_URL && SB_SERVICE ? "service" : KV_URL && KV_TOKEN ? "kv" : "";
export const storeReady = () => Boolean(MODE);

/* ---------- Supabase ---------- */
async function sb(path, opts = {}, key = SB_SERVICE) {
  const r = await fetch(`${SB_URL}/rest/v1/${path}`, {
    ...opts,
    headers: {
      apikey: key,
      ...(key.startsWith("sb_") ? {} : { Authorization: `Bearer ${key}` }),
      "Content-Type": "application/json",
      ...(opts.headers || {}),
    },
  });
  const text = await r.text();
  if (!r.ok) throw new Error(`Supabase ${r.status}: ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : null;
}
const rpc = (fn, args) => sb(`rpc/${fn}`, { method: "POST", body: JSON.stringify({ p_secret: SB_SECRET, ...args }) }, SB_PUB);

function rpcTable(name) {
  return {
    list: async () => (await rpc("app_list", { p_table: name })) || [],
    get: async (id) => (await rpc("app_get", { p_table: name, p_id: id })) || null,
    put: async (items) => { if (items.length) await rpc("app_put", { p_table: name, p_items: items }); },
    del: async (id) => { await rpc("app_del", { p_table: name, p_id: id }); },
  };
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

const makeTable = (n) => (MODE === "rpc" ? rpcTable(n) : MODE === "service" ? sbTable(n) : kvTable(n));
export const leadsTable = makeTable("leads");
export const projectsTable = makeTable("projects");
export const pushTable = makeTable("push_subs");
export const agentsTable = makeTable("agents");

// Had permintaan ringkas: maks `max` kali bagi setiap `key` dalam `seconds` saat.
export async function rateLimit(key, max, seconds) {
  if (MODE === "rpc") return await rpc("app_rate_limit", { p_key: key, p_max: max, p_seconds: seconds });
  if (MODE === "service") {
    return await sb("rpc/hit_rate_limit", {
      method: "POST",
      body: JSON.stringify({ p_key: key, p_max: max, p_seconds: seconds }),
    });
  }
  const n = await redis(["INCR", "rl:" + key]);
  if (n === 1) await redis(["EXPIRE", "rl:" + key, seconds]);
  return n <= max;
}
