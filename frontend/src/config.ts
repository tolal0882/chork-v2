const apiBaseUrl = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');

/**
 * Frontend configuration. Set VITE_API_URL to your Railway backend URL
 * (e.g. https://chrok-backend.up.railway.app) to switch from demo mode to the live API.
 */
export const CONFIG = {
  apiBaseUrl,
  authProvider: apiBaseUrl ? ('api' as const) : ('demo' as const),
};
