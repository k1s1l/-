// ДЕМОНСТРАЦІЙНІ дані. Це НЕ реальний склад і НЕ реальні ціни курорту «Плай».
// Бренди вигадані (названі за карпатськими вершинами), клієнти — вигадані, телефони — недіючі.

import type { DB } from './db.ts';
import { tx } from './db.ts';
import { hashPassword } from './auth.ts';
import { addUnits } from './inventory.ts';
import { createBooking, setStatus } from './bookings.ts';
import { addDays, todayISO } from './dates.ts';
import { fitItem } from './matching.ts';
import { getAvailability } from './availability.ts';
import { listItems } from './inventory.ts';
import type { Category, Level } from './types.ts';

interface Spec {
  category: Category;
  name: string;
  brand: string;
  description: string;
  levels: [Level, Level];
  price: number;
  flex?: number;
  /** [розмір (число), мін. вага, макс. вага, кількість] або [мітка, кількість] */
  sizes: Array<{ v?: number; label?: string; w?: [number, number]; qty: number }>;
}

const rng = (arr: number[]) => arr; // лише для читабельності

const SPECS: Spec[] = [
  // --- Лижі ---
  {
    category: 'ski', name: 'Easy Carve', brand: 'Karpat', levels: [1, 2], price: 420,
    description: 'М’які універсальні лижі для перших днів і впевненого катання по підготовлених трасах.',
    sizes: [
      { v: 110, w: [18, 32], qty: 2 }, { v: 120, w: [25, 40], qty: 3 }, { v: 130, w: [32, 50], qty: 3 },
      { v: 140, w: [40, 60], qty: 3 }, { v: 150, w: [48, 70], qty: 4 }, { v: 160, w: [55, 82], qty: 4 },
      { v: 170, w: [65, 95], qty: 3 }, { v: 178, w: [75, 110], qty: 2 },
    ],
  },
  {
    category: 'ski', name: 'All-Mountain 80', brand: 'Hoverla', levels: [2, 3], price: 560,
    description: 'Універсальні лижі середньої жорсткості: тримають дугу та комфортні на мішаному снігу.',
    sizes: [
      { v: 155, w: [52, 75], qty: 2 }, { v: 165, w: [60, 88], qty: 3 }, { v: 172, w: [70, 98], qty: 3 },
      { v: 180, w: [78, 115], qty: 2 },
    ],
  },
  {
    category: 'ski', name: 'Race Pro GS', brand: 'Svydovets', levels: [3, 3], price: 720,
    description: 'Спортивні карвінгові лижі для досвідчених: стабільні на швидкості, вимагають техніки.',
    sizes: [{ v: 165, w: [65, 90], qty: 1 }, { v: 175, w: [75, 105], qty: 2 }, { v: 183, w: [85, 125], qty: 1 }],
  },
  // --- Черевики лижні ---
  ...[
    { name: 'Comfort 70', brand: 'Karpat', levels: [1, 2] as [Level, Level], flex: 70, price: 220, desc: 'М’які, легко одягаються — для початківців.', sizes: [[30, 2], [32, 2], [34, 3], [36, 3], [37, 3], [38, 4], [39, 4], [40, 4], [41, 4], [42, 4], [43, 3], [44, 3], [45, 2], [46, 2]] },
    { name: 'Sport 100', brand: 'Hoverla', levels: [2, 3] as [Level, Level], flex: 100, price: 300, desc: 'Жорсткіші черевики для впевненого катання.', sizes: [[38, 1], [39, 2], [40, 2], [41, 2], [42, 2], [43, 2], [44, 2], [45, 1], [46, 1]] },
    { name: 'Pro 120', brand: 'Svydovets', levels: [3, 3] as [Level, Level], flex: 120, price: 380, desc: 'Спортивна жорсткість для агресивного катання.', sizes: [[41, 1], [42, 1], [43, 2], [44, 1], [45, 1]] },
  ].map(
    (m): Spec => ({
      category: 'ski_boots', name: m.name, brand: m.brand, description: m.desc, levels: m.levels, price: m.price, flex: m.flex,
      sizes: m.sizes.map(([v, qty]) => ({ v, qty })),
    }),
  ),
  // --- Палиці ---
  {
    category: 'poles', name: 'Basic Alu', brand: 'Karpat', levels: [1, 3], price: 90,
    description: 'Алюмінієві палиці з ергономічною ручкою.',
    sizes: rng([85, 90, 95, 100, 105, 110, 115, 120, 125, 130, 135]).map((v) => ({ v, qty: v >= 110 && v <= 125 ? 6 : 3 })),
  },
  // --- Сноуборди ---
  {
    category: 'snowboard', name: 'Rider Twin', brand: 'Pip Ivan', levels: [1, 2], price: 480,
    description: 'Twin-шейп з м’яким флексом — прощає помилки, легко керується.',
    sizes: [
      { v: 128, w: [28, 50], qty: 2 }, { v: 140, w: [38, 62], qty: 2 }, { v: 146, w: [45, 70], qty: 3 },
      { v: 152, w: [52, 78], qty: 3 }, { v: 157, w: [60, 88], qty: 3 }, { v: 162, w: [68, 98], qty: 2 },
    ],
  },
  {
    category: 'snowboard', name: 'Freestyle Park', brand: 'Pip Ivan', levels: [2, 3], price: 600,
    description: 'Середній флекс, підходить для парку та карвінгу.',
    sizes: [{ v: 148, w: [50, 75], qty: 1 }, { v: 154, w: [58, 85], qty: 2 }, { v: 159, w: [66, 95], qty: 2 }, { v: 164, w: [75, 108], qty: 1 }],
  },
  // --- Черевики борд ---
  ...[
    { name: 'Soft 3', brand: 'Hoverla', levels: [1, 2] as [Level, Level], flex: 3, price: 200, sizes: [[34, 2], [36, 2], [38, 3], [39, 3], [40, 3], [41, 3], [42, 4], [43, 3], [44, 3], [45, 2]] },
    { name: 'Medium 5', brand: 'Hoverla', levels: [2, 3] as [Level, Level], flex: 5, price: 260, sizes: [[39, 1], [40, 2], [41, 2], [42, 2], [43, 2], [44, 2], [45, 1]] },
    { name: 'Stiff 7', brand: 'Svydovets', levels: [3, 3] as [Level, Level], flex: 7, price: 320, sizes: [[42, 1], [43, 1], [44, 1], [45, 1]] },
  ].map(
    (m): Spec => ({
      category: 'snowboard_boots', name: m.name, brand: m.brand, description: 'Черевики для сноуборду з швидкою шнурівкою.', levels: m.levels,
      price: m.price, flex: m.flex, sizes: m.sizes.map(([v, qty]) => ({ v, qty })),
    }),
  ),
  // --- Шоломи ---
  {
    category: 'helmet', name: 'Shield', brand: 'Karpat', levels: [1, 3], price: 120,
    description: 'Сертифікований шолом із регульованою посадкою.',
    sizes: [{ label: 'XS', qty: 3 }, { label: 'S', qty: 6 }, { label: 'M', qty: 8 }, { label: 'L', qty: 7 }, { label: 'XL', qty: 3 }],
  },
  // --- Маски ---
  {
    category: 'goggles', name: 'Clear View Junior', brand: 'Hoverla', levels: [1, 3], price: 90,
    description: 'Дитяча/юніорська маска, антифог.', sizes: [{ label: 'Junior', qty: 6 }],
  },
  {
    category: 'goggles', name: 'Clear View Adult', brand: 'Hoverla', levels: [1, 3], price: 110,
    description: 'Доросла маска, подвійна лінза, антифог.', sizes: [{ label: 'Adult', qty: 14 }],
  },
  // --- Захист ---
  {
    category: 'protection', name: 'Захист спини', brand: 'Karpat', levels: [1, 3], price: 150,
    description: 'Жорсткий захист хребта, ремені регулюються.',
    sizes: [{ label: 'S', qty: 3 }, { label: 'M', qty: 4 }, { label: 'L', qty: 4 }, { label: 'XL', qty: 2 }],
  },
  {
    category: 'protection', name: 'Захист зап’ясть', brand: 'Pip Ivan', levels: [1, 2], price: 70,
    description: 'Захист зап’ясть для сноубордистів-початківців.',
    sizes: [{ label: 'S', qty: 4 }, { label: 'M', qty: 5 }, { label: 'L', qty: 4 }],
  },
  {
    category: 'protection', name: 'Захисні шорти', brand: 'Pip Ivan', levels: [1, 2], price: 110,
    description: 'Шорти з накладками на куприк і стегна.',
    sizes: [{ label: 'S', qty: 2 }, { label: 'M', qty: 3 }, { label: 'L', qty: 3 }],
  },
];

