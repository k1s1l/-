'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Wordmark } from '@/components/art/Logo';
import { api } from '@/lib/api-client';

const LINKS = [
  { href: '/admin', label: 'Огляд', exact: true },
  { href: '/admin/bookings', label: 'Бронювання' },
  { href: '/admin/inventory', label: 'Склад' },
];

export function AdminNav({ email }: { email: string }) {
  const path = usePathname();
  const router = useRouter();
  return (
    <header className="sticky top-0 z-30 border-b border-ink/[.07] bg-white/90 backdrop-blur-xl">
      <div className="bg-signal/90 px-4 py-1 text-center text-[11px] font-semibold text-white">ДЕМО · тестові дані, не реальний склад курорту «Плай»</div>
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 md:px-6">
        <Link href="/admin" className="flex items-center gap-2"><Wordmark /><span className="hidden rounded-md bg-frost-100 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-ink-600 sm:inline">staff</span></Link>
        <nav className="flex items-center gap-1 text-sm font-semibold">
          {LINKS.map((l) => {
            const on = l.exact ? path === l.href : path.startsWith(l.href);
            return <Link key={l.href} href={l.href} className={`rounded-xl px-3 py-2 transition ${on ? 'bg-ink text-white' : 'text-ink-500 hover:bg-frost-100 hover:text-ink'}`}>{l.label}</Link>;
          })}
        </nav>
        <div className="flex items-center gap-2">
          <span className="hidden text-[12px] text-ink-400 lg:block">{email}</span>
          <button className="btn btn-ghost btn-sm" onClick={async () => { await api('/api/admin/logout', { method: 'POST', body: {} }); router.replace('/admin/login'); router.refresh(); }}>Вийти</button>
        </div>
      </div>
    </header>
  );
}
