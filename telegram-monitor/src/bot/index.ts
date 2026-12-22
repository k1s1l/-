import { Composer, Telegraf, type Context } from "telegraf";
import type { Config } from "../config";
import type { Db } from "../database";
import { MessageArchive } from "../archive/messageArchive";
import { MediaArchive, redact } from "../media/mediaArchive";
import { DeletionService } from "../deletion/deletionService";
import { adminPanel } from "../admin/panel";
import { groupHandlers } from "./groups";

export function createBot(config: Config, db: Db) {
  const bot = new Telegraf(config.botToken, { telegram: { apiRoot: config.apiRoot, testEnv: config.testEnv } });
  const media = new MediaArchive(db, bot.telegram, config);
  const archive = new MessageArchive(db, media);
  const deletion = new DeletionService(db, bot.telegram);
  const deps = { config, db, archive, deletion };

  const isType = (types: string[]) => (ctx: Context) => !!ctx.chat && types.includes(ctx.chat.type);

  bot.use(Composer.optional(isType(["group", "supergroup"]), groupHandlers(deps)));

  const priv = new Composer<Context>();
  priv.command("id", (ctx) => ctx.reply(`Ваш Telegram ID: ${ctx.from.id}`));
  // Единая точка контроля доступа: всё ниже видят только администраторы.
  priv.use(async (ctx, next) => {
    if (ctx.from && config.adminIds.has(ctx.from.id)) return next();
    if (ctx.callbackQuery) await ctx.answerCbQuery("⛔️ Нет доступа", { show_alert: true });
    else await ctx.reply("⛔️ Доступ к архиву только для администраторов. Ваш ID: /id");
  });
  priv.use(adminPanel(deps));
  bot.use(Composer.optional(isType(["private"]), priv));

  bot.catch((e) => console.error("update error:", redact(e, config.botToken)));
  return { bot, media, archive };
}