interface DemoClient {
  first: string; last: string; phone: string; h: number; w: number; foot: number; level: Level;
  kit: 'ski' | 'snowboard'; extra?: Category[]; day: number; days: number; time: string;
  status: 'pending' | 'confirmed' | 'ready' | 'issued' | 'returned' | 'cancelled';
  /** Додаткові учасники групи (родина, друзі). */
  with?: { first: string; last?: string; role: string; h: number; w: number; foot: number; level: Level; kit: 'ski' | 'snowboard' }[];
}

// Телефони у діапазоні +38 050 000 00xx — вигадані.
const CLIENTS: DemoClient[] = [
  { first: 'Олена', last: 'Коваленко', phone: '+380500000011', h: 168, w: 60, foot: 38, level: 1, kit: 'ski', extra: ['goggles'], day: 0, days: 1, time: '09:00', status: 'issued' },
  { first: 'Андрій', last: 'Шевчук', phone: '+380500000012', h: 182, w: 84, foot: 44, level: 3, kit: 'ski', day: 0, days: 2, time: '09:30', status: 'issued' },
  { first: 'Марія', last: 'Бойко', phone: '+380500000013', h: 160, w: 54, foot: 37, level: 2, kit: 'snowboard', extra: ['protection'], day: 0, days: 1, time: '10:00', status: 'ready' },
  { first: 'Тарас', last: 'Мельник', phone: '+380500000014', h: 176, w: 78, foot: 42, level: 2, kit: 'ski', extra: ['goggles'], day: 0, days: 1, time: '10:30', status: 'confirmed' },
  { first: 'Ірина', last: 'Ткаченко', phone: '+380500000015', h: 172, w: 66, foot: 40, level: 1, kit: 'ski', day: 0, days: 3, time: '11:00', status: 'pending' },
  { first: 'Богдан', last: 'Кравець', phone: '+380500000016', h: 188, w: 92, foot: 45, level: 3, kit: 'snowboard', day: 0, days: 1, time: '11:00', status: 'pending' },
  { first: 'Соломія', last: 'Гнатюк', phone: '+380500000017', h: 140, w: 36, foot: 34, level: 1, kit: 'ski', extra: ['goggles'], day: 1, days: 2, time: '09:00', status: 'confirmed' },
  { first: 'Максим', last: 'Остапенко', phone: '+380500000018', h: 178, w: 80, foot: 43, level: 2, kit: 'snowboard', extra: ['goggles', 'protection'], day: 1, days: 1, time: '10:00', status: 'pending' },
  { first: 'Дарина', last: 'Лисенко', phone: '+380500000019', h: 165, w: 58, foot: 39, level: 2, kit: 'ski', day: 2, days: 3, time: '12:00', status: 'pending' },
  { first: 'Юрій', last: 'Романюк', phone: '+380500000020', h: 174, w: 74, foot: 42, level: 2, kit: 'ski', day: -1, days: 1, time: '09:30', status: 'returned' },
  { first: 'Наталія', last: 'Савчук', phone: '+380500000021', h: 163, w: 57, foot: 38, level: 1, kit: 'snowboard', day: -1, days: 1, time: '10:30', status: 'returned' },
  { first: 'Василь', last: 'Гаврилюк', phone: '+380500000023', h: 182, w: 86, foot: 44, level: 2, kit: 'ski', day: 1, days: 2, time: '10:30', status: 'confirmed',
    with: [
      { first: 'Оксана', role: 'Мама', h: 168, w: 62, foot: 39, level: 1, kit: 'ski' },
      { first: 'Назар', role: 'Син', h: 150, w: 42, foot: 36, level: 1, kit: 'ski' },
      { first: 'Соня', role: 'Донька', h: 134, w: 31, foot: 33, level: 1, kit: 'ski' },
    ] },
  { first: 'Роман', last: 'Піскун', phone: '+380500000024', h: 180, w: 78, foot: 43, level: 2, kit: 'snowboard', day: 0, days: 1, time: '12:00', status: 'pending',
    with: [
      { first: 'Влад', last: 'Ярема', role: 'Друг', h: 176, w: 72, foot: 42, level: 2, kit: 'snowboard' },
      { first: 'Катерина', last: 'Мороз', role: 'Подруга', h: 165, w: 55, foot: 38, level: 1, kit: 'snowboard' },
      { first: 'Денис', last: 'Лужецький', role: 'Друг', h: 185, w: 88, foot: 45, level: 3, kit: 'snowboard' },
      { first: 'Марта', last: 'Вовк', role: 'Подруга', h: 170, w: 60, foot: 40, level: 2, kit: 'snowboard' },
    ] },
  { first: 'Олег', last: 'Данилюк', phone: '+380500000022', h: 180, w: 88, foot: 44, level: 2, kit: 'ski', day: 1, days: 1, time: '13:00', status: 'cancelled' },
];

