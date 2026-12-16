import type { Session } from './session';

export interface AuthResult {
  ok: boolean;
  /** 'backend_required' while only the demo adapter exists. */
  code?: string;
  session?: Session;
}

export interface SignInCredentials {
  method: 'email' | 'phone';
  identifier: string;
  secret: string;
}

/** What a real backend adapter must implement. */
export interface AuthAdapter {
  signIn(credentials: SignInCredentials): Promise<AuthResult>;
  register(details: { email: string; phone: string }): Promise<AuthResult>;
  requestRecovery(target: { method: 'email' | 'phone'; target: string }): Promise<AuthResult>;
  verifyCode(payload: { code: string }): Promise<AuthResult>;
  resetPassword(payload: { secret: string }): Promise<AuthResult>;
  signInWithGoogle(): Promise<AuthResult>;
}
