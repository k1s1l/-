"""DEMO: локальный эмулятор Telegram Bot API для тестов и видео. Это НЕ настоящий Telegram.

python tests/fake_bot_api.py  →  чат на http://127.0.0.1:8081/, API на том же адресе.
"""
import asyncio
import html
import json
import sys
import time

from aiohttp import web

updates: list[dict] = []
chat: list[dict] = []
wake = asyncio.Event()
ME = {"id": 1, "is_bot": True, "first_name": "Giveaway Hunter DEMO", "username": "giveaway_hunter_demo_bot"} | dict.fromkeys(
    ("can_join_groups", "can_read_all_group_messages", "supports_guest_queries", "supports_inline_queries", "needs_inline_query_location", "can_connect_to_business", "has_main_web_app", "has_topics_enabled", "allows_users_to_create_topics", "has_topic_sidebar", "can_manage_bots", "supports_join_request_queries"), False)
USER = {"id": 100200300, "type": "private", "first_name": "DEMO"}

PAGE = """<!doctype html><html lang=ru><meta charset=utf-8><meta name=viewport content="width=device-width"><title>DEMO Bot API</title>
<style>body{margin:0;background:#0c0c10;color:#f4f3f8;font:16px/1.45 system-ui}header{position:sticky;top:0;background:#f5b83d;color:#000;padding:12px 20px;font-weight:600}
main{max-width:640px;margin:auto;padding:20px 16px 100px;display:flex;flex-direction:column;gap:10px}.m{background:#1e1e27;border-radius:4px 16px 16px 16px;padding:12px 16px;white-space:pre-wrap;overflow-wrap:anywhere;max-width:88%}
.u{align-self:flex-end;background:#4b3fa6;border-radius:16px 4px 16px 16px}.k{display:flex;flex-direction:column;gap:6px;max-width:88%}.k a,.k button{background:#292934;color:#b9acff;border:0;border-radius:10px;padding:10px;text-align:center;text-decoration:none;font:inherit}
form{position:fixed;bottom:0;left:0;right:0;background:#15151b;padding:12px;display:flex;gap:8px;justify-content:center}input{flex:1;max-width:520px;background:#1e1e27;border:0;border-radius:10px;padding:12px;color:inherit;font:inherit}form button{background:#8f7bff;border:0;border-radius:10px;padding:0 20px;font:inherit}</style>
<header>DEMO: локальный эмулятор Bot API, не настоящий Telegram</header><main id=l></main><form id=f><input id=i placeholder="Команда боту" aria-label="Команда боту"><button>Отправить</button></form>
<script>let n='';async function p(){const r=await(await fetch('/demo/chat')).json(),j=JSON.stringify(r);if(j!==n){n=j;l.innerHTML=r.map(m=>'<div class="m '+(m.me?'u':'')+'">'+m.html+'</div>'+(m.kb?'<div class=k>'+m.kb.flat().map(b=>b.url?'<a target=_blank rel=noopener href="'+b.url+'">'+b.text+'</a>':'<button data-c="'+b.callback_data+'" data-m="'+m.id+'">'+b.text+'</button>').join('')+'</div>':'')).join('');scrollTo(0,1e9)}}
setInterval(p,700);p();const send=b=>fetch('/demo/send',{method:'POST',body:JSON.stringify(b)});f.onsubmit=e=>{e.preventDefault();if(i.value)send({text:i.value});i.value=''};l.onclick=e=>{const d=e.target.dataset;if(d.c)send({cb:d.c,mid:+d.m})}</script></html>"""


def push(upd: dict) -> None:
    upd["update_id"] = len(updates) + 1
    updates.append(upd)
    wake.set()


def as_message(m: dict) -> dict:
    return {"message_id": m["id"], "date": int(time.time()), "chat": USER, "text": "x", "from": ME}


async def bot_api(req: web.Request) -> web.Response:
    method = req.match_info["method"]
    p = dict(await req.post()) if req.method == "POST" else dict(req.query)
    result: object = True
    if method.lower() == "getme":
        result = ME
    elif method.lower() == "getupdates":
        off = int(p.get("offset") or 0)
        if not [u for u in updates if u["update_id"] >= off]:
            wake.clear()
            try:
                await asyncio.wait_for(wake.wait(), min(int(p.get("timeout") or 0), 10) or 0.1)
            except TimeoutError:
                pass
        result = [u for u in updates if u["update_id"] >= off]
    elif method.lower() == "sendmessage":
        kb = json.loads(p["reply_markup"])["inline_keyboard"] if p.get("reply_markup") else None
        body = p["text"] if p.get("parse_mode") == "HTML" else html.escape(p["text"])
        chat.append({"id": len(chat) + 1, "html": body, "kb": kb, "chat_id": p["chat_id"]})
        result = as_message(chat[-1])
    elif method.lower() == "editmessagereplymarkup":
        m = chat[int(p["message_id"]) - 1]
        m["kb"] = json.loads(p["reply_markup"])["inline_keyboard"]
        result = as_message(m)
    return web.json_response({"ok": True, "result": result})


async def send(req: web.Request) -> web.Response:
    b = json.loads(await req.text())
    if "cb" in b:
        push({"callback_query": {"id": "1", "from": {**USER, "is_bot": False}, "chat_instance": "1", "data": b["cb"], "message": as_message(chat[b["mid"] - 1])}})
    else:
        t = b["text"]
        chat.append({"id": len(chat) + 1, "html": html.escape(t), "me": True})
        ent = [{"type": "bot_command", "offset": 0, "length": len(t.split()[0])}] if t.startswith("/") else []
        push({"message": {"message_id": len(chat), "date": int(time.time()), "chat": USER, "from": {**USER, "is_bot": False}, "text": t, "entities": ent}})
    return web.json_response({"ok": True})


async def page(_: web.Request) -> web.Response:
    return web.Response(text=PAGE, content_type="text/html")


async def history(_: web.Request) -> web.Response:
    return web.json_response(chat)


def make_app() -> web.Application:
    app = web.Application()
    app.router.add_get("/", page)
    app.router.add_get("/demo/chat", history)
    app.router.add_post("/demo/send", send)
    app.router.add_route("*", "/bot{token}/{method}", bot_api)
    return app


if __name__ == "__main__":
    web.run_app(make_app(), host="127.0.0.1", port=int(sys.argv[1]) if len(sys.argv) > 1 else 8081, print=None)
