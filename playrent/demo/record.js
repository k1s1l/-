// Запис демо-відео: node demo/record.js (потрібен працюючий сервер на :3000 і playwright)
const { chromium, devices } = require('playwright');
const path = require('path');
const BASE = process.env.BASE_URL || 'http://localhost:3000';
const RAW = path.join(__dirname, 'raw');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const initCap = (pos) => {
  const mk = () => {
    let d = document.getElementById('__cap');
    if (!d) {
      d = document.createElement('div'); d.id = '__cap';
      d.style.cssText = 'position:fixed;left:50%;'+pos+';transform:translateX(-50%);z-index:2147483647;background:rgba(11,31,58,.94);color:#fff;font:600 14px/1.25 system-ui,sans-serif;padding:9px 16px;border-radius:999px;max-width:92vw;text-align:center;box-shadow:0 8px 24px rgba(0,0,0,.25);pointer-events:none;border:1px solid rgba(255,255,255,.25)';
      (document.body || document.documentElement).appendChild(d);
    }
    d.textContent = sessionStorage.getItem('cap') || ''; d.style.display = d.textContent ? 'block' : 'none';
  };
  document.addEventListener('DOMContentLoaded', mk);
  setInterval(mk, 300);
};
const cap = async (p, t) => { await p.evaluate((t) => sessionStorage.setItem('cap', t), t).catch(() => {}); };
const type = async (p, sel, text) => { await p.click(sel); await p.type(sel, text, { delay: 45 }); };
const scroll = async (p, y) => { await p.evaluate((y) => window.scrollTo({ top: y, behavior: 'smooth' }), y); await sleep(1100); };
const scrollBy = async (p, dy) => { await p.evaluate((dy) => window.scrollBy({ top: dy, behavior: 'smooth' }), dy); await sleep(1100); };

