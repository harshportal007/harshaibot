import "dotenv/config";
import { Telegraf, Markup } from "telegraf";
import { CFG } from "./config.js";
import { flowgptTrending } from "./adapters/flowgpt.js";
import { promptheroTrending } from "./adapters/prompthero.js";
import { redditPromptEngineeringTop } from "./adapters/reddit.js";
import { aiGeneratePrompts } from "./ai.js";
import { buildAll } from "./modelPrompts.js";
import {
  generateImage,
  generateVideoFromText,
  setImageModel,
  setVideoModel,
  getImageModel,
  getVideoModel
} from "./media.js";
import { promptizeImage, promptizeVideo } from "./promptize.js";

/* ------------ boot ------------ */

const bot = new Telegraf(CFG.telegram);
const isAdmin = (id?: number) => CFG.admins.includes(String(id ?? ""));

await bot.telegram.setMyCommands([
  { command: "start", description: "Get started" },
  { command: "help", description: "How to use the bot" },
  { command: "menu", description: "Open quick actions" },
  { command: "trending", description: "Latest prompt ideas" },
  { command: "img", description: "Generate image (with flags)" },
  { command: "vid", description: "Generate video (with flags)" },
  { command: "only", description: "Single-tool text prompt" },
  { command: "style", description: "Pick a style preset" },
  { command: "settings", description: "Defaults: size, auto-detect, style" },
  { command: "guide", description: "Tips for best results" },
  { command: "about", description: "About this bot" }
]);

/* ------------ helpers ------------ */

function mdBlock(label: string, content: string) {
  if (!content) return "";
  return `**${label}**\n\`\`\`\n${content}\n\`\`\``;
}

function parseFlags(s: string) {
  const m = s.match(/--\w+\s+\S+/g) || [];
  const flags: Record<string, string> = {};
  for (const pair of m) {
    const [k, v] = pair.replace(/^--/, "").split(/\s+/);
    if (k && v) flags[k.toLowerCase()] = v;
  }
  const clean = s.replace(/--\w+\s+\S+/g, "").trim();
  return { flags, clean };
}

function looksLikeVideo(s: string) {
  const x = s.toLowerCase();
  return /🎞️|🎬|📹|🎥|video|clip|animate|movie|b-?roll|dolly|tracking shot|zoom|pan|cinematic shot/.test(x);
}
function looksLikeImage(s: string) {
  const x = s.toLowerCase();
  return /🖼️|📸|🖌️|🎨|image|photo|picture|poster|logo|wallpaper|artwork|illustration|render|shot(?!.*video)/.test(x);
}

/* ------------ per-user prefs (in-memory) ------------ */

type UserPrefs = {
  autodetect: boolean;
  imgW?: number; imgH?: number;
  vidW?: number; vidH?: number; vidSec?: number; vidFps?: number;
  style?: "cinematic" | "portrait" | "studio" | "anime" | "product" | "none";
};
const prefs = new Map<number, UserPrefs>();
function getPrefs(uid?: number): UserPrefs {
  const id = uid ?? 0;
  if (!prefs.has(id)) prefs.set(id, { autodetect: true, style: "none" });
  return prefs.get(id)!;
}

const STYLE_SNIPPETS: Record<NonNullable<UserPrefs["style"]>, string> = {
  none: "",
  cinematic:
    "cinematic lighting, deep contrast, filmic color grading, shallow depth of field, bokeh, 35mm lens, gentle camera motion",
  portrait:
    "portrait photography, soft key and rim light, natural skin tones, 85mm lens, creamy bokeh, subtle film grain",
  studio:
    "studio setup, three-point lighting, seamless background, crisp edges, high clarity",
  anime:
    "anime style, vibrant cel shading, dynamic line art, expressive eyes, clean background",
  product:
    "product shot on seamless backdrop, softbox lighting, controlled reflections, sharp focus, minimalistic composition"
};
function applyStyle(basePrompt: string, style: UserPrefs["style"]) {
  if (!style || style === "none") return basePrompt;
  return `${basePrompt}\n\nSTYLE HINTS: ${STYLE_SNIPPETS[style]}`;
}

/* ------------ start/help/menu ------------ */

