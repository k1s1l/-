/** Локальная имитация Bot API для тестов. Это НЕ настоящий Telegram. */
import http from "node:http";
import { AddressInfo } from "node:net";

export interface Call { method: string; params: any; raw: string }

export async function startFakeTelegram() {
  const calls: Call[] = [];
  const queue: any[] = [];
  const gone = new Set<string>(); // "chatId:messageId", удалённые «пользователем»
  let updateId = 1;
  let outId = 100000;

  const server = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (d) => chunks.push(d));
    req.on("end", async () => {
      const url = req.url!;
      if (url.startsWith("/file/")) return void res.end(Buffer.from("FAKE-FILE:" + url.split("/").pop()));
      const method = url.split("/").pop()!;
      const raw = Buffer.concat(chunks).toString("utf8");
      let params: any = {};
      try { params = JSON.parse(raw); } catch { /* multipart */ }
      const ok = (result: unknown) => res.end(JSON.stringify({ ok: true, result }));
      const fail = (description: string) => {
        res.statusCode = 400;
        res.end(JSON.stringify({ ok: false, error_code: 400, description }));
      };
      const sent = () => ({ message_id: outId++, date: 0, chat: { id: Number(params.chat_id ?? 0), type: "private" } });

      if (method === "getMe") return ok({ id: 1, is_bot: true, first_name: "Fake", username: "fake_bot", can_read_all_group_messages: true });
      if (method === "getUpdates") {
        const offset = Number(params.offset ?? 0);
        while (queue.length && queue[0].update_id < offset) queue.shift();
        if (!queue.length) await new Promise((r) => setTimeout(r, 30));
        return ok([...queue]);
      }
      calls.push({ method, params, raw });
      if (method === "getFile") return ok({ file_id: params.file_id, file_unique_id: "u", file_path: `files/${params.file_id}` });
      if (method === "forwardMessage" && gone.has(`${params.from_chat_id}:${params.message_id}`))
        return fail("Bad Request: message to forward not found");
      if (method === "deleteMessage") return ok(true);
      if (method === "sendMediaGroup") return ok([sent()]);
      if (/^(send|forward|edit)/.test(method)) return ok(sent());
      return ok(true);
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    calls,
    gone,
    push(update: object) { queue.push({ update_id: updateId++, ...update }); },
    drained: () => queue.length === 0,
    close: () => { server.closeAllConnections(); server.close(); },
  };
}
