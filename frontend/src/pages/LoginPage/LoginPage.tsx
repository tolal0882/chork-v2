import { useEffect, useRef, useState, type PointerEvent } from 'react';
import authCss from '../../styles/auth.css?inline';
import { Ambient } from './components/Ambient';
import { Brand, BrandMark } from './components/Brand';
import { GoogleDialog } from './components/GoogleDialog';
import { ForgotScreen } from './screens/ForgotScreen';
import { LoginScreen } from './screens/LoginScreen';
import { RegisterScreen } from './screens/RegisterScreen';
import { ResetScreen } from './screens/ResetScreen';
import { VerifyScreen } from './screens/VerifyScreen';
import { MobileLogin } from './mobile/MobileLogin';
import { useAuthScreen } from './useAuthScreen';
import { emailOK, phoneDigits } from './validation';

/** Phones: narrow screens, plus phones turned sideways (short and touch-driven). */
const PHONE_QUERY = '(max-width: 767px), (max-height: 500px) and (pointer: coarse)';

const DEFAULT_MASKS = { email: 'yo•••@example.com', phone: '+855 •• ••• 482' };

function maskEmail(email: string): string {
  const [name, domain] = email.trim().split('@');
  return `${name.slice(0, 2)}${'•'.repeat(Math.min(3, Math.max(1, name.length - 2)))}@${domain}`;
}

/** The sign-in, register, recovery and verification screens. */
export function LoginPage() {
  const screen = useAuthScreen();
  const [googleOpen, setGoogleOpen] = useState(false);
  const [recoveryFlow, setRecoveryFlow] = useState(false);
  const [masks, setMasks] = useState(DEFAULT_MASKS);
  const [toasts, setToasts] = useState<{ id: number; message: string }[]>([]);
  const toastId = useRef(0);
  const cardRef = useRef<HTMLDivElement>(null);
  const [phone, setPhone] = useState(() => matchMedia(PHONE_QUERY).matches);

  useEffect(() => {
    const query = matchMedia(PHONE_QUERY);
    const sync = () => setPhone(query.matches);
    query.addEventListener('change', sync);
    return () => query.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    document.documentElement.lang = 'en';
    const meta = document.querySelector('meta[name="theme-color"]');
    const previous = meta?.getAttribute('content');
    meta?.setAttribute('content', phone && screen === 'login' ? '#f3f6fb' : '#071120');
    return () => {
      if (previous) meta?.setAttribute('content', previous);
    };
  }, [phone, screen]);

  const notify = (message: string) => {
    const id = ++toastId.current;
    setToasts((current) => [...current, { id, message }]);
    setTimeout(() => setToasts((current) => current.filter((toast) => toast.id !== id)), 4200);
  };

  const onRecovery = ({ email, phone }: { email: string; phone: string }) => {
    setRecoveryFlow(true);
    const digits = phoneDigits(phone);
    setMasks({
      email: emailOK(email) ? maskEmail(email) : DEFAULT_MASKS.email,
      phone: digits ? `+855 •• ••• ${digits.slice(-3).padStart(3, '•')}` : DEFAULT_MASKS.phone,
    });
  };

  /* A soft light that follows the pointer across the glass card. */
  const onCardPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!matchMedia('(pointer:fine)').matches || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    cardRef.current.style.setProperty('--shine-x', `${((event.clientX - rect.left) / rect.width) * 100}%`);
    cardRef.current.style.setProperty('--shine-y', `${((event.clientY - rect.top) / rect.height) * 100}%`);
  };

  if (phone && screen === 'login') return <MobileLogin />;

  return (
    <>
      <style>{authCss}</style>
      <a className="skip-link" href="#authMain">
        Skip to authentication form
      </a>
      <Ambient />

      <main className="auth-layout" id="authMain">
        <section className="story" aria-labelledby="brandTitle">
          <Brand titleId="brandTitle" />
          <div className="story-copy">
            <span className="overline">
              <i /> Phnom Penh · Intelligence active
            </span>
            <h1>
              Navigate Smarter.
              <br />
              <em>Stay Safer.</em>
            </h1>
            <p>Predict floods. Avoid gridlock. Find safer routes before the storm reshapes your journey.</p>
          </div>
          <div className="route-pulse">
            <div className="route-icon" aria-hidden="true">
              <span />
            </div>
            <div>
              <small>DRY CORRIDOR</small>
              <b>Monivong → Norodom</b>
            </div>
            <span className="route-status">CLEAR</span>
          </div>
          <div className="story-foot">
            <span>35 road segments monitored</span>
            <span>•</span>
            <span>Forecast horizon +60 min</span>
          </div>
        </section>

        <section className="auth-zone">
          <header className="mobile-brand">
            <a className="brand" href="#login" aria-label="Chrok sign in">
              <BrandMark height={36} />
            </a>
            <span className="secure-pill">
              <i /> Demo access
            </span>
          </header>

          <div className="glass-card" id="authCard" ref={cardRef} onPointerMove={onCardPointerMove}>
            <div className="glass-shine" aria-hidden="true" />
            <LoginScreen active={screen === 'login'} onGoogle={() => setGoogleOpen(true)} />
            <RegisterScreen
              active={screen === 'register'}
              onGoogle={() => setGoogleOpen(true)}
              onLegal={(name) => notify(`${name} are not connected in this prototype.`)}
            />
            <ForgotScreen active={screen === 'forgot'} onRequested={onRecovery} />
            <VerifyScreen
              channel="email"
              active={screen === 'verify-email'}
              masked={masks.email}
              recoveryFlow={recoveryFlow}
              onResend={() => notify('No code was sent — delivery requires backend integration.')}
            />
            <VerifyScreen
              channel="phone"
              active={screen === 'verify-phone'}
              masked={masks.phone}
              recoveryFlow={recoveryFlow}
              onResend={() => notify('No code was sent — delivery requires backend integration.')}
            />
            <ResetScreen active={screen === 'reset'} />
          </div>
          <footer className="auth-foot">
            <span>© 2026 Chrok</span>
            <span>Encrypted transport</span>
            <span>Phnom Penh, Cambodia</span>
          </footer>
        </section>
      </main>

      <div className="toast-region" id="toastRegion" aria-live="polite">
        {toasts.map((toast) => (
          <div className="toast" key={toast.id}>
            {toast.message}
          </div>
        ))}
      </div>
      <GoogleDialog open={googleOpen} onClose={() => setGoogleOpen(false)} />
    </>
  );
}
