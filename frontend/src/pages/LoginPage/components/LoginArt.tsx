import { useSyncExternalStore } from 'react';
import type { ThemeName } from '../../../lib/map/constants';

const BASE = import.meta.env.BASE_URL;

/** Must match the "mobile portrait" media query in mobileLogin.css. */
const MOBILE_QUERY = '(max-width: 767px) and (orientation: portrait)';
const mobileMedia = typeof matchMedia === 'function' ? matchMedia(MOBILE_QUERY) : null;

function subscribe(listener: () => void): () => void {
  mobileMedia?.addEventListener('change', listener);
  return () => mobileMedia?.removeEventListener('change', listener);
}

const isMobile = () => mobileMedia?.matches ?? false;

/**
 * Login background: a still scene with a transparent, self-animating layer stacked exactly on top.
 * Only the pair for the current layout and theme is rendered, so only that pair loads.
 */
export function LoginArt({ theme }: { theme: ThemeName }) {
  const mobile = useSyncExternalStore(subscribe, isMobile);
  const name = `${mobile ? 'mobile' : 'desktop'}-${theme === 'dark' ? 'night' : 'day'}`;

  return (
    <div className="login-art" aria-hidden="true">
      <img className="login-art-scene" src={`${BASE}login/${name}-scene.svg`} alt="" aria-hidden="true" draggable={false} />
      <img className="login-art-motion" src={`${BASE}login/${name}-motion.svg`} alt="" aria-hidden="true" draggable={false} />
    </div>
  );
}
