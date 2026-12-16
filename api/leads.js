import { checkAuth } from "../lib/auth.js";
import { storeReady, listLeads, getLead, putLeads, deleteLead } from "../lib/store.js";

const FIELDS = ["id", "nama", "telefon", "tiktok", "produk", "catatan", "followup", "peringkat", "sumber", "dicipta", "dikemaskini"];
const STAGES = ["baru", "dihubungi", "berminat", "closing", "tolak"];

function sanitize(o) {
  const l = {};
  for (const k of FIELDS) if (o[k] != null) l[k] = String(o[k]).slice(0, k === "catatan" ? 1000 : 200);
  if (!/^[a-z0-9]{6,40}$/i.test(l.id || "")) throw new Error("id tidak sah");
  if (l.peringkat && !STAGES.includes(l.peringkat)) l.peringkat = "baru";
  return l;
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (!storeReady()) return res.status(503).json({ error: "Pangkalan data belum disambung" });
  if (!checkAuth(req, res)) return;
  try {
    if (req.method === "GET") return res.json({ leads: await listLeads() });

    if (req.method === "POST") {
      const arr = Array.isArray(req.body?.leads) ? req.body.leads : [req.body?.lead];
      const leads = arr.filter(Boolean).slice(0, 500).map(sanitize);
      await putLeads(leads);
      return res.json({ ok: true, count: leads.length });
    }

    if (req.method === "PATCH") {
      const id = String(req.query.id || "");
      const cur = await getLead(id);
      if (!cur) return res.status(404).json({ error: "Lead tidak dijumpai" });
      const next = sanitize({ ...cur, ...req.body, id });
      await putLeads([next]);
      return res.json({ ok: true, lead: next });
    }

    if (req.method === "DELETE") {
      await deleteLead(String(req.query.id || ""));
      return res.json({ ok: true });
    }

    res.setHeader("Allow", "GET, POST, PATCH, DELETE");
    return res.status(405).json({ error: "Kaedah tidak dibenarkan" });
  } catch (e) {
    console.error(e);
    return res.status(400).json({ error: e.message || "Ralat" });
  }
}
