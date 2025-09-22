import { oneLine, clamp } from "../utils/clean.js";

export type TrendItem = { title: string; url: string; blurb?: string; source: "Reddit" };

export async function redditPromptEngineeringTop(): Promise<TrendItem[]> {
  const res = await fetch("https://www.reddit.com/r/PromptEngineering/top.json?limit=10&t=week", {
    headers: { "User-Agent": "PromptDJBot/1.0" }
  });
  const json = await res.json();
  const items = json?.data?.children ?? [];
  return items.map((p: any) => ({
    title: oneLine(p.data.title),
    url: "https://www.reddit.com" + p.data.permalink,
    blurb: clamp(p.data.selftext ?? p.data.title, 140),
    source: "Reddit" as const
  }));
}
