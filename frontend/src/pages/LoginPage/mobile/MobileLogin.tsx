import { useState } from 'react';
import { authService } from '../../../services/authService';
import { useDelayedSubmit } from '../useForm';
import { emailOK, MESSAGES, phoneOK } from '../validation';

const LOGO_PATH =
  'M1.01328e-06 10.7727L18.5812 0.0649356L37.1623 10.7727V17.2289L18.5812 6.5211L1.01328e-06 17.2289V10.7727ZM1.01328e-06 19.276H17.164V24.9448H5.8263V42.1088H17.164V47.7776H1.01328e-06V19.276ZM19.9984 19.276H25.6672V30.7711H31.336V19.276H37.1623V47.7776H31.336V36.4399H25.6672V47.7776H19.9984V19.276ZM39.9968 19.276H57.0032V30.7711H51.3344V24.9448H45.6656V30.7711H51.3344V36.4399H45.6656V47.7776H39.9968V19.276ZM51.3344 36.4399H57.0032V47.7776H51.3344V36.4399ZM59.8377 19.276H77.0016V47.7776H59.8377V19.276ZM65.5065 24.9448V42.1088H71.1753V24.9448H65.5065ZM79.836 19.276H85.5049V30.7711H91.1737V36.4399H85.5049V47.7776H79.836V19.276ZM91.1737 19.276H96.8425V30.7711H91.1737V19.276ZM91.1737 36.4399H96.8425V47.7776H91.1737V36.4399Z';

/** CHROK wordmark from the Figma card; takes its colour from CSS so it follows day / night. */
export function ChrokLogo({ className = 'm-logo' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 97 48" role="img" aria-label="CHROK">
      <path d={LOGO_PATH} fill="currentColor" fillRule="evenodd" />
    </svg>
  );
}
const icon = {
  width: 20,
  height: 20,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.7,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
} as const;

interface MobileLoginProps {
  onGuest?: () => void;
}

/** Sign-in card, used on every screen size (desktop, tablet, phone portrait and landscape). */
export function MobileLogin({ onGuest }: MobileLoginProps) {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [shown, setShown] = useState(false);
  const [errors, setErrors] = useState<{ identifier?: string; password?: string }>({});
  const [status, setStatus] = useState('');
  const { loading, run } = useDelayedSubmit();

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const value = identifier.trim();
    const method = emailOK(value) ? 'email' : phoneOK(value) ? 'phone' : null;
    const next = {
      identifier: method ? undefined : 'Enter a valid email or phone number.',
      password: password ? undefined : MESSAGES.password,
    };
    setErrors(next);
    if (!method || !password) return;
    const credentials = { method, identifier: value, secret: password } as const;
    setPassword('');
    run(async () => {
      const result = await authService.signIn(credentials);
      if (result.ok && result.session) {
        setStatus('Signed in. Opening Chrok…');
        const { session } = result;
        setTimeout(() => authService.startSession(session), 450);
      } else {
        setStatus('Sign-in failed. Check your details and try again.');
      }
    });
  };

  const guest = () => {
    if (onGuest) onGuest();
    else authService.startSession({ mode: 'demo', startedAt: new Date().toISOString() });
  };

  return (
    <main className="m-login" id="authMain">
        <aside className="m-info" aria-label="Chrok features">
          <ChrokLogo />
          <p className="m-info-tag">See flooded streets before you ride.</p>
          <div className="m-card-sep" aria-hidden="true" />
          <div className="m-info-row">
            <span className="m-info-ic" aria-hidden="true">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#0063fc" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M2 7c1.7-1.3 3.3-1.3 5 0s3.3 1.3 5 0 3.3-1.3 5 0 3.3 1.3 5 0" />
                <path d="M2 12c1.7-1.3 3.3-1.3 5 0s3.3 1.3 5 0 3.3-1.3 5 0 3.3 1.3 5 0" />
                <path d="M2 17c1.7-1.3 3.3-1.3 5 0s3.3 1.3 5 0 3.3-1.3 5 0 3.3 1.3 5 0" />
              </svg>
            </span>
            Street-level flood depth
          </div>
          <div className="m-info-row">
            <span className="m-info-ic" aria-hidden="true">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#0063fc" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="9" />
                <path d="M12 7v5l3 2" />
              </svg>
            </span>
            Forecast up to 60 min
          </div>
          <div className="m-info-row">
            <span className="m-info-ic" aria-hidden="true">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#0063fc" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 3 3 10.5l7.5 3 3 7.5z" />
                <path d="m10.5 13.5 4-4" />
              </svg>
            </span>
            Routes that keep you dry
          </div>
        </aside>

        <section className="m-card" aria-labelledby="mobileLoginTitle">
          <div className="m-brand">
            <ChrokLogo />
            <p>See flooded streets before you ride.</p>
          </div>
          <form className="m-form" onSubmit={submit} noValidate>
            <div className="m-head">
              <div className="m-head-row">
                <h1 id="mobileLoginTitle">Log in</h1>
                <a className="m-forgot-inline" href="#forgot">Forgot password?</a>
              </div>
            </div>
            <label className="m-field">
              <span className="m-label">Email or phone</span>
              <span className={`m-input${errors.identifier ? ' bad' : ''}`}>
                <input
                  type="text"
                  inputMode="email"
                  autoComplete="username"
                  placeholder="you@example.com"
                  aria-label="Email or phone"
                  aria-invalid={Boolean(errors.identifier)}
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                />
              </span>
              {errors.identifier && <span className="m-err">{errors.identifier}</span>}
            </label>
            <div className="m-field">
              <div className="m-label-row">
                <label className="m-label" htmlFor="mLoginPassword">Password</label>
                <a href="#forgot">Forgot password?</a>
              </div>
              <span className={`m-input${errors.password ? ' bad' : ''}`}>
                <input
                  id="mLoginPassword"
                  type={shown ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Your password"
                  aria-label="Password"
                  aria-invalid={Boolean(errors.password)}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button className="m-eye" type="button" aria-label={shown ? 'Hide password' : 'Show password'} onClick={() => setShown((v) => !v)}>
                  <svg {...icon}>
                    {shown ? (
                      <path d="M3 3l18 18M10.6 6.1A9.8 9.8 0 0 1 12 6c6.5 0 10 6 10 6a17 17 0 0 1-3.2 3.9M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a9.7 9.7 0 0 0 4.3-1" />
                    ) : (
                      <>
                        <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
                        <circle cx="12" cy="12" r="3" />
                      </>
                    )}
                  </svg>
                </button>
              </span>
              {errors.password && <span className="m-err">{errors.password}</span>}
            </div>
            <button className="m-primary" type="submit" disabled={loading}>
              {loading ? 'Logging in…' : 'Log in'}
            </button>
            {status && (
              <p className="m-status" role="status">
                {status}
              </p>
            )}
            <button className="m-guest" type="button" onClick={guest}>
              Continue as guest
            </button>
            <div className="m-new">
              New to CHROK? <a href="#register">Create account</a>
            </div>
          </form>
      </section>
    </main>
  );
}
