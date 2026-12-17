import { asc, desc, eq } from 'drizzle-orm';
import { NextResponse } from 'next/server';
import { db } from '@/db';
import { auditVersions, auditWeights, benchmarkRuns, componentMatrix } from '@/db/schema';
import { ensureSeeded } from '@/db/seed';
import { computeWeightedScore } from '@/lib/auditTypes';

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
    const weights = weightsRows[0];
    const ranked = versions
      .map((v) => ({
        ...v,
        weightedScore: weights ? computeWeightedScore(v, weights) : 0,
      }))
      .sort((a, b) => b.weightedScore - a.weightedScore);

    const payload = {
      repository: 'https://github.com/zorander08/eyesimulation',
      auditedCommit: 'e33ceef076048f19a39c77a9f2bc7484864e5241',
      unifiedBranch: 'feat/unified-rust-180fps',
      unifiedCommit: '7cfd281',
      exportedAt: new Date().toISOString(),
      weights,
      ranking: ranked,
      componentMatrix: matrix,
      benchmarks,
    };

    return new NextResponse(JSON.stringify(payload, null, 2), {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': 'attachment; filename="uncanny-eye-v41-audit-blueprint.json"',
      },
    });
  } catch (err) {
    console.error('GET /api/export/blueprint error:', err);
    return NextResponse.json({ error: 'Failed to export blueprint' }, { status: 500 });
  }
}
