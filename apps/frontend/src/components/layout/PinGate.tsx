import { FormEvent, useEffect, useState } from 'react';
import api from '@/lib/api';
import { useT } from '@/lib/i18n';

const PIN_KEY = 'rhythm_panel_pin';

function isLocalHost(): boolean {
  const host = window.location.hostname;
  return host === 'localhost' || host === '127.0.0.1' || host === '::1';
}

function getStoredPanelPin(): string {
  try {
    return sessionStorage.getItem(PIN_KEY) || '';
  } catch {
    return '';
  }
}

export function PinGate({ children }: { children: React.ReactNode }) {
  const t = useT();
  const [ready, setReady] = useState(isLocalHost());
  const [needPin, setNeedPin] = useState(false);
  const [pinMissing, setPinMissing] = useState(false);
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isLocalHost()) {
      setReady(true);
      return;
    }

    api
      .get('/panel/status')
      .then((res) => {
        const data = res.data?.data;
        if (!data?.pinRequired) {
          setReady(true);
          return;
        }
        if (!data.pinSet) {
          setPinMissing(true);
          setReady(false);
          return;
        }
        const stored = getStoredPanelPin();
        if (stored) {
          return api.post('/panel/unlock', { pin: stored }).then(() => setReady(true));
        }
        setNeedPin(true);
        setReady(false);
      })
      .catch(() => {
        setNeedPin(true);
        setReady(false);
      });
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await api.post('/panel/unlock', { pin });
      sessionStorage.setItem(PIN_KEY, pin);
      setNeedPin(false);
      setReady(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t.panel.pinWrong);
    }
  }

  if (ready) return <>{children}</>;

  return (
    <div className="min-h-screen bg-bg text-ink flex items-center justify-center p-5">
      <div className="rhythm-card w-full max-w-md p-6 space-y-4">
        <h1 className="font-display text-xl font-bold">{t.panel.lockTitle}</h1>
        {pinMissing ? (
          <p className="text-sm text-muted leading-relaxed">{t.panel.pinMissing}</p>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3">
            <p className="text-sm text-muted leading-relaxed">{t.panel.lockDesc}</p>
            <input
              type="password"
              inputMode="numeric"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              className="rhythm-input"
              placeholder={t.panel.pinPlaceholder}
              autoFocus
            />
            {error && <p className="text-xs text-status-danger">{error}</p>}
            <button type="submit" className="btn-lime w-full">
              {t.panel.unlockBtn}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
