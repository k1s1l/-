import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { execSync, spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { startFakeTelegram } from "./fakeTelegram";

const ADMIN = { id: 111, is_bot: false, first_name: "Админ" };
const USER = { id: 222, is_bot: false, first_name: "Мария", last_name: "Иванова", username: "maria" };
const GROUP = { id: -1001234567890, type: "supergroup", title: "Тестовая группа" };
const root = path.resolve(__dirname, "..");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "tgmon-"));
const dbUrl = `file:${path.join(tmp, "test.db")}`;

let tg: Awaited<ReturnType<typeof startFakeTelegram>>;
let proc: ChildProcess;
let db: PrismaClient;
let log = "";
let mid = 1;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until<T>(fn: () => T | Promise<T>, what: string): Promise<NonNullable<T>> {
  for (let i = 0; i < 200; i++) {
    const v = await fn();
    if (v) return v as NonNullable<T>;
    await sleep(25);
  }
  throw new Error(`таймаут: ${what}\n${log}`);
}
async function settle() {
  await until(() => tg.drained(), "очередь обновлений");
  await sleep(250);
}

function message(from: object, chat: object, extra: any) {
  const entities = extra.text?.startsWith("/") ? [{ type: "bot_command", offset: 0, length: extra.text.split(" ")[0].length }] : undefined;
  return { message_id: mid++, date: Math.floor(Date.now() / 1000), chat, from, entities, ...extra };
}
async function inGroup(from: object, extra: any) {
  const m = message(from, GROUP, extra);
  tg.push({ message: m });
  await settle();
  return m;
}
/** Отправляет обновление в личный чат и возвращает только вызовы, им порождённые. */
async function dm(from: typeof ADMIN, update: { text?: string; data?: string }) {
  const start = tg.calls.length;
  const chat = { id: from.id, type: "private" };
  if (update.data)
    tg.push({ callback_query: { id: String(mid++), from, chat_instance: "1", data: update.data, message: { message_id: 999, date: 1, chat } } });
  else tg.push({ message: message(from, chat, { text: update.text }) });
  await settle();
  const calls = tg.calls.slice(start);
  return { calls, text: calls.map((c) => c.raw).join("\n") };
}
const rec = (messageId: number) => db.message.findFirst({ where: { messageId } });

before(async () => {
  execSync("npx prisma migrate deploy", { cwd: root, env: { ...process.env, DATABASE_URL: dbUrl }, stdio: "pipe" });
  tg = await startFakeTelegram();
  db = new PrismaClient({ datasourceUrl: dbUrl });
  proc = spawn("node", ["dist/index.js"], {
    cwd: root,
    env: {
      ...process.env, BOT_TOKEN: "1:TEST", ADMIN_IDS: String(ADMIN.id), DATABASE_URL: dbUrl, MEDIA_DIR: path.join(tmp, "media"),
      TELEGRAM_API_ROOT: tg.url, TELEGRAM_TEST_ENV: "false", TIMEZONE: "Europe/Kyiv", RETENTION_DAYS: "0",
      NO_PROXY: "127.0.0.1,localhost",
    },
  });
  proc.stdout!.on("data", (d) => (log += d));
  proc.stderr!.on("data", (d) => (log += d));
  await until(() => log.includes("запущен"), "старт бота");
});

after(async () => {
  proc.kill("SIGTERM");
  tg.close();
  await db.$disconnect();
  fs.rmSync(tmp, { recursive: true, force: true });
});

let textMsg: any, photoMsg: any, videoMsg: any;

test("до /enable ничего не сохраняется, чужой не может включить архив", async () => {
  await inGroup(USER, { text: "до включения" });
  await inGroup(USER, { text: "/enable" });
  assert.equal(await db.message.count(), 0);
  assert.equal(await db.chat.count(), 0);
});

