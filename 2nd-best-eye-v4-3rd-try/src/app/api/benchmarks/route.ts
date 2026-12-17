import { desc } from 'drizzle-orm';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/db';
import { benchmarkRuns } from '@/db/schema';
import { ensureSeeded } from '@/db/seed';

export const dynamic = 'force-dynamic';

const RunItem = z.object({
  engineId: z.string().min(1).max(80).default('unified-rust-v41'),
  runtime: z.enum(['native_rust', 'node_wasm', 'browser_wasm']).default('browser_wasm'),
  scenario: z.string().min(1).max(80),
  resolution: z.string().min(1).max(32),
  avgMs: z.number().positive().max(10000),
  p50Ms: z.number().positive().max(10000).optional(),
  p95Ms: z.number().positive().max(10000).optional(),
  rendererFps: z.number().positive().max(100000),
  displayFps: z.number().positive().max(1000).optional(),
  nsPerPx: z.number().nonnegative().max(1000000).optional(),
  memoryMb: z.number().nonnegative().max(16384).optional(),
  note: z.string().max(240).optional(),
});

const PostSchema = z.object({
  runs: z.array(RunItem).min(1).max(30),
});

export async function GET() {
  try {
    await ensureSeeded();
    const rows = await db.select().from(benchmarkRuns).orderBy(desc(benchmarkRuns.id));
    return NextResponse.json({ benchmarks: rows });
  } catch (err) {
    console.error('GET /api/benchmarks error:', err);
    return NextResponse.json({ error: 'Failed to load benchmarks' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    await ensureSeeded();
    const body = await req.json();
    const parsed = PostSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid benchmark payload' }, { status: 400 });
    }
    const inserted = await db
      .insert(benchmarkRuns)
      .values(
        parsed.data.runs.map((r) => ({
          ...r,
          note: r.note ?? 'Живой замер в браузере',
          isBaseline: false,
        })),
      )
      .returning();
    return NextResponse.json({ inserted }, { status: 201 });
  } catch (err) {
    console.error('POST /api/benchmarks error:', err);
    return NextResponse.json({ error: 'Failed to save benchmarks' }, { status: 500 });
  }
}
