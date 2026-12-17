// Senarai ejen untuk agihan lead (Manager sahaja).
// POST ?pin=1 { id } jana PIN log masuk baru untuk ejen (PIN lama & sesi lama terbatal).
import { checkAuth, hashPin, newPin } from "../lib/auth.js";
import { storeReady, agentsTable } from "../lib/store.js";
import { cleanAgent } from "../lib/model.js";

const pub = ({ pinHash, pinSalt, ...a }) => ({ ...a, login: Boolean(pinHash) });

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (!storeReady()) return res.status(503).json({ error: "Pangkalan data belum disambung" });
  if (!checkAuth(req, res)) return;
  try {
    if (req.method === "GET") return res.json({ agents: (await agentsTable.list()).map(pub) });
    if (req.method === "POST") {
      const id = String(req.body?.id || "");
      const cur = id ? await agentsTable.get(id) : null;
      if (req.query.pin) {
        if (!cur) return res.status(404).json({ error: "Ejen tidak dijumpai" });
        if (!cur.telefon) return res.status(400).json({ error: "Ejen perlu ada nombor telefon untuk log masuk" });
        const pin = newPin();
        await agentsTable.put([{ ...cur, ...hashPin(pin) }]);
        return res.json({ ok: true, pin });
      }
      const { pinHash, pinSalt, login, ...body } = req.body || {};
      const a = cleanAgent({ ...body, dicipta: cur?.dicipta || body.dicipta || new Date().toISOString() });
      if (a.telefon && (await agentsTable.list()).some((x) => x.id !== a.id && x.telefon === a.telefon)) {
        return res.status(400).json({ error: "Nombor ini sudah digunakan oleh ejen lain" });
      }
      const next = { ...a, ...(cur?.pinHash ? { pinHash: cur.pinHash, pinSalt: cur.pinSalt } : {}) };
      await agentsTable.put([next]);
      return res.json({ ok: true, agent: pub(next) });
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
