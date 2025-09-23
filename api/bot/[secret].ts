// api/bot/[secret].ts
import "dotenv/config";
import { bot } from "../../src/index.js";

export default async function handler(req: any, res: any) {
  try {
    if (req.method !== "POST") {
      res.statusCode = 405;
      return res.end("Method Not Allowed");
    }
    await bot.handleUpdate(req.body, res);
    if (!res.writableEnded) {
      res.statusCode = 200;
      res.end("OK");
    }
  } catch (err) {
    console.error("Webhook error:", err);
    if (!res.writableEnded) {
      res.statusCode = 500;
      res.end("Internal Server Error");
    }
  }
}
