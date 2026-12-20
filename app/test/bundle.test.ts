// DECISION #48 / #21.2: the browser gets the validator, never the solver. Builds the real production bundle and
// scans it for text that exists only in solver-side files (solver.ts, resolve.ts, precheck.ts, explain.ts) and for
// node:fs (fixtures). String literals survive minification, so they are a reliable fingerprint.
import { readdirSync, readFileSync } from 'node:fs';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('..', import.meta.url));
const outDir = mkdtempSync(join(tmpdir(), 'mehfil-app-bundle-'));
let js = '';

const SOLVER_ONLY = [
  'household changed (new or re-grouped members)', // resolve.ts
  'now uses a wheelchair; moved to an accessible table', // resolve.ts
  ' seat units needed, ', // precheck.ts
  'moved to free space', // explain.ts
  ' household (part ', // solver.ts
];

describe('browser bundle', () => {
  beforeAll(async () => {
    await build({ root, logLevel: 'silent', build: { outDir, emptyOutDir: true } });
    const assets = join(outDir, 'assets');
    js = readdirSync(assets)
      .filter((f) => f.endsWith('.js'))
      .map((f) => readFileSync(join(assets, f), 'utf8'))
      .join('\n');
  });
  afterAll(() => rmSync(outDir, { recursive: true, force: true }));

  it('builds', () => {
    expect(js.length).toBeGreaterThan(1000);
  });

  it('contains no solver, re-solve, precheck or explanation code', () => {
    for (const s of SOLVER_ONLY) expect(js, `found solver-only text "${s}"`).not.toContain(s);
  });

  it('contains no Node-only modules (fixtures read files with node:fs)', () => {
    expect(js).not.toMatch(/node:fs|readFileSync/);
  });
});
