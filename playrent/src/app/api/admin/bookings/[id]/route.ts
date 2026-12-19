import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getBookingById, setStatus } from '@/lib/bookings';
import { requireAdmin, handleError } from '@/lib/session';
import { statusSchema, zodMessage } from '@/lib/validation';
import { AppError } from '@/lib/errors';

export const dynamic = 'force-dynamic';

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    await requireAdmin(req);
    const b = getBookingById(getDb(), Number((await ctx.params).id));
    if (!b) throw new AppError(404, 'not_found', 'Бронювання не знайдено');
    return NextResponse.json({ booking: b });
  } catch (e) {
    return handleError(e);
  }
}

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    await requireAdmin(req);
    const parsed = statusSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) throw new AppError(400, 'validation', zodMessage(parsed.error).message);
    const b = setStatus(getDb(), Number((await ctx.params).id), parsed.data.status, parsed.data.staffNote);
    return NextResponse.json({ booking: b });
  } catch (e) {
    return handleError(e);
  }
}
