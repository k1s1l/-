import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { createItem } from '@/lib/inventory-admin';
import { requireAdmin, handleError } from '@/lib/session';
import { itemInputSchema, zodMessage } from '@/lib/validation';
import { AppError } from '@/lib/errors';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    await requireAdmin(req);
    const parsed = itemInputSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      const m = zodMessage(parsed.error);
      throw new AppError(400, 'validation', m.message, m.fields);
    }
    return NextResponse.json({ item: createItem(getDb(), parsed.data) }, { status: 201 });
  } catch (e) {
    return handleError(e);
  }
}
