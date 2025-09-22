// api/bot.ts
import "dotenv/config";
import { bot } from "../src/index.js"; // make sure src/index.ts exports `bot`

// Optional secret to avoid random hits; set TG_WEBHOOK_SECRET in Vercel env
const SECRET = process.env.TG_WEBHOOK_SECRET || "secret";

export default async function handler(req: any, res: any) {
  try {
    // Basic secret guard (path must end with /<SECRET>)
    const url = req.url || "";
    if (!url.endsWith("/" + SECRET)) {
      res.statusCode = 403;
      return res.end("Forbidden");
    }

    // Telegram sends JSON; Vercel provides req.body already parsed
    if (req.method !== "POST") {
      res.statusCode = 405;
      return res.end("Method Not Allowed");
    }

    // Let Telegraf process the update; pass res so Telegraf can write webhook response
    await bot.handleUpdate(req.body, res);
    // If Telegraf didn't already write the response:
    if (!res.writableEnded) {
      res.statusCode = 200;
      res.end("OK");
    }
  } catch (err: any) {
    console.error("Webhook error:", err?.stack || err);
    if (!res.writableEnded) {
      res.statusCode = 500;
      res.end("Internal Server Error");
    }
  }
}
