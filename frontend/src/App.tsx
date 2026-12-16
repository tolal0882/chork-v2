import { lazy, Suspense, useEffect } from 'react';
import { useSession } from './hooks/useSession';
import { LoginPage } from './pages/LoginPage/LoginPage';

/* The map engine is the bulk of the bundle, so it only loads after sign-in. */
const MapPage = lazy(() => import('./pages/MapPage/MapPage').then((module) => ({ default: module.MapPage })));

/** Signed out: login page. Signed in: the map. There is no way past login without a session. */
export function App() {
  const session = useSession();

  useEffect(() => {
    /* Drop the login screen's #hash once the app is open. */
    if (session && location.hash) history.replaceState(null, '', location.pathname + location.search);
  }, [session]);

  if (!session) return <LoginPage />;
  return (
    <Suspense fallback={<div role="status" aria-label="Loading Chrok" style={{ minHeight: '100dvh', background: '#0A1322' }} />}>
      <MapPage />
    </Suspense>
  );
}
