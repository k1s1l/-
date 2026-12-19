import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getBookingByCode } from '@/lib/bookings';
import { handleError } from '@/lib/session';
import { AppError } from '@/lib/errors';
import { publicBooking } from '@/lib/public';

export const dynamic = 'force-dynamic';

export async function GET(_req: Request, ctx: { params: Promise<{ code: string }> }) {
  try {
    const { code } = await ctx.params;
    const b = getBookingByCode(getDb(), code);
    if (!b) throw new AppError(404, 'not_found', 'Бронювання з таким номером не знайдено');
    return NextResponse.json({ booking: publicBooking(b) });
  } catch (e) {
    return handleError(e);
  }
}