test("/enable от администратора отправляет и закрепляет уведомление", async () => {
  await inGroup(ADMIN, { text: "/enable" });
  assert.ok(tg.calls.some((c) => c.method === "sendMessage" && c.raw.includes("архивирующий бот")));
  assert.ok(tg.calls.some((c) => c.method === "pinChatMessage"));
  assert.equal((await db.chat.findFirst())?.archiving, true);
});

test("сохраняются все типы контента и файлы", async () => {
  textMsg = await inGroup(USER, { text: "Привет, это СЕКРЕТНЫЙ план" });
  const f = (id: string, extra = {}) => ({ file_id: id, file_unique_id: `u-${id}`, file_size: 100, ...extra });
  photoMsg = await inGroup(USER, { photo: [f("small"), f("big")], caption: "Фото с отпуска" });
  videoMsg = await inGroup(USER, { video: f("vid"), caption: "Видео" });
  await inGroup(USER, { voice: f("voice") });
  await inGroup(USER, { video_note: f("note") });
  await inGroup(USER, { document: f("doc", { file_name: "отчёт.pdf" }) });
  await inGroup(USER, { video: f("huge", { file_size: 30 * 1024 * 1024 }) });
  await inGroup(USER, { new_chat_title: "служебное" });

  const rows = await db.message.findMany({ orderBy: { messageId: "asc" } });
  assert.deepEqual(rows.map((r) => r.type), ["text", "photo", "video", "voice", "video_note", "document", "video"]);
  assert.equal(rows[0].username, "maria");
  assert.equal(rows[0].senderName, "Мария Иванова");
  assert.equal(rows[0].senderId, 222n);
  assert.equal(rows[1].fileId, "big");
  await until(async () => (await db.message.count({ where: { fileStatus: "saved" } })) === 5, "скачивание файлов");
  assert.equal((await rec(photoMsg.message_id))!.text, "Фото с отпуска");
  assert.equal(fs.readFileSync((await rec(photoMsg.message_id))!.filePath!, "utf8"), "FAKE-FILE:big");
  assert.equal(rows.filter((r) => r.fileId === "huge").length, 1);
  assert.equal((await db.message.findFirst({ where: { fileId: "huge" } }))!.fileStatus, "too_large");
});

test("редактирование сохраняет прежнюю версию", async () => {
  tg.push({ edited_message: { ...textMsg, edit_date: textMsg.date + 5, text: "Привет, это секретный план v2" } });
  await settle();
  const r = await db.message.findFirst({ where: { messageId: textMsg.message_id }, include: { revisions: true } });
  assert.equal(r!.text, "Привет, это секретный план v2");
  assert.equal(r!.revisions[0].text, "Привет, это СЕКРЕТНЫЙ план");
});

test("посторонний не получает доступ ни командами, ни кнопками", async () => {
  for (const update of [{ text: "/start" }, { text: "/search план" }, { data: "l:arc:0" }, { data: "o:1" }, { data: "wipe!:" + GROUP.id }]) {
    const r = await dm(USER, update);
    assert.ok(!r.text.includes("план") && !r.text.includes("Мария"), JSON.stringify(update));
    assert.match(r.text, /Доступ|Нет доступа/);
  }
  assert.equal(await db.message.count(), 7);
});

test("главное меню", async () => {
  const r = await dm(ADMIN, { text: "/start" });
  for (const label of ["Статистика", "Удалённые сообщения", "Удалённые фотографии", "Удалённые видео", "Пользователи", "Поиск", "Настройки"])
    assert.ok(r.text.includes(label), label);
});

test("поиск без учёта регистра (кириллица)", async () => {
  const r = await dm(ADMIN, { text: "/search СекРетный" });
  assert.match(r.text, /найдено: 1/);
  assert.match((await dm(ADMIN, { text: "/search несуществующее" })).text, /найдено: 0/);
});

