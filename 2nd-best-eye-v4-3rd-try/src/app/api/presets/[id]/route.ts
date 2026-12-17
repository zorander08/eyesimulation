import { eq } from 'drizzle-orm';
import { NextResponse } from 'next/server';
import { db } from '@/db';
import { eyePresets } from '@/db/schema';
import { ensureSeeded } from '@/db/seed';

export const dynamic = 'force-dynamic';

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    await ensureSeeded();
    const { id } = await context.params;
    const deleted = await db.delete(eyePresets).where(eq(eyePresets.id, id)).returning();
    if (deleted.length === 0) {
      return NextResponse.json({ error: 'Preset not found' }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/presets/[id] error:', err);
    return NextResponse.json({ error: 'Failed to delete preset' }, { status: 500 });
  }
}
