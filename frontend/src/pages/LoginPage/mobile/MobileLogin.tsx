import { useState } from 'react';
import mobileCss from './mobileLogin.css?inline';
import { authService } from '../../../services/authService';
import { useDelayedSubmit } from '../useForm';
import { emailOK, MESSAGES, phoneOK } from '../validation';

const BASE = import.meta.env.BASE_URL;
const icon = { width: 20, height: 20, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const;

/** Phone layout of the sign-in screen (from the "Phone log in" design mockup). */
export function MobileLogin() {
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

  const guest = () => authService.startSession({ mode: 'demo', startedAt: new Date().toISOString() });

  return (
    <>
      <style>{mobileCss}</style>
      <main className="m-login" id="authMain">
        <div className="m-map">
          <img src={`${BASE}login-map.svg`} alt="Map of the route with streets coloured by flood depth" />
        </div>
        <div className="m-brand">
          <img src={`${BASE}chrok-logo.png`} alt="CHROK" width={115} height={57} />
          <p>See flooded streets before you ride.</p>
        </div>
        <form className="m-form" onSubmit={submit} noValidate>
          <h1>Log in</h1>
          <label className="m-field">
            <span className="m-label">Email or phone</span>
            <span className={`m-input${errors.identifier ? ' bad' : ''}`}>
              <svg {...icon}><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></svg>
              <input type="text" inputMode="email" autoComplete="username" placeholder="you@example.com" aria-label="Email or phone" aria-invalid={Boolean(errors.identifier)} value={identifier} onChange={(e) => setIdentifier(e.target.value)} />
            </span>
            {errors.identifier && <span className="m-err">{errors.identifier}</span>}
          </label>
          <label className="m-field">
            <span className="m-label">Password</span>
            <span className={`m-input${errors.password ? ' bad' : ''}`}>
              <svg {...icon}><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>
              <input type={shown ? 'text' : 'password'} autoComplete="current-password" placeholder="Your password" aria-label="Password" aria-invalid={Boolean(errors.password)} value={password} onChange={(e) => setPassword(e.target.value)} />
              <button className="m-eye" type="button" aria-label={shown ? 'Hide password' : 'Show password'} onClick={() => setShown((v) => !v)}>
                <svg {...icon}>
                  {shown ? <path d="M3 3l18 18M10.6 6.1A9.8 9.8 0 0 1 12 6c6.5 0 10 6 10 6a17 17 0 0 1-3.2 3.9M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a9.7 9.7 0 0 0 4.3-1" /> : <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>}
                </svg>
              </button>
            </span>
            {errors.password && <span className="m-err">{errors.password}</span>}
          </label>
          <div className="m-forgot"><a href="#forgot">Forgot password?</a></div>
          <button className="m-primary" type="submit" disabled={loading}>{loading ? 'Logging in…' : 'Log in'}</button>
          {status && <p className="m-status" role="status">{status}</p>}
          <div className="m-or"><span />or<span /></div>
          <button className="m-guest" type="button" onClick={guest}>Continue as guest</button>
        </form>
        <div className="m-new">New to CHROK? <a href="#register">Create account</a></div>
      </main>
    </>
  );
}
