import { asc, desc, eq } from 'drizzle-orm';
import { WorkbenchApp } from '@/components/WorkbenchApp';
import { db } from '@/db';
import { auditVersions, auditWeights, benchmarkRuns, componentMatrix } from '@/db/schema';
import { ensureSeeded } from '@/db/seed';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  let initialAudit = undefined;
  try {
    await ensureSeeded();
    const [versions, matrix, weightsRows, benchmarks] = await Promise.all([
      db.select().from(auditVersions).orderBy(asc(auditVersions.sortOrder)),
      db.select().from(componentMatrix).orderBy(asc(componentMatrix.sortOrder)),
      db.select().from(auditWeights).where(eq(auditWeights.id, 1)),
      db.select().from(benchmarkRuns).orderBy(desc(benchmarkRuns.id)),
    ]);
    initialAudit = {
      versions,
      matrix: matrix.map((m) => ({
        id: m.id,
        componentName: m.componentName,
        componentEn: m.componentEn,
        bestSource: m.bestSource,
        secondarySources: m.secondarySources,
        rationale: m.rationale,
        reusedArtifacts: m.reusedArtifacts,
        evidence: m.evidence,
        status: m.status,
        userNote: m.userNote,
        sortOrder: m.sortOrder,
      })),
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
      benchmarks: benchmarks.map((b) => ({
        id: b.id,
        engineId: b.engineId,
        runtime: b.runtime,
        scenario: b.scenario,
        resolution: b.resolution,
        avgMs: b.avgMs,
        p50Ms: b.p50Ms,
        p95Ms: b.p95Ms,
        rendererFps: b.rendererFps,
        displayFps: b.displayFps,
        nsPerPx: b.nsPerPx,
        memoryMb: b.memoryMb,
        psnrDb: b.psnrDb,
        mae: b.mae,
        note: b.note,
        isBaseline: b.isBaseline,
        createdAt: b.createdAt.toISOString(),
      })),
    };
  } catch (err) {
    // Allow page to mount and hydrate gracefully if DB is starting up
    console.warn('Initial audit SSR fallback:', err);
  }

  return <WorkbenchApp initialAudit={initialAudit} />;
}
