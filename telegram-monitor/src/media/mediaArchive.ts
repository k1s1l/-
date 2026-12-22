import fs from "node:fs/promises";
import path from "node:path";
import type { Telegram } from "telegraf";
import type { Config } from "../config";
import type { Db } from "../database";

/** Лимит getFile в облачном Bot API. */
const MAX_DOWNLOAD = 20 * 1024 * 1024;

export class MediaArchive {
  private jobs = new Set<Promise<void>>();

  constructor(private db: Db, private telegram: Telegram, private config: Config) {}

  /** Скачивает файл в фоне, чтобы не задерживать обработку обновлений. */
  schedule(recordId: number) {
    const job = this.download(recordId)
      .catch((e) => console.error(`media ${recordId}:`, redact(e, this.config.botToken)))
      .finally(() => this.jobs.delete(job));
    this.jobs.add(job);
  }

  async idle() {
    await Promise.all(this.jobs);
  }

  private async download(recordId: number) {
    const rec = await this.db.message.findUnique({ where: { id: recordId } });
    if (!rec?.fileId) return;
    const set = (fileStatus: string, filePath?: string) =>
      this.db.message.updateMany({ where: { id: recordId }, data: { fileStatus, filePath } });
    if ((rec.fileSize ?? 0) > MAX_DOWNLOAD) return void (await set("too_large"));
    try {
      const link = await this.telegram.getFileLink(rec.fileId);
      const res = await fetch(link);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const ext = path.extname(rec.fileName ?? "") || path.extname(link.pathname) || "";
      const dir = path.join(this.config.mediaDir, String(rec.chatId));
      await fs.mkdir(dir, { recursive: true });
      const target = path.join(dir, `${rec.messageId}_${recordId}${ext.replace(/[^.\w]/g, "")}`);
      await fs.writeFile(target, Buffer.from(await res.arrayBuffer()));
      const { count } = await set("saved", target);
      if (!count) await fs.rm(target, { force: true }); // запись удалили во время скачивания
    } catch (e) {
      await set("failed");
      throw e;
    }
  }

  async removeFiles(paths: (string | null)[]) {
    await Promise.all(paths.filter((p): p is string => !!p).map((p) => fs.rm(p, { force: true })));
  }
}

/** Ссылки на файлы содержат токен — не даём им попасть в логи. */
export function redact(e: unknown, token: string) {
  return String(e instanceof Error ? e.stack ?? e.message : e).split(token).join("<token>");
}
