import { desc } from 'drizzle-orm';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/db';
import { customSkins } from '@/db/schema';
import { ensureSeeded } from '@/db/seed';

export const dynamic = 'force-dynamic';

const SkinSchema = z.object({
  id: z.string().min(1).max(80),
  name: z.string().min(1).max(40),
  baseSkin: z.string().min(1).max(40),
  swatch: z.string().min(1).max(20),
  adjust: z.object({
    hue: z.number(),
    brightness: z.number(),
    saturation: z.number(),
    temperature: z.number(),
  }),
});

export async function GET() {
  try {
    await ensureSeeded();
    const rows = await db.select().from(customSkins).orderBy(desc(customSkins.createdAt));
    return NextResponse.json({ skins: rows });
  } catch (err) {
    console.error('GET /api/skins error:', err);
    return NextResponse.json({ error: 'Failed to load custom skins' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    await ensureSeeded();
    const body = await req.json();
    const parsed = SkinSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid skin payload' }, { status: 400 });
    }
    const [row] = await db
      .insert(customSkins)
      .values(parsed.data)
      .onConflictDoUpdate({
        target: customSkins.id,
        set: {
          name: parsed.data.name,
          baseSkin: parsed.data.baseSkin,
          swatch: parsed.data.swatch,
          adjust: parsed.data.adjust,
        },
      })
      .returning();
    return NextResponse.json({ skin: row }, { status: 201 });
  } catch (err) {
    console.error('POST /api/skins error:', err);
    return NextResponse.json({ error: 'Failed to save skin' }, { status: 500 });
  }
}
