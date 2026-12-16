import { CONFIG } from '../../config';
import type { AuthAdapter, AuthResult } from '../authTypes';

async function postJson<T extends AuthResult>(path: string, body: unknown): Promise<T> {
  try {
    const res = await fetch(`${CONFIG.apiBaseUrl}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return (await res.json()) as T;
  } catch {
    return { ok: false, code: 'network_error' } as T;
  }
}

/** Live backend auth adapter talking to the Rust Axum API on Railway. */
export const apiAuth: AuthAdapter = {
  async signIn(credentials) {
    const data = await postJson<AuthResult & { access_token?: string }>('/auth/login', credentials);
    if (data.ok) {
      return { ok: true, session: { mode: 'user', startedAt: new Date().toISOString() } };
    }
    return { ok: false, code: data.code || 'invalid_credentials' };
  },
  async register(details) {
    return postJson('/auth/register', details);
  },
  async requestRecovery(target) {
    return postJson('/auth/recover', target);
  },
  async verifyCode(payload) {
    return postJson('/auth/verify', payload);
  },
  async resetPassword(payload) {
    return postJson('/auth/reset', payload);
  },
  async signInWithGoogle() {
    return { ok: false, code: 'backend_required' };
  },
};
