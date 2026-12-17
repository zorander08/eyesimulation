import { asc, desc, eq } from 'drizzle-orm';
import { NextResponse } from 'next/server';
import { db } from '@/db';
import { auditVersions, auditWeights, benchmarkRuns, componentMatrix } from '@/db/schema';
import { ensureSeeded } from '@/db/seed';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await ensureSeeded();
    const [versions, matrix, weightsRows, benchmarks] = await Promise.all([
      db.select().from(auditVersions).orderBy(asc(auditVersions.sortOrder)),
      db.select().from(componentMatrix).orderBy(asc(componentMatrix.sortOrder)),
      db.select().from(auditWeights).where(eq(auditWeights.id, 1)),
      db.select().from(benchmarkRuns).orderBy(desc(benchmarkRuns.id)),
    ]);
    return NextResponse.json({
      versions,
      matrix,
      weights: weightsRows[0] ?? {
        id: 1,
        visual: 30,
        performance: 20,
        anatomy: 15,
        animation: 15,
        features: 10,
        ux: 5,
        architecture: 5,
        blueprintNote: '',
      },
      benchmarks,
    });
  } catch (err) {
    console.error('GET /api/audit error:', err);
    return NextResponse.json({ error: 'Database error loading audit data' }, { status: 500 });
  }
}
