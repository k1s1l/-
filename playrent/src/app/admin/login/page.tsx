import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import { getAdmin } from '@/lib/session';
import { LoginForm } from '@/components/admin/LoginForm';
import { Wordmark } from '@/components/art/Logo';

export const metadata: Metadata = { title: 'Вхід для персоналу' };
export const dynamic = 'force-dynamic';

export default async function LoginPage() {
  if (await getAdmin()) redirect('/admin');
  return (
    <main className="grid min-h-dvh md:grid-cols-[1fr_1.1fr]">
      <div className="relative hidden md:block">
        <Image src="/images/blue-sky.jpg" alt="" fill priority sizes="50vw" className="object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-ink/80 to-ink/10" />
        <p className="absolute bottom-10 left-10 max-w-xs font-display text-2xl leading-snug text-white">Прокат без черг починається з порядку на складі.</p>
      </div>
      <div className="contours flex items-center justify-center px-5 py-10">
        <div className="w-full max-w-sm">
          <Link href="/"><Wordmark /></Link>
          <h1 className="h-display mt-10 text-2xl">Вхід для персоналу</h1>
          <p className="mt-2 text-sm text-ink-500">Панель керування бронюваннями та складом.</p>
          <LoginForm />
          <div className="mt-6 rounded-2xl bg-frost-100 p-4 text-[13px] leading-relaxed text-ink-700">
            <strong className="text-ink">Демо-доступ:</strong><br />
            email: <code className="font-semibold">admin@playrent.demo</code><br />
            пароль: <code className="font-semibold">Admin-Play-2025</code>
          </div>
        </div>
      </div>
    </main>
  );
}
