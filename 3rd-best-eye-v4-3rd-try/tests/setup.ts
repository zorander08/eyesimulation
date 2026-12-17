import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach } from 'vitest';
import { cleanup } from '@testing-library/react';
import { TextDecoder, TextEncoder } from 'node:util';

// jsdom does not ship WHATWG encoding classes; the WASM bridge creates them at module load.
const g = globalThis as unknown as { TextEncoder?: unknown; TextDecoder?: unknown };
if (typeof g.TextEncoder === 'undefined') g.TextEncoder = TextEncoder;
if (typeof g.TextDecoder === 'undefined') g.TextDecoder = TextDecoder;

// Every test starts from a clean, deterministic persisted state.
beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  cleanup();
});
