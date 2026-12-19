import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/lib/db';
import { setUnitStatus } from '@/lib/inventory-admin';
import { requireAdmin, handleError } from '@/lib/session';
import { AppError } from '@/lib/errors';

export const dynamic = 'force-dynamic';

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    await requireAdmin(req);
    const p = z.object({ status: z.enum(['active', 'maintenance']) }).safeParse(await req.json().catch(() => null));
    if (!p.success) throw new AppError(400, 'validation', 'Невірний статус одиниці');
    setUnitStatus(getDb(), Number((await ctx.params).id), p.data.status);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return handleError(e);
  }
}
