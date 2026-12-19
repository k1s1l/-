import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { recommend } from '@/lib/recommend';
import { recommendSchema, zodMessage } from '@/lib/validation';
import { addDays } from '@/lib/dates';
import { handleError } from '@/lib/session';
import { AppError } from '@/lib/errors';
import { FIT_DISCLAIMER } from '@/lib/matching';
import type { Category } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const parsed = recommendSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      const m = zodMessage(parsed.error);
      throw new AppError(400, 'validation', m.message, m.fields);
    }
    const { people, start, days } = parsed.data;
    const end = addDays(start, days - 1);
    const db = getDb();
    const results = people.map(({ customer, categories }) =>
      recommend(
        db,
        { heightCm: customer.heightCm, weightKg: customer.weightKg, footEu: customer.footEu, level: customer.level as 1 | 2 | 3 },
        categories as Category[],
        start,
        end,
      ),
    );
    return NextResponse.json({ results, disclaimer: FIT_DISCLAIMER });
  } catch (e) {
    return handleError(e);
  }
}
