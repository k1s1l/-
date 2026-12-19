// Серверні хелпери сесії (потребують next/headers).
import { cookies, headers } from 'next/headers';
import { NextResponse } from 'next/server';
import { getDb } from './db.ts';
import { COOKIE_NAME, verifyToken } from './auth.ts';
import { AppError } from './errors.ts';

export interface Admin {
  id: number;
  email: string;
  name: string;
}

export async function getAdmin(): Promise<Admin | null> {
  const jar = await cookies();
  const t = verifyToken(jar.get(COOKIE_NAME)?.value);
  if (!t) return null;
  const row = getDb().prepare('SELECT id, email, name FROM admin_users WHERE id = ?').get(t.sub) as unknown as Admin | undefined;
  return row ?? null;
}

/** Гард для API-маршрутів адмін-панелі: сесія + перевірка Origin для змінюючих запитів (CSRF). */
export async function requireAdmin(req: Request): Promise<Admin> {
  const admin = await getAdmin();
  if (!admin) throw new AppError(401, 'unauthorized', 'Потрібен вхід адміністратора');
  if (!['GET', 'HEAD'].includes(req.method)) {
    const origin = req.headers.get('origin');
    const host = (await headers()).get('host');
    if (origin && host && new URL(origin).host !== host) throw new AppError(403, 'bad_origin', 'Недопустимий origin запиту');
  }
  return admin;
}

export function handleError(e: unknown) {
  if (e instanceof AppError)
    return NextResponse.json({ error: { code: e.code, message: e.message, details: e.details } }, { status: e.status });
  console.error(e);
  return NextResponse.json({ error: { code: 'internal', message: 'Внутрішня помилка сервера. Спробуйте ще раз' } }, { status: 500 });
}
