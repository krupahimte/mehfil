// POST /seating/validate: check-only, refusal of invalid plans (#21.2), approval as a new version (#38), staleness, races.
import { beforeAll, describe, expect, it } from 'vitest';
import { loadOfficial400 } from '../../shared/seating/fixtures/generate.js';
import { call, OWNER, plans } from './helpers.js';
import { seed } from './helpers.js';

const W = 'W-VALIDATE';
const key = loadOfficial400().meta.key;
let draft: { planVersion: string; assignment: Record<string, string> };

/** The solved plan with Uncle Ramesh moved to Uncle Suresh's table: breaks H3 (and H4 for Ramesh's household). */
const broken = () => ({ ...draft.assignment, [key.uncleRameshId!]: draft.assignment[key.uncleSureshId!]! });

describe('POST /seating/validate', () => {
  beforeAll(async () => {
    await seed(W);
    const s = await call('solve', OWNER, { weddingId: W });
    draft = { planVersion: s.body.planVersion, assignment: s.body.result.assignment };
  });

  it('check only, valid plan → 200 valid, nothing written', async () => {
    const r = await call('validate', OWNER, { weddingId: W, assignment: draft.assignment });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ approved: false, valid: true });
    expect(await plans(W)).toHaveLength(1);
  });

  it('check only, uncles at one table → 200 valid:false listing H3, nothing written', async () => {
    const r = await call('validate', OWNER, { weddingId: W, assignment: broken() });
    expect(r.status).toBe(200);
    expect(r.body.valid).toBe(false);
    const rules = r.body.validation.hardViolations.map((v: { rule: string }) => v.rule);
    expect(rules).toContain('H3');
    expect(await plans(W)).toHaveLength(1);
  });

  it('APPROVE an invalid plan → 422 PLAN_REJECTED; nothing approved or stored', async () => {
    const r = await call('validate', OWNER, { weddingId: W, planVersion: draft.planVersion, assignment: broken(), approve: true });
    console.log(`[refuse invalid] HTTP ${r.status} ${r.body.error.code}: ${r.body.error.details.map((v: { message: string }) => v.message).join(' | ')}`);
    expect(r.status).toBe(422);
    expect(r.body.error.code).toBe('PLAN_REJECTED');
    expect(r.body.error.details.map((v: { rule: string }) => v.rule)).toContain('H3');
    const all = await plans(W);
    expect(all).toHaveLength(1);
    expect(all.some((p) => p.status === 'APPROVED')).toBe(false);
  });

  it('APPROVE the valid draft → 201, a NEW version 000002 marked APPROVED; the draft is untouched', async () => {
    const r = await call('validate', OWNER, { weddingId: W, planVersion: draft.planVersion, assignment: draft.assignment, approve: true });
    console.log(`[approve] HTTP ${r.status} ${JSON.stringify({ ...r.body, validation: { hardViolations: r.body.validation.hardViolations, softScore: r.body.validation.softScore } })}`);
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ approved: true, planVersion: '000002', basedOnVersion: '000001' });
    const [d, a] = await plans(W);
    expect(d).toMatchObject({ planVersion: '000001', status: 'DRAFT' });
    expect(a).toMatchObject({ planVersion: '000002', status: 'APPROVED', approvedBy: OWNER, basedOnVersion: '000001' });
    expect(typeof a!.approvedAt).toBe('string');
  });

  it('approving the old draft again → 409 STALE_PLAN (it was made before 000002 was approved)', async () => {
    const r = await call('validate', OWNER, { weddingId: W, planVersion: draft.planVersion, assignment: draft.assignment, approve: true });
    expect(r.status).toBe(409);
    expect(r.body.error.code).toBe('STALE_PLAN');
  });

  it('two approvals of one draft at the same moment → exactly one 201 and one 409, never two approvals', async () => {
    const s = await call('solve', OWNER, { weddingId: W });
    expect(s.body.basedOnVersion).toBe('000002');
    const body = { weddingId: W, planVersion: s.body.planVersion, assignment: s.body.result.assignment, approve: true };
    const results = await Promise.all([call('validate', OWNER, body), call('validate', OWNER, body)]);
    const statuses = results.map((r) => r.status).sort();
    console.log(`[race] statuses ${statuses.join(', ')}; 409 code: ${results.find((r) => r.status === 409)?.body.error.code}`);
    expect(statuses).toEqual([201, 409]);
    const approvedFromDraft = (await plans(W)).filter((p) => p.status === 'APPROVED' && p.basedOnVersion === s.body.planVersion);
    expect(approvedFromDraft).toHaveLength(1);
  });

  it('approve without planVersion → 400; unknown planVersion → 404', async () => {
    expect((await call('validate', OWNER, { weddingId: W, assignment: draft.assignment, approve: true })).status).toBe(400);
    expect((await call('validate', OWNER, { weddingId: W, planVersion: '999999', assignment: draft.assignment, approve: true })).status).toBe(404);
  });

  it('malformed assignment → 400', async () => {
    expect((await call('validate', OWNER, { weddingId: W, assignment: ['T01'] })).status).toBe(400);
    expect((await call('validate', OWNER, { weddingId: W, assignment: { G0001: 7 } })).status).toBe(400);
  });
});
