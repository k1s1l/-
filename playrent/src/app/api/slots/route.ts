import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { slotLoad } from '@/lib/availability';
import { PICKUP_SLOTS, SLOT_CAPACITY, isISODate } from '@/lib/dates';
import { handleError } from '@/lib/session';
import { AppError } from '@/lib/errors';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const date = new URL(req.url).searchParams.get('date') ?? '';
    if (!isISODate(date)) throw new AppError(400, 'bad_date', 'Невірна дата');
    const load = slotLoad(getDb(), date);
    return NextResponse.json({
      capacity: SLOT_CAPACITY,
      slots: PICKUP_SLOTS.map((time) => ({ time, taken: load[time] ?? 0, full: (load[time] ?? 0) >= SLOT_CAPACITY })),
    });
  } catch (e) {
    return handleError(e);
  }
}
