// Borang awam: klien isi dari link TikTok Live / bio. Tiada log masuk.
import { storeReady, leadsTable, projectsTable, rateLimit } from "../lib/store.js";
import { normPhone, uid } from "../lib/model.js";
import { notifyAll } from "../lib/push.js";

// Notifikasi tidak boleh gagalkan borang: tunggu maksimum 4 saat.
const notify = (p) => Promise.race([notifyAll(p).catch((e) => console.error("notify", e)), new Promise((r) => setTimeout(r, 4000))]);

const s = (v, n = 200) => String(v ?? "").trim().slice(0, n);

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "Guna POST" });
  if (!storeReady()) return res.status(503).json({ error: "Borang belum dibuka. Sila cuba sebentar lagi." });

  const b = req.body || {};
  if (b.website) return res.json({ ok: true }); // perangkap bot (medan tersembunyi)

  const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "x";
  try {
    if (!(await rateLimit("submit:" + ip, 8, 3600))) {
      return res.status(429).json({ error: "Terlalu banyak cubaan. Sila cuba lagi kemudian." });
    }

    const nama = s(b.nama, 120);
    const telefon = normPhone(b.telefon);
    if (!nama) return res.status(400).json({ error: "Sila isi nama." });
    if (!/^\d{9,15}$/.test(telefon)) return res.status(400).json({ error: "Nombor telefon tidak sah." });
    if (b.setuju !== true && b.setuju !== "on") return res.status(400).json({ error: "Sila tandakan persetujuan untuk dihubungi." });

    let projek = s(b.projek, 40);
    if (projek && !(await projectsTable.get(projek))) projek = "";

    const now = new Date().toISOString();
    const nota = [b.mesej && `Mesej: ${s(b.mesej, 500)}`].filter(Boolean).join("\n");

    // Nombor sama sudah ada? Kemas kini lead itu, jangan cipta pendua.
    const all = await leadsTable.list();
    const dup = all.find((l) => l.telefon === telefon);
    if (dup) {
      const extra = `[${now.slice(0, 10)}] Isi borang semula${projek ? "" : ""}${nota ? " — " + nota : ""}`;
      await leadsTable.put([{
        ...dup,
        nama: dup.nama || nama,
        tiktok: dup.tiktok || s(b.tiktok, 60),
        projek: projek || dup.projek || "",
        bajet: s(b.bajet, 60) || dup.bajet || "",
        masa: s(b.masa, 60) || dup.masa || "",
        catatan: [dup.catatan, extra].filter(Boolean).join("\n").slice(-2000),
        dikemaskini: now,
      }]);
      await notify({ title: "Lead isi borang semula", body: `${dup.nama || nama}${projek ? " · " + projek : ""}`, url: "/", tag: "lead-" + dup.id });
      return res.json({ ok: true });
    }

    let tiktok = s(b.tiktok, 60).replace(/^https?:\/\/(www\.)?tiktok\.com\//i, "").split(/[/?\s]/)[0];
    if (tiktok && !tiktok.startsWith("@")) tiktok = "@" + tiktok;

    const id = uid();
    await leadsTable.put([{
      id, nama, telefon, tiktok, projek,
      bajet: s(b.bajet, 60), masa: s(b.masa, 60), catatan: nota,
      peringkat: "baru", sumber: "borang", dicipta: now, dikemaskini: now,
    }]);
    let pname = "";
    if (projek) pname = (await projectsTable.get(projek).catch(() => null))?.nama || "";
    await notify({ title: "🔔 Lead baru masuk", body: [nama, pname, s(b.bajet, 60) && "Bajet " + s(b.bajet, 60)].filter(Boolean).join(" · "), url: "/", tag: "lead-" + id });
    return res.json({ ok: true });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "Gagal menghantar. Sila cuba lagi." });
  }
}
