// Log masuk ejen: POST { telefon, pin } -> { token, agent: { id, nama } }
import { storeReady, agentsTable, rateLimit } from "../lib/store.js";
import { normPhone } from "../lib/model.js";
import { checkPin, makeToken } from "../lib/auth.js";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Kaedah tidak dibenarkan" });
  }
  if (!storeReady() || !process.env.APP_PASSWORD) return res.status(503).json({ error: "Pelayan belum disediakan" });
  try {
    const telefon = normPhone(req.body?.telefon);
    const pin = String(req.body?.pin || "").trim();
    const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "x";
    if (!(await rateLimit("login:" + ip, 10, 900)) || !(await rateLimit("login-tel:" + telefon, 8, 3600))) {
      return res.status(429).json({ error: "Terlalu banyak cubaan. Cuba lagi sebentar." });
    }
    const a = telefon && (await agentsTable.list()).find((x) => x.telefon === telefon);
    if (!a || !checkPin(a, pin)) return res.status(401).json({ error: "Nombor telefon atau PIN salah" });
    return res.json({ token: makeToken(a), agent: { id: a.id, nama: a.nama } });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "Ralat pelayan" });
  }
}