bot.start(async (ctx) => {
  const admin = isAdmin(ctx.from?.id);
  await ctx.reply(
    `Hey ${ctx.from?.first_name || "there"}!\n` +
      `• Send any idea: I’ll auto-detect **image/video** and generate it, or return multi-tool **text prompts**.\n` +
      `• Use /img or /vid for precise control with flags.\n` +
      `Try /trending for inspiration.` + (admin ? ` Admin: /sources` : ``)
  );
});

bot.command("help", async (ctx) => {
  await ctx.reply(
    "• Send any text → I’ll auto-detect video/image and generate it (toggle in /settings). If neither, I’ll return final prompts for OpenAI/Gemini/Banana/Image/Universal.\n" +
    "• /menu → quick actions\n" +
    "• /trending → fresh prompt ideas\n" +
    "• /only <tool> <task> → single tool prompt (openai|gemini|banana|image|universal)\n" +
    "• /img <desc> [--w <px> --h <px> --steps <n> --guidance <n> --seed <n> --model <repo/name>]\n" +
    "• /vid <desc> [--w <px> --h <px> --sec <n> --fps <n> --seed <n> --model <repo/name>]\n" +
    "• /style → set style preset (cinematic/portrait/studio/anime/product)\n" +
    "• /settings → defaults (autodetect, sizes)\n" +
    "• /guide → quick tips"
  );
});

bot.command("menu", async (ctx) => {
  await ctx.reply(
    "Quick actions:",
    Markup.inlineKeyboard([
      [Markup.button.callback("🖼️ Generate Image", "qa.img"), Markup.button.callback("🎞️ Generate Video", "qa.vid")],
      [Markup.button.callback("🔥 Trending", "qa.trending")],
      [Markup.button.callback("⚙️ Settings", "qa.settings")]
    ])
  );
});
bot.action("qa.img", async (ctx) => { await ctx.answerCbQuery(); await ctx.reply('Type: /img <desc>'); });
bot.action("qa.vid", async (ctx) => { await ctx.answerCbQuery(); await ctx.reply('Type: /vid <desc>'); });
bot.action("qa.trending", async (ctx) => { await ctx.answerCbQuery(); await ctx.reply("/trending"); });
bot.action("qa.settings", async (ctx) => { await ctx.answerCbQuery(); await ctx.reply("/settings"); });

/* ------------ trending & sources ------------ */

bot.command("trending", async (ctx) => {
  await ctx.reply("🔎 Fetching trending prompts…");
  try {
    const [a, b, c] = await Promise.all([
      flowgptTrending(),
      promptheroTrending(),
      redditPromptEngineeringTop()
    ]);
    const items = [...a, ...b, ...c].slice(0, 12);
    if (!items.length) return ctx.reply("No trends found right now.");
    const lines = items.map((it) => `• ${it.title}  —  ${it.url}`);
    await ctx.reply(lines.join("\n"));
  } catch (e) {
    console.error(e);
    await ctx.reply("Couldn’t fetch trends right now.");
  }
});
bot.command("sources", async (ctx) => {
  if (!isAdmin(ctx.from?.id)) return;
  await ctx.reply("Sources: FlowGPT, PromptHero, Reddit r/PromptEngineering.");
});

/* ------------ style & settings ------------ */

bot.command("style", async (ctx) => {
  const id = ctx.from?.id!;
  const p = getPrefs(id);
  await ctx.reply(
    `Current style: ${p.style ?? "none"}`,
    Markup.inlineKeyboard([
      [Markup.button.callback("None", "style:none"), Markup.button.callback("Cinematic", "style:cinematic"), Markup.button.callback("Portrait", "style:portrait")],
      [Markup.button.callback("Studio", "style:studio"), Markup.button.callback("Anime", "style:anime"), Markup.button.callback("Product", "style:product")]
    ])
  );
});
for (const key of ["none","cinematic","portrait","studio","anime","product"] as const) {
  bot.action(`style:${key}`, async (ctx) => {
    const id = ctx.from?.id!;
    const p = getPrefs(id);
    p.style = key;
    await ctx.answerCbQuery(`Style set: ${key}`);
    await ctx.editMessageText(`✅ Style set to: ${key}`);
  });
}

