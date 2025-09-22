import * as cheerio from "cheerio";
import { CFG } from "../config.js";
import { oneLine, clamp } from "../utils/clean.js";

export type TrendItem = { title: string; url: string; blurb?: string; source: "PromptHero" };

export async function promptheroTrending(): Promise<TrendItem[]> {
  const urls = [
    "https://prompthero.com/ai-prompts",
    "https://prompthero.com/midjourney-prompts"
  ];
  const out: TrendItem[] = [];

  for (const u of urls) {
    const res = await fetch(u, { headers: { "User-Agent": CFG.userAgent } });
    const $ = cheerio.load(await res.text());
    $("a[href^='/prompt/'], a[href^='/midjourney-prompt/']")
      .slice(0, 6)
      .each((_: number, el: any) => {
        const href = $(el).attr("href");
        if (!href) return;
        const url = "https://prompthero.com" + href;
        const title = oneLine($(el).text());
        if (title) out.push({ title, url, source: "PromptHero" });
      });
  }
  return out.slice(0, 10).map(x => ({ ...x, blurb: clamp(x.title, 120) }));
}
