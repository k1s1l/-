import Link from 'next/link';
import { Wordmark } from './art/Logo';

export function DemoStrip() {
  return (
    <div className="bg-ink px-4 py-1.5 text-center text-[11.5px] font-medium tracking-wide text-frost-200">
      <span className="mr-1.5 rounded bg-signal px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">Демо</span>
      Демонстраційна версія: склад, ціни та бронювання — умовні й не належать курорту «Плай»
    </div>
  );
}

export function SiteHeader({ overlay = false }: { overlay?: boolean }) {
  return (
    <header className={overlay ? 'absolute inset-x-0 top-0 z-30' : 'sticky top-0 z-30 border-b border-ink/[.06] bg-snow/85 backdrop-blur-xl'}>
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
        <Link href="/" aria-label="PLAY RENT — на головну">
          <Wordmark light={overlay} />
        </Link>
        <nav className="flex items-center gap-1.5 text-sm font-semibold">
          <Link href="/admin" className={`hidden rounded-xl px-3 py-2 sm:block ${overlay ? 'text-white/80 hover:text-white' : 'text-ink-500 hover:text-ink'}`}>
            Для персоналу
          </Link>
          <Link href="/book" className={`rounded-xl px-4 py-2.5 ${overlay ? 'bg-white text-ink hover:bg-frost-100' : 'bg-ink text-white hover:bg-ink-800'}`}>
            Забронювати
          </Link>
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-ink/[.07] bg-white">
      <div className="mx-auto grid max-w-6xl gap-6 px-5 py-10 text-sm text-ink-500 md:grid-cols-[1.2fr_1fr]">
        <div>
          <Wordmark />
          <p className="mt-3 max-w-md leading-relaxed">
            Сервіс попереднього бронювання прокату спорядження. Це демонстраційний MVP: усі дані про склад, ціни та
            бронювання — вигадані й не відображають реальний прокат курорту «Плай».
          </p>
        </div>
        <div className="space-y-1.5 md:text-right">
          <p>Плай, Львівська область, Україна</p>
          <p>
            <Link href="/admin" className="font-semibold text-ink hover:underline">
              Вхід для персоналу
            </Link>
          </p>
          <p className="text-xs text-ink-400">Фото: Unsplash (ліцензія Unsplash)</p>
        </div>
      </div>
    </footer>
  );
}
