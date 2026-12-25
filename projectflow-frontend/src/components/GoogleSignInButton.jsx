import React, { useEffect, useRef, useState } from 'react';
import { authApi } from '../api/services';
import { useTheme } from '../context/ThemeContext';

const GIS_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';

function loadGoogleScript() {
  return new Promise((resolve, reject) => {
    if (window.google?.accounts?.id) {
      resolve(window.google);
      return;
    }
    const existing = document.querySelector(`script[src="${GIS_SCRIPT_SRC}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve(window.google), { once: true });
      existing.addEventListener('error', () => reject(new Error('Failed to load Google Sign-In')), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = GIS_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve(window.google);
    script.onerror = () => reject(new Error('Failed to load Google Sign-In'));
    document.head.appendChild(script);
  });
}

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.87c2.26-2.08 3.57-5.15 3.57-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.29v3.11A12 12 0 0 0 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.29A7.2 7.2 0 0 1 4.9 12c0-.8.14-1.57.38-2.29V6.6H1.29A12 12 0 0 0 0 12c0 1.94.46 3.77 1.29 5.4l3.99-3.11z"
      />
      <path
        fill="#EA4335"
        d="M12 4.76c1.76 0 3.34.6 4.58 1.79l3.44-3.44C17.94 1.19 15.23 0 12 0A12 12 0 0 0 1.29 6.6l3.99 3.11c.95-2.84 3.6-4.95 6.72-4.95z"
      />
    </svg>
  );
}

export default function GoogleSignInButton({ onCredential, onError, text = 'continue_with' }) {
  const { theme } = useTheme();
  const btnContainerRef = useRef(null);
  const callbackRef = useRef(onCredential);
  const errorRef = useRef(onError);
  callbackRef.current = onCredential;
  errorRef.current = onError;

  const [config, setConfig] = useState(() => {
    const envClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim();
    return envClientId ? { loading: false, enabled: true, clientId: envClientId } : { loading: true, enabled: false, clientId: '' };
  });
  const [scriptError, setScriptError] = useState('');

  useEffect(() => {
    let active = true;
    const envClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim();
    if (envClientId) return undefined;

    authApi
      .googleConfig()
      .then((res) => {
        if (!active) return;
        setConfig({
          loading: false,
          enabled: Boolean(res?.enabled && res?.clientId),
          clientId: res?.clientId || '',
        });
      })
      .catch(() => {
        if (!active) return;
        setConfig({ loading: false, enabled: false, clientId: '' });
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!config.enabled || !config.clientId || !btnContainerRef.current) return undefined;
    let cancelled = false;
    setScriptError('');

    loadGoogleScript()
      .then((google) => {
        if (cancelled || !btnContainerRef.current || !google?.accounts?.id) return;
        google.accounts.id.initialize({
          client_id: config.clientId,
          callback: (response) => {
            if (response?.credential) {
              callbackRef.current?.(response.credential);
            } else {
              errorRef.current?.('Google did not return an identity token.');
            }
          },
          auto_select: false,
          cancel_on_tap_outside: true,
        });
        btnContainerRef.current.innerHTML = '';
        google.accounts.id.renderButton(btnContainerRef.current, {
          type: 'standard',
          theme: theme === 'dark' ? 'filled_black' : 'outline',
          size: 'large',
          shape: 'pill',
          text,
          width: Math.min(btnContainerRef.current.offsetWidth || 340, 380),
        });
      })
      .catch(() => {
        if (!cancelled) {
          setScriptError('Unable to load Google Sign-In. Check your internet connection or try email sign-in.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [config.enabled, config.clientId, theme, text]);

  return (
    <div className="mt-3">
      <div className="d-flex align-items-center gap-2 my-3">
        <hr className="flex-grow-1 m-0" style={{ borderColor: 'var(--pf-border)' }} />
        <span className="small text-uppercase" style={{ color: 'var(--pf-text-muted)', fontSize: '0.7rem', letterSpacing: '0.08em' }}>
          or
        </span>
        <hr className="flex-grow-1 m-0" style={{ borderColor: 'var(--pf-border)' }} />
      </div>

      {config.loading ? (
        <div className="text-center small py-2" style={{ color: 'var(--pf-text-muted)' }}>
          Checking Google Sign-In...
        </div>
      ) : config.enabled ? (
        <>
          <div ref={btnContainerRef} className="d-flex justify-content-center" style={{ minHeight: 44 }} />
          {scriptError && <div className="text-danger small text-center mt-2">{scriptError}</div>}
        </>
      ) : (
        <button
          type="button"
          className="btn pf-btn-ghost w-100 d-flex align-items-center justify-content-center gap-2"
          style={{ height: 44, opacity: 0.65 }}
          disabled
          title="Set GOOGLE_CLIENT_ID on the backend to enable Google Sign-In"
        >
          <GoogleIcon />
          <span className="small fw-medium">Continue with Google (not configured)</span>
        </button>
      )}
    </div>
  );
}
