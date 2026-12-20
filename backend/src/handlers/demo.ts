// POST /seating/demo  {}   (DECISION #65 G1: "See the demo wedding" without an account)
// The ONLY route without the Cognito authorizer. It takes no input at all (no weddingId), so it can only ever return
// the one demo wedding, read-only: the same data /seating/state gives a member, with role VIEWER. Every write route
// still needs a signed-in member, so an anonymous visitor can look and try moves in the browser but never store
// anything.

import { apiHandler } from '../lib/handler.js';
import { json } from '../lib/http.js';
import { weddingState } from './state.js';

export const DEMO_WEDDING_ID = process.env.DEMO_WEDDING_ID ?? 'W-DEMO';
export const DEMO_WEDDING_NAME = 'The Patil wedding';

// Visitors see the APPROVED plan only: a draft the demo account is still working on is not shown to the public.
export const handler = apiHandler('demo', async () => json(200, { ...(await weddingState(DEMO_WEDDING_ID, DEMO_WEDDING_NAME, 'VIEWER')), draft: null }));