bot.command("settings", async (ctx) => {
  const id = ctx.from?.id!;
  const p = getPrefs(id);
  const text =
    `Autodetect: ${p.autodetect ? "ON" : "OFF"}\n` +
    `Image default: ${p.imgW ?? "-"}×${p.imgH ?? "-"}\n` +
    `Video default: ${p.vidW ?? "-"}×${p.vidH ?? "-"}, ${p.vidSec ?? "-"}s @ ${p.vidFps ?? "-"}fps\n` +
    `Style: ${p.style ?? "none"}`;
  await ctx.reply(
    text,
    Markup.inlineKeyboard([
      [Markup.button.callback(p.autodetect ? "🔕 Autodetect OFF" : "🔔 Autodetect ON", "set:auto")],
      [Markup.button.callback("⬜ Img Size", "set:imgsize"), Markup.button.callback("🎞️ Vid Size/Len", "set:vidsize")],
      [Markup.button.callback("🎨 Style Preset", "qa.style")]
    ])
  );
});
bot.action("set:auto", async (ctx) => {
  const id = ctx.from?.id!;
  const p = getPrefs(id);
  p.autodetect = !p.autodetect;
  await ctx.answerCbQuery(`Autodetect ${p.autodetect ? "ON" : "OFF"}`);
  await ctx.reply(`Autodetect is now ${p.autodetect ? "ON" : "OFF"}.`);
});
bot.action("set:imgsize", async (ctx) => { await ctx.answerCbQuery(); await ctx.reply('Reply with: `imgsize <width> <height>`', { parse_mode: "Markdown" }); });
bot.action("set:vidsize", async (ctx) => { await ctx.answerCbQuery(); await ctx.reply('Reply with: `vidsize <width> <height> <seconds> <fps>`'); });
bot.hears(/^imgsize\s+(\d+)\s+(\d+)$/i, async (ctx) => {
  const id = ctx.from?.id!;
  const [, w, h] = (ctx.message as any).text.match(/^imgsize\s+(\d+)\s+(\d+)$/i);
  const p = getPrefs(id);
  p.imgW = parseInt(w, 10);
  p.imgH = parseInt(h, 10);
  await ctx.reply(`✅ Image default set to ${p.imgW}×${p.imgH}`);
});
bot.hears(/^vidsize\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)$/i, async (ctx) => {
  const id = ctx.from?.id!;
  const [, w, h, sec, fps] = (ctx.message as any).text.match(/^vidsize\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)$/i);
  const p = getPrefs(id);
  p.vidW = parseInt(w, 10);
  p.vidH = parseInt(h, 10);
  p.vidSec = parseInt(sec, 10);
  p.vidFps = parseInt(fps, 10);
  await ctx.reply(`✅ Video default set to ${p.vidW}×${p.vidH}, ${p.vidSec}s @ ${p.vidFps}fps`);
});
bot.action("qa.style", async (ctx) => { await ctx.answerCbQuery(); await ctx.reply("/style"); });

/* ------------ guide/about ------------ */

bot.command("guide", async (ctx) => {
  await ctx.reply(
`Tips:
• Plain text: I’ll auto-detect image/video and generate it (toggle in /settings).
• Use styles: /style → pick Cinematic/Portrait/Studio/Anime/Product (applied before rendering).
• Power users: flags on /img and /vid (e.g., --w 832 --h 1216 --steps 28 --guidance 7.5 --seed 42).
• Keep video prompts short & concrete (30–60 words).`,
    Markup.inlineKeyboard([[Markup.button.callback("Open Menu", "qa.menu"), Markup.button.callback("Try Trending", "qa.trending")]])
  );
});
bot.action("qa.menu", async (ctx) => { await ctx.answerCbQuery(); await ctx.reply("/menu"); });
bot.command("about", async (ctx) => { await ctx.reply("Prompt-DJ Bot • Hugging Face Inference • Multi-tool prompts + on-bot image/video gen."); });

/* ------------ generation commands ------------ */

