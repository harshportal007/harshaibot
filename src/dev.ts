import "dotenv/config";
import { bot } from "./index.js";

await bot.launch();
console.log("Prompt-DJ bot running (long polling)");
process.once("SIGINT", () => bot.stop("SIGINT"));
process.once("SIGTERM", () => bot.stop("SIGTERM"));
