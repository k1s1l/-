import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { deleteItem, updateItem } from '@/lib/inventory-admin';
import { requireAdmin, handleError } from '@/lib/session';
import { itemInputSchema, zodMessage } from '@/lib/validation';
import { AppError } from '@/lib/errors';

export const dynamic = 'force-dynamic';

export async function PUT(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    await requireAdmin(req);
    const parsed = itemInputSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      const m = zodMessage(parsed.error);
      throw new AppError(400, 'validation', m.message, m.fields);
    }
    return NextResponse.json({ item: updateItem(getDb(), Number((await ctx.params).id), parsed.data) });
  } catch (e) {
    return handleError(e);
  }
}

export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    await requireAdmin(req);
    deleteItem(getDb(), Number((await ctx.params).id));
    return NextResponse.json({ ok: true });
  } catch (e) {
    return handleError(e);
  }
}
