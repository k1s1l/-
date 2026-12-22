import fs from "node:fs";
import { Composer, Markup, type Context } from "telegraf";
import type { Config } from "../config";
import type { Db } from "../database";
import type { Filter, MessageArchive } from "../archive/messageArchive";
import type { DeletionService } from "../deletion/deletionService";
import { collectStats } from "../statistics";
import { TYPE_LABEL, card, cut, esc, fmtDate } from "./format";

const VIEWS: Record<string, { title: string; filter: Filter; size: number }> = {
  arc: { title: "🗂 Весь архив", filter: {}, size: 5 },
  gal: { title: "🖼 Галерея фотографий", filter: { types: ["photo"] }, size: 4 },
  del: { title: "🗑 Удалённые сообщения", filter: { deleted: true }, size: 5 },
  dph: { title: "🖼 Удалённые фотографии", filter: { deleted: true, types: ["photo"] }, size: 4 },
  dvi: { title: "🎥 Удалённые видео", filter: { deleted: true, types: ["video", "video_note"] }, size: 4 },
  usr: { title: "Сообщения пользователя", filter: {}, size: 5 },
  fnd: { title: "🔎 Результаты поиска", filter: {}, size: 5 },
};
const PERIODS: Record<string, string> = { all: "всё время", today: "сегодня", "7": "7 дней", "30": "30 дней", custom: "свой период" };

interface State {
  period: string;
  since?: Date;
  until?: Date;
  chatId?: bigint;
  senderId?: bigint;
  query?: string;
  awaitingQuery?: boolean;
}

const btn = (text: string, data: string) => Markup.button.callback(text, data);
const home = btn("🏠 Меню", "menu");

