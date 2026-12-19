// HTTP plumbing for API Gateway HTTP API (v2) events with a JWT authorizer (DECISION #36).

import type { APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyStructuredResultV2 } from 'aws-lambda';

export type ApiEvent = APIGatewayProxyEventV2WithJWTAuthorizer;
export type ApiResult = APIGatewayProxyStructuredResultV2;
export type JsonObject = Record<string, unknown>;

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
  }
}

export function json(status: number, body: unknown): ApiResult {
  return { statusCode: status, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) };
}

export function errorResult(e: HttpError): ApiResult {
  return json(e.status, { error: { code: e.code, message: e.message, ...(e.details !== undefined ? { details: e.details } : {}) } });
}

/**
 * The caller's Cognito `sub`. In AWS, API Gateway verifies the JWT before the Lambda runs and fills this claim.
 * Locally, the harness sets it directly; the signature is NOT verified there (README "known limits", #36).
 */
export function callerSub(event: ApiEvent): string {
  const sub = event.requestContext?.authorizer?.jwt?.claims?.sub;
  if (typeof sub !== 'string' || sub.length === 0) throw new HttpError(401, 'UNAUTHENTICATED', 'No caller identity on the request');
  return sub;
}

export function parseBody(event: ApiEvent): JsonObject {
  if (!event.body) throw new HttpError(400, 'BAD_REQUEST', 'Request body is required');
  const text = event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString('utf8') : event.body;
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new HttpError(400, 'BAD_REQUEST', 'Request body is not valid JSON');
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new HttpError(400, 'BAD_REQUEST', 'Request body must be a JSON object');
  }
  return parsed as JsonObject;
}

const ID = /^[A-Za-z0-9_-]{1,64}$/;

export function requireId(body: JsonObject, key: string): string {
  const v = body[key];
  if (typeof v !== 'string' || !ID.test(v)) throw new HttpError(400, 'BAD_REQUEST', `"${key}" must be an id (letters, digits, _ or -, 1–64 chars)`);
  return v;
}

export function optionalId(body: JsonObject, key: string): string | undefined {
  return body[key] === undefined ? undefined : requireId(body, key);
}
