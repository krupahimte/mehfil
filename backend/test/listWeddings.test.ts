// POST /seating/weddings (DECISION #63, gap "find it again"): only the caller's own weddings, named.
import { describe, expect, it } from 'vitest';
import { call } from './helpers.js';

describe('POST /seating/weddings', () => {
  it('no caller → 401', async () => {
    expect((await call('weddings', undefined, {})).status).toBe(401);
  });

  it('a new user has none; after creating two, both are listed by name, and nobody else sees them', async () => {
    const me = `list-${Date.now()}`;
    const other = `${me}-other`;
    expect((await call('weddings', me, {})).body).toEqual({ weddings: [] });

    const b = await call('wedding', me, { name: 'Zoya & Kabir' });
    const a = await call('wedding', me, { name: 'Asha & Rohan' });
    await call('wedding', other, { name: 'Not yours' });

    const r = await call('weddings', me, {});
    expect(r.status).toBe(200);
    expect(r.body.weddings).toEqual([
      { weddingId: a.body.weddingId, weddingName: 'Asha & Rohan', role: 'OWNER' },
      { weddingId: b.body.weddingId, weddingName: 'Zoya & Kabir', role: 'OWNER' },
    ]);
    expect((await call('weddings', other, {})).body.weddings.map((w: { weddingName: string }) => w.weddingName)).toEqual(['Not yours']);
  });
});
