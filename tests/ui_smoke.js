// Сквозная проверка интерфейса в настоящем Chromium: node tests/ui_smoke.js [адрес] [ADMIN_TOKEN]
// Запускать на базе с DEMO-записями (python -m backend.app.demo): тест создаёт и удаляет запрос и источник.
const { chromium, devices } = require('playwright');
const base = process.argv[2] || 'http://127.0.0.1:8000', token = process.argv[3] || '';
let failed = 0;
const ok = (name, pass, extra = '') => { if (!pass) failed++; console.log(pass ? 'PASS' : 'FAIL', name, extra); };

async function login(page) {
  await page.goto(base + '/');
  if (!token) return;
  await page.getByLabel('Токен').fill('wrong-token-wrong-token');
  await page.getByRole('button', { name: 'Войти' }).click();
  await page.getByRole('alert').waitFor();
  ok('вход с неверным токеном отклонён', true);
  await page.getByLabel('Токен').fill(token);
  await page.getByRole('button', { name: 'Войти' }).click();
  await page.getByText('Сейчас можно участвовать').waitFor();
  ok('вход по ADMIN_TOKEN', true);
}

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  ctx.setDefaultTimeout(8000);
  const p = await ctx.newPage(), errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => m.type() === 'error' && !/401|422/.test(m.text()) && errors.push(m.text()));
  await login(p);
  const total = async () => Number((await p.getByTestId('total').innerText()).replace(/\D/g, ''));
  const nav = (n) => p.getByRole('navigation').first().getByRole('link', { name: n, exact: true }).click();

  await nav('Конкурсы'); await p.getByTestId('total').waitFor();
  const all = await total(); ok('список конкурсов', all > 0, all);
  await p.getByRole('button', { name: 'Telegram Stars', exact: true }).click(); await p.waitForURL(/prize=stars/); await p.waitForTimeout(500);
  const stars = await total(); ok('фильтр Stars сужает список', stars > 0 && stars < all, stars);
  await p.getByRole('button', { name: 'Telegram Stars', exact: true }).click();
  await p.getByLabel('Поиск по конкурсам').fill('zzzнетТакого'); await p.waitForTimeout(900);
  ok('пустой поиск', (await p.locator('article').count()) === 0);
  await p.getByLabel('Поиск по конкурсам').fill(''); await p.waitForTimeout(900);
  await p.getByTestId('filters').click();
  const sheet = p.getByRole('dialog'); await sheet.waitFor();
  ok('панель фильтров', (await sheet.locator('fieldset').count()) >= 5, await sheet.locator('fieldset').count());
  await p.keyboard.press('Escape'); await sheet.waitFor({ state: 'hidden' });
  await p.getByLabel('Сортировка').selectOption('ending'); await p.waitForURL(/sort=ending/); ok('сортировка', true);

  const card = p.locator('article').first(); await card.getByRole('button', { name: /избранн/i }).click();
  await nav('Избранное'); await p.waitForURL(/favorites/); await p.locator('h1', { hasText: 'Избранное' }).waitFor(); await p.locator('article').first().waitFor(); ok('избранное сохраняет', (await p.locator('article').count()) >= 1);
  await p.getByRole('link', { name: 'Подробнее' }).first().click();
  const href = await p.getByTestId('original').first().getAttribute('href'); ok('ссылка на оригинал', /^https:\/\//.test(href), href);
  await p.getByRole('button', { name: /избранн/i }).first().click(); await p.waitForTimeout(400);
  await nav('Избранное'); await p.waitForTimeout(800); ok('избранное снимается', (await p.locator('article').count()) === 0);

  for (const n of ['NFT Gifts', 'История', 'Статистика', 'Уведомления', 'Источники']) { await nav(n); await p.locator('h1').waitFor(); await p.waitForTimeout(400); }
  ok('все разделы открываются', true);
  await p.getByLabel(/Адрес/).fill('не адрес!!'); await p.getByRole('button', { name: 'Добавить' }).click(); await p.waitForTimeout(500);
  ok('неверный источник отклонён', (await p.getByText('не адрес!!').count()) === 0);

  await nav('Настройки'); const q = 'проверка интерфейса ' + Date.now();
  await p.getByPlaceholder(/розыгрыш/).fill(q); await p.getByRole('button', { name: 'Добавить' }).click(); await p.getByText(q).waitFor(); ok('запрос добавлен', true);
  p.on('dialog', (d) => d.accept());
  await p.getByRole('button', { name: `Удалить «${q}»` }).click(); await p.getByText(q).waitFor({ state: 'detached' }); ok('запрос удалён', true);
  const session = await ctx.storageState();
  if (token) { await p.getByRole('button', { name: 'Выйти' }).click(); await p.getByLabel('Токен').waitFor(); ok('выход', true); }
  ok('нет ошибок в консоли', !errors.length, errors.join(' | '));

  await Promise.all(['iPhone 14', 'Pixel 7', 'iPhone SE'].map(async (d) => {
    const m = await b.newContext({ ...devices[d], storageState: session }), pg = await m.newPage();
    const bad = [];
    for (const u of ['/', '/giveaways', '/giveaways/1', '/favorites', '/history', '/stats', '/notifications', '/sources', '/settings']) {
      await pg.goto(base + u); await pg.waitForTimeout(700);
      const [sw, cw, h1] = await pg.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth, !!document.querySelector('h1')]);
      if (sw > cw || !h1) bad.push(`${u} ${sw}>${cw} h1=${h1}`);
    }
    await pg.getByRole('button', { name: 'Ещё' }).click(); await pg.getByRole('link', { name: 'Источники' }).last().click(); await pg.waitForURL(/sources/);
    ok('мобильная вёрстка ' + d, !bad.length, bad.join('; '));
  }));
  await b.close(); process.exit(failed ? 1 : 0);
})().catch((e) => { console.log('FAIL', e.message); process.exit(1); });