const KIT: Record<'ski' | 'snowboard', Category[]> = {
  ski: ['ski', 'ski_boots', 'poles', 'helmet'],
  snowboard: ['snowboard', 'snowboard_boots', 'helmet'],
};

export function seedDemo(db: DB) {
  tx(db, () => {
    const ins = db.prepare(
      `INSERT INTO items (category,name,brand,description,level_min,level_max,size_value,size_label,weight_min,weight_max,flex,price_per_day,is_demo)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,1)`,
    );
    for (const s of SPECS) {
      for (const z of s.sizes) {
        const r = ins.run(
          s.category, s.name, s.brand, s.description, s.levels[0], s.levels[1], z.v ?? null, z.label ?? null,
          z.w?.[0] ?? null, z.w?.[1] ?? null, s.flex ?? null, s.price,
        );
        addUnits(db, Number(r.lastInsertRowid), s.category, z.qty);
      }
    }

    // Демо-адміністратор
    const email = (process.env.ADMIN_EMAIL || 'admin@playrent.demo').toLowerCase();
    const pass = process.env.ADMIN_PASSWORD || 'Admin-Play-2025';
    const { hash, salt } = hashPassword(pass);
    db.prepare('INSERT INTO admin_users (email,password_hash,salt,name) VALUES (?,?,?,?)').run(email, hash, salt, 'Демо-адміністратор');
  });

  // Демо-бронювання: для кожного клієнта обираємо найкращу вільну позицію алгоритмом підбору.
  const today = todayISO();
  const all = listItems(db);
  for (const c of CLIENTS) {
    const start = addDays(today, c.day);
    const end = addDays(start, c.days - 1);
    const avail = getAvailability(db, start, end);
    const members = [
      { first: c.first, last: c.last, role: c.with ? 'Я' : '', h: c.h, w: c.w, foot: c.foot, level: c.level, kit: c.kit, extra: c.extra },
      ...(c.with ?? []).map((m) => ({ ...m, last: m.last ?? c.last, extra: undefined as Category[] | undefined })),
    ];
    const used = new Map<number, number>();
    const people = members.map((m) => {
      const user = { heightCm: m.h, weightKg: m.w, footEu: m.foot, level: m.level };
      const itemIds: number[] = [];
      for (const cat of [...KIT[m.kit], ...(m.extra ?? [])]) {
        const best = all
          .filter((i) => i.category === cat && (avail.get(i.id)?.free ?? 0) - (used.get(i.id) ?? 0) > 0)
          .map((i) => ({ i, f: fitItem(user, i) }))
          .sort((a, b) => b.f.score - a.f.score)[0];
        if (best) { itemIds.push(best.i.id); used.set(best.i.id, (used.get(best.i.id) ?? 0) + 1); }
      }
      return { firstName: m.first, lastName: m.last, role: m.role, heightCm: m.h, weightKg: m.w, footEu: m.foot, level: m.level, itemIds };
    });
    createBooking(
      db,
      { phone: c.phone, people, rental: { startDate: start, days: c.days, pickupTime: c.time } },
      { seed: { status: c.status, demo: true } },
    );
  }
  void setStatus;
}