// /only <tool> <task>
bot.command("only", async (ctx) => {
  const raw = (ctx.message as any).text ?? "";
  const [, toolRaw, ...rest] = raw.trim().split(/\s+/);
  const tool = (toolRaw || "").toLowerCase();
  const task = rest.join(" ").trim();
  if (!task) return ctx.reply("Usage: /only <openai|gemini|banana|image|universal> <your task>");

  try {
    const out = await aiGeneratePrompts(task);
    const map: Record<string, string> = {
      openai: out.openai, gemini: out.gemini, banana: out.banana, image: out.image, universal: out.universal
    };
    const prompt = map[tool];
    if (!prompt) return ctx.reply("Unknown tool. Try: openai, gemini, banana, image, universal.");
    await ctx.reply("```" + "\n" + prompt + "\n" + "```", { parse_mode: "Markdown" });
  } catch {
    await ctx.reply("AI generator failed. Try again.");
  }
});

// /img <desc> [flags]
// /img <desc> [flags]
bot.command("img", async (ctx) => {
  const raw = (ctx.message as any).text ?? "";
  const body = raw.replace(/^\/img(@\w+)?\s*/i, "");
  const { flags, clean } = parseFlags(body);
  const desc = clean.trim();
  const id = ctx.from?.id!;
const p = getPrefs(id);
let prompt = desc;
try {
  const out = await aiGeneratePrompts(desc);
  prompt = out.image || out.banana || desc;
} catch { /* keep prompt = desc */ }
prompt
  if (!desc) return ctx.reply("Usage: /img <desc> [--w 768 --h 1024 --steps 30 --guidance 7.5 --seed 123 --model repo/name]");

  if (flags.model) setImageModel(flags.model);

  await ctx.replyWithChatAction("upload_photo");
  await ctx.reply("🖼️ Generating image…");

  try {
    const id = ctx.from?.id!;
    const p = getPrefs(id);

    // Try to craft an image prompt; fall back to user text if AI fails
    let prompt = desc;
    try {
      const out = await aiGeneratePrompts(desc);
      prompt = out.image || out.banana || desc;
    } catch {
      // keep prompt = desc
    }
    prompt = applyStyle(prompt, p.style);

    const w = flags.w ? parseInt(flags.w, 10) : (p.imgW || undefined);
    const h = flags.h ? parseInt(flags.h, 10) : (p.imgH || undefined);
    const steps = flags.steps ? parseInt(flags.steps, 10) : undefined;
    const guidance = flags.guidance ? parseFloat(flags.guidance) : undefined;
    const seed = flags.seed ? parseInt(flags.seed, 10) : undefined;

    const buf = await generateImage(prompt, { width: w, height: h, steps, guidance, seed });
    await ctx.replyWithPhoto({ source: buf }, { caption: `✅ Done\nModel: ${getImageModel()}` });
  } catch (e) {
    console.error("img error", e);
    await ctx.reply("❌ Image generation failed. Try a simpler request or different size.");
  }
});

// /vid <desc> [flags]
bot.command("vid", async (ctx) => {
  const raw = (ctx.message as any).text ?? "";
  const body = raw.replace(/^\/vid(@\w+)?\s*/i, "");
  const { flags, clean } = parseFlags(body);
  const desc = clean.trim();
  const id = ctx.from?.id!;
const p = getPrefs(id);

let prompt = desc;
try {
  const out = await aiGeneratePrompts(desc);
  prompt = out.video || out.image || out.banana || desc;
} catch { /* keep prompt = desc */ }
prompt = applyStyle(prompt || promptizeVideo(desc, STYLE_SNIPPETS[p.style || "none"]), p.style);

  if (!desc) return ctx.reply("Usage: /vid <desc> [--w 512 --h 320 --sec 4 --fps 8 --seed 123 --model repo/name]");

  if (flags.model) setVideoModel(flags.model);

  await ctx.replyWithChatAction("upload_video");
  await ctx.reply("🎞️ Generating video… (can take a bit)");

  try {
    const id = ctx.from?.id!;
    const p = getPrefs(id);

    // Try to craft a video prompt; fall back to user text if AI fails
    let prompt = desc;
    try {
      const out = await aiGeneratePrompts(desc);
      prompt = out.video || out.image || out.banana || desc;
    } catch {
      // keep prompt = desc
    }
    prompt = applyStyle(prompt, p.style);

    const w = flags.w ? parseInt(flags.w, 10) : (p.vidW || undefined);
    const h = flags.h ? parseInt(flags.h, 10) : (p.vidH || undefined);
    const fps = flags.fps ? parseInt(flags.fps, 10) : (p.vidFps || undefined);
    const sec = flags.sec ? parseInt(flags.sec, 10) : (p.vidSec || undefined);
    const seed = flags.seed ? parseInt(flags.seed, 10) : undefined;

    const buf = await generateVideoFromText(prompt, { width: w, height: h, fps, seconds: sec, seed });
    await ctx.replyWithVideo({ source: buf }, { caption: `✅ Done\nModel: ${getVideoModel()}` });
  } catch (e) {
    console.error("vid error", e);
    await ctx.reply("❌ Video generation failed. Try fewer objects or smaller size.");
  }
});

