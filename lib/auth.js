// Log masuk: Manager guna APP_PASSWORD (Vercel > Settings > Environment Variables).
// Ejen guna token bertandatangan ("ag.<id>.<tamat>.<tandatangan>") yang dikeluarkan oleh /api/login.
import { timingSafeEqual, createHmac, scryptSync, randomBytes, randomInt } from "node:crypto";
import { agentsTable } from "./store.js";

const eq = (a, b) => {
  a = Buffer.from(String(a));
  b = Buffer.from(String(b));
  return a.length === b.length && timingSafeEqual(a, b);
};
const TOKEN_DAYS = 90;
const secret = () => createHmac("sha256", process.env.APP_PASSWORD || "").update("agent-token-v1").digest();
const sign = (body, a) => createHmac("sha256", secret()).update(body + "." + a.pinHash).digest("base64url");
const isAgentKey = (k) => String(k || "").startsWith("ag.");

export const newPin = () => String(randomInt(0, 1e6)).padStart(6, "0");
export function hashPin(pin, salt = randomBytes(16).toString("hex")) {
  return { pinSalt: salt, pinHash: scryptSync(String(pin), salt, 32).toString("hex") };
}
export const checkPin = (a, pin) => Boolean(a?.pinHash && a.pinSalt && eq(hashPin(pin, a.pinSalt).pinHash, a.pinHash));
export function makeToken(a) {
  const body = `ag.${a.id}.${Date.now() + TOKEN_DAYS * 864e5}`;
  return body + "." + sign(body, a);
}

function noPass(res) {
  res.status(503).json({ error: "APP_PASSWORD belum ditetapkan di Vercel" });
  return false;
}

// Manager sahaja. Token ejen ditolak dengan 403 (bukan 401) supaya ejen tidak dilog keluar.
export function checkAuth(req, res) {
  const pass = process.env.APP_PASSWORD;
  if (!pass) return noPass(res);
  const got = req.headers["x-app-key"];
  if (isAgentKey(got)) {
    res.status(403).json({ error: "Tidak dibenarkan untuk ejen" });
    return false;
  }
  if (!eq(got || "", pass)) {
    res.status(401).json({ error: "Kata laluan salah" });
    return false;
  }
  return true;
}

// Manager atau ejen. Pulangkan { role, agent? } atau null (respons sudah dihantar).
export async function authAny(req, res) {
  if (!process.env.APP_PASSWORD) return noPass(res) || null;
  const got = String(req.headers["x-app-key"] || "");
  if (!isAgentKey(got)) return checkAuth(req, res) ? { role: "manager" } : null;
  const [, id, exp, sig] = got.split(".");
  const a = id && Number(exp) > Date.now() ? await agentsTable.get(id) : null;
  if (!a || !a.pinHash || !eq(sig || "", sign(`ag.${id}.${exp}`, a))) {
    res.status(401).json({ error: "Sesi ejen tamat. Sila log masuk semula." });
    return null;
  }
  return { role: "agent", agent: a };
}
