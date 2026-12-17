import { eq } from 'drizzle-orm';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/db';
import { auditWeights } from '@/db/schema';
import { ensureSeeded } from '@/db/seed';

export const dynamic = 'force-dynamic';

const WeightsSchema = z.object({
  visual: z.number().int().min(0).max(100),
  performance: z.number().int().min(0).max(100),
  anatomy: z.number().int().min(0).max(100),
  animation: z.number().int().min(0).max(100),
  features: z.number().int().min(0).max(100),
  ux: z.number().int().min(0).max(100),
  architecture: z.number().int().min(0).max(100),
  blueprintNote: z.string().max(2000).optional(),
});

export async function PUT(req: Request) {
  try {
    await ensureSeeded();
    const body = await req.json();
    const parsed = WeightsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid weights' }, { status: 400 });
    }
    const total =
      parsed.data.visual +
      parsed.data.performance +
      parsed.data.anatomy +
      parsed.data.animation +
      parsed.data.features +
      parsed.data.ux +
      parsed.data.architecture;
    if (total <= 0) {
      return NextResponse.json({ error: 'At least one weight must be > 0' }, { status: 400 });
    }
    const updated = await db
      .update(auditWeights)
      .set({
        visual: parsed.data.visual,
        performance: parsed.data.performance,
        anatomy: parsed.data.anatomy,
        animation: parsed.data.animation,
        features: parsed.data.features,
        ux: parsed.data.ux,
        architecture: parsed.data.architecture,
        ...(parsed.data.blueprintNote !== undefined
          ? { blueprintNote: parsed.data.blueprintNote }
          : {}),
        updatedAt: new Date(),
      })
      .where(eq(auditWeights.id, 1))
      .returning();

    return NextResponse.json({ weights: updated[0] });
  } catch (err) {
    console.error('PUT /api/audit/weights error:', err);
    return NextResponse.json({ error: 'Failed to update weights' }, { status: 500 });
  }
}
