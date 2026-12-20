// Local harness (no SAM CLI): invoke a handler with the same HTTP API v2 event API Gateway would send (DECISION #36).
//
//   npm run invoke -- <solve|validate|rsvp-late|state|wedding> --sub <userSub> [--body '<json>' | --body-file <path>] [--full]
//   Helpers (harness-side only, to save copy-pasting 400-entry assignments):
//     --assignment-from <planVersion>   fill body.assignment from that stored plan (validate)
//     --late-rsvp                       fill body.upsert with the Mehta household fixture (rsvp-late)
//
// The caller's `sub` is placed in requestContext.authorizer.jwt.claims exactly as the Cognito JWT authorizer
// does in AWS. LOCAL CAVEAT: no JWT signature is checked here; in AWS, API Gateway checks it before the Lambda runs.

import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import type { ApiEvent, ApiResult } from './lib/http.js';

export const ROUTES = {
  solve: { path: '/seating/solve', module: './handlers/solve.js' },
  validate: { path: '/seating/validate', module: './handlers/validate.js' },
  'rsvp-late': { path: '/seating/rsvp-late', module: './handlers/rsvpLate.js' },
  state: { path: '/seating/state', module: './handlers/state.js' },
  wedding: { path: '/seating/wedding', module: './handlers/createWedding.js' },
  import: { path: '/seating/import', module: './handlers/importGuests.js' },
  weddings: { path: '/seating/weddings', module: './handlers/listWeddings.js' },
  demo: { path: '/seating/demo', module: './handlers/demo.js' },
} as const;
export type RouteName = keyof typeof ROUTES;

/** An API Gateway HTTP API (v2) event. `sub: undefined` builds an event with no authorizer claims (→ 401). */
export function apiEvent(route: RouteName, sub: string | undefined, body: unknown): ApiEvent {
  const path = ROUTES[route].path;
  return {
    version: '2.0',
    routeKey: `POST ${path}`,
    rawPath: path,
    rawQueryString: '',
    headers: { 'content-type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
    isBase64Encoded: false,
    requestContext: {
      accountId: 'local',
      apiId: 'local',
      domainName: 'localhost',
      domainPrefix: 'localhost',
      http: { method: 'POST', path, protocol: 'HTTP/1.1', sourceIp: '127.0.0.1', userAgent: 'mehfil-harness' },
      requestId: `local-${Date.now()}`,
      routeKey: `POST ${path}`,
      stage: '$default',
      time: new Date().toUTCString(),
      timeEpoch: Date.now(),
      authorizer: { principalId: '', integrationLatency: 0, jwt: { claims: sub === undefined ? {} : { sub }, scopes: [] } },
    },
  } as ApiEvent;
}

export async function invoke(route: RouteName, sub: string | undefined, body: unknown): Promise<ApiResult> {
  const mod = (await import(ROUTES[route].module)) as { handler: (e: ApiEvent) => Promise<ApiResult> };
  return mod.handler(apiEvent(route, sub, body));
}

/** Shorten big fields for the terminal: assignment → guest count, explanations → guest count. */
function summarise(x: unknown): unknown {
  if (Array.isArray(x)) return x.map(summarise);
  if (x === null || typeof x !== 'object') return x;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(x)) {
    if (k === 'assignment' && v && typeof v === 'object') out[k] = `{… ${Object.keys(v).length} guests …}`;
    else if (k === 'explanations' && v && typeof v === 'object') out[k] = `{… explanations for ${Object.keys(v).length} guests …}`;
    else if (k === 'overflow' && Array.isArray(v)) out[k] = `[… ${v.length} guests …]`;
    else if ((k === 'tables' || k === 'guests') && Array.isArray(v)) out[k] = `[… ${v.length} ${k} …]`;
    else out[k] = summarise(v);
  }
  return out;
}

async function main(): Promise<void> {
  process.env.DYNAMODB_ENDPOINT ??= 'http://localhost:8000';
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      sub: { type: 'string' },
      body: { type: 'string' },
      'body-file': { type: 'string' },
      'assignment-from': { type: 'string' },
      'late-rsvp': { type: 'boolean', default: false },
      full: { type: 'boolean', default: false },
    },
  });
  const route = positionals[0] as RouteName | undefined;
  if (!route || !(route in ROUTES)) {
    console.error(`usage: npm run invoke -- <${Object.keys(ROUTES).join('|')}> --sub <userSub> [--body '<json>' | --body-file <path>] [--assignment-from <version>] [--late-rsvp] [--full]`);
    process.exit(2);
  }
  const body: Record<string, unknown> = values['body-file'] ? JSON.parse(readFileSync(values['body-file'], 'utf8')) : values.body ? JSON.parse(values.body) : {};
  if (values['assignment-from']) {
    const { getPlan } = await import('./lib/plans.js');
    const plan = await getPlan(String(body.weddingId), values['assignment-from']);
    if (!plan) throw new Error(`harness: no plan ${values['assignment-from']} in ${String(body.weddingId)}`);
    body.assignment = plan.assignment;
  }
  if (values['late-rsvp']) {
    const { loadLateRsvp } = await import('../../shared/seating/fixtures/generate.js');
    body.upsert = loadLateRsvp().guests;
  }
  const res = await invoke(route, values.sub, body);
  const parsed: unknown = res.body ? JSON.parse(res.body) : null;
  console.log(`POST ${ROUTES[route].path}  sub=${values.sub ?? '(none)'}  →  HTTP ${res.statusCode}`);
  console.log(JSON.stringify(values.full ? parsed : summarise(parsed), null, 2));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch((e: unknown) => {
    console.error(e);
    process.exit(1);
  });
}
