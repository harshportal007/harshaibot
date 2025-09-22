export const clamp = (s: string, n = 400) =>
  s.length > n ? s.slice(0, n - 1) + "…" : s;

export const oneLine = (s: string) =>
  s.replace(/\s+/g, " ").trim();
