import { storeReady } from "../lib/store.js";
import { pushReady } from "../lib/push.js";

export default function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.json({
    storage: storeReady(),
    ai: Boolean(process.env.ANTHROPIC_API_KEY),
    auth: Boolean(process.env.APP_PASSWORD),
    push: pushReady(),
  });
}
