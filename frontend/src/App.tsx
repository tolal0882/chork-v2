import { lazy, Suspense, useEffect } from 'react';
import { useSession } from './hooks/useSession';
import { readSession } from './services/session';

const loadLoginPage = () => import('./pages/LoginPage/LoginPage').then((module) => ({ default: module.LoginPage }));
/* The map engine is the bulk of the bundle, so it only loads after sign-in. */
const loadMapPage = () => import('./pages/MapPage/MapPage').then((module) => ({ default: module.MapPage }));

/* Start fetching only the active route's chunk immediately without touching MapLibre when signed out. */
if (typeof window !== 'undefined') {
  if (readSession()) void loadMapPage();
  else void loadLoginPage();
}

const LoginPage = lazy(loadLoginPage);
const MapPage = lazy(loadMapPage);

function AppFallback({ label }: { label: string }) {
  const isLight = typeof document !== 'undefined' && document.documentElement.dataset.theme === 'light';
  return (
    <div
      role="status"
      aria-label={label}
      style={{ minHeight: '100dvh', background: isLight ? '#eef3f8' : '#07111e' }}
    />
  );
}

/** Signed out: login page. Signed in: the map. There is no way past login without a session. */
export function App() {
  const session = useSession();

  useEffect(() => {
    /* Drop the login screen's #hash once the app is open. */
    if (session && location.hash) history.replaceState(null, '', location.pathname + location.search);
  }, [session]);

  if (!session) {
    return (
      <Suspense fallback={<AppFallback label="Loading sign in" />}>
        <LoginPage />
      </Suspense>
    );
  }
  return (
    <Suspense fallback={<AppFallback label="Loading Chrok" />}>
      <MapPage />
    </Suspense>
  );
}
