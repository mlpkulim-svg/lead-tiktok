// Semakan kata laluan ringkas. Tetapkan APP_PASSWORD dalam Vercel > Settings > Environment Variables.
import { timingSafeEqual } from "node:crypto";

export function checkAuth(req, res) {
  const pass = process.env.APP_PASSWORD;
  if (!pass) {
    res.status(503).json({ error: "APP_PASSWORD belum ditetapkan di Vercel" });
    return false;
  }
  const got = Buffer.from(String(req.headers["x-app-key"] || ""));
  const want = Buffer.from(pass);
  if (got.length !== want.length || !timingSafeEqual(got, want)) {
    res.status(401).json({ error: "Kata laluan salah" });
    return false;
  }
  return true;
}
