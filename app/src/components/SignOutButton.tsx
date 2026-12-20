// "Sign out" in the header of the signed-in pages (#65 G2). Nothing to show when sign-in is off (local development).
import { useNavigate } from 'react-router';
import { authEnabled, currentSession, signOut } from '../lib/auth';

export function SignOutButton() {
  const navigate = useNavigate();
  const s = currentSession();
  if (!authEnabled || !s) return null;
  return (
    <button
      type="button"
      title={`Signed in as ${s.username}`}
      onClick={() => {
        signOut();
        navigate('/', { replace: true });
      }}
      className="cursor-pointer border-0 bg-transparent p-0 text-sm text-ink-2 hover:text-gold-text focus-visible:outline-2 focus-visible:outline-focus"
    >
      Sign out
    </button>
  );
}
