import { loadConfig } from "./config";
import { createDb } from "./database";
import { createBot } from "./bot";
import { redact } from "./media/mediaArchive";

async function main() {
  const config = loadConfig();
  const db = createDb();
  await db.$connect();
  const { bot, media, archive } = createBot(config, db);

  const retention = async () => {
    if (!config.retentionDays) return;
    const n = await archive.purge({ sentAt: { lt: new Date(Date.now() - config.retentionDays * 864e5) } });
    if (n) console.log(`Хранение: удалено старых записей ${n}`);
  };
  await retention();
  const timer = setInterval(() => retention().catch(console.error), 3600_000);

  const stop = (signal: string) => {
    clearInterval(timer);
    bot.stop(signal);
  };
  process.once("SIGINT", () => stop("SIGINT"));
  process.once("SIGTERM", () => stop("SIGTERM"));

  try {
    await bot.launch({ allowedUpdates: ["message", "edited_message", "callback_query"] }, () => {
      console.log(`Бот @${bot.botInfo?.username} запущен. Администраторов: ${config.adminIds.size}`);
      if (!bot.botInfo?.can_read_all_group_messages)
        console.warn("ВНИМАНИЕ: включён privacy mode — отключите его в @BotFather (/setprivacy) или сделайте бота админом группы.");
      if (!config.adminIds.size) console.warn("ADMIN_IDS пуст: напишите боту /id и добавьте ID в .env");
    });
  } finally {
    await media.idle();
    await db.$disconnect();
  }
}

main().catch((e) => {
  console.error(redact(e, process.env.BOT_TOKEN || "\0"));
  process.exit(1);
});
