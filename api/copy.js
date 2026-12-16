// Tulis mesej WhatsApp untuk seorang lead, ikut projek & peringkat, guna Claude API.
import Anthropic from "@anthropic-ai/sdk";
import { checkAuth } from "../lib/auth.js";

export const config = { maxDuration: 60 };
const client = new Anthropic();

const STAGE_GOAL = {
  baru: "Mesej pertama: perkenalkan diri, terima kasih kerana isi borang semasa TikTok Live, beri 2-3 fakta utama projek, tanya bajet dan ajak viewing.",
  fu1: "Follow-up pertama (belum balas / masih berfikir): ingatkan dengan mesra, beri satu sebab kukuh projek ini sesuai, tawar slot viewing.",
  fu2: "Follow-up kedua: ringkas, ada sedikit urgensi (promo/unit terhad jika ada dalam data), soalan ya/tidak yang mudah dijawab.",
  viewing: "Sahkan temujanji viewing: tarikh, masa, lokasi (pautan Waze jika ada), apa perlu dibawa, minta pengesahan.",
  closed: "Tahniah kerana booking: senaraikan langkah seterusnya dan dokumen biasa untuk pinjaman (IC, slip gaji 3 bulan, penyata bank, EA/BE).",
  spa: "Persediaan tandatangan SPA: ingatkan tarikh, dokumen dibawa, dan terangkan secara ringkas proses selepas SPA.",
  claim: "Ucapan terima kasih selepas urusan selesai, minta testimoni ringkas dan rujukan kawan/keluarga yang mencari rumah.",
  tolak: "Tutup dengan sopan, tiada tekanan, tinggalkan pintu terbuka untuk projek lain pada masa depan.",
};

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Guna POST" });
  if (!process.env.ANTHROPIC_API_KEY) return res.status(503).json({ error: "ANTHROPIC_API_KEY belum ditetapkan" });
  if (!checkAuth(req, res)) return;

  const { lead = {}, project = {}, stage = "baru", draft = "", nada = "mesra" } = req.body || {};
  const goal = STAGE_GOAL[stage] || STAGE_GOAL.baru;
  const pick = (o, ks) => Object.fromEntries(ks.filter((k) => o[k]).map((k) => [k, String(o[k]).slice(0, 1500)]));

  const prompt = `Anda menulis mesej WhatsApp untuk ejen hartanah di Malaysia kepada seorang lead dari TikTok Live.

Tujuan mesej: ${goal}
Nada: ${String(nada).slice(0, 40)}, bahasa Melayu santai-profesional (boleh campur sedikit English biasa seperti "viewing", "booking").

Data lead (JSON): ${JSON.stringify(pick(lead, ["nama", "bajet", "masa", "catatan"]))}
Data projek (JSON): ${JSON.stringify(pick(project, ["nama", "lokasi", "jenis", "harga", "saiz", "kelebihan", "promo", "pautan", "waze", "ejen"]))}
${draft ? `Draf sedia ada untuk diperbaiki:\n${String(draft).slice(0, 2000)}` : ""}

Peraturan:
- Guna HANYA fakta dalam data di atas. Jangan reka harga, promo, tarikh atau angka yang tiada.
- 60 hingga 120 patah perkataan, perenggan pendek, maksimum 3 emoji.
- Panggil lead dengan nama jika ada. Tandatangan dengan nama ejen jika ada.
- Tamatkan dengan satu soalan atau tindakan yang jelas.
- Balas dengan teks mesej sahaja, tanpa tajuk atau penjelasan.`;

  try {
    const r = await client.beta.messages.create({
      model: "claude-opus-5-5",
      max_tokens: 4000,
      output_config: { effort: "low" },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      messages: [{ role: "user", content: prompt }],
    });
    if (r.stop_reason === "refusal") return res.status(422).json({ error: "Mesej tidak dapat dijana" });
    const text = r.content.filter((b) => b.type === "text").map((b) => b.text).join("").trim();
    return res.json({ text });
  } catch (e) {
    console.error(e);
    if (e instanceof Anthropic.RateLimitError) return res.status(429).json({ error: "Terlalu banyak permintaan, cuba sebentar lagi" });
    if (e instanceof Anthropic.AuthenticationError) return res.status(500).json({ error: "ANTHROPIC_API_KEY tidak sah" });
    if (e instanceof Anthropic.APIError) return res.status(502).json({ error: "Claude API ralat: " + e.message });
    return res.status(500).json({ error: "Gagal menjana mesej" });
  }
}
