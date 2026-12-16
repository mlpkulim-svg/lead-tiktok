# Funnel lead TikTok

Simpan lead TikTok dari screenshot (dibaca oleh Claude), CSV atau isian manual, dengan funnel 5 peringkat, tarikh follow-up dan peringatan.

## Ciri utama

- **Borang live** (`/daftar?p=<projek>`): klien isi nama, WhatsApp, bajet, masa sesuai — terus masuk sebagai lead *Baru*. Letak link di bio TikTok atau pin semasa live. Nombor yang sama tidak jadi pendua.
- **Projek**: simpan nama, lokasi, harga, saiz, kelebihan, promo, link brosur & Waze, nama ejen.
- **Mesej WhatsApp**: templat untuk setiap status (Baru, Follow up 1, Follow up 2, Viewing, Closed, SPA, Claim, Not interested) diisi automatik dari butiran projek; boleh ditulis semula dengan AI; butang terus buka WhatsApp.
- **Status & peringatan**: Follow up 1/2 tetapkan tarikh susulan sendiri; lead tertunggak muncul di panel peringatan.

## Struktur

```
index.html        Aplikasi (satu halaman)
api/config.js     Beritahu halaman ciri mana yang aktif
api/leads.js      Simpan / baca / kemas kini / padam lead
api/extract.js    Baca lead dari gambar guna Claude API
api/projects.js   Senarai & urus projek
api/submit.js     Terima borang awam (had 8 hantaran sejam setiap IP)
api/copy.js       Tulis mesej WhatsApp dengan AI
daftar.html       Borang awam untuk klien
lib/auth.js       Semakan kata laluan (APP_PASSWORD)
lib/store.js      Simpanan dalam Upstash Redis
```

## Deploy ke Vercel

1. Muat naik folder ini ke repo GitHub, kemudian di Vercel klik **Add New → Project → Import** repo itu. Framework Preset: **Other**. Klik **Deploy**.
   (Atau dari komputer: `npm i -g vercel` kemudian `vercel` dalam folder ini.)
2. **Pangkalan data (pilih satu):**
   - **Supabase (digunakan sekarang):** jalankan `supabase/schema.sql` dalam SQL Editor, kemudian tambah `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` dan `SUPABASE_RPC_SECRET` (dari `private.app_config`) di Vercel.
   - **Upstash:** dalam projek Vercel → **Storage** → **Create Database** → pilih **Upstash for Redis** (pelan percuma) → **Connect** ke projek ini. Vercel akan tambah `KV_REST_API_URL` dan `KV_REST_API_TOKEN` sendiri.
3. **Settings → Environment Variables**, tambah:
   - `APP_PASSWORD` — kata laluan untuk masuk ke aplikasi (wajib, supaya nombor pelanggan tidak terdedah).
   - `ANTHROPIC_API_KEY` — kunci dari https://platform.claude.com (Settings → API Keys). Diperlukan untuk import gambar sahaja.
4. **Deployments → ⋯ → Redeploy** supaya tetapan baru digunakan.

Tanpa langkah 2–3 aplikasi masih berjalan, tetapi lead hanya disimpan dalam pelayar dan import gambar tidak aktif.

## Kos

- Vercel Hobby dan Upstash pelan percuma mencukupi untuk penggunaan biasa.
- Import gambar menggunakan Claude Opus 5.5 dan dicaj ikut penggunaan pada akaun Anthropic anda (lebih kurang beberapa sen setiap screenshot).
- Jika Claude menolak memproses sesuatu gambar, permintaan diulang secara automatik pada model sandaran (`fallbacks: "default"`).

## Pasang sebagai app (PWA)

Selepas deploy, buka link Vercel:
- **Android / Chrome / Edge:** tekan butang **Pasang app** di atas halaman (atau menu ⋮ → Install app).
- **iPhone / iPad:** buka dalam Safari → butang Kongsi → **Add to Home Screen**.

App dibuka skrin penuh dengan ikon sendiri. Di Android, teks yang dikongsi dari app lain (cth. komen TikTok yang disalin) boleh dihantar terus ke **Lead TikTok** dan masuk ke borang manual.
