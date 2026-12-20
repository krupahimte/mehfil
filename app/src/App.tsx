// Routes (#50.3): / opens the seeded Patil wedding (the default demo state, HANDOVER §6/§12); /w/:weddingId opens any
// wedding the caller is a member of; /new starts a new one.
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { NewWeddingPage } from './pages/NewWeddingPage';
import { SeatingPage } from './pages/SeatingPage';

export const DEMO_WEDDING = 'W-DEMO';

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Navigate to={`/w/${DEMO_WEDDING}`} replace />} />
        <Route path="/new" element={<NewWeddingPage />} />
        <Route path="/w/:weddingId" element={<SeatingPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
