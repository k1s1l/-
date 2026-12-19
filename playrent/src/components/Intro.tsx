'use client';
import { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Wordmark } from './art/Logo';

/**
 * Заставка при запуску: відео курорту (матеріали з play-karpaty.com — лижники, схили, підйомники).
 * Показується один раз за сесію на публічних сторінках; можна пропустити.
 */
export function Intro() {
  const path = usePathname();
  const router = useRouter();
  const [show, setShow] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (path.startsWith('/admin')) return;
    if (sessionStorage.getItem('plai-intro') === '1') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    sessionStorage.setItem('plai-intro', '1');
    setShow(true);
  }, [path]);

  useEffect(() => {
    if (!show) return;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; };
  }, [show]);

  const close = () => {
    setLeaving(true);
    setTimeout(() => setShow(false), 700);
  };

  if (!show) return null;
  return (
    <div
      role="dialog"
      aria-label="Вступна заставка"
      className={`fixed inset-0 z-[100] bg-ink transition-opacity duration-700 ${leaving ? 'opacity-0' : 'opacity-100'}`}
    >
      <video
        ref={ref}
        src="/intro/plai-intro.mp4"
        poster="/intro/plai-intro-poster.jpg"
        autoPlay muted playsInline preload="auto"
        onEnded={close}
        onError={close}
        className="absolute inset-0 h-full w-full object-cover"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-ink/85 via-ink/10 to-ink/40" />
      <div className="absolute inset-x-0 top-0 flex items-center justify-between px-5 pt-[max(1.25rem,env(safe-area-inset-top))]">
        <Wordmark light />
        <button onClick={close} className="rounded-full border border-white/30 bg-white/10 px-4 py-2 text-sm font-semibold text-white backdrop-blur hover:bg-white/20">
          Пропустити
        </button>
      </div>
      <div className="absolute inset-x-0 bottom-0 px-6 pb-[max(2.5rem,env(safe-area-inset-bottom))] text-white">
        <p className="h-display animate-rise text-4xl leading-tight sm:text-6xl">Плай</p>
        <p className="mt-2 max-w-md animate-rise text-white/80" style={{ animationDelay: '.15s' }}>Гірськолижний курорт · Карпати</p>
        <button onClick={() => { close(); router.push('/book'); }} className="btn mt-6 bg-white text-ink hover:bg-frost-100">Забронювати спорядження →</button>
      </div>
    </div>
  );
}
