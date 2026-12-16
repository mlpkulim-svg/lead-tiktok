import { checkAuth } from "../lib/auth.js";
import { storeReady, leadsTable } from "../lib/store.js";
import { cleanLead } from "../lib/model.js";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (!storeReady()) return res.status(503).json({ error: "Pangkalan data belum disambung" });
  if (!checkAuth(req, res)) return;
  try {
    if (req.method === "GET") return res.json({ leads: await leadsTable.list() });

    if (req.method === "POST") {
      const arr = Array.isArray(req.body?.leads) ? req.body.leads : [req.body?.lead];
      const leads = arr.filter(Boolean).slice(0, 500).map(cleanLead);
      await leadsTable.put(leads);
      return res.json({ ok: true, count: leads.length });
    }

    if (req.method === "PATCH") {
      const id = String(req.query.id || "");
      const cur = await leadsTable.get(id);
      if (!cur) return res.status(404).json({ error: "Lead tidak dijumpai" });
      const next = cleanLead({ ...cur, ...req.body, id });
      await leadsTable.put([next]);
      return res.json({ ok: true, lead: next });
    }

    if (req.method === "DELETE") {
      await leadsTable.del(String(req.query.id || ""));
      return res.json({ ok: true });
    }

    res.setHeader("Allow", "GET, POST, PATCH, DELETE");
    return res.status(405).json({ error: "Kaedah tidak dibenarkan" });
  } catch (e) {
    console.error(e);
    return res.status(400).json({ error: e.message || "Ralat" });
  }
}
