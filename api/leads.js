import { authAny } from "../lib/auth.js";
import { storeReady, leadsTable } from "../lib/store.js";
import { cleanLead } from "../lib/model.js";
import { notifyOwner, pushReady } from "../lib/push.js";

// Beritahu ejen bila lead baru dipass kepada mereka (maks 4 saat supaya respons tidak lambat).
async function notifyPassed(before, after) {
  if (!pushReady()) return;
  const byAgent = {};
  for (const l of after) if (l.ejen && before.get(l.id) !== l.ejen) (byAgent[l.ejen] ||= []).push(l);
  const jobs = Object.entries(byAgent).map(([ag, ls]) => {
    const names = ls.slice(0, 3).map((l) => String(l.nama || l.telefon || "Tanpa nama").split(/\s+/).slice(0, 2).join(" "));
    return notifyOwner(ag, {
      title: ls.length > 1 ? `${ls.length} lead baru untuk anda` : "Lead baru untuk anda",
      body: names.join(", ") + (ls.length > 3 ? "…" : "") + "\nTekan untuk buka dan hubungi segera.",
      url: "/", tag: "pass-" + Date.now(),
    }).catch((e) => console.error("notify ejen", e));
  });
  if (jobs.length) await Promise.race([Promise.all(jobs), new Promise((r) => setTimeout(r, 4000))]);
}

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
      const before = leads.some((l) => l.ejen) ? new Map((await leadsTable.list()).map((l) => [l.id, l.ejen || ""])) : new Map();
      await leadsTable.put(leads);
      await notifyPassed(before, leads);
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
      if (!agent) await notifyPassed(new Map([[id, cur.ejen || ""]]), [next]);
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
