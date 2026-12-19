// Інтеграційна перевірка по HTTP (запускати при працюючому сервері): node tests/api-flow.mjs
const BASE = process.env.BASE_URL || 'http://localhost:3000';
let fail = 0;
const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) fail++; };
const j = async (p, o = {}) => {
  const r = await fetch(BASE + p, { ...o, headers: { 'Content-Type': 'application/json', ...(o.headers || {}) }, body: o.body ? JSON.stringify(o.body) : undefined, redirect: 'manual' });
  let data = null; try { data = await r.json(); } catch {}
  return { status: r.status, data, headers: r.headers };
};
const iso = (d) => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10);
const start = iso(5);
const customer = { firstName: 'Тест', lastName: 'Перевірка', phone: '050 111 22 33', heightCm: 175, weightKg: 72, footEu: 42, level: 2 };

console.log('1. Підбір');
const rec = await j('/api/recommend', { method: 'POST', body: { customer, categories: ['ski', 'ski_boots', 'helmet', 'poles'], start, days: 2 } });
ok(rec.status === 200, 'recommend 200');
const pick = {};
for (const r of rec.data.recommendations) pick[r.category] = r.candidates.find((c) => c.free > 0 && c.fit.grade !== 'poor');
ok(Object.values(pick).every(Boolean), 'є кандидати для всіх категорій');
const bootsBefore = pick.ski_boots.free;
console.log('   обрано:', Object.entries(pick).map(([k, v]) => `${k}=${v.item.name} ${v.item.sizeValue ?? v.item.sizeLabel} (free ${v.free})`).join('; '));
ok(Math.abs(pick.ski_boots.item.sizeValue - 42) <= 0.5, 'черевики 42 EU підібрані за розміром');

console.log('2. Валідація');
const bad = await j('/api/bookings', { method: 'POST', body: { customer: { ...customer, phone: '123' }, rental: { startDate: start, days: 2, pickupTime: '10:00' }, itemIds: [1] } });
ok(bad.status === 400 && bad.data.error.code === 'validation', 'невірний телефон → 400');
const past = await j('/api/bookings', { method: 'POST', body: { customer, rental: { startDate: iso(-3), days: 1, pickupTime: '10:00' }, itemIds: [1] } });
ok(past.status === 400, 'дата в минулому → 400');

console.log('3. Бронювання');
const ids = Object.values(pick).map((c) => c.item.id);
const body = { customer, rental: { startDate: start, days: 2, pickupTime: '12:30' }, itemIds: ids };
const created = await j('/api/bookings', { method: 'POST', body });
ok(created.status === 201, 'створено 201');
const code = created.data.booking.code;
ok(/^PR-[A-Z2-9]{6}$/.test(code), `унікальний номер ${code}`);
ok(created.data.qr.startsWith('data:image/svg+xml;base64,'), 'QR згенеровано');
ok(created.data.booking.status === 'pending', 'статус «pending»');
ok(created.data.booking.phone === '+380501112233', 'телефон нормалізовано');
const rec2 = await j('/api/recommend', { method: 'POST', body: { customer, categories: ['ski_boots'], start, days: 2 } });
const after = rec2.data.recommendations[0].candidates.find((c) => c.item.id === pick.ski_boots.item.id).free;
ok(after === bootsBefore - 1, `залишок зменшився ${bootsBefore} → ${after}`);
const pubr = await j('/api/bookings/' + code);
ok(pubr.status === 200 && !('phone' in pubr.data.booking), 'публічний статус без приватних даних');

