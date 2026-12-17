// Dijalankan oleh Vercel Cron setiap pagi (8 pagi waktu Malaysia): ingatkan follow-up hari ini & tertunggak.
import { leadsTable, storeReady } from "../lib/store.js";
import { notifyOwner, ownerOf, pushReady } from "../lib/push.js";
import { pushTable } from "../lib/store.js";

const OPEN = ["baru", "fu1", "fu2", "viewing"];

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) return res.status(401).json({ error: "unauthorized" });
  if (!storeReady() || !pushReady()) return res.json({ skipped: true });

  const today = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10); // tarikh Malaysia
  const leads = await leadsTable.list();
  const subs = await pushTable.list();
  const owners = [...new Set(subs.map(ownerOf))];
  const out = {};
  // Manager: semua lead. Ejen: lead yang dipass kepada mereka sahaja.
  for (const o of owners) {
    const mine = o === "manager" ? leads : leads.filter((l) => l.ejen === o);
    out[o] = await remind(o, mine, today, subs);
  }
  return res.json(out);
}

async function remind(owner, leads, today, subs) {
  const open = leads.filter((l) => OPEN.includes(l.peringkat || "baru"));
  const dueToday = open.filter((l) => l.followup === today);
  const overdue = open.filter((l) => l.followup && l.followup < today);
  if (!dueToday.length && !overdue.length) return { sent: 0, reason: "tiada follow-up" };

  const names = [...overdue, ...dueToday].slice(0, 3).map((l) => String(l.nama || l.telefon || "").split(/\s+/).slice(0, 2).join(" ")).filter(Boolean);
  const parts = [dueToday.length && `${dueToday.length} perlu follow-up hari ini`, overdue.length && `${overdue.length} tertunggak`].filter(Boolean);
  const r = await notifyOwner(owner, {
    title: `Follow-up hari ini: ${dueToday.length + overdue.length} lead`,
    body: parts.join(" · ") + (names.length ? `\n${names.join(", ")}${dueToday.length + overdue.length > 3 ? "…" : ""}` : ""),
    url: "/", tag: "followup-" + today,
  }, subs);
  return { ...r, today: dueToday.length, overdue: overdue.length };
}