// Admin: switch models at runtime
bot.command("setimagemodel", async (ctx) => {
  const raw = (ctx.message as any).text ?? "";
  const m = raw.replace(/^\/setimagemodel(@\w+)?\s*/i, "").trim();
  if (!m) return ctx.reply("Usage: /setimagemodel <repo/name>");
  setImageModel(m);
  await ctx.reply(`✅ Image model set to: ${getImageModel()}`);
});
bot.command("setvideomodel", async (ctx) => {
  const raw = (ctx.message as any).text ?? "";
  const m = raw.replace(/^\/setvideomodel(@\w+)?\s*/i, "").trim();
  if (!m) return ctx.reply("Usage: /setvideomodel <repo/name>");
  setVideoModel(m);
  await ctx.reply(`✅ Video model set to: ${getVideoModel()}`);
});

/* ------------ main auto-detect text handler ------------ */

bot.on("text", async (ctx) => {
  const task = ctx.message.text.trim();
  if (!task) return;

  const id = ctx.from?.id!;
  const p = getPrefs(id);

  if (p.autodetect) {
    const wantVideo = looksLikeVideo(task);
    const wantImage = looksLikeImage(task);

    if (wantVideo || wantImage) {
      await ctx.reply(wantVideo ? "🎞️ Generating video…" : "🖼️ Generating image…");
      try {
        const out = await aiGeneratePrompts(task);
        if (wantVideo) {
          let prompt = out.video || out.image || out.banana || task;
          prompt = applyStyle(prompt, p.style);
          const buf = await generateVideoFromText(prompt, {
            width: p.vidW, height: p.vidH, seconds: p.vidSec, fps: p.vidFps
          });
          await ctx.replyWithVideo({ source: buf }, { caption: `✅ Done\nModel: ${getVideoModel()}` });
          return;
        } else {
          let prompt = out.image || out.banana || task;
          prompt = applyStyle(prompt, p.style);
          const buf = await generateImage(prompt, { width: p.imgW, height: p.imgH });
          await ctx.replyWithPhoto({ source: buf }, { caption: `✅ Done\nModel: ${getImageModel()}` });
          return;
        }
      } catch (e) {
        console.error("autodetect render failed, falling back to text prompts:", e);
      }
    }
  }

  // Default: multi-tool prompts
  await ctx.reply("✨ Crafting prompts…");
  try {
    const out = await aiGeneratePrompts(task);
    const blocks = [
      mdBlock("OpenAI", out.openai),
      mdBlock("Gemini", out.gemini),
      mdBlock("Banana/Nano Banana", out.banana),
      mdBlock("Image Gen (Midjourney/FLUX/SD)", out.image),
      mdBlock("Universal LLM", out.universal),
    ].filter(Boolean);
    await ctx.reply(blocks.join("\n\n"), { parse_mode: "Markdown" });
  } catch (e) {
    console.error("AI prompt gen failed, using templates:", e);
    const kits = buildAll(task);
    await ctx.reply(
      kits.map(([n, p]) => `**${n}**\n\`\`\`\n${p}\n\`\`\``).join("\n\n"),
      { parse_mode: "Markdown" }
    );
  }
});

/* ------------ launch ------------ */

export { bot };

