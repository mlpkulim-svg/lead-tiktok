// Bentuk data lead & projek, dikongsi oleh semua fungsi API.
export const STAGES = ["baru", "fu1", "fu2", "viewing", "closed", "spa", "claim", "tolak"];
// Peringkat versi lama -> baru
export const LEGACY = { dihubungi: "fu1", berminat: "fu2", closing: "closed" };

const LEAD_FIELDS = ["id", "nama", "telefon", "tiktok", "produk", "projek", "bajet", "masa", "catatan", "followup", "peringkat", "sumber", "kategori", "ejen", "diagih", "dicipta", "dikemaskini"];
const PROJECT_FIELDS = ["id", "nama", "lokasi", "jenis", "harga", "saiz", "kelebihan", "promo", "pautan", "waze", "ejen", "ejenTel", "aktif", "dicipta"];

const okId = (id) => /^[a-z0-9-]{3,40}$/i.test(id || "");

export function cleanLead(o) {
  const l = {};
  for (const k of LEAD_FIELDS) if (o[k] != null) l[k] = String(o[k]).slice(0, k === "catatan" ? 2000 : 200);
  if (!okId(l.id)) throw new Error("id tidak sah");
  if (l.peringkat) l.peringkat = LEGACY[l.peringkat] || l.peringkat;
  if (l.peringkat && !STAGES.includes(l.peringkat)) l.peringkat = "baru";
  return l;
}

export function cleanProject(o) {
  const p = {};
  for (const k of PROJECT_FIELDS) if (o[k] != null) p[k] = String(o[k]).slice(0, k === "kelebihan" || k === "promo" ? 1500 : 300);
  if (!okId(p.id)) throw new Error("id projek tidak sah");
  if (!p.nama) throw new Error("Nama projek diperlukan");
  return p;
}

export function cleanAgent(o) {
  const a = {};
  for (const k of ["id", "nama", "telefon", "dicipta", "pinHash", "pinSalt"]) if (o[k] != null) a[k] = String(o[k]).trim().slice(0, 120);
  if (!okId(a.id)) throw new Error("id ejen tidak sah");
  if (!a.nama) throw new Error("Nama ejen diperlukan");
  a.telefon = normPhone(a.telefon);
  return a;
}

export function normPhone(p) {
  let d = String(p || "").replace(/[^\d+]/g, "");
  if (d.startsWith("+")) d = d.slice(1);
  if (d.startsWith("0")) d = "6" + d;
  else if (d.startsWith("1") && d.length >= 9 && d.length <= 10) d = "60" + d;
  return d;
}

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