export function adminPanel(deps: {
  config: Config;
  db: Db;
  archive: MessageArchive;
  deletion: DeletionService;
}) {
  const { config, db, archive, deletion } = deps;
  const states = new Map<number, State>();
  const stateOf = (ctx: Context) => {
    let s = states.get(ctx.from!.id);
    if (!s) states.set(ctx.from!.id, (s = { period: "all" }));
    return s;
  };

  /** Начало суток в настроенном часовом поясе. */
  const startOfDay = (ymd: string) => {
    const utc = new Date(`${ymd}T00:00:00Z`);
    const local = new Date(utc.toLocaleString("en-US", { timeZone: config.timezone }));
    const base = new Date(utc.toLocaleString("en-US", { timeZone: "UTC" }));
    return new Date(utc.getTime() - (local.getTime() - base.getTime()));
  };
  const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: config.timezone }).format(new Date());

  const filterOf = (s: State, view?: string): Filter => {
    const f: Filter = { ...(view ? VIEWS[view].filter : {}), chatId: s.chatId };
    if (s.period === "custom") Object.assign(f, { since: s.since, until: s.until });
    else if (s.period === "today") f.since = startOfDay(today());
    else if (s.period !== "all") f.since = new Date(Date.now() - Number(s.period) * 864e5);
    if (view === "usr") f.senderId = s.senderId;
    if (view === "fnd") f.query = s.query;
    return f;
  };

  /** Редактирует сообщение меню, если это нажатие кнопки, иначе отправляет новое. */
  const show = async (ctx: Context, text: string, rows: any[][]) => {
    const extra = { parse_mode: "HTML" as const, ...Markup.inlineKeyboard(rows) };
    if (ctx.callbackQuery) {
      try {
        await ctx.editMessageText(text, extra);
        return;
      } catch (e: any) {
        if (/not modified/.test(e.description)) return;
      }
    }
    await ctx.reply(text, extra);
  };

  const menu = (ctx: Context) => {
    stateOf(ctx).awaitingQuery = false;
    return show(ctx, "<b>🛡 Telegram Deleted Messages Monitor</b>\nАрхив сообщений ваших групп. Выберите раздел:", [
      [btn("📊 Статистика", "stats"), btn("🗂 Архив", "l:arc:0")],
      [btn("🗑 Удалённые сообщения", "l:del:0")],
      [btn("🖼 Удалённые фотографии", "l:dph:0")],
      [btn("🎥 Удалённые видео", "l:dvi:0")],
      [btn("🖼 Галерея", "l:gal:0"), btn("👥 Пользователи", "users:0")],
      [btn("🔎 Поиск", "search"), btn("⚙️ Настройки", "settings")],
    ]);
  };

  const list = async (ctx: Context, view: string, pageNo: number) => {
    const s = stateOf(ctx);
    const v = VIEWS[view];
    const { items, total, pages, page } = await archive.page(filterOf(s, view), pageNo, v.size);
    const head = [`<b>${v.title}</b>`, `Период: ${PERIODS[s.period]} · найдено: ${total}`];
    if (view === "fnd") head.push(`Запрос: «${esc(s.query ?? "")}»`);
    const body = items.map((m, i) => {
      const who = `${esc(m.senderName)} · ${fmtDate(m.sentAt, config.timezone)}`;
      const what = m.text ? esc(cut(m.text.replace(/\n/g, " "), 90)) : esc(m.fileName ?? "без подписи");
      return `<b>${page * v.size + i + 1}.</b> ${TYPE_LABEL[m.type]}${m.deletedAt ? " 🗑" : ""} — ${who}\n${what}`;
    });
    if (!items.length) body.push(view.startsWith("d") ? "Зафиксированных удалений нет." : "Записей нет.");
    const open = items.map((m, i) => btn(`${page * v.size + i + 1} 👁`, `o:${m.id}`));
    const nav = [btn("◀️", `l:${view}:${page - 1}`), btn(`${page + 1}/${pages}`, "noop"), btn("▶️", `l:${view}:${page + 1}`)];
    const rows = [
      ...(open.length ? [open] : []),
      ...(pages > 1 ? [nav] : []),
      ...(view === "usr" && total ? [[btn("🧹 Стереть данные пользователя", `uwipe:${s.senderId}`)]] : []),
      [btn("📅 Период", `periods:${view}`), home],
    ];
    const text = [...head, "", body.join("\n\n")].join("\n");
    if ((view === "gal" || view === "dph") && items.length) {
      await album(ctx, items, page * v.size);
      // Меню отправляется новым сообщением, чтобы оказаться под фотографиями.
      await ctx.reply(text, { parse_mode: "HTML", ...Markup.inlineKeyboard(rows) });
    } else await show(ctx, text, rows);
  };

  const album = async (ctx: Context, items: any[], offset: number) => {
    const photos = items.map((m, i) => ({
      type: "photo" as const,
      media: m.filePath && fs.existsSync(m.filePath) ? { source: m.filePath } : (m.fileId as string),
      caption: `${offset + i + 1}. ${m.senderName} · ${fmtDate(m.sentAt, config.timezone)}`,
    }));
    try {
      if (photos.length === 1) await ctx.replyWithPhoto(photos[0].media, { caption: photos[0].caption });
      else await ctx.replyWithMediaGroup(photos);
    } catch (e: any) {
      await ctx.reply(`⚠️ Не удалось показать миниатюры: ${e.description ?? "ошибка отправки"}`);
    }
  };

  const open = async (ctx: Context, id: number) => {
    const m = await archive.get(id);
    if (!m) return void (await ctx.reply("Запись не найдена (возможно, стёрта из архива)."));
    const kb = Markup.inlineKeyboard([[btn("🧹 Стереть из архива", `erase:${m.id}`), home]]);
    const isMedia = !!m.fileId;
    let text = card(m, config.timezone, isMedia ? 500 : 2500);
    if (m.revisions.length) {
      const history = m.revisions.slice(-3).map((r) => `• ${esc(cut(r.text ?? "(пусто)", 100))}`);
      text += `\n\n<i>Предыдущие версии:</i>\n${history.join("\n")}`;
    }
    if (!isMedia) return void (await ctx.reply(text, { parse_mode: "HTML", ...kb }));

    // Локальная копия надёжнее; file_id — запасной вариант.
    const source = m.filePath && fs.existsSync(m.filePath) ? { source: m.filePath, filename: m.fileName ?? undefined } : m.fileId!;
    const extra = { caption: text, parse_mode: "HTML" as const, ...kb };
    try {
      if (m.type === "photo") await ctx.replyWithPhoto(source, extra);
      else if (m.type === "video") await ctx.replyWithVideo(source, extra);
      else if (m.type === "voice") await ctx.replyWithVoice(source, extra);
      else if (m.type === "audio") await ctx.replyWithAudio(source, extra);
      else if (m.type === "animation") await ctx.replyWithAnimation(source, extra);
      else if (m.type === "video_note") {
        await ctx.replyWithVideoNote(source as any); // подпись у кружков невозможна
        await ctx.reply(text, { parse_mode: "HTML", ...kb });
      } else await ctx.replyWithDocument(source, extra);
    } catch (e: any) {
      // Например, получатель запретил голосовые сообщения.
      await ctx.reply(`${text}\n\n⚠️ Telegram не принял файл: ${esc(e.description ?? "ошибка отправки")}`, { parse_mode: "HTML", ...kb });
    }
  };

  const stats = async (ctx: Context) => {
    const s = stateOf(ctx);
    const r = await collectStats(db, filterOf(s));
    const types = Object.entries(r.byType).map(([t, n]) => `${TYPE_LABEL[t]}: <b>${n}</b> (удалено ${r.deletedByType[t] ?? 0})`);
    await show(
      ctx,
      [
        "<b>📊 Статистика</b>",
        `Период: ${PERIODS[s.period]}`,
        "",
        `Групп с архивом: <b>${r.groups}</b>`,
        `Сообщений в архиве: <b>${r.total}</b>`,
        `Зафиксировано удалений: <b>${r.deleted}</b>`,
        `Массовых событий: <b>${r.batches}</b>`,
        "",
        ...types,
        "",
        "<b>Самые активные:</b>",
        ...r.topUsers.map((u, i) => `${i + 1}. ${esc(u.name)} — ${u.count}`),
      ].join("\n"),
      [[btn("📅 Период", "periods:stats"), home]],
    );
  };

  const users = async (ctx: Context, page: number) => {
    const chatId = stateOf(ctx).chatId;
    const rows = await db.message.groupBy({ by: ["senderId"], where: { chatId }, _count: { id: true }, orderBy: { _count: { id: "desc" } } });
    const pages = Math.max(1, Math.ceil(rows.length / 8));
    const p = Math.min(Math.max(0, page), pages - 1);
    const buttons = [];
    for (const r of rows.slice(p * 8, p * 8 + 8)) {
      const last = await db.message.findFirst({ where: { senderId: r.senderId }, orderBy: { id: "desc" } });
      buttons.push([btn(`${cut(last!.senderName, 30)} — ${r._count.id}`, `user:${r.senderId}`)]);
    }
    if (pages > 1) buttons.push([btn("◀️", `users:${p - 1}`), btn(`${p + 1}/${pages}`, "noop"), btn("▶️", `users:${p + 1}`)]);
    await show(ctx, `<b>👥 Пользователи</b>\nВсего: ${rows.length}`, [...buttons, [home]]);
  };

  const periods = (ctx: Context, back: string) =>
    show(ctx, "<b>📅 Период</b>\nСвои даты: <code>/period 2026-01-01 2026-01-31</code>", [
      ["all", "today", "7", "30"].map((p) => btn(PERIODS[p], `p:${p}:${back}`)),
      [home],
    ]);

  const settings = async (ctx: Context) => {
    const s = stateOf(ctx);
    const chats = await db.chat.findMany({ orderBy: { title: "asc" }, take: 20 });
    await show(
      ctx,
      [
        "<b>⚙️ Настройки</b>",
        `Часовой пояс: ${config.timezone}`,
        `Хранение: ${config.retentionDays ? `${config.retentionDays} дн.` : "бессрочно"}`,
        `Фильтр по группе: ${esc(chats.find((c) => c.id === s.chatId)?.title ?? "все группы")}`,
        "",
        chats.length ? "Выберите группу:" : "Групп пока нет. Добавьте бота в группу и выполните там /enable.",
      ].join("\n"),
      [
        ...chats.map((c) => [btn(`${c.archiving ? "🟢" : "⚪️"} ${cut(c.title, 40)}`, `g:${c.id}`)]),
        [btn("Все группы", "g:all"), home],
      ],
    );
  };

  const group = async (ctx: Context, id: bigint) => {
    const c = await db.chat.findUnique({ where: { id } });
    if (!c) return settings(ctx);
    const count = await db.message.count({ where: { chatId: id } });
    await show(ctx, `<b>👥 ${esc(c.title)}</b>\nАрхивирование: ${c.archiving ? "включено" : "выключено (/enable в группе)"}\nЗаписей: ${count}`, [
      [btn("🔄 Проверить удаления", `probe:${id}`)],
      [btn("🧹 Стереть архив группы", `wipe:${id}`)],
      [btn("⬅️ Настройки", "settings"), home],
    ]);
  };

  const search = async (ctx: Context, query: string) => {
    const s = stateOf(ctx);
    s.query = query.slice(0, 100);
    s.awaitingQuery = false;
    await list(ctx, "fnd", 0);
  };

  const c = new Composer<Context>();
  c.command(["start", "menu"], menu);
  c.command("search", async (ctx) => {
    const q = ctx.payload.trim();
    if (q) return search(ctx, q);
    stateOf(ctx).awaitingQuery = true;
    await ctx.reply("🔎 Отправьте текст для поиска (по тексту, имени, username или имени файла).");
  });
  c.command("period", async (ctx) => {
    const [from, to] = ctx.payload.trim().split(/\s+/);
    const valid = (d?: string) => !!d && /^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(Date.parse(d));
    if (!valid(from) || !valid(to) || from > to) return void (await ctx.reply("Формат: /period 2026-01-01 2026-01-31"));
    const next = new Date(Date.parse(to) + 864e5).toISOString().slice(0, 10);
    Object.assign(stateOf(ctx), { period: "custom", since: startOfDay(from), until: startOfDay(next) });
    await ctx.reply(`📅 Период установлен: ${from} — ${to}`, Markup.inlineKeyboard([[home]]));
  });
  c.on("text", async (ctx, nextFn) => {
    if (!stateOf(ctx).awaitingQuery || ctx.message.text.startsWith("/")) return nextFn();
    await search(ctx, ctx.message.text);
  });

  c.on("callback_query", async (ctx) => {
    const data = "data" in ctx.callbackQuery ? ctx.callbackQuery.data : "";
    const [cmd, a, b] = data.split(":");
    await ctx.answerCbQuery(cmd === "probe" ? "Проверяю…" : undefined).catch(() => {});
    if (cmd === "menu") return menu(ctx);
    if (cmd === "l") return list(ctx, a, Number(b));
    if (cmd === "o") return open(ctx, Number(a));
    if (cmd === "stats") return stats(ctx);
    if (cmd === "users") return users(ctx, Number(a));
    if (cmd === "user") {
      stateOf(ctx).senderId = BigInt(a);
      return list(ctx, "usr", 0);
    }
    if (cmd === "search") {
      stateOf(ctx).awaitingQuery = true;
      return show(ctx, "🔎 Отправьте текст для поиска (по тексту, имени, username или имени файла).", [[home]]);
    }
    if (cmd === "periods") return periods(ctx, a);
    if (cmd === "p") {
      stateOf(ctx).period = a;
      return b === "stats" ? stats(ctx) : list(ctx, b, 0);
    }
    if (cmd === "settings") return settings(ctx);
    if (cmd === "g") {
      if (a === "all") {
        stateOf(ctx).chatId = undefined;
        return settings(ctx);
      }
      stateOf(ctx).chatId = BigInt(a);
      return group(ctx, BigInt(a));
    }
    if (cmd === "probe") {
      const r = await deletion.probe(ctx.from!.id, BigInt(a));
      await ctx.reply(
        `🔄 Проверено: ${r.checked}. Обнаружено отсутствующих: ${r.found}.` +
          (r.unknown ? ` Не удалось проверить: ${r.unknown}.` : ""),
        Markup.inlineKeyboard([[btn("🗑 Удалённые", "l:del:0"), home]]),
      );
      return;
    }
    // Необратимые действия — только после подтверждения.
    if (cmd === "erase") return void (await ctx.reply("Стереть эту запись и файл безвозвратно?", Markup.inlineKeyboard([[btn("Да, стереть", `erase!:${a}`), home]])));
    if (cmd === "erase!") return void (await ctx.reply(`🧹 Стёрто записей: ${await archive.purge({ id: Number(a) })}`, Markup.inlineKeyboard([[home]])));
    if (cmd === "uwipe") return show(ctx, "Стереть все записи этого пользователя вместе с файлами? Это необратимо.", [[btn("Да, стереть всё", `uwipe!:${a}`), home]]);
    if (cmd === "uwipe!") return show(ctx, `🧹 Стёрто записей: ${await archive.purge({ senderId: BigInt(a) })}`, [[home]]);
    if (cmd === "wipe") return show(ctx, "Стереть весь архив этой группы вместе с файлами? Это необратимо.", [[btn("Да, стереть всё", `wipe!:${a}`), btn("Отмена", `g:${a}`)]]);
    if (cmd === "wipe!") return show(ctx, `🧹 Стёрто записей: ${await archive.purge({ chatId: BigInt(a) })}`, [[home]]);
  });
  return c;
}
