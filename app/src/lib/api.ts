// The app's only network code: POST JSON to the seating API. Relative paths locally (Vite proxies /seating to the
// devServer, #46); deployed, VITE_API_BASE points at API Gateway and the Cognito ID token is added here (#65 G2).
import { authEnabled, idToken, signInPath, signOut } from './auth';
import type { Assignment, Guest, Move, SoftBreakdown, SolveResult, ValidationResult, VenueTable } from './seating';

const BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? '';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
  }
}

/** Signed out or the session expired: back to sign-in, then back here. */
function toSignIn(): never {
  signOut();
  const here = location.pathname.replace(/^\/app/, '') + location.search;
  location.assign(`/app${signInPath(here || '/weddings')}`);
  throw new ApiError(401, 'SIGNED_OUT', 'Please sign in again.');
}

export async function post<T>(path: string, body: unknown): Promise<T> {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  // The public demo (#65 G1) is the one call that goes without a token.
  if (authEnabled && path !== '/seating/demo') {
    const token = await idToken();
    if (!token) toSignIn();
    headers.authorization = `Bearer ${token}`;
  }
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, { method: 'POST', headers, body: JSON.stringify(body) });
  } catch {
    throw new ApiError(0, 'NETWORK', 'Could not reach the Mehfil server. Is the devServer running?');
  }
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    throw new ApiError(res.status, 'BAD_RESPONSE', `The server sent something that is not JSON (HTTP ${res.status})`);
  }
  if (!res.ok) {
    if (res.status === 401 && authEnabled && path !== '/seating/demo') toSignIn();
    if ([502, 503, 504].includes(res.status) && !(data as { error?: unknown } | null)?.error) {
      throw new ApiError(res.status, 'UNREACHABLE', 'Could not reach the Mehfil server. Is the devServer running?');
    }
    const e = (data as { error?: { code?: string; message?: string; details?: unknown } } | null)?.error;
    throw new ApiError(res.status, e?.code ?? 'HTTP_ERROR', e?.message ?? `HTTP ${res.status}`, e?.details);
  }
  return data as T;
}

export type PlanStatus = 'DRAFT' | 'APPROVED';
export type PlanSource = 'SOLVE' | 'RSVP_LATE' | 'APPROVE' | 'CREATE';

export interface Plan {
  planVersion: string;
  status: PlanStatus;
  source: PlanSource;
  assignment: Assignment;
  softScore: number;
  breakdown: SoftBreakdown;
  createdBy: string;
  createdAt: string;
  basedOnVersion: string | null;
  diff?: Move[];
  movement?: { moved: number; movedByFullSolve: number | null };
  guestChanges?: { upsert: Guest[] };
  approvedBy?: string;
  approvedAt?: string;
}

export interface VersionSummary {
  planVersion: string;
  status: PlanStatus;
  source: PlanSource;
  createdAt: string;
  createdBy: string;
  basedOnVersion: string | null;
}

/** DECISION #63: one row of "Your weddings". */
export interface WeddingSummary {
  weddingId: string;
  weddingName: string | null;
  role: string;
}

export interface WeddingState {
  weddingId: string;
  weddingName: string | null;
  role: string;
  tables: VenueTable[];
  guests: Guest[];
  approved: Plan | null;
  draft: Plan | null;
  versions: VersionSummary[];
}

export interface SolveResponse {
  planVersion: string;
  status: PlanStatus;
  basedOnVersion: string | null;
  validation: ValidationResult;
  result: SolveResult;
}

export interface RsvpLateResponse extends SolveResponse {
  guestChanges: { upsert: Guest[] };
}

export interface ApproveResponse {
  approved: true;
  planVersion: string;
  basedOnVersion: string;
  guestChangesApplied: number;
  validation: ValidationResult;
}

export const api = {
  state: (weddingId: string) => post<WeddingState>('/seating/state', { weddingId }),
  solve: (weddingId: string) => post<SolveResponse>('/seating/solve', { weddingId }),
  approve: (weddingId: string, planVersion: string, assignment: Assignment) =>
    post<ApproveResponse>('/seating/validate', { weddingId, planVersion, assignment, approve: true }),
  rsvpLate: (weddingId: string, upsert: Guest[], decline: string[] = []) => post<RsvpLateResponse>('/seating/rsvp-late', { weddingId, upsert, ...(decline.length ? { decline } : {}) }),
  /** DECISION #64: store a whole pasted list of NEW guests; nothing is seated until the next solve. */
  importGuests: (weddingId: string, guests: Guest[]) => post<{ imported: number; confirmed: number; pending: number; declined: number; households: number }>('/seating/import', { weddingId, guests }),
  /** #65 G1: the demo wedding, read-only, no account needed. */
  demo: () => post<WeddingState>('/seating/demo', {}),
  weddings: () => post<{ weddings: WeddingSummary[] }>('/seating/weddings', {}),
  createWedding: (name: string | undefined, hall: { tableCount: number; seatsPerTable: number }) =>
    post<{ weddingId: string; weddingName: string; planVersion: string; tables: number; seatsPerTable: number }>('/seating/wedding', { name, ...hall }),
};
