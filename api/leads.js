import { authAny } from "../lib/auth.js";
import { storeReady, leadsTable } from "../lib/store.js";
import { cleanLead } from "../lib/model.js";

// Medan yang ejen boleh ubah pada lead mereka sendiri.
const AGENT_EDIT = ["peringkat", "followup", "catatan", "bajet", "masa", "dikemaskini"];

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (!storeReady()) return res.status(503).json({ error: "Pangkalan data belum disambung" });
  try {
    const who = await authAny(req, res);
    if (!who) return;
    const agent = who.role === "agent" ? who.agent : null;
    if (req.method === "GET") {
      const all = await leadsTable.list();
      return res.json({ leads: agent ? all.filter((l) => l.ejen === agent.id) : all, me: agent ? { role: "agent", id: agent.id, nama: agent.nama } : { role: "manager" } });
    }
    if (agent && req.method !== "PATCH") return res.status(403).json({ error: "Tidak dibenarkan untuk ejen" });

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
      if (agent && cur.ejen !== agent.id) return res.status(403).json({ error: "Lead ini bukan milik anda" });
      const body = agent ? Object.fromEntries(AGENT_EDIT.filter((k) => k in (req.body || {})).map((k) => [k, req.body[k]])) : req.body;
      const next = cleanLead({ ...cur, ...body, id });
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
