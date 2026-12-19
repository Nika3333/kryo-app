import { Check, Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { kryoApi, type AuthSessionResponse } from '../api/client';
import type { OAuthProviderInfo } from '../types';
import { APP_VERSION } from '../version';

interface AuthScreenProps {
  onAuthenticated: (session: AuthSessionResponse) => void;
}

const DEFAULT_PROVIDERS: OAuthProviderInfo[] = [
  { id: 'google', name: 'Google', configured: false, envKeys: ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'] },
  { id: 'apple', name: 'Apple', configured: false, envKeys: ['APPLE_CLIENT_ID', 'APPLE_CLIENT_SECRET'] },
  { id: 'github', name: 'GitHub', configured: false, envKeys: ['GITHUB_CLIENT_ID', 'GITHUB_CLIENT_SECRET'] },
  { id: 'microsoft', name: 'Microsoft', configured: false, envKeys: ['MICROSOFT_CLIENT_ID', 'MICROSOFT_CLIENT_SECRET'] }
];

function ProviderLogo({ id }: { id: OAuthProviderInfo['id'] }) {
  if (id === 'google') {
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
  if (id === 'apple') {
    return (
      <svg className="w-4 h-4 shrink-0 fill-obsidian" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M17.05 20.28c-.98.95-2.05.8-3.08.35-1.09-.46-2.09-.48-3.24 0-1.44.62-2.2.44-3.06-.35C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.08zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z" />
      </svg>
    );
  }
  if (id === 'github') {
    return (
      <svg className="w-4 h-4 shrink-0 fill-obsidian" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.55v-2.16c-3.2.7-3.88-1.37-3.88-1.37-.52-1.33-1.28-1.68-1.28-1.68-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.56-.29-5.25-1.28-5.25-5.7 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11 11 0 0 1 5.79 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.84 1.19 3.1 0 4.43-2.7 5.41-5.27 5.69.41.36.78 1.06.78 2.13v3.16c0 .31.21.67.8.55A11.5 11.5 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5z" />
      </svg>
    );
  }
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="2" y="2" width="9.5" height="9.5" fill="#F25022" />
      <rect x="12.5" y="2" width="9.5" height="9.5" fill="#7FBA00" />
      <rect x="2" y="12.5" width="9.5" height="9.5" fill="#00A4EF" />
      <rect x="12.5" y="12.5" width="9.5" height="9.5" fill="#FFB900" />
    </svg>
  );
}

export function AuthScreen({ onAuthenticated }: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'register'>('register');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [providers, setProviders] = useState<OAuthProviderInfo[]>(DEFAULT_PROVIDERS);
  const [setupHint, setSetupHint] = useState<OAuthProviderInfo | null>(null);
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
        if (Array.isArray(res.providers) && res.providers.length > 0) {
          setProviders(res.providers);
        }
      })
      .catch(() => {});
  }, []);

  const hasLen = password.length >= 8;
  const hasLetter = /[A-Za-z]/.test(password);
  const hasNumber = /\d/.test(password);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSetupHint(null);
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

  function handleOAuthClick(provider: OAuthProviderInfo) {
    setError(null);
    if (!provider.configured) {
      setSetupHint(provider);
      return;
    }
    setSetupHint(null);
    window.location.href = `/v1/auth/oauth/${provider.id}`;
  }

  return (
    <div className="min-h-[100dvh] flex items-center justify-center bg-frost p-5 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <div className="w-full max-w-[390px] space-y-4 ios-fade-up">
        {/* Brand Header */}
        <div className="text-center space-y-2">
          <div className="w-15 h-15 p-3.5 mx-auto rounded-[22px] bg-gradient-to-br from-cobalt to-cobalt-ice text-white flex items-center justify-center shadow-lg w-16 h-16">
            <i className="ph-duotone ph-snowflake text-4xl" />
          </div>
          <div>
            <div className="inline-flex items-center gap-1.5">
              <h1 className="text-2xl font-extrabold tracking-tight text-obsidian">KRYO</h1>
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
                  setSetupHint(null);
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
                  setSetupHint(null);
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
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-obsidian p-1"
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
            <span className="text-[11px] font-semibold text-slate-400">or continue with</span>
            <div className="h-px flex-1 bg-slate-200/80" />
          </div>

          {/* Multi-provider OAuth Grid */}
          <div className="grid grid-cols-2 gap-2">
            {providers.map(provider => (
              <button
                key={provider.id}
                type="button"
                onClick={() => handleOAuthClick(provider)}
                className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-2xl bg-frost hover:bg-slate-200/60 text-obsidian text-xs font-bold active:scale-95 transition"
              >
                <ProviderLogo id={provider.id} />
                <span>{provider.name}</span>
              </button>
            ))}
          </div>

          {setupHint && (
            <div className="ios-fade-up px-3.5 py-3 rounded-2xl bg-cobalt-soft text-[11px] text-slate-700 space-y-1.5 leading-relaxed">
              <div className="font-bold text-cobalt">
                Enable {setupHint.name} Sign-In
              </div>
              <div>
                Set <span className="font-bold text-obsidian">{setupHint.envKeys[0]}</span> and{' '}
                <span className="font-bold text-obsidian">{setupHint.envKeys[1]}</span> in your
                Render environment variables.
              </div>
              <div className="text-[10px] text-slate-500 break-all">
                Callback: {window.location.origin}/v1/auth/oauth/{setupHint.id}/callback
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
