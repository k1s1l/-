import { randomUUID } from "node:crypto";
import type { Telegram } from "telegraf";
import type { Db } from "../database";

/**
 * Bot API не присылает событий об удалении в группах. Поэтому удаление фиксируется только когда:
 *  1) бот сам удалил сообщение по команде администратора (/del, /purge);
 *  2) проверка forwardMessage получила от Telegram «message to forward not found».
 */
export class DeletionService {
  constructor(private db: Db, private telegram: Telegram) {}

  async deleteViaBot(chatId: number, messageIds: number[], by: number) {
    const batchId = messageIds.length > 1 ? randomUUID() : null;
    const done: number[] = [];
    let failed = 0;
    for (const id of messageIds) {
      try {
        await this.telegram.deleteMessage(chatId, id);
        done.push(id);
      } catch (e: any) {
        console.warn(`deleteMessage ${id}: ${e.description ?? e.message}`);
        failed++;
      }
    }
    await this.db.message.updateMany({
      where: { chatId: BigInt(chatId), messageId: { in: done }, deletedAt: null },
      data: { deletedAt: new Date(), deleteMethod: "bot", deletedBy: BigInt(by), batchId },
    });
    return { deleted: done.length, failed };
  }

  /**
   * Проверяет последние сообщения группы: пересылает копию в личный чат администратора
   * и сразу удаляет её. Неизвестная ошибка НЕ считается удалением.
   */
  async probe(adminChatId: number, chatId: bigint, limit = 50) {
    const items = await this.db.message.findMany({
      where: { chatId, deletedAt: null },
      orderBy: { messageId: "desc" },
      take: limit,
    });
    const gone: number[] = [];
    let unknown = 0;
    for (const m of items) {
      try {
        const copy = await this.telegram.forwardMessage(adminChatId, Number(chatId), m.messageId, { disable_notification: true });
        await this.telegram.deleteMessage(adminChatId, copy.message_id);
      } catch (e: any) {
        if (/message to forward not found/i.test(e.description ?? "")) gone.push(m.id);
        else unknown++;
        if (e.response?.parameters?.retry_after) break;
      }
      await new Promise((r) => setTimeout(r, 60)); // бережём лимиты
    }
    await this.db.message.updateMany({
      where: { id: { in: gone } },
      data: { deletedAt: new Date(), deleteMethod: "probe", batchId: gone.length > 1 ? randomUUID() : null },
    });
    return { checked: items.length, found: gone.length, unknown };
  }
}
