import * as cheerio from "cheerio";
import { CFG } from "../config.js";
import { oneLine, clamp } from "../utils/clean.js";

export type TrendItem = { title: string; url: string; blurb?: string; source: "FlowGPT" };

export async function flowgptTrending(): Promise<TrendItem[]> {
  const res = await fetch("https://flowgpt.com/leaderboard", {
    headers: { "User-Agent": CFG.userAgent }
  });
  const html = await res.text();
  const $ = cheerio.load(html);
  const out: TrendItem[] = [];

  $("a[href^='/p/']").slice(0, 10).each((_: number, el: any) => {
    const href = $(el).attr("href");
    if (!href) return;
    const url = "https://flowgpt.com" + href;
    const title = oneLine($(el).text());
    if (title) out.push({ title, url, source: "FlowGPT" });
  });

  if (out.length < 5) {
    const r2 = await fetch("https://flowgpt.com/p/best-prompts", {
      headers: { "User-Agent": CFG.userAgent }
    });
    const $2 = cheerio.load(await r2.text());
    $2("a[href^='/p/']").slice(0, 10).each((_: number, el: any) => {
      const href = $2(el).attr("href");
      if (!href) return;
      const url = "https://flowgpt.com" + href;
      const title = oneLine($2(el).text());
      if (title) out.push({ title, url, source: "FlowGPT" });
    });
  }

  return out.slice(0, 10).map(x => ({ ...x, blurb: clamp(x.title, 120) }));
}