test("пагинация, фильтр по периоду, пользователи, галерея, карточка", async () => {
  assert.match((await dm(ADMIN, { data: "l:arc:0" })).text, /1\/2[\s\S]*найдено: 7/);
  assert.match((await dm(ADMIN, { data: "l:arc:1" })).text, /2\/2/);
  await dm(ADMIN, { text: "/period 2000-01-01 2000-01-02" });
  assert.match((await dm(ADMIN, { data: "l:arc:0" })).text, /найдено: 0/);
  await dm(ADMIN, { data: "p:today:arc" });
  assert.match((await dm(ADMIN, { data: "l:arc:0" })).text, /найдено: 7/);
  await dm(ADMIN, { data: "p:all:arc" });
  assert.match((await dm(ADMIN, { data: "users:0" })).text, /Мария Иванова — 7/);
  assert.ok((await dm(ADMIN, { data: "l:gal:0" })).calls.some((c) => c.method === "sendPhoto"));
  const card = await dm(ADMIN, { data: `o:${(await rec(photoMsg.message_id))!.id}` });
  assert.ok(card.calls.some((c) => c.method === "sendPhoto" && c.raw.includes("FAKE-FILE:big")), "отправлена локальная копия");
});

test("до удаления раздел удалённых пуст", async () => {
  assert.match((await dm(ADMIN, { data: "l:del:0" })).text, /удалений нет/);
});

test("/del: обычный участник не может, администратор удаляет и это фиксируется", async () => {
  await inGroup(USER, { text: "/del", reply_to_message: textMsg });
  assert.equal((await rec(textMsg.message_id))!.deletedAt, null);
  await inGroup(ADMIN, { text: "/del", reply_to_message: textMsg });
  const r = (await rec(textMsg.message_id))!;
  assert.equal(r.deleteMethod, "bot");
  assert.ok(r.deletedAt);
  assert.match((await dm(ADMIN, { data: "l:del:0" })).text, /найдено: 1[\s\S]*секретный план v2/);
});

test("проверка находит удалённое пользователем и группирует массовое событие", async () => {
  tg.gone.add(`${GROUP.id}:${photoMsg.message_id}`);
  tg.gone.add(`${GROUP.id}:${videoMsg.message_id}`);
  const r = await dm(ADMIN, { data: `probe:${GROUP.id}` });
  assert.match(r.text, /Проверено: 6\. Обнаружено отсутствующих: 2/);
  const [p, v] = [(await rec(photoMsg.message_id))!, (await rec(videoMsg.message_id))!];
  assert.equal(p.deleteMethod, "probe");
  assert.ok(p.batchId && p.batchId === v.batchId);
  assert.match((await dm(ADMIN, { data: "l:dph:0" })).text, /найдено: 1/);
  assert.match((await dm(ADMIN, { data: "l:dvi:0" })).text, /найдено: 1/);
  const stats = (await dm(ADMIN, { data: "stats" })).text;
  assert.match(stats, /Зафиксировано удалений: <b>3<\/b>/);
  assert.match(stats, /Массовых событий: <b>1<\/b>/);
});

test("/purge — массовое удаление через бота", async () => {
  const first = await inGroup(USER, { text: "спам 1" });
  await inGroup(USER, { text: "спам 2" });
  await inGroup(USER, { text: "спам 3" });
  await inGroup(ADMIN, { text: "/purge", reply_to_message: first });
  const rows = await db.message.findMany({ where: { text: { startsWith: "спам" } } });
  assert.ok(rows.every((r) => r.deleteMethod === "bot" && r.batchId === rows[0].batchId));
});

test("стирание из архива удаляет запись и файл; /forgetme", async () => {
  const p = (await rec(photoMsg.message_id))!;
  await dm(ADMIN, { data: `erase:${p.id}` });
  assert.ok(await rec(photoMsg.message_id), "без подтверждения не стирается");
  await dm(ADMIN, { data: `erase!:${p.id}` });
  assert.equal(await rec(photoMsg.message_id), null);
  assert.equal(fs.existsSync(p.filePath!), false);
  await inGroup(USER, { text: "/forgetme" });
  assert.equal(await db.message.count({ where: { senderId: 222n } }), 0);
  assert.equal(fs.readdirSync(path.join(tmp, "media", String(GROUP.id))).length, 0);
});
