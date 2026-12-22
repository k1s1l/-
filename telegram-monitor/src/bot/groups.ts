import { Composer, type Context } from "telegraf";
import type { Config } from "../config";
import type { Db } from "../database";
import type { MessageArchive } from "../archive/messageArchive";
import type { DeletionService } from "../deletion/deletionService";

export const NOTICE =
  "ℹ️ Внимание: в этой группе работает архивирующий бот. Новые сообщения и медиафайлы сохраняются " +
  "и доступны администраторам архива, в том числе после удаления из чата.\n" +
  "/privacy — подробности · /forgetme — стереть свои данные из архива";

export function groupHandlers(deps: { config: Config; db: Db; archive: MessageArchive; deletion: DeletionService }) {
  const { config, db, archive, deletion } = deps;
  const c = new Composer<Context>();
  const isAdmin = (ctx: Context) => !ctx.senderChat && config.adminIds.has(ctx.from!.id);
  const reply = (ctx: Context, text: string) => ctx.reply(text).catch((e) => console.warn(e.description));

  c.command("enable", async (ctx) => {
    if (!isAdmin(ctx)) return void (await reply(ctx, "⛔️ Только администратор архива может это сделать."));
    const id = BigInt(ctx.chat.id);
    const title = "title" in ctx.chat ? ctx.chat.title : "Группа";
    if ((await db.chat.findUnique({ where: { id } }))?.archiving) return void (await reply(ctx, "Архивирование уже включено."));
    // Сначала уведомление: если его не удалось отправить, архив не включается.
    const notice = await ctx.reply(NOTICE);
    await ctx.pinChatMessage(notice.message_id, { disable_notification: true }).catch(() => {});
    const data = { title, archiving: true, enabledAt: new Date(), enabledBy: BigInt(ctx.from.id) };
    await db.chat.upsert({ where: { id }, create: { id, ...data }, update: data });
  });

  c.command("disable", async (ctx) => {
    if (!isAdmin(ctx)) return void (await reply(ctx, "⛔️ Только администратор архива может это сделать."));
    await db.chat.updateMany({ where: { id: BigInt(ctx.chat.id) }, data: { archiving: false } });
    await reply(ctx, "⏸ Архивирование выключено. Ранее сохранённые записи остаются.");
  });

  c.command("privacy", (ctx) => reply(ctx, NOTICE));

  c.command("forgetme", async (ctx) => {
    if (ctx.senderChat) return void (await reply(ctx, "Отправьте команду от своего имени."));
    const n = await archive.purge({ chatId: BigInt(ctx.chat.id), senderId: BigInt(ctx.from.id) });
    await reply(ctx, `🧹 Ваши записи в архиве этой группы стёрты: ${n}.`);
  });

  c.command(["del", "purge"], async (ctx) => {
    if (!isAdmin(ctx)) return;
    const target = ctx.message.reply_to_message?.message_id;
    if (!target) return void (await reply(ctx, "Ответьте командой /del (или /purge) на сообщение."));
    let ids = [target];
    if (ctx.command === "purge") {
      // От указанного сообщения до команды — только то, что есть в архиве (не более 100).
      const rows = await db.message.findMany({
        where: { chatId: BigInt(ctx.chat.id), deletedAt: null, messageId: { gte: target, lt: ctx.message.message_id } },
        orderBy: { messageId: "asc" },
        take: 100,
      });
      ids = [...new Set([target, ...rows.map((r) => r.messageId)])];
    }
    const r = await deletion.deleteViaBot(ctx.chat.id, ids, ctx.from.id);
    await ctx.deleteMessage().catch(() => {});
    if (r.failed) await reply(ctx, `⚠️ Не удалось удалить: ${r.failed}. Нужно право «Удаление сообщений»; сообщения старше 48 часов удалить нельзя.`);
  });

  c.on("new_chat_members", async (ctx) => {
    const chat = await db.chat.findUnique({ where: { id: BigInt(ctx.chat.id) } });
    if (chat?.archiving && ctx.message.new_chat_members.some((u) => !u.is_bot)) await reply(ctx, NOTICE);
  });

  // Обычная группа стала супергруппой: ID меняется.
  c.on("migrate_to_chat_id", async (ctx) => {
    const id = BigInt(ctx.chat.id);
    const next = BigInt((ctx.message as any).migrate_to_chat_id);
    await db.$transaction([
      db.$executeRaw`INSERT OR IGNORE INTO "Chat" (id, title, archiving, enabledAt, enabledBy) SELECT ${next}, title, archiving, enabledAt, enabledBy FROM "Chat" WHERE id = ${id}`,
      db.message.updateMany({ where: { chatId: id }, data: { chatId: next } }),
      db.chat.deleteMany({ where: { id } }),
    ]);
  });

  // Команды боту не архивируются; всё остальное — да.
  c.on("message", async (ctx) => {
    const m = ctx.message as any;
    const first = m.entities?.[0];
    const command = first?.type === "bot_command" && first.offset === 0 ? m.text.slice(1, first.length).split("@")[0] : "";
    if (["enable", "disable", "privacy", "forgetme", "del", "purge"].includes(command)) return;
    await archive.save(m);
  });
  c.on("edited_message", (ctx) => archive.save(ctx.editedMessage, true));
  return c;
}
