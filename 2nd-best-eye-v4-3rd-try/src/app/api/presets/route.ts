import { desc } from 'drizzle-orm';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/db';
import { eyePresets } from '@/db/schema';
import { ensureSeeded } from '@/db/seed';

export const dynamic = 'force-dynamic';

const PresetSchema = z.object({
  id: z.string().min(1).max(80),
  name: z.string().min(1).max(60),
  subtitle: z.string().max(120).optional(),
  anatomy: z.enum(['entity', 'masculine', 'feminine']),
  swatch: z.tuple([z.string(), z.string()]),
  patch: z.record(z.string(), z.unknown()).optional(),
});

export async function GET() {
  try {
    await ensureSeeded();
    const rows = await db.select().from(eyePresets).orderBy(desc(eyePresets.createdAt));
    const presets = rows.map((r) => ({
      id: r.id,
      name: r.name,
      subtitle: r.subtitle,
      anatomy: r.anatomy,
      builtIn: false,
      swatch: r.swatch,
      patch: r.payload,
    }));
    return NextResponse.json({ presets });
  } catch (err) {
    console.error('GET /api/presets error:', err);
    return NextResponse.json({ error: 'Failed to load presets' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    await ensureSeeded();
    const body = await req.json();
    const parsed = PresetSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid preset payload' }, { status: 400 });
    }
    const [row] = await db
      .insert(eyePresets)
      .values({
        id: parsed.data.id,
        name: parsed.data.name,
        subtitle: parsed.data.subtitle ?? 'Сохранён в PostgreSQL',
        anatomy: parsed.data.anatomy,
        swatch: parsed.data.swatch,
        payload: parsed.data.patch ?? {},
      })
      .onConflictDoUpdate({
        target: eyePresets.id,
        set: {
          name: parsed.data.name,
          subtitle: parsed.data.subtitle ?? 'Сохранён в PostgreSQL',
          anatomy: parsed.data.anatomy,
          swatch: parsed.data.swatch,
          payload: parsed.data.patch ?? {},
        },
      })
      .returning();
    return NextResponse.json({ preset: row }, { status: 201 });
  } catch (err) {
    console.error('POST /api/presets error:', err);
    return NextResponse.json({ error: 'Failed to save preset' }, { status: 500 });
  }
}
