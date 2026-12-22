export const TYPE_LABEL: Record<string, string> = {
  text: "💬 Текст", photo: "🖼 Фото", video: "🎥 Видео", voice: "🎙 Голосовое",
  video_note: "⭕ Видеосообщение", document: "📄 Документ", audio: "🎵 Аудио", animation: "🎞 GIF",
};
export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
export const cut = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + "…" : s);
export const fmtDate = (d: Date, timeZone: string) =>
  new Intl.DateTimeFormat("ru-RU", { timeZone, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(d);

export function card(m: any, tz: string, textLimit: number) {
  const lines = [
    `<b>${TYPE_LABEL[m.type] ?? m.type}</b>${m.deletedAt ? "  🗑 <b>УДАЛЕНО</b>" : ""}`,
    `👤 ${esc(m.senderName)}${m.username ? ` (@${esc(m.username)})` : ""} · ID <code>${m.senderId}</code>`,
    `👥 ${esc(m.chat.title)}`,
    `🕒 ${fmtDate(m.sentAt, tz)} · сообщение №${m.messageId}${m.editedAt ? " · изменено" : ""}`,
  ];
  if (m.deletedAt) {
    const how = m.deleteMethod === "bot" ? "удалено через бота" : "отсутствие обнаружено проверкой";
    lines.push(`🗑 ${how}: ${fmtDate(m.deletedAt, tz)}${m.batchId ? " · массовое событие" : ""}`);
  }
  if (m.fileName) lines.push(`📎 ${esc(m.fileName)}`);
  if (m.fileStatus === "too_large") lines.push("⚠️ Файл больше 20 МБ: локальной копии нет");
  if (m.fileStatus === "failed") lines.push("⚠️ Не удалось скачать локальную копию");
  if (m.text) lines.push("", esc(cut(m.text, textLimit)));
  return lines.join("\n");
}
