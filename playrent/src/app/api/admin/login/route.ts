import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { COOKIE_NAME, SESSION_TTL_SEC, clearLoginFailures, createToken, loginRateLimited, registerFailedLogin, verifyPassword } from '@/lib/auth';
import { loginSchema, zodMessage } from '@/lib/validation';
import { handleError } from '@/lib/session';
import { AppError } from '@/lib/errors';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const parsed = loginSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) throw new AppError(400, 'validation', zodMessage(parsed.error).message);
    const { email, password } = parsed.data;
    const key = `${req.headers.get('x-forwarded-for') ?? 'local'}|${email}`;
    if (loginRateLimited(key)) throw new AppError(429, 'rate_limited', 'Забагато спроб. Спробуйте за 15 хвилин');
    const row = getDb().prepare('SELECT * FROM admin_users WHERE email = ?').get(email) as unknown as
      | { id: number; password_hash: string; salt: string }
      | undefined;
    // Перевірку пароля робимо завжди, щоб не розкривати існування email за часом відповіді.
    const ok = row ? verifyPassword(password, row.password_hash, row.salt) : (verifyPassword(password, 'x'.repeat(128), 'salt'), false);
    if (!row || !ok) {
      registerFailedLogin(key);
      throw new AppError(401, 'bad_credentials', 'Невірний email або пароль');
    }
    clearLoginFailures(key);
    const res = NextResponse.json({ ok: true });
    res.cookies.set(COOKIE_NAME, createToken(row.id), {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: SESSION_TTL_SEC,
    });
    return res;
  } catch (e) {
    return handleError(e);
  }
}
