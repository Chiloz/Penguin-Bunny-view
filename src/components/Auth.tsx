import React, { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithCredential,
  sendPasswordResetEmail,
  GoogleAuthProvider,
} from 'firebase/auth';
import { isNativeApp, signInWithGoogleViaBrowser } from '../native/bridge';
import { setDoc, doc, getDoc } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { BrandMark, BrandLockup } from './shell/BrandMark';
import { JokachiCredit } from './shell/JokachiCredit';

interface AuthProps {
  onAuthSuccess: (uid: string) => void;
  onDemoLogin: (guestName: string) => void;
}

export const Auth: React.FC<AuthProps> = ({ onAuthSuccess, onDemoLogin }) => {
  const [isRegistering, setIsRegistering] = useState<boolean>(false);
  const [name, setName] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [notice, setNotice] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);

  const handleReset = async () => {
    setError('');
    setNotice('');
    if (!email.trim()) { setError('Type your email above first, then tap "Forgot password?" again.'); return; }
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setNotice(`We sent a reset link to ${email.trim()}. Check your inbox (and spam).`);
    } catch (err: any) {
      setError(err?.code === 'auth/invalid-email' ? 'That email address looks wrong.' : 'Could not send a reset email. Try again in a moment.');
    }
  };

  const generateFriendCode = (): string => {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return code;
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password || (isRegistering && !name)) {
      setError('Please fill in all fields');
      return;
    }
    
    setError('');
    setLoading(true);

    try {
      if (isRegistering) {
        // Register user with email and password
        const userCredential = await createUserWithEmailAndPassword(auth, email, password);
        const user = userCredential.user;
        const friendCode = generateFriendCode();
        
        const profileData = {
          uid: user.uid,
          name: name,
          email: email,
          profilePic: '🐧', // Cute default penguin emoji!
          themeColor: 'sky', // Default liquid-sky accent
          friendCode: friendCode,
          friends: []
        };

        const path = `users/${user.uid}`;
        try {
          await setDoc(doc(db, 'users', user.uid), profileData);
        } catch (fsErr) {
          handleFirestoreError(fsErr, OperationType.CREATE, path);
        }
        
        sessionStorage.setItem('just_logged_in', 'true');
        onAuthSuccess(user.uid);
      } else {
        // Sign in user
        const userCredential = await signInWithEmailAndPassword(auth, email, password);
        sessionStorage.setItem('just_logged_in', 'true');
        onAuthSuccess(userCredential.user.uid);
      }
    } catch (err: any) {
      console.error("Auth Error Object:", err);
      if (err.code === 'auth/email-already-in-use') {
        setError('This email is already registered! Please click "Sign In" below or reset password.');
      } else if (err.code === 'auth/wrong-password') {
        setError('Incorrect password. Please double check your password.');
      } else if (err.code === 'auth/user-not-found') {
        setError('No account found for this email. Click "Create Account" below to register first!');
      } else if (err.code === 'auth/invalid-credential') {
        setError('Invalid credentials or account does not exist yet. If you haven\'t created an account, click "Create Account" below!');
      } else if (err.code === 'auth/unauthorized-domain') {
        setError(`Domain not authorized in Firebase! Please add "${window.location.hostname}" to Firebase Console > Authentication > Settings > Authorized domains.`);
      } else if (err.code === 'auth/operation-not-allowed') {
        setError('auth/operation-not-allowed');
      } else {
        setError(err.message || 'An error occurred during authentication.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setLoading(true);
    try {
      let userCredential;
      if (isNativeApp()) {
        // Google blocks its sign-in page inside app webviews: sign in through the system browser
        // and come back with the credential.
        const { idToken, accessToken } = await signInWithGoogleViaBrowser();
        userCredential = await signInWithCredential(auth, GoogleAuthProvider.credential(idToken || null, accessToken || null));
      } else {
        const provider = new GoogleAuthProvider();
        userCredential = await signInWithPopup(auth, provider);
      }
      const user = userCredential.user;

      // Check if user profile already exists
      const userDocRef = doc(db, 'users', user.uid);
      const userDoc = await getDoc(userDocRef);

      if (!userDoc.exists()) {
        const friendCode = generateFriendCode();
        const profileData = {
          uid: user.uid,
          name: user.displayName || 'Penguin Watcher',
          email: user.email || '',
          profilePic: '🐧',
          themeColor: 'sky',
          friendCode: friendCode,
          friends: []
        };
        const path = `users/${user.uid}`;
        try {
          await setDoc(userDocRef, profileData);
        } catch (fsErr) {
          handleFirestoreError(fsErr, OperationType.CREATE, path);
        }
      }

      sessionStorage.setItem('just_logged_in', 'true');
      onAuthSuccess(user.uid);
    } catch (err: any) {
      console.error(err);
      setError(err.message || 'Google sign-in failed');
    } finally {
      setLoading(false);
    }
  };

  const providerDisabled = !!error && error.includes('operation-not-allowed');

  return (
    <div className="relative min-h-[100dvh] bg-ink flex flex-col overflow-hidden">
      {/* Cinematic backdrop: soft light leaks + film grain, no stock imagery */}
      <div aria-hidden className="absolute inset-0">
        <div className="absolute -top-1/3 left-1/2 -translate-x-1/2 w-[140vw] h-[90vh] rounded-[50%] bg-[radial-gradient(closest-side,rgba(90,169,255,0.22),transparent)]" />
        <div className="absolute bottom-[-30%] right-[-20%] w-[80vw] h-[70vh] rounded-[50%] bg-[radial-gradient(closest-side,rgba(251,191,36,0.08),transparent)]" />
        <div className="absolute inset-0 opacity-[0.05] mix-blend-overlay" style={{ backgroundImage: 'radial-gradient(#fff 1px, transparent 1px)', backgroundSize: '3px 3px' }} />
      </div>

      <header className="relative px-6 sm:px-10 pt-[max(env(safe-area-inset-top),20px)] h-16 sm:h-20 flex items-center box-content">
        <span className="hidden lg:block"><BrandMark size={34} withWordmark /></span>
      </header>

      <main className="relative flex-1 flex items-center justify-center px-5 pb-[max(env(safe-area-inset-bottom),24px)]">
        <div className="w-full max-w-[1100px] grid lg:grid-cols-[1.1fr_1fr] gap-10 lg:gap-20 items-center">
          <div className="hidden lg:block">
            <BrandLockup width={200} className="mb-8 -ml-2 animate-fade-up" />
            <h1 className="font-display text-6xl font-extrabold tracking-[-0.035em] leading-[0.95] text-white text-balance">
              Movie night,<br />in perfect sync.
            </h1>
            <p className="mt-6 text-lg text-muted max-w-md leading-relaxed">
              Stream from the library or play your own files. Press play and everyone in the room is on the same frame, wherever they are.
            </p>
            <ul className="mt-8 space-y-3 text-slate-300">
              {['Movies, series and anime in one place', 'Watch parties with live reactions', 'Works great on phones, installs like an app'].map((t) => (
                <li key={t} className="flex items-center gap-3"><span className="w-1.5 h-1.5 rounded-full bg-accent" />{t}</li>
              ))}
            </ul>
          </div>

          <div className="w-full max-w-[420px] mx-auto lg:mx-0 lg:justify-self-end">
            <div className="lg:hidden text-center mb-8">
              <BrandLockup width={150} className="mx-auto mb-5 animate-fade-up" />
              <h1 className="font-display text-[34px] font-extrabold tracking-tight leading-[1.02] text-white">Movie night,<br />in perfect sync.</h1>
              <p className="mt-3 text-muted text-[15px]">Watch together from anywhere.</p>
            </div>

            <div className="rounded-2xl bg-surface-1/90 backdrop-blur-xl border border-line p-6 sm:p-8 shadow-[0_40px_100px_-30px_rgba(0,0,0,0.9)]">
              <h2 className="font-display text-2xl font-bold text-white">{isRegistering ? 'Create your account' : 'Sign in'}</h2>
              <p className="text-sm text-muted mt-1">{isRegistering ? 'It takes ten seconds.' : 'Welcome back.'}</p>

              {providerDisabled ? (
                <div className="mt-5 p-4 rounded-xl bg-amber-500/10 border border-amber-500/25 text-sm">
                  <p className="font-semibold text-amber-200">Email sign-in is turned off for this project</p>
                  <p className="text-amber-100/70 text-xs mt-1 leading-relaxed">Enable Email/Password in Firebase Console → Authentication → Sign-in method. Meanwhile you can look around as a guest.</p>
                  <button type="button" onClick={() => onDemoLogin(name || 'Guest')} className="btn btn-secondary btn-sm mt-3">Continue as guest</button>
                </div>
              ) : error ? (
                <div role="alert" className="mt-5 p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-sm text-rose-200">{error}</div>
              ) : notice ? (
                <div role="status" className="mt-5 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-sm text-emerald-200">{notice}</div>
              ) : null}

              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={loading}
                className="btn btn-primary btn-lg w-full mt-6"
              >
                <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden>
                  <path fill="#EA4335" d="M12 5c1.6 0 3 .6 4.1 1.6l3.1-3.1C17.3 1.7 14.8 1 12 1 7.5 1 3.7 3.6 1.9 7.3l3.7 2.9C6.5 7.1 9 5 12 5z" />
                  <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.7-.2-2.3H12v4.6h6.5c-.3 1.5-1.1 2.8-2.4 3.7l3.7 2.9c2.2-2 3.7-5 3.7-8.9z" />
                  <path fill="#FBBC05" d="M5.6 14.8c-.2-.7-.4-1.5-.4-2.3s.2-1.6.4-2.3L1.9 7.3C.7 9.7 0 12.3 0 15s.7 5.3 1.9 7.7l3.7-2.9z" />
                  <path fill="#34A853" d="M12 23c3.2 0 6-1.1 8-3l-3.7-2.9c-1.1.7-2.5 1.2-4.3 1.2-3 0-5.5-2.1-6.4-5.2L1.9 16C3.7 19.7 7.5 23 12 23z" />
                </svg>
                Continue with Google
              </button>

              <div className="flex items-center gap-3 my-6">
                <span className="h-px flex-1 bg-line" />
                <span className="text-xs text-faint">or with email</span>
                <span className="h-px flex-1 bg-line" />
              </div>

              <form onSubmit={handleAuth} className="space-y-3.5" noValidate>
                {isRegistering && (
                  <div>
                    <label htmlFor="auth-name" className="block text-sm font-medium text-slate-300 mb-1.5">Name</label>
                    <input id="auth-name" type="text" autoComplete="name" className="field" placeholder="What should friends call you?" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} />
                  </div>
                )}
                <div>
                  <label htmlFor="auth-email" className="block text-sm font-medium text-slate-300 mb-1.5">Email</label>
                  <input id="auth-email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" className="field" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label htmlFor="auth-password" className="block text-sm font-medium text-slate-300">Password</label>
                    {!isRegistering && (
                      <button type="button" onClick={handleReset} className="text-xs font-medium text-accent hover:underline">Forgot password?</button>
                    )}
                  </div>
                  <div className="relative">
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={isRegistering ? 'new-password' : 'current-password'}
                      className="field pr-12"
                      placeholder={isRegistering ? 'At least 6 characters' : '••••••••'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                    <button type="button" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? 'Hide password' : 'Show password'} className="absolute right-1 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center text-faint hover:text-white">
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <button type="submit" disabled={loading} className="btn btn-accent btn-lg w-full !mt-5">
                  {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                  {isRegistering ? 'Create account' : 'Sign in'}
                </button>
              </form>

              <p className="mt-6 text-center text-sm text-muted">
                {isRegistering ? 'Already have an account?' : 'New to Penguin View?'}{' '}
                <button type="button" onClick={() => { setIsRegistering(!isRegistering); setError(''); setNotice(''); }} className="font-semibold text-white hover:underline">
                  {isRegistering ? 'Sign in' : 'Create an account'}
                </button>
              </p>
            </div>
          </div>
        </div>
      </main>

      <footer className="relative flex justify-center px-5 pb-[max(env(safe-area-inset-bottom),20px)] pt-2">
        <JokachiCredit />
      </footer>
    </div>
  );
};
