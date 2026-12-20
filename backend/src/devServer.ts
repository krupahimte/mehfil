// Local dev server (DECISION #46): the browser's POST /seating/* → the SAME HTTP API v2 event API Gateway would send →
// the real handlers → DynamoDB Local. No new dependency (node:http). Vite proxies /seating here, so /app uses relative
// paths and runs unchanged against API Gateway in Phase D.
//
// Identity (#47): every request runs as sub = local-demo-user. There is no sign-in and no JWT locally; in AWS the
// Cognito JWT authorizer sets claims.sub after checking the token's signature. To make sure this shortcut can never
// front real data, the server refuses to start unless DYNAMODB_ENDPOINT points at this machine.
//
//   npm run dev            (needs: npm run db:up && npm run db:init && npm run seed)

import { createServer, type IncomingMessage } from 'node:http';
import { apiEvent, ROUTES, type RouteName } from './harness.js';
import type { ApiEvent, ApiResult } from './lib/http.js';

process.env.DYNAMODB_ENDPOINT ??= 'http://localhost:8000';
const endpoint = new URL(process.env.DYNAMODB_ENDPOINT);
if (!['localhost', '127.0.0.1', '[::1]'].includes(endpoint.hostname)) {
  console.error(`devServer refuses to start: DYNAMODB_ENDPOINT is ${endpoint.href}, not this machine. It injects a fixed user and must never front real data (#47).`);
  process.exit(1);
}

const PORT = Number(process.env.DEV_PORT ?? 3001);
const DEV_SUB = 'local-demo-user';
const MAX_BODY = 1_000_000; // bytes; a 400-guest assignment is ~10 KB

const byPath = new Map<string, RouteName>(Object.entries(ROUTES).map(([name, r]) => [r.path, name as RouteName]));
const loaded = new Map<RouteName, (e: ApiEvent) => Promise<ApiResult>>();
async function handlerFor(route: RouteName) {
  let h = loaded.get(route);
  if (!h) {
    h = ((await import(ROUTES[route].module)) as { handler: (e: ApiEvent) => Promise<ApiResult> }).handler;
    loaded.set(route, h);
  }
  return h;
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size > MAX_BODY) {
        reject(new Error('body too large'));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

const server = createServer(async (req, res) => {
  const started = performance.now();
  const path = (req.url ?? '').split('?')[0] ?? '';
  const send = (status: number, body: string, headers: Record<string, string> = { 'content-type': 'application/json' }) => {
    res.writeHead(status, headers).end(body);
    console.log(`${req.method} ${path} → ${status} (${Math.round(performance.now() - started)} ms)`);
  };
  const route = byPath.get(path);
  if (!route) return send(404, JSON.stringify({ error: { code: 'NOT_FOUND', message: `No route ${path}` } }));
  if (req.method !== 'POST') return send(405, JSON.stringify({ error: { code: 'METHOD_NOT_ALLOWED', message: 'Use POST' } }), { 'content-type': 'application/json', allow: 'POST' });
  try {
    const body = await readBody(req);
    const result = await (await handlerFor(route))(apiEvent(route, DEV_SUB, body));
    const headers: Record<string, string> = {};
    for (const [k, v] of Object.entries(result.headers ?? {})) headers[k] = String(v);
    send(result.statusCode ?? 200, result.body ?? '', headers);
  } catch (e) {
    console.error(e);
    send(e instanceof Error && e.message === 'body too large' ? 413 : 500, JSON.stringify({ error: { code: 'DEV_SERVER', message: 'devServer could not handle the request' } }));
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Mehfil devServer on http://127.0.0.1:${PORT}  (DynamoDB ${endpoint.href}; every request runs as ${DEV_SUB})`);
  console.log(`Routes: ${[...byPath.keys()].map((p) => `POST ${p}`).join(', ')}`);
});
