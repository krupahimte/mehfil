// Routes (#65): / is the gate (the demo or your own); /demo is the Patil wedding read-only with no account; /signin;
// /weddings, /new, /w/:weddingId and its print view need a signed-in family (off locally). All under /app (DECISION #52).
import type { ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router';
import { authEnabled, currentSession, signInPath } from './lib/auth';
import { GatePage } from './pages/GatePage';
import { NewWeddingPage } from './pages/NewWeddingPage';
import { PrintPage } from './pages/PrintPage';
import { WeddingsPage } from './pages/WeddingsPage';
import { SeatingPage } from './pages/SeatingPage';
import { SignInPage } from './pages/SignInPage';

export const DEMO_WEDDING = 'W-DEMO';

/** DECISION #62: the same line as the landing footers; the count is a fresh run of all four suites (87 + 66 + 49 + 5, 2026-12-20). */
export const PROOF_LINE = 'Deterministic solver · independent validator · brute-force verified · 207 tests';

/** #65 G2: a page for signed-in families; anyone else goes to sign-in and comes back. Off in local development. */
function SignedIn({ children }: { children: ReactNode }) {
  const { pathname, search } = useLocation();
  if (authEnabled && !currentSession()) return <Navigate to={signInPath(pathname + search)} replace />;
  return children;
}

export function App() {
  return (
    <BrowserRouter basename="/app">
      <Routes>
        {/* #65 G1: the gate (demo or your own); /demo is the Patil wedding read-only, no account. */}
        <Route path="/" element={<GatePage />} />
        <Route path="/demo" element={<SeatingPage demo />} />
        <Route path="/signin" element={<SignInPage />} />
        <Route path="/new" element={<SignedIn><NewWeddingPage /></SignedIn>} />
        <Route path="/weddings" element={<SignedIn><WeddingsPage /></SignedIn>} />
        <Route path="/w/:weddingId" element={<SignedIn><SeatingPage /></SignedIn>} />
        <Route path="/w/:weddingId/print" element={<SignedIn><PrintPage /></SignedIn>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <footer className="mx-auto max-w-[1360px] border-t border-rule px-5 py-6 text-sm text-muted sm:px-10 print:hidden">
        <p className="m-0">{PROOF_LINE}</p>
      </footer>
    </BrowserRouter>
  );
}
