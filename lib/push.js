// Hantar Web Push. Setiap langganan ada pemilik: "manager" (lalai) atau id ejen.
import webpush from "web-push";
import { createHash } from "node:crypto";
import { pushTable, storeReady } from "./store.js";

const PUB = process.env.VAPID_PUBLIC_KEY, PRIV = process.env.VAPID_PRIVATE_KEY;
export const pushReady = () => Boolean(PUB && PRIV && storeReady());
export const publicKey = () => PUB || "";
if (PUB && PRIV) webpush.setVapidDetails(process.env.VAPID_SUBJECT || "https://funnel-lead-tiktok.vercel.app", PUB, PRIV);

export const subId = (endpoint) => "s-" + createHash("sha256").update(String(endpoint)).digest("hex").slice(0, 32);

export const ownerOf = (s) => s.owner || "manager";

// payload: { title, body, url, tag }. Lalai: peranti Manager sahaja.
export const notifyAll = (payload) => notifyOwner("manager", payload);

export async function notifyOwner(owner, payload, subs) {
  if (!pushReady()) return { sent: 0, failed: 0 };
  subs = (subs || (await pushTable.list())).filter((s) => ownerOf(s) === owner);
  let sent = 0, failed = 0;
  await Promise.all(subs.map(async (s) => {
    try {
      await webpush.sendNotification(s.sub, JSON.stringify(payload), { TTL: 60 * 60 * 12, urgency: "high" });
      sent++;
    } catch (e) {
      failed++;
      // Langganan tamat / dibatalkan: buang dari senarai.
      if (e.statusCode === 404 || e.statusCode === 410) await pushTable.del(s.id).catch(() => {});
      else console.error("push gagal", e.statusCode, e.body || e.message);
    }
  }));
  return { sent, failed };
}
