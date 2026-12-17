// Senarai ejen untuk agihan lead. Semua kaedah perlu log masuk.
import { checkAuth } from "../lib/auth.js";
import { storeReady, agentsTable } from "../lib/store.js";
import { cleanAgent } from "../lib/model.js";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (!storeReady()) return res.status(503).json({ error: "Pangkalan data belum disambung" });
  if (!checkAuth(req, res)) return;
  try {
    if (req.method === "GET") return res.json({ agents: await agentsTable.list() });
    if (req.method === "POST") {
      const a = cleanAgent({ ...req.body, dicipta: req.body?.dicipta || new Date().toISOString() });
      await agentsTable.put([a]);
      return res.json({ ok: true, agent: a });
    }
    if (req.method === "DELETE") {
      await agentsTable.del(String(req.query.id || ""));
      return res.json({ ok: true });
    }
    res.setHeader("Allow", "GET, POST, DELETE");
    return res.status(405).json({ error: "Kaedah tidak dibenarkan" });
  } catch (e) {
    console.error(e);
    return res.status(400).json({ error: e.message || "Ralat" });
  }
}