const wrap = (p) => {
  const orig = p.click.bind(p);
  p.click = async (sel, o) => {
    try { await p.locator(sel).first().evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'smooth' })); } catch {}
    await sleep(650);
    return orig(sel, o);
  };
  return p;
};
(async () => {
  const browser = await chromium.launch();
  let code = '';

  // ---------- ЧАСТИНА 1: клієнт (мобільний) ----------
  if (process.env.PART !== 'admin') {
    const ctx = await browser.newContext({ ...devices['iPhone 13'], locale: 'uk-UA', recordVideo: { dir: RAW, size: { width: 780, height: 1688 } } });
    await ctx.addInitScript(initCap, 'top:10px');
    const p = wrap(await ctx.newPage());
    await p.goto(BASE + '/'); await sleep(500);
    await cap(p, '1 · Заставка при запуску: відео курорту'); await sleep(6500);
    await p.click('text=Пропустити'); await sleep(1500);
    await cap(p, 'Головна сторінка PLAY'); await sleep(2500);
    await scroll(p, 900); await cap(p, 'Переваги попереднього бронювання'); await sleep(1500);
    await scroll(p, 1700); await sleep(1300);
    await scroll(p, 3000); await cap(p, 'Інформація про прокат'); await sleep(1500);
    await scroll(p, 0); await sleep(600);
    await cap(p, 'Натискаємо «Забронювати спорядження»');
    await p.click('a:has-text("Забронювати спорядження")'); await p.waitForURL('**/book'); await sleep(1200);

    await cap(p, '2 · Крок 1: хто катається — обираємо «Сім’я»');
    await sleep(1200); await p.click('[role=radio]:has-text("З другом")'); await sleep(900);
    await p.click('[role=radio]:has-text("Сім’я")'); await sleep(1500);
    await cap(p, 'Група з 4 осіб; можна додати ще (до 30)');
    await p.click('[aria-label="Більше учасників"]'); await sleep(900); await p.click('[aria-label="Менше учасників"]'); await sleep(900);
    await type(p, 'input[name=phone]', '0675551234'); await sleep(500);
    const fam = [['Іван', 'Гуменюк', '182', '85', '44', 'Середній'], ['Леся', '', '168', '60', '39', 'Початківець'], ['Тимко', '', '140', '36', '34', 'Початківець'], ['Оля', '', '128', '28', '32', 'Початківець']];
    for (let i = 0; i < 4; i++) {
      await p.click(`[data-testid=person-card] >> nth=${i} >> button[aria-expanded]`);
      await cap(p, `Учасник ${i + 1}: зріст, вага, розмір ноги, рівень`);
      if (i === 0) { await type(p, 'input[name=firstName-0]', fam[0][0]); await type(p, 'input[name=lastName-0]', fam[0][1]); }
      else await type(p, `input[name=firstName-${i}]`, fam[i][0]);
      await p.fill(`input[name=heightCm-${i}]`, fam[i][2]); await p.fill(`input[name=weightKg-${i}]`, fam[i][3]); await p.fill(`input[name=footEu-${i}]`, fam[i][4]);
      await p.click(`[data-testid=person-card] >> nth=${i} >> [role=radio]:has-text("${fam[i][5]}")`); await sleep(900);
    }
    await cap(p, 'Прізвище родини підставилось автоматично'); await sleep(1500);
    await p.click('[data-testid=next]'); await sleep(1500);

    await cap(p, '3 · Крок 2: спорядження для кожного (повний комплект / окремі елементи)');
    await sleep(2500); await p.click('button:has-text("Застосувати цей набір до всіх")'); await sleep(2000);
    await p.click('[data-testid=next]');

    await cap(p, '4 · Крок 3: підбір окремо для кожного учасника');
    await p.waitForSelector('text=Підбір спорядження'); await sleep(2500);
    await scrollBy(p, 600); await sleep(900); await scrollBy(p, 800); await sleep(900);
    await cap(p, 'Врахованo зріст, вагу, ногу, рівень. Остаточно підтверджує співробітник');
    await scrollBy(p, 700); await sleep(1200);
    await p.click('[data-testid=next]'); await sleep(1500);

    await cap(p, '5 · Крок 4: перевірка наявності з реального складу');
    await sleep(2500); await scrollBy(p, 500); await sleep(2200);
    await p.click('[data-testid=next]'); await sleep(1500);

    await cap(p, '6 · Крок 5: дата, час, тривалість і вартість');
    await sleep(1500); await p.click('button:has-text("Післязавтра")'); await sleep(1500);
    await p.click('[aria-label="Більше днів"]'); await sleep(1000); await p.click('[aria-label="Більше днів"]'); await sleep(1000);
    await cap(p, '3 дні — діє знижка 10%');
    await scrollBy(p, 350); await p.click('role=radio[name="10:30"]'); await sleep(1400);
    await scrollBy(p, 600); await sleep(1500);
    await p.check('input[type=checkbox]'); await sleep(900); await scrollBy(p, 500);
    await cap(p, 'Підтверджуємо бронювання');
    await p.click('[data-testid=next]'); await p.waitForSelector('[data-testid=booking-code]'); await sleep(1000);
    code = (await p.textContent('[data-testid=booking-code]')).trim();
    await cap(p, '7 · Один QR-код і номер на всю групу. Статус: «Очікує підтвердження»'); await scroll(p, 0); await sleep(4500);
    await scrollBy(p, 650); await sleep(2500); await scrollBy(p, 600); await sleep(3000);
    await ctx.close();
  }
  console.log('code', code);

  code = process.env.CODE || code;
  // ---------- ЧАСТИНА 2: адмін-панель (десктоп) ----------
  if (process.env.PART !== 'client') {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'uk-UA', recordVideo: { dir: RAW, size: { width: 1280, height: 800 } } });
    await ctx.addInitScript(initCap, 'bottom:14px');
    const p = wrap(await ctx.newPage());
    await p.goto(BASE + '/admin'); await sleep(800);
    await cap(p, '8 · Адмін-панель захищена: перенаправлення на вхід'); await sleep(2200);
    await type(p, 'input[name=email]', 'admin@playrent.demo'); await type(p, 'input[name=password]', 'Admin-Play-2025');
    await cap(p, 'Вхід співробітника (демо-акаунт)'); await sleep(800);
    await p.click('button:has-text("Увійти")'); await p.waitForURL('**/admin'); await sleep(1500);
    await cap(p, '9 · Огляд зміни: статистика, черга видачі, склад'); await sleep(4000);
    await scrollBy(p, 400); await sleep(1500); await scroll(p, 0);

    await p.click('nav >> text=Бронювання'); await p.waitForURL('**/admin/bookings'); await sleep(1200);
    await cap(p, '10 · Усі бронювання: пошук за прізвищем, телефоном або номером'); await sleep(2000);
    await type(p, 'input[name=q]', 'Ковал'); await p.keyboard.press('Enter'); await sleep(2500);
    await p.fill('input[name=q]', ''); await type(p, 'input[name=q]', '067 555 12'); await p.keyboard.press('Enter'); await sleep(2500);
    await cap(p, 'Знаходимо бронь клієнта за телефоном');
    await p.click(`text=${code}`); await p.waitForSelector('[data-testid=admin-code]'); await sleep(1500);
    await cap(p, '11 · Картка бронювання: параметри клієнта та закріплені одиниці складу'); await sleep(3500);
    await scrollBy(p, 400); await sleep(2500); await scrollBy(p, 500); await sleep(2500); await scroll(p, 0);

    await cap(p, '12 · Підтвердження бронювання'); await p.click('[data-testid=primary-action]'); await sleep(2300);
    await cap(p, 'Статус: «Готове до видачі»'); await p.click('[data-testid=primary-action]'); await sleep(2300);
    await cap(p, 'Статус: «Видано»'); await p.click('[data-testid=primary-action]'); await sleep(2800);

    await p.goto(BASE + '/admin/inventory'); await sleep(1200);
    await cap(p, '13 · Склад: вільні / зайняті одиниці, розміри, кількість');
    await p.click('button:has-text("Черевики лижні")'); await sleep(2000);
    await p.click('button:has-text("Одиниці") >> nth=0'); await sleep(2500);
    await cap(p, 'Додаємо нову позицію на склад'); await p.click('[data-testid=add-item]'); await sleep(1000);
    await type(p, '[data-testid=f-name]', 'Demo Comfort'); await type(p, '[data-testid=f-size]', '40'); await type(p, '[data-testid=f-price]', '250');
    await p.fill('[data-testid=f-qty]', ''); await type(p, '[data-testid=f-qty]', '3'); await sleep(800);
    await p.click('[data-testid=save-item]'); await sleep(2500);

    await cap(p, '14 · Повернення спорядження: одиниці знову вільні');
    await p.goto(BASE + '/admin/bookings'); await sleep(800);
    await p.click(`text=${code}`); await sleep(1500);
    await p.click('[data-testid=primary-action]'); await sleep(2800);
    await cap(p, 'Статус «Повернуто» — залишки на складі відновлено'); await sleep(2500);
    await ctx.close();
  }
  await browser.close();
})();
