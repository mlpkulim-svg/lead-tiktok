// Baca lead dari screenshot TikTok guna Claude API.
// Perlukan ANTHROPIC_API_KEY dalam Vercel > Settings > Environment Variables.
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { checkAuth } from "../lib/auth.js";

export const config = { maxDuration: 60 };

const LeadsSchema = z.object({
  leads: z.array(
    z.object({
      nama: z.string(),
      tiktok: z.string(),
      telefon: z.string(),
      produk: z.string(),
      catatan: z.string(),
    })
  ),
});

const PROMPT = `Anda membaca screenshot dari TikTok (komen, DM, live chat, atau borang lead) untuk perniagaan di Malaysia.
Cari setiap orang yang berpotensi menjadi lead (contoh: tanya harga, "nak", "PM", "berminat", tinggal nombor telefon).
Untuk setiap lead isi:
- nama: nama paparan (kosong jika tiada)
- tiktok: username TikTok bermula dengan @ jika kelihatan
- telefon: nombor telefon tepat seperti dalam gambar (kosong jika tiada)
- produk: produk/servis yang diminati jika disebut
- catatan: ringkasan pendek apa yang mereka tulis (maksimum 15 patah perkataan)
Abaikan komen yang jelas bukan lead (spam, emoji sahaja, pemilik akaun sendiri). Jika tiada lead, pulangkan senarai kosong.`;

const TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const client = new Anthropic(); // membaca ANTHROPIC_API_KEY

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Guna POST" });
  if (!process.env.ANTHROPIC_API_KEY) return res.status(503).json({ error: "ANTHROPIC_API_KEY belum ditetapkan" });
  if (!checkAuth(req, res)) return;

  const { image, mediaType } = req.body || {};
  if (typeof image !== "string" || !TYPES.includes(mediaType)) {
    return res.status(400).json({ error: "Gambar tidak sah" });
  }

  try {
    const response = await client.beta.messages.parse({
      model: "claude-opus-5-5",
      max_tokens: 16000,
      output_config: { effort: "low", format: betaZodOutputFormat(LeadsSchema) },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      messages: [
        {
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: mediaType, data: image } },
            { type: "text", text: PROMPT },
          ],
        },
      ],
    });

    if (response.stop_reason === "refusal") {
      return res.status(422).json({ error: "Gambar ini tidak dapat diproses" });
    }
    return res.json({ leads: response.parsed_output?.leads ?? [] });
  } catch (e) {
    console.error(e);
    if (e instanceof Anthropic.RateLimitError) return res.status(429).json({ error: "Terlalu banyak permintaan, cuba sebentar lagi" });
    if (e instanceof Anthropic.AuthenticationError) return res.status(500).json({ error: "ANTHROPIC_API_KEY tidak sah" });
    if (e instanceof Anthropic.APIError) return res.status(502).json({ error: "Claude API ralat: " + e.message });
    return res.status(500).json({ error: "Gagal membaca gambar" });
  }
}
