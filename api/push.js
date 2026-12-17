// Langganan notifikasi: GET kunci awam, POST langgan, DELETE henti, POST ?test=1 hantar ujian.
import { authAny } from "../lib/auth.js";
import { pushTable } from "../lib/store.js";
import { pushReady, publicKey, subId, notifyOwner } from "../lib/push.js";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (!pushReady()) return res.status(503).json({ error: "Notifikasi belum disediakan di pelayan" });
  try {
    const who = await authAny(req, res);
    if (!who) return;
    const owner = who.role === "agent" ? who.agent.id : "manager";
    if (req.method === "GET") return res.json({ publicKey: publicKey() });
    if (req.method === "POST" && req.query.test) {
      const body = owner === "manager" ? "Anda akan dimaklumkan bila lead baru masuk dan setiap pagi untuk follow-up." : "Anda akan dimaklumkan bila Manager pass lead kepada anda dan setiap pagi untuk follow-up.";
      const r = await notifyOwner(owner, { title: "Notifikasi berfungsi ✅", body, url: "/", tag: "test" });
      return res.json(r);
    }
    const sub = (req.body || {}).subscription;
    if (!sub || typeof sub.endpoint !== "string" || !/^https:\/\//.test(sub.endpoint)) return res.status(400).json({ error: "Langganan tidak sah" });
    const id = subId(sub.endpoint);
    if (req.method === "POST") {
      const clean = { endpoint: sub.endpoint, expirationTime: sub.expirationTime ?? null, keys: { p256dh: String(sub.keys?.p256dh || ""), auth: String(sub.keys?.auth || "") } };
      await pushTable.put([{ id, owner, sub: clean, peranti: String((req.body || {}).peranti || "").slice(0, 120), dicipta: new Date().toISOString() }]);
      return res.json({ ok: true });
    }
    if (req.method === "DELETE") { await pushTable.del(id); return res.json({ ok: true }); }
    return res.status(405).json({ error: "Kaedah tidak disokong" });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "Gagal: " + e.message });
  }
}
