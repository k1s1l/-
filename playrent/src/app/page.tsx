import Image from 'next/image';
import Link from 'next/link';
import { DemoStrip, SiteFooter, SiteHeader } from '@/components/SiteShell';
import { Snow } from '@/components/art/Snow';
import { EquipIcon } from '@/components/art/EquipIcon';
import { LevelMark } from '@/components/art/Level';
import { LookupForm } from '@/components/LookupForm';
import { CATEGORIES, CATEGORY_LABEL } from '@/lib/types';

const ADVANTAGES = [
  { n: '01', t: 'Без черги на видачі', d: 'Ви вказуєте параметри вдома — на курорті лише забираєте готовий комплект у призначений слот.' },
  { n: '02', t: 'Підбір за вашими даними', d: 'Враховуємо зріст, вагу, розмір ноги та рівень катання — не лише «на око».' },
  { n: '03', t: 'Гарантована наявність', d: 'Ваш комплект закріплюється за вами на обрані дати — ніхто інший його не забере.' },
  { n: '04', t: 'Зрозуміла вартість', d: 'Повна ціна видна до підтвердження. Від 3 днів оренди — знижка.' },
];

const STEPS = ['Дані', 'Спорядження', 'Підбір', 'Наявність', 'Бронь'];

export default function Home() {
  return (
    <>
      <DemoStrip />
      <main>
        {/* HERO */}
        <section className="relative isolate overflow-hidden bg-ink text-white">
          <SiteHeader overlay />
          <Image src="/images/hero-alps.jpg" alt="" fill priority sizes="100vw" className="-z-20 object-cover object-[60%_40%]" />
          <div className="absolute inset-0 -z-10 bg-gradient-to-t from-ink via-ink/55 to-ink/10" />
          <div className="absolute inset-0 -z-10 bg-gradient-to-r from-ink/70 via-transparent to-transparent" />
          <Snow />
          <div className="relative mx-auto flex min-h-[640px] max-w-6xl flex-col justify-end px-5 pb-14 pt-32 md:min-h-[720px] md:pb-20">
            <p className="reveal mb-4 inline-flex w-fit items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3.5 py-1.5 text-[12px] font-semibold tracking-wide backdrop-blur">
              <span className="h-1.5 w-1.5 rounded-full bg-signal" /> Плай · Львівська область
            </p>
            <h1 className="reveal h-display text-[44px] leading-[1.02] sm:text-6xl md:text-7xl" style={{ animationDelay: '.08s' }}>
              PLAY RENT
            </h1>
            <p className="reveal mt-5 max-w-xl text-[17px] leading-relaxed text-white/85 md:text-lg" style={{ animationDelay: '.16s' }}>
              Забронюйте лижі, сноуборд та екіпірування до приїзду на курорт. Вкажіть параметри, отримайте
              підібраний комплект і QR-код — на видачі просто покажіть його співробітнику.
            </p>
            <div className="reveal mt-8 flex flex-col gap-3 sm:flex-row sm:items-center" style={{ animationDelay: '.24s' }}>
              <Link href="/book" className="btn bg-white !px-7 !py-4 text-[16px] text-ink shadow-lift hover:bg-frost-100">
                Забронювати спорядження
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12h14M13 6l6 6-6 6" /></svg>
              </Link>
              <div className="text-sm text-white/70">Займає близько 2 хвилин</div>
            </div>
            <div className="reveal mt-10 border-t border-white/15 pt-6" style={{ animationDelay: '.32s' }}>
              <p className="mb-2 text-[12px] font-semibold uppercase tracking-[.16em] text-white/60">Вже бронювали?</p>
              <LookupForm dark />
            </div>
          </div>
        </section>

        {/* ПЕРЕВАГИ */}
        <section className="contours">
          <div className="mx-auto max-w-6xl px-5 py-20 md:py-28">
            <div className="grid gap-12 md:grid-cols-[5fr_7fr] md:gap-16">
              <div>
                <p className="eyebrow">Чому заздалегідь</p>
                <h2 className="h-display mt-3 text-3xl leading-tight md:text-4xl">Менше часу в прокаті — більше на трасі</h2>
                <p className="mt-5 leading-relaxed text-ink-500">
                  Прокат — найзавантаженіше місце вранці. Попереднє бронювання розподіляє відвідувачів по слотах видачі й
                  допомагає персоналу підготувати комплекти завчасно.
                </p>
                <div className="relative mt-8 hidden aspect-[4/3] overflow-hidden rounded-[28px] shadow-lift md:block">
                  <Image src="/images/skier.jpg" alt="Лижник на підготовленій трасі" fill sizes="(min-width:768px) 40vw, 100vw" className="object-cover" />
                </div>
              </div>
              <ol className="divide-y divide-ink/10 border-y border-ink/10">
                {ADVANTAGES.map((a) => (
                  <li key={a.n} className="grid grid-cols-[56px_1fr] gap-4 py-6 md:grid-cols-[72px_1fr] md:py-7">
                    <span className="h-display text-3xl text-frost-400 md:text-4xl">{a.n}</span>
                    <div>
                      <h3 className="text-lg font-bold">{a.t}</h3>
                      <p className="mt-1.5 leading-relaxed text-ink-500">{a.d}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>

        {/* ЯК ЦЕ ПРАЦЮЄ */}
        <section className="bg-ink text-white">
          <div className="mx-auto max-w-6xl px-5 py-16 md:py-24">
            <p className="eyebrow !text-frost-300">Маршрут бронювання</p>
            <h2 className="h-display mt-3 max-w-2xl text-3xl leading-tight md:text-4xl">П’ять кроків від дивана до підйомника</h2>
            <div className="relative mt-12">
              <div className="absolute left-[18px] top-2 h-[calc(100%-1rem)] w-px bg-gradient-to-b from-frost-300/60 to-transparent md:left-0 md:right-0 md:top-[18px] md:h-px md:w-auto md:bg-gradient-to-r" />
              <ol className="grid gap-8 md:grid-cols-5 md:gap-6">
                {STEPS.map((s, i) => (
                  <li key={s} className="relative flex gap-5 md:block">
                    <span className="relative z-10 grid h-9 w-9 shrink-0 place-items-center rounded-full bg-frost-100 text-sm font-bold text-ink ring-4 ring-ink">{i + 1}</span>
                    <div className="md:mt-5">
                      <h3 className="font-bold">{s}</h3>
                      <p className="mt-1 text-sm leading-relaxed text-frost-200/80">
                        {['Імʼя, зріст, вага, розмір ноги, рівень', 'Повний комплект або окремі елементи', 'Рекомендації за вашими параметрами', 'Перевірка залишків на ваші дати', 'Дата, час, QR-код для видачі'][i]}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
            <div className="mt-14 flex flex-wrap items-center gap-x-8 gap-y-3 text-sm text-frost-200">
              <span className="flex items-center gap-2"><LevelMark level={1} /> Початківець</span>
              <span className="flex items-center gap-2"><svg viewBox="0 0 16 16" className="h-4 w-4"><rect x="1.5" y="1.5" width="13" height="13" rx="2" fill="#93C5E6" /></svg> Середній</span>
              <span className="flex items-center gap-2"><svg viewBox="0 0 16 16" className="h-4 w-4"><path d="M8 .8 15.2 8 8 15.2.8 8z" fill="#fff" /></svg> Досвідчений</span>
              <span className="text-frost-300/70">— підбір враховує ваш рівень, як маркування трас</span>
            </div>
          </div>
        </section>

        {/* ПРОКАТ */}
        <section id="rental" className="mx-auto max-w-6xl px-5 py-20 md:py-28">
          <div className="grid gap-12 md:grid-cols-2 md:gap-16">
            <div>
              <p className="eyebrow">Про прокат</p>
              <h2 className="h-display mt-3 text-3xl leading-tight md:text-4xl">Що можна взяти напрокат</h2>
              <div className="mt-8 grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-4 md:grid-cols-2">
                {CATEGORIES.map((c) => (
                  <div key={c} className="flex items-center gap-3">
                    <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-frost-100 text-ink-700"><EquipIcon category={c} className="h-7 w-7" /></span>
                    <span className="text-sm font-semibold leading-tight">{CATEGORY_LABEL[c]}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="space-y-4">
              <div className="card p-6 md:p-8">
                <h3 className="font-bold">Як це працює на місці</h3>
                <dl className="mt-4 space-y-3.5 text-[15px]">
                  {[
                    ['Видача', 'у вибраний слот, 08:00–16:00 (демо-графік)'],
                    ['Повернення', 'до закриття прокату в останній день оренди'],
                    ['Підбір', 'співробітник перевіряє комплект, налаштовує кріплення та підтверджує розмір'],
                    ['Оплата', 'у прокаті під час видачі (у цій демо-версії оплата не підключена)'],
                  ].map(([k, v]) => (
                    <div key={k} className="grid grid-cols-[110px_1fr] gap-3 border-b border-ink/[.06] pb-3.5 last:border-0 last:pb-0">
                      <dt className="font-semibold text-ink-500">{k}</dt>
                      <dd>{v}</dd>
                    </div>
                  ))}
                </dl>
              </div>
              <div className="rounded-3xl bg-frost-100 p-6 text-sm leading-relaxed text-ink-700">
                <strong className="text-ink">Безпека — понад усе.</strong> Рекомендації сервісу попередні й не є гарантією
                безпеки. Остаточний підбір та налаштування кріплень завжди виконує співробітник прокату.
              </div>
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="relative isolate overflow-hidden">
          <Image src="/images/summit.jpg" alt="" fill sizes="100vw" className="-z-20 object-cover" />
          <div className="absolute inset-0 -z-10 bg-ink/70" />
          <div className="mx-auto max-w-6xl px-5 py-20 text-center text-white md:py-28">
            <h2 className="h-display mx-auto max-w-2xl text-3xl leading-tight md:text-5xl">Готові до сезону?</h2>
            <p className="mx-auto mt-4 max-w-lg text-white/80">Оберіть дату — а ми підготуємо спорядження.</p>
            <Link href="/book" className="btn mt-8 bg-white !px-8 !py-4 text-ink hover:bg-frost-100">Забронювати спорядження</Link>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
