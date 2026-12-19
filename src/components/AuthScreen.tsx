import { Check, Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { kryoApi, type AuthSessionResponse } from '../api/client';
import type { OAuthProviderInfo } from '../types';
import { APP_VERSION } from '../version';

interface AuthScreenProps {
  onAuthenticated: (session: AuthSessionResponse) => void;
}

const DEFAULT_GOOGLE: OAuthProviderInfo = {
  id: 'google',
  name: 'Google',
  configured: false,
  envKeys: ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET']
};

function GoogleLogo() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.52 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.58-5.17 3.58-8.83z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.96-1.07 7.94-2.9l-3.88-3c-1.08.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.1A12 12 0 0 0 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.28a12 12 0 0 0 0 10.8l4-3.1z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.23 0 12 0A12 12 0 0 0 1.28 6.6l4 3.1c.95-2.84 3.6-4.95 6.72-4.95z"
      />
    </svg>
  );
}

export function AuthScreen({ onAuthenticated }: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'register'>('register');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [googleProvider, setGoogleProvider] = useState<OAuthProviderInfo>(DEFAULT_GOOGLE);
  const [setupHint, setSetupHint] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const authErr = params.get('auth_error');
    if (authErr) {
      setError(authErr);
      params.delete('auth_error');
      const next = params.toString();
      window.history.replaceState({}, '', `${window.location.pathname}${next ? `?${next}` : ''}`);
    }

    kryoApi
      .getAuthProviders()
      .then(res => {
        const g = res.providers?.find(p => p.id === 'google');
        if (g) setGoogleProvider(g);
      })
      .catch(() => {});
  }, []);

  const hasLen = password.length >= 8;
  const hasLetter = /[A-Za-z]/.test(password);
  const hasNumber = /\d/.test(password);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSetupHint(false);
    setLoading(true);
    try {
      const res =
        mode === 'register'
          ? await kryoApi.register({ name: name.trim(), email: email.trim(), password })
          : await kryoApi.login({ email: email.trim(), password });
      onAuthenticated(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setLoading(false);
    }
  }

  function handleGoogleClick() {
    setError(null);
    if (!googleProvider.configured) {
      setSetupHint(true);
      return;
    }
    setSetupHint(false);
    window.location.href = '/v1/auth/oauth/google';
  }

  return (
    <div className="min-h-[100dvh] flex items-center justify-center bg-frost p-5 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <div className="w-full max-w-[390px] space-y-4 ios-fade-up">
        {/* Brand Header */}
        <div className="text-center space-y-2">
          <div className="w-16 h-16 mx-auto rounded-[22px] bg-gradient-to-br from-green-600 via-green-500 to-lime-400 text-white flex items-center justify-center shadow-lg">
            <i className="ph-duotone ph-plant text-4xl" />
          </div>
          <div>
            <div className="inline-flex items-center gap-1.5">
              <h1 className="text-2xl font-extrabold tracking-tight text-obsidian">Nutricio</h1>
              <span className="px-1.5 py-0.5 rounded-full bg-white text-[10px] font-bold text-slate-400 shadow-xs">
                v{APP_VERSION}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Secure personal nutrition &amp; calorie tracker
            </p>
          </div>
        </div>

        {/* Auth Card */}
        <div className="segment-card p-5 space-y-4">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-frost">
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError(null);
                  setSetupHint(false);
                }}
                className={`py-2 rounded-xl text-xs font-bold transition ${
                  mode === 'register' ? 'bg-white text-cobalt shadow-xs' : 'text-slate-500'
                }`}
              >
                Create Account
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                  setSetupHint(false);
                }}
                className={`py-2 rounded-xl text-xs font-bold transition ${
                  mode === 'login' ? 'bg-white text-cobalt shadow-xs' : 'text-slate-500'
                }`}
              >
                Sign In
              </button>
            </div>

            <div className="space-y-2.5">
              {mode === 'register' && (
                <input
                  type="text"
                  required
                  autoComplete="name"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  placeholder="Your name"
                  className="w-full px-4 py-3 rounded-2xl bg-frost text-sm font-medium text-obsidian placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-cobalt/30"
                />
              )}
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="Email address"
                className="w-full px-4 py-3 rounded-2xl bg-frost text-sm font-medium text-obsidian placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-cobalt/30"
              />
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={mode === 'register' ? 8 : 1}
                  autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder={mode === 'register' ? 'Create password' : 'Password'}
                  className="w-full pl-4 pr-11 py-3 rounded-2xl bg-frost text-sm font-medium text-obsidian placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-cobalt/30"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(v => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 active:opacity-70 transition-opacity p-1"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {mode === 'register' && password.length > 0 && (
              <div className="flex flex-wrap gap-2 px-1 text-[11px] font-semibold">
                <span className={`inline-flex items-center gap-1 ${hasLen ? 'text-emerald-600' : 'text-slate-400'}`}>
                  <Check className="w-3 h-3" /> 8+ chars
                </span>
                <span className={`inline-flex items-center gap-1 ${hasLetter ? 'text-emerald-600' : 'text-slate-400'}`}>
                  <Check className="w-3 h-3" /> Letter
                </span>
                <span className={`inline-flex items-center gap-1 ${hasNumber ? 'text-emerald-600' : 'text-slate-400'}`}>
                  <Check className="w-3 h-3" /> Number
                </span>
              </div>
            )}

            {error && (
              <div className="px-3.5 py-2.5 rounded-2xl bg-rose-50 text-rose-600 text-xs font-semibold">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 rounded-full bg-gradient-to-r from-cobalt to-cobalt-ice text-white font-bold text-sm shadow-md active:scale-95 transition disabled:opacity-60"
            >
              {loading ? 'Please wait...' : mode === 'register' ? 'Start Tracking' : 'Sign In'}
            </button>
          </form>

          {/* Divider */}
          <div className="flex items-center gap-3">
            <div className="h-px flex-1 bg-slate-200/80" />
            <span className="text-[11px] font-semibold text-slate-400">or</span>
            <div className="h-px flex-1 bg-slate-200/80" />
          </div>

          {/* Google Sign-In */}
          <button
            type="button"
            onClick={handleGoogleClick}
            className="w-full flex items-center justify-center gap-2.5 py-3 px-4 rounded-full bg-frost hover:bg-slate-200/60 text-obsidian text-sm font-bold active:scale-95 transition"
          >
            <GoogleLogo />
            <span>Continue with Google</span>
          </button>

          {setupHint && (
            <div className="ios-fade-up px-3.5 py-3 rounded-2xl bg-cobalt-soft text-[11px] text-slate-700 space-y-1.5 leading-relaxed">
              <div className="font-bold text-cobalt">Enable Google Sign-In</div>
              <div>
                Set <span className="font-bold text-obsidian">GOOGLE_CLIENT_ID</span> and{' '}
                <span className="font-bold text-obsidian">GOOGLE_CLIENT_SECRET</span> in Render
                Environment Variables.
              </div>
              <div className="text-[10px] text-slate-500 break-all">
                Callback: {window.location.origin}/v1/auth/oauth/google/callback
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
          <span>Encrypted sessions · Rate-limited · Private per-account data</span>
        </div>
      </div>
    </div>
  );
}
