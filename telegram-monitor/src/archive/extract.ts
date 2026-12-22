import type { Message } from "telegraf/types";

export interface Content {
  type: string;
  text?: string;
  fileId?: string;
  fileUniqueId?: string;
  fileName?: string;
  mimeType?: string;
  fileSize?: number;
}

/** Возвращает null для служебных и неподдерживаемых сообщений. */
export function extractContent(m: any): Content | null {
  const file = (type: string, f: any): Content => ({
    type,
    text: m.caption,
    fileId: f.file_id,
    fileUniqueId: f.file_unique_id,
    fileName: f.file_name,
    mimeType: f.mime_type,
    fileSize: f.file_size,
  });
  if (typeof m.text === "string") return { type: "text", text: m.text };
  // Telegram присылает несколько размеров фото; последний — самый крупный.
  if (m.photo?.length) return file("photo", m.photo[m.photo.length - 1]);
  if (m.video) return file("video", m.video);
  if (m.voice) return file("voice", m.voice);
  if (m.video_note) return file("video_note", m.video_note);
  if (m.animation) return file("animation", m.animation); // у GIF есть и поле document
  if (m.audio) return file("audio", m.audio);
  if (m.document) return file("document", m.document);
  return null;
}

export function sender(m: Message & { sender_chat?: any }) {
  const chat = m.sender_chat; // анонимный админ или канал
  if (chat) return { senderId: BigInt(chat.id), senderName: chat.title ?? "Чат", username: chat.username ?? null };
  const u = m.from!;
  return {
    senderId: BigInt(u.id),
    senderName: [u.first_name, u.last_name].filter(Boolean).join(" "),
    username: u.username ?? null,
  };
}
