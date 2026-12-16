import { useEffect, useState } from 'react';
import mobileCss from './mobile/mobileLogin.css?inline';
import { GoogleDialog } from './components/GoogleDialog';
import { MobileLogin } from './mobile/MobileLogin';
import { ForgotScreen } from './screens/ForgotScreen';
import { RegisterScreen } from './screens/RegisterScreen';
import { ResetScreen } from './screens/ResetScreen';
import { VerifyScreen } from './screens/VerifyScreen';
import { useAuthScreen } from './useAuthScreen';
import { emailOK, phoneDigits } from './validation';

const BASE = import.meta.env.BASE_URL;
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

  useEffect(() => {
    document.documentElement.lang = 'en';
    const meta = document.querySelector('meta[name="theme-color"]');
    const previous = meta?.getAttribute('content');
    meta?.setAttribute('content', '#f3f6fb');
    return () => {
      if (previous) meta?.setAttribute('content', previous);
    };
  }, [screen]);

  const notify = (message: string) => {
    const id = Date.now();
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

  if (screen === 'login') return <MobileLogin />;

  return (
    <>
      <style>{mobileCss}</style>
      <div className="m-bg" aria-hidden="true">
        <picture className="m-bg-pic">
          <source media="(min-width: 768px), (orientation: landscape)" srcSet={`${BASE}login-map-wide.svg`} />
          <img className="m-bg-map" src={`${BASE}login-map.svg`} alt="" />
        </picture>
        <div className="m-bg-tint" />
        <div className="m-pill warn">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#7a3c06" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 3 2 20h20z" />
            <path d="M12 10v4M12 17v.5" />
          </svg>
          <span>26 cm</span>
        </div>
        <div className="m-pill safe">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#16a34a" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m4 12 5 5L20 6" />
          </svg>
          <span>7 cm</span>
        </div>
        <div className="m-orb blue" />
        <div className="m-orb teal" />
      </div>

      <main className="m-login" id="authMain">
        <section className="m-card m-card-auth">
          <div className="m-brand">
            <img src={`${BASE}chrok-logo.png`} alt="CHROK" width={95} height={47} />
          </div>
          <div className="m-card-sep" aria-hidden="true" />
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