console.log('4. Подвійне бронювання: вичерпуємо одиниці одного ботинка');
const one = pick.ski_boots.item.id;
let made = [], lastErr = null;
for (let i = 0; i < bootsBefore + 2; i++) {
  const r = await j('/api/bookings', { method: 'POST', body: { customer, rental: { startDate: start, days: 1, pickupTime: ['08:00','08:30','09:30','10:00','10:30','11:00','11:30','12:00','13:00','13:30'][i] }, itemIds: [one] } });
  if (r.status === 201) made.push(r.data.booking); else { lastErr = r; break; }
}
ok(made.length === bootsBefore - 1, `створено ${made.length} з ${bootsBefore - 1} можливих`);
ok(lastErr && lastErr.status === 409 && lastErr.data.error.code === 'unavailable', 'наступна спроба → 409 (немає в наявності)');
const units = new Set([...made.map((b) => b.items[0].unitCode), created.data.booking.items.find((i) => i.category === 'ski_boots').unitCode]);
ok(units.size === made.length + 1, 'усі одиниці різні (немає дублів)');
const nonOverlap = await j('/api/bookings', { method: 'POST', body: { customer, rental: { startDate: iso(9), days: 1, pickupTime: '10:00' }, itemIds: [one] } });
ok(nonOverlap.status === 201, 'на непересічні дати — доступно');

console.log('5. Адмін-захист');
const noAuth = await j('/api/admin/bookings/1', { method: 'PATCH', body: { status: 'confirmed' } });
ok(noAuth.status === 401, 'PATCH без входу → 401');
const wrong = await j('/api/admin/login', { method: 'POST', body: { email: 'admin@playrent.demo', password: 'wrong' } });
ok(wrong.status === 401, 'невірний пароль → 401');
const login = await j('/api/admin/login', { method: 'POST', body: { email: 'admin@playrent.demo', password: 'Admin-Play-2025' } });
ok(login.status === 200, 'вхід 200');
const cookie = login.headers.get('set-cookie').split(';')[0];
ok(/HttpOnly/i.test(login.headers.get('set-cookie')), 'cookie HttpOnly');
const A = { headers: { cookie } };

console.log('6. Скасування повертає залишок');
const toCancel = made[0];
const c1 = await j('/api/admin/bookings/' + toCancel.id, { method: 'PATCH', ...A, body: { status: 'cancelled' } });
ok(c1.status === 200 && c1.data.booking.status === 'cancelled', 'скасовано');
const again = await j('/api/bookings', { method: 'POST', body: { customer, rental: { startDate: start, days: 1, pickupTime: '13:30' }, itemIds: [one] } });
ok(again.status === 201, 'звільнена одиниця знову доступна');
const re = await j('/api/admin/bookings/' + toCancel.id, { method: 'PATCH', ...A, body: { status: 'confirmed' } });
ok(re.status === 409, 'відновлення скасованого, коли одиницю вже зайнято → 409');

console.log('7. Повернення');
const id1 = created.data.booking.id;
for (const st of ['confirmed', 'ready', 'issued', 'returned']) {
  const r = await j('/api/admin/bookings/' + id1, { method: 'PATCH', ...A, body: { status: st } });
  ok(r.status === 200 && r.data.booking.status === st, `статус → ${st}`);
}
const rec3 = await j('/api/recommend', { method: 'POST', body: { customer, categories: ['ski'], start, days: 2 } });
const skiFree = rec3.data.recommendations[0].candidates.find((c) => c.item.id === pick.ski.item.id).free;
ok(skiFree === pick.ski.free, `після повернення лижі знову ${skiFree} (було ${pick.ski.free})`);

console.log('8. Склад');
const mk = await j('/api/admin/inventory', { method: 'POST', ...A, body: { category: 'helmet', brand: 'Test', name: 'Тестовий шолом', sizeLabel: 'M', pricePerDay: 99, quantity: 3 } });
ok(mk.status === 201, 'додано позицію');
const iid = mk.data.item.id;
const up = await j('/api/admin/inventory/' + iid, { method: 'PUT', ...A, body: { category: 'helmet', brand: 'Test', name: 'Тестовий шолом', sizeLabel: 'M', pricePerDay: 99, quantity: 5 } });
ok(up.status === 200, 'кількість 3 → 5');
const del = await j('/api/admin/inventory/' + iid, { method: 'DELETE', ...A });
ok(del.status === 200, 'видалено');
const delHeld = await j('/api/admin/inventory/' + one, { method: 'DELETE', ...A });
ok(delHeld.status === 409, 'видалення позиції з активними бронюваннями заблоковано');

console.log(fail ? `\n✗ Помилок: ${fail}` : '\n✓ Усі перевірки пройдено');
process.exit(fail ? 1 : 0);
