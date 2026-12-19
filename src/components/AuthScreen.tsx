import { useState } from 'react';
import { kryoApi, setAuthToken } from '../api/client';
import type { UserProfile } from '../types';
import { APP_VERSION } from '../version';

interface AuthScreenProps {
  onAuthenticated: (user: UserProfile) => void;
}

export function AuthScreen({ onAuthenticated }: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'register'>('register');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res =
        mode === 'register'
          ? await kryoApi.register({ name: name.trim(), email: email.trim(), password })
          : await kryoApi.login({ email: email.trim(), password });
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-[100dvh] flex items-center justify-center bg-frost p-5 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <div className="w-full max-w-[380px] space-y-5 ios-fade-up">
        {/* Brand Header */}
        <div className="text-center space-y-2">
          <div className="w-16 h-16 mx-auto rounded-[22px] bg-gradient-to-br from-cobalt to-cobalt-ice text-white flex items-center justify-center shadow-lg">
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
              Your personal nutrition &amp; calorie tracker
            </p>
          </div>
        </div>

        {/* Auth Card */}
        <form onSubmit={handleSubmit} className="segment-card p-5 space-y-4">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-frost">
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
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
              }}
              className={`py-2 rounded-xl text-xs font-bold transition ${
                mode === 'login' ? 'bg-white text-cobalt shadow-xs' : 'text-slate-500'
              }`}
            >
              Sign In
            </button>
          </div>

          <div className="space-y-3">
            {mode === 'register' && (
              <input
                type="text"
                required
                value={name}
                onChange={e => setName(e.target.value)}
                placeholder="Your name"
                className="w-full px-4 py-3 rounded-2xl bg-frost text-sm font-medium text-obsidian placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-cobalt/30"
              />
            )}
            <input
              type="email"
              required
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="Email address"
              className="w-full px-4 py-3 rounded-2xl bg-frost text-sm font-medium text-obsidian placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-cobalt/30"
            />
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="Password (min 6 characters)"
              className="w-full px-4 py-3 rounded-2xl bg-frost text-sm font-medium text-obsidian placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-cobalt/30"
            />
          </div>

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
            {loading
              ? 'Please wait...'
              : mode === 'register'
                ? 'Start Tracking'
                : 'Sign In'}
          </button>
        </form>

        <p className="text-center text-[11px] text-slate-400">
          Each account stores its own meals, goals, and chat history privately.
        </p>
      </div>
    </div>
  );
}
