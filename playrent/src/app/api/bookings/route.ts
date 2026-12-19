import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { createBooking } from '@/lib/bookings';
import { bookingInputSchema, zodMessage } from '@/lib/validation';
import { appOrigin, bookingQr } from '@/lib/qr';
import { handleError } from '@/lib/session';
import { AppError } from '@/lib/errors';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const parsed = bookingInputSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      const m = zodMessage(parsed.error);
      throw new AppError(400, 'validation', m.message, m.fields);
    }
    const booking = createBooking(getDb(), parsed.data);
    const qr = await bookingQr(booking.code, appOrigin(req.url));
    return NextResponse.json({ booking, qr }, { status: 201 });
  } catch (e) {
    return handleError(e);
  }
}
