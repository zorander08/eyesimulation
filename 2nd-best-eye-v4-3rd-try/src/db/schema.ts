import {
  boolean,
  doublePrecision,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const auditVersions = pgTable('audit_versions', {
  id: text('id').primaryKey(),
  directory: text('directory').notNull(),
  title: text('title').notNull(),
  tier: text('tier').notNull(), // 'head' | 'legacy' | 'unified'
  mentionedInReadme: boolean('mentioned_in_readme').notNull().default(true),
  stack: text('stack').notNull(),
  rustLoc: integer('rust_loc').notNull().default(0),
  tsLoc: integer('ts_loc').notNull().default(0),
  wasmKb: doublePrecision('wasm_kb'),
  externalRustCrates: text('external_rust_crates').notNull(),
  unsafeCore: integer('unsafe_core').notNull().default(0),
  unsafeWasm: integer('unsafe_wasm').notNull().default(0),
  testsPassed: integer('tests_passed').notNull().default(0),
  testsTotal: integer('tests_total').notNull().default(0),
  buildStatus: text('build_status').notNull(), // 'ok' | 'broken_web' | 'legacy_ts'
  fpsCap: text('fps_cap').notNull(),
  asciiBackend: text('ascii_backend').notNull(),
  emotionsCount: integer('emotions_count').notNull().default(11),
  irisesCount: integer('irises_count').notNull().default(0),
  skinsCount: integer('skins_count').notNull().default(0),
  presetsCount: integer('presets_count').notNull().default(0),
  hasHeartPupil: boolean('has_heart_pupil').notNull().default(false),
  hasRussianHotkeys: boolean('has_russian_hotkeys').notNull().default(false),
  hasExitTauFix: boolean('has_exit_tau_fix').notNull().default(false),
  // Criterion scores (0..10)
  scoreVisual: doublePrecision('score_visual').notNull(),
  scorePerformance: doublePrecision('score_performance').notNull(),
  scoreAnatomy: doublePrecision('score_anatomy').notNull(),
  scoreAnimation: doublePrecision('score_animation').notNull(),
  scoreFeatures: doublePrecision('score_features').notNull(),
  scoreUx: doublePrecision('score_ux').notNull(),
  scoreArchitecture: doublePrecision('score_architecture').notNull(),
  summary: text('summary').notNull(),
  strengths: jsonb('strengths').$type<string[]>().notNull(),
  weaknesses: jsonb('weaknesses').$type<string[]>().notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
});

export const componentMatrix = pgTable('component_matrix', {
  id: text('id').primaryKey(),
  componentName: text('component_name').notNull(),
  componentEn: text('component_en').notNull(),
  bestSource: text('best_source').notNull(),
  secondarySources: text('secondary_sources').notNull(),
  rationale: text('rationale').notNull(),
  reusedArtifacts: text('reused_artifacts').notNull(),
  evidence: text('evidence').notNull(),
  status: text('status').notNull().default('approved'), // 'proposed' | 'approved' | 'needs_review'
  userNote: text('user_note').notNull().default(''),
  sortOrder: integer('sort_order').notNull().default(0),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const auditWeights = pgTable('audit_weights', {
  id: integer('id').primaryKey(),
  visual: integer('visual').notNull().default(30),
  performance: integer('performance').notNull().default(20),
  anatomy: integer('anatomy').notNull().default(15),
  animation: integer('animation').notNull().default(15),
  features: integer('features').notNull().default(10),
  ux: integer('ux').notNull().default(5),
  architecture: integer('architecture').notNull().default(5),
  blueprintNote: text('blueprint_note').notNull().default(''),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const benchmarkRuns = pgTable('benchmark_runs', {
  id: serial('id').primaryKey(),
  engineId: text('engine_id').notNull(),
  runtime: text('runtime').notNull(), // 'native_rust' | 'node_wasm' | 'browser_wasm'
  scenario: text('scenario').notNull(),
  resolution: text('resolution').notNull(),
  avgMs: doublePrecision('avg_ms').notNull(),
  p50Ms: doublePrecision('p50_ms'),
  p95Ms: doublePrecision('p95_ms'),
  rendererFps: doublePrecision('renderer_fps').notNull(),
  displayFps: doublePrecision('display_fps'),
  nsPerPx: doublePrecision('ns_per_px'),
  memoryMb: doublePrecision('memory_mb'),
  psnrDb: doublePrecision('psnr_db'),
  mae: doublePrecision('mae'),
  note: text('note').notNull().default(''),
  isBaseline: boolean('is_baseline').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const eyePresets = pgTable('eye_presets', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  subtitle: text('subtitle').notNull().default('Пользовательский'),
  anatomy: text('anatomy').notNull(),
  swatch: jsonb('swatch').$type<[string, string]>().notNull(),
  payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const customSkins = pgTable('custom_skins', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  baseSkin: text('base_skin').notNull(),
  swatch: text('swatch').notNull(),
  adjust: jsonb('adjust')
    .$type<{ hue: number; brightness: number; saturation: number; temperature: number }>()
    .notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});
