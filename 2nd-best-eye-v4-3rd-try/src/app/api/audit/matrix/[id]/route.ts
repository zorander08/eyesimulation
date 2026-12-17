import { eq } from 'drizzle-orm';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/db';
import { componentMatrix } from '@/db/schema';
import { ensureSeeded } from '@/db/seed';

export const dynamic = 'force-dynamic';

const PatchSchema = z.object({
  bestSource: z.string().min(1).max(160).optional(),
  status: z.enum(['proposed', 'approved', 'needs_review']).optional(),
  userNote: z.string().max(1000).optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    await ensureSeeded();
    const { id } = await context.params;
    const body = await req.json();
    const parsed = PatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid input', details: parsed.error.flatten() }, { status: 400 });
    }
    const updates: Partial<typeof componentMatrix.$inferInsert> = {
      updatedAt: new Date(),
    };
    if (parsed.data.bestSource !== undefined) updates.bestSource = parsed.data.bestSource;
    if (parsed.data.status !== undefined) updates.status = parsed.data.status;
    if (parsed.data.userNote !== undefined) updates.userNote = parsed.data.userNote;

    const updated = await db
      .update(componentMatrix)
      .set(updates)
      .where(eq(componentMatrix.id, id))
      .returning();

    if (updated.length === 0) {
      return NextResponse.json({ error: 'Component not found' }, { status: 404 });
    }
    return NextResponse.json({ row: updated[0] });
  } catch (err) {
    console.error('PATCH /api/audit/matrix/[id] error:', err);
    return NextResponse.json({ error: 'Failed to update matrix row' }, { status: 500 });
  }
}
