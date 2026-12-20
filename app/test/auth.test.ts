// Sign-up and sign-in against Cognito's API (#65 G2), with fetch stubbed: the requests Mehfil sends, the session it
// keeps, the token refresh, and the messages a family reads. The real Cognito round trip needs a deploy.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Call = { url: string; target: string; body: Record<string, unknown> };
let calls: Call[];
let replies: [number, unknown][];

async function load() {
  vi.resetModules();
  vi.stubEnv('VITE_USER_POOL_ID', 'ap-south-1_TEST');
  vi.stubEnv('VITE_USER_POOL_CLIENT_ID', 'client-test');
  return import('../src/lib/auth');
}

beforeEach(() => {
  calls = [];
  replies = [];
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    calls.push({ url, target: String((init.headers as Record<string, string>)['x-amz-target']), body: JSON.parse(String(init.body)) });
    const [status, body] = replies.shift() ?? [200, {}];
    return new Response(JSON.stringify(body), { status });
  });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const tokens = (expiresIn = 3600) => ({ AuthenticationResult: { IdToken: 'id-1', RefreshToken: 'refresh-1', ExpiresIn: expiresIn } });

describe('auth (#65 G2)', () => {
  it('off without the pool settings (local development): nothing is sent', async () => {
    vi.resetModules();
    const a = await import('../src/lib/auth');
    expect(a.authEnabled).toBe(false);
    expect(a.ownWeddingPath()).toBe('/weddings');
    await expect(a.signIn('x', 'y')).rejects.toMatchObject({ code: 'AUTH_OFF' });
    expect(calls).toEqual([]);
  });

  it('sign-up uses the lowercased email as the username and sends it as the email attribute', async () => {
    const a = await load();
    expect(await a.signUp('  Meera.Gill@Example.com ', 'Password1234')).toBe('meera.gill@example.com');
    expect(calls[0]).toMatchObject({
      url: 'https://cognito-idp.ap-south-1.amazonaws.com/',
      target: 'AWSCognitoIdentityProviderService.SignUp',
      body: { ClientId: 'client-test', Username: 'meera.gill@example.com', Password: 'Password1234', UserAttributes: [{ Name: 'email', Value: 'meera.gill@example.com' }] },
    });
  });

  it('sign-in keeps the session; ownWeddingPath then skips sign-up; sign-out forgets it', async () => {
    const a = await load();
    expect(a.ownWeddingPath()).toBe('/signin?mode=signup&next=%2Fweddings');
    replies.push([200, tokens()]);
    await a.signIn('Patil', 'pw');
    expect(calls[0]!.body).toMatchObject({ AuthFlow: 'USER_PASSWORD_AUTH', AuthParameters: { USERNAME: 'patil', PASSWORD: 'pw' } });
    expect(await a.idToken()).toBe('id-1');
    expect(calls).toHaveLength(1);
    expect(a.ownWeddingPath()).toBe('/weddings');
    a.signOut();
    expect(await a.idToken()).toBeNull();
  });

  it('refreshes a token with under a minute left, keeping the refresh token', async () => {
    const a = await load();
    replies.push([200, tokens(30)], [200, { AuthenticationResult: { IdToken: 'id-2', ExpiresIn: 3600 } }]);
    await a.signIn('patil', 'pw');
    expect(await a.idToken()).toBe('id-2');
    expect(calls[1]!.body).toMatchObject({ AuthFlow: 'REFRESH_TOKEN_AUTH', AuthParameters: { REFRESH_TOKEN: 'refresh-1' } });
    expect(a.currentSession()).toMatchObject({ idToken: 'id-2', refreshToken: 'refresh-1' });
  });

  it('a failed refresh signs out instead of sending a dead token', async () => {
    const a = await load();
    replies.push([200, tokens(30)], [400, { __type: 'NotAuthorizedException', message: 'Refresh Token has expired' }]);
    await a.signIn('patil', 'pw');
    expect(await a.idToken()).toBeNull();
    expect(a.currentSession()).toBeNull();
  });

  it('Cognito errors become plain messages; the code is kept for the page to act on', async () => {
    const a = await load();
    replies.push([400, { __type: 'com.amazonaws#UsernameExistsException', message: 'User already exists' }]);
    await expect(a.signUp('a@b.co', 'Password1234')).rejects.toMatchObject({ code: 'UsernameExistsException', message: 'There’s already an account with this email. Sign in instead.' });
    replies.push([400, { __type: 'UserNotConfirmedException', message: 'User is not confirmed.' }]);
    await expect(a.signIn('a@b.co', 'x')).rejects.toMatchObject({ code: 'UserNotConfirmedException' });
    replies.push([400, { __type: 'SomethingNew', message: 'Cognito says so' }]);
    await expect(a.resendCode('a@b.co')).rejects.toMatchObject({ message: 'Cognito says so' });
  });

  it('confirm and reset send the code trimmed, to the right actions', async () => {
    const a = await load();
    await a.confirmSignUp('a@b.co', ' 123456 ');
    await a.forgotPassword('A@B.co');
    await a.resetPassword('a@b.co', '654321', 'Password1234');
    expect(calls.map((c) => c.target.split('.').pop())).toEqual(['ConfirmSignUp', 'ForgotPassword', 'ConfirmForgotPassword']);
    expect(calls[0]!.body).toMatchObject({ Username: 'a@b.co', ConfirmationCode: '123456' });
    expect(calls[1]!.body).toMatchObject({ Username: 'a@b.co' });
    expect(calls[2]!.body).toMatchObject({ Username: 'a@b.co', ConfirmationCode: '654321', Password: 'Password1234' });
  });
});
