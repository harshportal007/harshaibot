// src/bot.ts
import "dotenv/config";
import { Telegraf } from "telegraf";
// import everything you already have in index.ts:
import { CFG } from "./config.js";
import "./index.js"; // <-- keep your current bot wiring in index.ts, but export the bot from there

// NOTE: we will export `bot` from index.ts to reuse here.
// If you don't export it yet, see the small change below.
