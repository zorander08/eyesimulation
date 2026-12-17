export interface AuditVersion {
  id: string;
  directory: string;
  title: string;
  tier: string;
  mentionedInReadme: boolean;
  stack: string;
  rustLoc: number;
  tsLoc: number;
  wasmKb: number | null;
  externalRustCrates: string;
  unsafeCore: number;
  unsafeWasm: number;
  testsPassed: number;
  testsTotal: number;
  buildStatus: string;
  fpsCap: string;
  asciiBackend: string;
  emotionsCount: number;
  irisesCount: number;
  skinsCount: number;
  presetsCount: number;
  hasHeartPupil: boolean;
  hasRussianHotkeys: boolean;
  hasExitTauFix: boolean;
  scoreVisual: number;
  scorePerformance: number;
  scoreAnatomy: number;
  scoreAnimation: number;
  scoreFeatures: number;
  scoreUx: number;
  scoreArchitecture: number;
  summary: string;
  strengths: string[];
  weaknesses: string[];
  sortOrder: number;
}

export interface ComponentMatrixRow {
  id: string;
  componentName: string;
  componentEn: string;
  bestSource: string;
  secondarySources: string;
  rationale: string;
  reusedArtifacts: string;
  evidence: string;
  status: string;
  userNote: string;
  sortOrder: number;
}

export interface AuditWeights {
  id: number;
  visual: number;
  performance: number;
  anatomy: number;
  animation: number;
  features: number;
  ux: number;
  architecture: number;
  blueprintNote: string;
}

export interface BenchmarkRow {
  id: number;
  engineId: string;
  runtime: string;
  scenario: string;
  resolution: string;
  avgMs: number;
  p50Ms: number | null;
  p95Ms: number | null;
  rendererFps: number;
  displayFps: number | null;
  nsPerPx: number | null;
  memoryMb: number | null;
  psnrDb: number | null;
  mae: number | null;
  note: string;
  isBaseline: boolean;
  createdAt?: string;
}

export function computeWeightedScore(v: AuditVersion, w: AuditWeights): number {
  const sum = Math.max(
    1,
    w.visual + w.performance + w.anatomy + w.animation + w.features + w.ux + w.architecture,
  );
  const raw =
    v.scoreVisual * w.visual +
    v.scorePerformance * w.performance +
    v.scoreAnatomy * w.anatomy +
    v.scoreAnimation * w.animation +
    v.scoreFeatures * w.features +
    v.scoreUx * w.ux +
    v.scoreArchitecture * w.architecture;
  return Number((raw / sum).toFixed(2));
}
