// A7: the validator shares no code with the solver (SEATING_SOLVER_SPEC.md §7; DECISIONS #21.4, #26),
// and the solver side uses no randomness or clock (DECISION #21.6; Krupa's A4 instruction).
// Static checks over the source text, run as ordinary tests so the rules can't silently decay.
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const SRC = join(dirname(fileURLToPath(import.meta.url)), '..', 'src');
const read = (f: string) => readFileSync(join(SRC, f), 'utf8');
const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
const importsOf = (f: string) =>
  [...stripComments(read(f)).matchAll(/(?:import|export)[^'"]*?from\s+['"]([^'"]+)['"]/g)].map((m) => m[1]!).sort();

const SOLVER_SIDE = ['model.ts', 'precheck.ts', 'solver.ts', 'resolve.ts', 'explain.ts'];

describe('A7 validator independence', () => {
  it('validator.ts imports only types and config', () => {
    const imports = importsOf('validator.ts');
    console.log(`[A7] validator.ts imports: ${imports.join(', ')}`);
    expect(imports).toEqual(['./config.js', './types.js']);
  });

  it('no solver-side file imports the validator', () => {
    for (const f of SOLVER_SIDE) expect(importsOf(f), f).not.toContain('./validator.js');
  });

  it('every src file is classified (a new file must be added to one side on purpose)', () => {
    const all = readdirSync(SRC).filter((f) => f.endsWith('.ts')).sort();
    expect(all).toEqual(['config.ts', 'explain.ts', 'index.ts', 'model.ts', 'precheck.ts', 'resolve.ts', 'solver.ts', 'types.ts', 'validator.ts']);
  });
});

describe('determinism guard', () => {
  it('no Math.random, Date.now, new Date or performance.now on the solver side', () => {
    for (const f of SOLVER_SIDE) {
      const code = stripComments(read(f));
      for (const banned of [/Math\.random/, /Date\.now/, /new Date\b/, /performance\.now/, /crypto\.getRandomValues/]) {
        expect(banned.test(code), `${f} uses ${banned}`).toBe(false);
      }
    }
  });
  it('the validator uses no randomness or clock either', () => {
    const code = stripComments(read('validator.ts'));
    expect(/Math\.random|Date\.now|new Date\b|performance\.now/.test(code)).toBe(false);
  });
});
