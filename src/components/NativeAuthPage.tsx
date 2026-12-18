import { useEffect, useState } from 'react';
import { GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { auth } from '../firebase';

/**
 * Opened in the user's normal browser by the desktop / Android app (?native-auth=1&state=…).
 * Google refuses to show its sign-in inside app webviews, so the browser signs in here and hands
 * the Google credential back to the app through penguinview://auth. The app only accepts it if the
 * one-time state matches the one it generated, so a stray link can't log anyone in.
 */
export function NativeAuthPage() {
  const params = new URLSearchParams(window.location.search);
  const state = params.get('state') || '';
  const platform = params.get('platform') === 'android' ? 'android' : 'desktop';
  const validState = /^[a-f0-9]{32,128}$/.test(state);

  const [phase, setPhase] = useState<'ready' | 'working' | 'done' | 'error'>(validState ? 'ready' : 'error');
  const [error, setError] = useState(validState ? '' : 'This sign-in link is broken. Start again from the Penguin View app.');
  const [returnUrl, setReturnUrl] = useState('');

  useEffect(() => {
    document.title = 'Sign in · Penguin View';
    // index.html's splash covers everything until someone lifts it; App does that normally,
    // this page has to do it itself or the browser shows the loading splash forever.
    (window as any).__pvHideSplash?.();
  }, []);

  const signIn = async () => {
    setPhase('working');
    setError('');
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const result = await signInWithPopup(auth, provider);
      const cred = GoogleAuthProvider.credentialFromResult(result);
      if (!cred?.idToken && !cred?.accessToken) throw new Error('Google did not return a credential. Try again.');
      const q = new URLSearchParams({ state, idToken: cred.idToken || '', accessToken: cred.accessToken || '' });
      const url = `penguinview://auth?${q.toString()}`;
      setReturnUrl(url);
      setPhase('done');
      // Some browsers allow this straight away; the button below covers the ones that want a tap.
      window.location.href = url;
    } catch (err: any) {
      const code = err?.code || '';
      setError(
        code === 'auth/popup-blocked' ? 'Your browser blocked the Google window. Allow pop-ups for this site and try again.'
        : code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request' ? 'The Google window was closed before you finished.'
        : err?.message || 'Google sign-in failed.',
      );
      setPhase('error');
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-[#08090c] text-white font-sans">
      <div className="w-full max-w-sm text-center">
        <img src="/brand/app-icon-1024-rounded.png" alt="" className="mx-auto w-24 h-24 rounded-3xl shadow-2xl shadow-sky-500/20" />
        <h1 className="mt-6 text-2xl font-semibold tracking-tight">
          {phase === 'done' ? "You're signed in" : 'Sign in to the Penguin View app'}
        </h1>

        {phase === 'done' ? (
          <>
            <p className="mt-2 text-sm text-white/60">
              Head back to the app. If it didn't open by itself, tap the button.
            </p>
            <a
              href={returnUrl}
              className="mt-6 inline-flex items-center justify-center w-full rounded-full bg-sky-400 text-[#06121f] font-semibold py-3 hover:bg-sky-300 transition"
            >
              Open Penguin View
            </a>
            <p className="mt-4 text-xs text-white/40">
              {platform === 'android' ? 'You can close this tab after the app opens.' : 'You can close this browser tab now.'}
            </p>
          </>
        ) : (
          <>
            <p className="mt-2 text-sm text-white/60">
              Google sign-in happens here in your browser, then you're sent straight back to the app.
            </p>
            {validState && (
              <button
                onClick={signIn}
                disabled={phase === 'working'}
                className="mt-6 w-full rounded-full bg-white text-[#111] font-semibold py-3 flex items-center justify-center gap-3 hover:bg-white/90 disabled:opacity-60 transition"
              >
                <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
                  <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/>
                  <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/>
                  <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/>
                  <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/>
                </svg>
                {phase === 'working' ? 'Waiting for Google…' : 'Continue with Google'}
              </button>
            )}
            {error && <p className="mt-4 text-sm text-rose-300">{error}</p>}
          </>
        )}

        <p className="mt-10 text-[11px] text-white/30">A JOKACHI production</p>
      </div>
    </div>
  );
}
