// /signin (DECISION #65 G2): make an account, sign in, or reset a password, in Mehfil's own look.
// ?mode=signup|signin  ?next=/path (where to go after; only paths inside the app are followed).
import { type FormEvent, type ReactNode, useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { Button } from '../components/Button';
import { AuthError, authEnabled, confirmSignUp, forgotPassword, resendCode, resetPassword, signIn, signUp } from '../lib/auth';

type Step = 'signin' | 'signup' | 'confirm' | 'forgot' | 'reset';

const INPUT =
  'h-12 rounded-xl border border-rule bg-paper-2 px-4 text-lg text-ink placeholder:text-muted focus-visible:outline-2 focus-visible:outline-focus';
const LINK = 'cursor-pointer border-0 bg-transparent p-0 text-gold-text underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-focus';
const PASSWORD_RULE = 'At least 12 characters, with a capital letter, a small letter and a number.';

const TITLES: Record<Step, [string, string]> = {
  signup: ['Plan your own wedding.', 'Make an account with your email. We’ll send a code to check it’s yours.'],
  signin: ['Welcome back.', 'Sign in to open your weddings.'],
  confirm: ['Check your email.', 'We sent a six-digit code. It can take a minute; look in spam too.'],
  forgot: ['Forgot your password?', 'Type your email and we’ll send a code to set a new one.'],
  reset: ['Set a new password.', 'Type the code from the email and your new password.'],
};

/** Only follow `next` inside the app, never to another site. */
function safeNext(raw: string | null): string {
  return raw && raw.startsWith('/') && !raw.startsWith('//') ? raw : '/weddings';
}

export function SignInPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const next = safeNext(params.get('next'));
  const [step, setStep] = useState<Step>(params.get('mode') === 'signup' ? 'signup' : 'signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    document.title = `${step === 'signup' ? 'Make an account' : 'Sign in'} · Mehfil`;
  }, [step]);

  if (!authEnabled) return <Navigate to={next} replace />;

  const go = (s: Step) => {
    setStep(s);
    setError(null);
    setInfo(null);
    setCode('');
  };

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      await fn();
    } catch (e) {
      if (e instanceof AuthError && e.code === 'UserNotConfirmedException') {
        // Made an account earlier but never typed the code: send a fresh one and ask for it.
        await resendCode(email).catch(() => undefined);
        setStep('confirm');
        setInfo('This account isn’t confirmed yet. We sent a new code to your email.');
      } else setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      if (step === 'signin') {
        await signIn(email, password);
        navigate(next, { replace: true });
      } else if (step === 'signup') {
        setEmail(await signUp(email, password));
        setStep('confirm');
      } else if (step === 'confirm') {
        await confirmSignUp(email, code);
        if (!password) {
          go('signin');
          setInfo('Your account is confirmed. Sign in to carry on.');
          return;
        }
        await signIn(email, password);
        navigate(next, { replace: true });
      } else if (step === 'forgot') {
        setEmail(await forgotPassword(email));
        setStep('reset');
      } else {
        await resetPassword(email, code, password);
        await signIn(email, password);
        navigate(next, { replace: true });
      }
    });
  };

  const [title, lead] = TITLES[step];
  const showEmail = step === 'signin' || step === 'signup' || step === 'forgot';
  const showPassword = step === 'signin' || step === 'signup' || step === 'reset';
  const showCode = step === 'confirm' || step === 'reset';
  const action = { signin: 'Sign in', signup: 'Make my account', confirm: 'Confirm and sign in', forgot: 'Send the code', reset: 'Save and sign in' }[step];

  return (
    <div className="mx-auto max-w-[1360px] px-5 pb-24 sm:px-10">
      <header className="flex items-center justify-between py-6">
        <Link to="/" className="font-display text-2xl text-ink no-underline focus-visible:outline-2 focus-visible:outline-focus">
          Mehfil
        </Link>
        <Link to="/demo" className="text-sm text-ink-2 no-underline hover:text-gold-text focus-visible:outline-2 focus-visible:outline-focus">
          See the demo wedding
        </Link>
      </header>

      <section className="max-w-[36rem] pt-10">
        <h1 className="text-[clamp(2.75rem,5vw+1rem,5.25rem)]">{title}</h1>
        <p className="mt-4 text-[clamp(1.125rem,0.35vw+1rem,1.375rem)] text-ink-2">{lead}</p>

        <form onSubmit={submit} className="mt-10 grid gap-6" noValidate>
          {showEmail && (
            <Field label={step === 'signin' ? 'Email (or demo username)' : 'Email'}>
              <input
                type={step === 'signin' ? 'text' : 'email'}
                autoComplete={step === 'signin' ? 'username' : 'email'}
                inputMode="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={INPUT}
              />
            </Field>
          )}
          {step === 'confirm' && (
            <p className="m-0 text-ink-2">
              Sent to <strong className="font-semibold text-ink">{email}</strong>.
            </p>
          )}
          {showCode && (
            <Field label="Code from the email">
              <input
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]*"
                maxLength={6}
                required
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                className={`${INPUT} max-w-[12rem] tracking-[0.3em] tabular-nums`}
              />
            </Field>
          )}
          {showPassword && (
            <Field label={step === 'reset' ? 'New password' : 'Password'} hint={step === 'signin' ? undefined : PASSWORD_RULE}>
              <input
                type="password"
                autoComplete={step === 'signin' ? 'current-password' : 'new-password'}
                required
                minLength={step === 'signin' ? undefined : 12}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={INPUT}
              />
            </Field>
          )}

          <div className="min-h-6" aria-live="polite">
            {error && (
              <p role="alert" className="m-0 text-error-ink">
                {error}
              </p>
            )}
            {info && <p className="m-0 text-ink-2">{info}</p>}
          </div>

          <div>
            <Button type="submit" disabled={busy}>
              {busy ? 'One moment…' : action}
            </Button>
          </div>
        </form>

        <div className="mt-8 grid gap-3 text-ink-2">
          {step === 'signin' && (
            <>
              <p className="m-0">
                New to Mehfil?{' '}
                <button type="button" className={LINK} onClick={() => go('signup')}>
                  Make an account
                </button>
              </p>
              <p className="m-0">
                <button type="button" className={LINK} onClick={() => go('forgot')}>
                  Forgot your password?
                </button>
              </p>
            </>
          )}
          {step === 'signup' && (
            <p className="m-0">
              Already have an account?{' '}
              <button type="button" className={LINK} onClick={() => go('signin')}>
                Sign in
              </button>
            </p>
          )}
          {step === 'confirm' && (
            <p className="m-0">
              No email?{' '}
              <button type="button" className={LINK} onClick={() => void run(async () => { await resendCode(email); setInfo('A new code is on its way.'); })}>
                Send another code
              </button>
            </p>
          )}
          {(step === 'forgot' || step === 'reset') && (
            <p className="m-0">
              <button type="button" className={LINK} onClick={() => go('signin')}>
                Back to sign in
              </button>
            </p>
          )}
        </div>
      </section>
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="grid gap-2 text-ink-2">
      <span>{label}</span>
      {children}
      {hint && <span className="text-sm text-muted">{hint}</span>}
    </label>
  );
}
