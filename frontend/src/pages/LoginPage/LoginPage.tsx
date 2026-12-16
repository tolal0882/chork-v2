import { useEffect, useState } from 'react';
import mobileCss from './mobile/mobileLogin.css?inline';
import { AnimatedMapBg } from './components/AnimatedMapBg';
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

  return (
    <>
      <style>{mobileCss}</style>
      <AnimatedMapBg />

      {screen === 'login' ? (
        <MobileLogin />
      ) : (
        <>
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
      )}
    </>
  );
}
