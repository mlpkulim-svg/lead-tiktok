// GET tanpa log masuk: senarai ringkas projek aktif untuk borang awam.
// GET dengan log masuk: semua butiran. POST/PATCH/DELETE: perlu log masuk.
import { checkAuth, authAny } from "../lib/auth.js";
import { storeReady, projectsTable } from "../lib/store.js";
import { cleanProject } from "../lib/model.js";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (!storeReady()) return res.status(503).json({ error: "Pangkalan data belum disambung" });
  try {
    if (req.method === "GET" && !req.headers["x-app-key"]) {
      const list = (await projectsTable.list())
        .filter((p) => p.aktif !== "0")
        .map(({ id, nama, lokasi, jenis, harga }) => ({ id, nama, lokasi, jenis, harga }));
      return res.json({ projects: list });
    }
    if (req.method === "GET") {
      if (!(await authAny(req, res))) return;
      return res.json({ projects: await projectsTable.list() });
    }
    if (!checkAuth(req, res)) return;

    if (req.method === "POST" || req.method === "PATCH") {
      const cur = req.method === "PATCH" ? await projectsTable.get(String(req.body?.id || "")) : null;
      const p = cleanProject({ ...(cur || {}), ...req.body, dicipta: cur?.dicipta || new Date().toISOString() });
      await projectsTable.put([p]);
      return res.json({ ok: true, project: p });
    }

    if (req.method === "DELETE") {
      await projectsTable.del(String(req.query.id || ""));
      return res.json({ ok: true });
    }

    res.setHeader("Allow", "GET, POST, PATCH, DELETE");
    return res.status(405).json({ error: "Kaedah tidak dibenarkan" });
  } catch (e) {
    console.error(e);
    return res.status(400).json({ error: e.message || "Ralat" });
  }
}
