// The one wrapper every seating handler goes through (DECISION #11: "a shared wrapper").
// Order: identity (401) → body + weddingId (400) → membership (403) → handler. No wedding data is read before 403.

import { requireMembership } from './membership.js';
import { type ApiEvent, type ApiResult, HttpError, type JsonObject, callerSub, errorResult, json, parseBody, requireId } from './http.js';

export interface SeatingContext {
  userSub: string;
  weddingId: string;
  role: string;
  weddingName: string | null;
  body: JsonObject;
}

/** Error boundary shared by every route: HttpError → its status; anything else → logged 500 with no detail leaked. */
export function apiHandler(name: string, fn: (event: ApiEvent) => Promise<ApiResult>) {
  return async (event: ApiEvent): Promise<ApiResult> => {
    try {
      return await fn(event);
    } catch (e) {
      if (e instanceof HttpError) return errorResult(e);
      console.error(JSON.stringify({ level: 'error', handler: name, message: e instanceof Error ? e.message : String(e), stack: e instanceof Error ? e.stack : undefined }));
      return json(500, { error: { code: 'INTERNAL', message: 'Internal error' } });
    }
  };
}

export function seatingHandler(name: string, fn: (ctx: SeatingContext) => Promise<ApiResult>) {
  return apiHandler(name, async (event) => {
    const userSub = callerSub(event);
    const body = parseBody(event);
    const weddingId = requireId(body, 'weddingId');
    const { role, weddingName } = await requireMembership(userSub, weddingId);
    return fn({ userSub, weddingId, role, weddingName, body });
  });
}
