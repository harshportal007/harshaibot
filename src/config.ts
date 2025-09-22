export const CFG = {
  telegram: process.env.TELEGRAM_BOT_TOKEN!,
  admins: (process.env.ADMIN_IDS ?? "").split(",").map(s => s.trim()).filter(Boolean),
  userAgent: "Mozilla/5.0 (PromptDJBot)",
};
if (!CFG.telegram) throw new Error("Missing TELEGRAM_BOT_TOKEN");
