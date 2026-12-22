import type { Db } from "../database";
import type { MediaArchive } from "../media/mediaArchive";
import { extractContent, sender } from "./extract";

export interface Filter {
  deleted?: boolean;
  types?: string[];
  since?: Date;
  until?: Date;
  chatId?: bigint;
  senderId?: bigint;
  query?: string;
}

export function where(f: Filter) {
  return {
    deletedAt: f.deleted ? { not: null } : undefined,
    type: f.types ? { in: f.types } : undefined,
    sentAt: { gte: f.since, lt: f.until },
    chatId: f.chatId,
    senderId: f.senderId,
    searchText: f.query ? { contains: f.query.toLowerCase() } : undefined,
  };
}

/** SQLite сравнивает без учёта регистра только латиницу, поэтому храним копию в нижнем регистре. */
const searchText = (...parts: (string | null | undefined)[]) => parts.filter(Boolean).join("\n").toLowerCase();

export class MessageArchive {
  constructor(private db: Db, private media: MediaArchive) {}

  /** Сохраняет новое или отредактированное сообщение, если в группе включён архив. */
  async save(msg: any, edited = false) {
    const chatId = BigInt(msg.chat.id);
    const chat = await this.db.chat.findUnique({ where: { id: chatId } });
    if (!chat?.archiving) return;
    if (chat.title !== msg.chat.title) await this.db.chat.update({ where: { id: chatId }, data: { title: msg.chat.title } });
    const content = extractContent(msg);
    if (!content) return;
    const key = { chatId_messageId: { chatId, messageId: msg.message_id as number } };
    const old = await this.db.message.findUnique({ where: key });
    if (old && !edited) return; // повторная доставка обновления
    if (!old && edited && msg.date * 1000 < (chat.enabledAt?.getTime() ?? 0)) return; // написано до включения архива

    const who = sender(msg);
    const data = {
      ...content,
      text: content.text ?? null,
      ...who,
      searchText: searchText(content.text, who.senderName, who.username, content.fileName),
      editedAt: edited ? new Date((msg.edit_date ?? msg.date) * 1000) : null,
    };
    const newFile = !!content.fileId && content.fileUniqueId !== old?.fileUniqueId;
    if (old) {
      if (old.text !== data.text) await this.db.revision.create({ data: { messageId: old.id, text: old.text } });
      await this.db.message.update({ where: key, data: { ...data, ...(newFile ? { fileStatus: "pending" } : {}) } });
      if (newFile) this.media.schedule(old.id);
    } else {
      const rec = await this.db.message.create({
        data: { ...data, chatId, messageId: msg.message_id, sentAt: new Date(msg.date * 1000), fileStatus: newFile ? "pending" : null },
      });
      if (newFile) this.media.schedule(rec.id);
    }
  }

  async page(f: Filter, page: number, size: number) {
    const w = where(f);
    const total = await this.db.message.count({ where: w });
    const pages = Math.max(1, Math.ceil(total / size));
    const current = Math.min(Math.max(0, page), pages - 1);
    const items = await this.db.message.findMany({
      where: w,
      include: { chat: true },
      orderBy: [{ sentAt: "desc" }, { id: "desc" }],
      skip: current * size,
      take: size,
    });
    return { items, total, pages, page: current };
  }

  get(id: number) {
    return this.db.message.findUnique({ where: { id }, include: { chat: true, revisions: { orderBy: { id: "asc" } } } });
  }

  /** Физически удаляет записи вместе с файлами. */
  async purge(w: { id?: number; chatId?: bigint; senderId?: bigint; sentAt?: { lt: Date } }) {
    const files = await this.db.message.findMany({ where: w, select: { filePath: true } });
    const { count } = await this.db.message.deleteMany({ where: w });
    await this.media.removeFiles(files.map((f) => f.filePath));
    return count;
  }
}
