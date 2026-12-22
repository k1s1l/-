import "dotenv/config";
import path from "node:path";

export interface Config {
  botToken: string;
  adminIds: Set<number>;
  mediaDir: string;
  timezone: string;
  retentionDays: number;
  testEnv: boolean;
  apiRoot: string;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const botToken = env.BOT_TOKEN?.trim();
  if (!botToken) throw new Error("BOT_TOKEN не задан (см. .env.example)");
  if (!env.DATABASE_URL) throw new Error("DATABASE_URL не задан (см. .env.example)");
  const ids = (env.ADMIN_IDS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (ids.some((s) => !/^\d+$/.test(s))) throw new Error("ADMIN_IDS: только числовые ID через запятую");
  const timezone = env.TIMEZONE || "UTC";
  new Intl.DateTimeFormat("ru-RU", { timeZone: timezone }); // бросит ошибку на неверной зоне
  const retentionDays = Number(env.RETENTION_DAYS || 0);
  if (!Number.isInteger(retentionDays) || retentionDays < 0) throw new Error("RETENTION_DAYS: целое число >= 0");
  return {
    botToken,
    adminIds: new Set(ids.map(Number)),
    mediaDir: path.resolve(env.MEDIA_DIR || "./data/media"),
    timezone,
    retentionDays,
    testEnv: env.TELEGRAM_TEST_ENV === "true",
    apiRoot: env.TELEGRAM_API_ROOT || "https://api.telegram.org",
  };
}
