// Sign-up and sign-in (DECISION #65 G2): Mehfil's own form talking straight to Cognito's API, no library.
// The username IS the email, lowercased (the demo users are plain names: patil, mehta). The session (ID token,
// refresh token, expiry) lives in localStorage so a reload stays signed in; api.ts adds the ID token to every call.
// With no VITE_USER_POOL_CLIENT_ID (local development) sign-in is off: the devServer runs as the local demo user.

const POOL_ID = import.meta.env.VITE_USER_POOL_ID as string | undefined;
const CLIENT_ID = import.meta.env.VITE_USER_POOL_CLIENT_ID as string | undefined;

export const authEnabled = Boolean(POOL_ID && CLIENT_ID);
const ENDPOINT = POOL_ID ? `https://cognito-idp.${POOL_ID.split('_')[0]}.amazonaws.com/` : '';
const KEY = 'mehfil.session';

export interface Session {
  username: string;
  idToken: string;
  refreshToken: string;
  /** ms since epoch */
  expiresAt: number;
}

export class AuthError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/** What a family reads for each Cognito error. Unknown codes fall back to Cognito's own message. */
const FRIENDLY: Record<string, string> = {
  NotAuthorizedException: 'That email and password don’t match an account.',
  UserNotFoundException: 'That email and password don’t match an account.',
  UsernameExistsException: 'There’s already an account with this email. Sign in instead.',
  CodeMismatchException: 'That code isn’t right. Check the latest email from Mehfil.',
  ExpiredCodeException: 'That code has expired. Ask for a new one.',
  LimitExceededException: 'Too many tries. Wait a few minutes and try again.',
  TooManyRequestsException: 'Too many tries. Wait a few minutes and try again.',
  TooManyFailedAttemptsException: 'Too many tries. Wait a few minutes and try again.',
  InvalidPasswordException: 'Use at least 12 characters, with a capital letter, a small letter and a number.',
};

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

export async function cognito<T>(action: string, body: Record<string, unknown>): Promise<T> {
  if (!authEnabled) throw new AuthError('AUTH_OFF', 'Sign-in is off in local development.');
  let res: Response;
  try {
    res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/x-amz-json-1.1', 'x-amz-target': `AWSCognitoIdentityProviderService.${action}` },
      body: JSON.stringify({ ClientId: CLIENT_ID, ...body }),
    });
  } catch {
    throw new AuthError('NETWORK', 'Couldn’t reach the sign-in service. Check your connection and try again.');
  }
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const code = String(data.__type ?? 'Unknown').split('#').pop()!;
    // "User is not confirmed" is a NotAuthorizedException-like case with its own code: the caller sends them to the code step.
    throw new AuthError(code, FRIENDLY[code] ?? String(data.message ?? `Sign-in failed (${code}).`));
  }
  return data as T;
}

interface AuthResult {
  AuthenticationResult?: { IdToken: string; RefreshToken?: string; ExpiresIn: number };
  ChallengeName?: string;
}

function save(username: string, r: AuthResult, refreshToken?: string): Session {
  const a = r.AuthenticationResult;
  if (!a) throw new AuthError(r.ChallengeName ?? 'NO_TOKENS', 'This account needs a step Mehfil can’t do yet. Use “Forgot your password?” to set a new one.');
  const s: Session = { username, idToken: a.IdToken, refreshToken: a.RefreshToken ?? refreshToken ?? '', expiresAt: Date.now() + a.ExpiresIn * 1000 };
  localStorage.setItem(KEY, JSON.stringify(s));
  return s;
}

export function currentSession(): Session | null {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Session | null;
    return s && s.idToken && s.refreshToken ? s : null;
  } catch {
    return null;
  }
}

export function signOut(): void {
  localStorage.removeItem(KEY);
}

export async function signIn(rawUsername: string, password: string): Promise<Session> {
  const username = normalizeUsername(rawUsername);
  const r = await cognito<AuthResult>('InitiateAuth', { AuthFlow: 'USER_PASSWORD_AUTH', AuthParameters: { USERNAME: username, PASSWORD: password } });
  return save(username, r);
}

/** Makes the account; Cognito emails a code. Returns the username to confirm. */
export async function signUp(rawEmail: string, password: string): Promise<string> {
  const username = normalizeUsername(rawEmail);
  await cognito('SignUp', { Username: username, Password: password, UserAttributes: [{ Name: 'email', Value: username }] });
  return username;
}

export async function confirmSignUp(username: string, code: string): Promise<void> {
  await cognito('ConfirmSignUp', { Username: username, ConfirmationCode: code.trim() });
}

export async function resendCode(username: string): Promise<void> {
  await cognito('ResendConfirmationCode', { Username: username });
}

export async function forgotPassword(rawEmail: string): Promise<string> {
  const username = normalizeUsername(rawEmail);
  await cognito('ForgotPassword', { Username: username });
  return username;
}

export async function resetPassword(username: string, code: string, password: string): Promise<void> {
  await cognito('ConfirmForgotPassword', { Username: username, ConfirmationCode: code.trim(), Password: password });
}

/** The ID token for the API, refreshed when it has under a minute left. null when signed out (or the refresh failed). */
export async function idToken(): Promise<string | null> {
  const s = currentSession();
  if (!s) return null;
  if (s.expiresAt - Date.now() > 60_000) return s.idToken;
  try {
    const r = await cognito<AuthResult>('InitiateAuth', { AuthFlow: 'REFRESH_TOKEN_AUTH', AuthParameters: { REFRESH_TOKEN: s.refreshToken } });
    return save(s.username, r, s.refreshToken).idToken;
  } catch {
    signOut();
    return null;
  }
}

/** Where to send someone to sign in, coming back to `next` afterwards. */
export function signInPath(next: string, mode: 'signin' | 'signup' = 'signin'): string {
  return `/signin?mode=${mode}&next=${encodeURIComponent(next)}`;
}

/** "Plan your own wedding": straight to your weddings when signed in (or when sign-in is off), else to sign-up. */
export function ownWeddingPath(): string {
  return !authEnabled || currentSession() ? '/weddings' : signInPath('/weddings', 'signup');
}
