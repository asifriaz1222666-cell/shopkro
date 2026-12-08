import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  KeyRound,
  Lock,
  LogOut,
  Moon,
  ShieldCheck,
  Sun,
  UserPlus,
} from 'lucide-react';
import type { SiteConfig, User } from '../types';
import { safeFetchJson } from '../lib/safeFetchJson';
import { AnalyticsDashboard } from './AnalyticsDashboard';

interface AdminPortalProps {
  user: User | null;
  authToken: string | null;
  wsConnected: boolean;
  darkMode: boolean;
  onToggleDark: () => void;
  siteConfig: SiteConfig;
  onSiteConfigUpdated: (cfg: SiteConfig) => void;
  onAuthSuccess: (token: string, user: User) => void;
  onLogout: () => void;
  onExitAdminPortal: () => void;
  liveTick: {
    p50_latency_ms: number;
    p95_latency_ms: number;
    p99_latency_ms: number;
    active_users: number;
    engagement_events: number;
    error_rate_pct: number;
    concurrent_requests: number;
  } | null;
}

export function AdminPortal({
  user,
  authToken,
  wsConnected,
  darkMode,
  onToggleDark,
  siteConfig,
  onSiteConfigUpdated,
  onAuthSuccess,
  onLogout,
  onExitAdminPortal,
  liveTick,
}: AdminPortalProps) {
  const [needsAdminSetup, setNeedsAdminSetup] = useState(false);
  const [hasEnvPasscode, setHasEnvPasscode] = useState(false);
  const [authStep, setAuthStep] = useState<'signup' | 'login'>('login');

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passcode, setPasscode] = useState('');
  const [mfaChallengeId, setMfaChallengeId] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    safeFetchJson<{ needsAdminSetup?: boolean; hasEnvPasscode?: boolean }>('/api/auth/bootstrap-status')
      .then(({ data }) => {
        const setupRequired = Boolean(data.needsAdminSetup);
        setNeedsAdminSetup(setupRequired);
        setHasEnvPasscode(Boolean(data.hasEnvPasscode));
        if (setupRequired) setAuthStep('signup');
      })
      .catch(() => {});
  }, []);

  const isAuthorizedStaff = user && (user.role === 'admin' || user.role === 'manager');

  const handleFirstAdminSignup = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const { res, data } = await safeFetchJson<{ error?: string; email?: string }>('/api/auth/bootstrap-admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, password, passcode }),
      });
      if (!res.ok) throw new Error(data.error || 'Admin registration failed');

      setNeedsAdminSetup(false);
      setAuthStep('login');
      setPassword('');
      setPasscode('');
      setNotice(
        `1st Admin account registered for ${data.email}. Now sign in with your credentials to enter the ShopKro Admin Panel.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to register admin');
    } finally {
      setBusy(false);
    }
  };

  const handleAdminLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const { res, data } = await safeFetchJson<{
        error?: string;
        mfaRequired?: boolean;
        challengeId?: string;
        token?: string;
        user?: User;
      }>('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      if (!res.ok) throw new Error(data.error || 'Invalid login credentials');

      if (data.mfaRequired && data.challengeId) {
        setMfaChallengeId(data.challengeId);
        return;
      }

      if (!data.user || !data.token) {
        throw new Error('Unexpected login response from server');
      }

      if (!['admin', 'manager'].includes(data.user.role)) {
        setError(`Account role "${data.user.role}" does not have Admin Panel access.`);
        return;
      }

      onAuthSuccess(data.token, data.user);
      setPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyMfa = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const { res, data } = await safeFetchJson<{ error?: string; token?: string; user?: User }>(
        '/api/auth/mfa/verify-login',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ challengeId: mfaChallengeId, code: mfaCode }),
        }
      );
      if (!res.ok || !data.token || !data.user) throw new Error(data.error || 'Invalid MFA code');
      setMfaChallengeId(null);
      setMfaCode('');
      onAuthSuccess(data.token, data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'MFA verification error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100">
      {/* Dedicated Separate Admin Portal Header */}
      <header className="sticky top-0 z-40 border-b border-zinc-200 dark:border-zinc-800 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-zinc-900 dark:bg-amber-500 text-white dark:text-zinc-950 flex items-center justify-center">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <p className="text-sm font-extrabold tracking-tight text-zinc-900 dark:text-zinc-50">
                {siteConfig.brandName} Separate Admin Panel
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Live Storefront, Catalog, Discounts, Announcements &amp; SEO Control
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleDark}
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              className="p-2 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900 cursor-pointer"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={onExitAdminPortal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-900 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> View Live Storefront
            </button>

            {user && (
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-zinc-900 dark:bg-zinc-800 text-white text-xs font-semibold hover:bg-zinc-800 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" /> Sign Out ({user.name.split(' ')[0]})
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        {!isAuthorizedStaff ? (
          <section className="max-w-md mx-auto px-4 py-14 sm:py-20">
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 sm:p-8 space-y-5 shadow-sm">
              {user && (
                <div className="p-3.5 rounded-lg border border-amber-300/70 bg-amber-50/70 dark:bg-amber-950/30 text-xs text-amber-800 dark:text-amber-300">
                  Signed in as <strong>{user.email}</strong> (role: {user.role}). Please sign in with an Administrator account to manage the live website.
                </div>
              )}

              {mfaChallengeId ? (
                <form onSubmit={handleVerifyMfa} className="space-y-4">
                  <div className="flex items-center gap-2 text-sm font-bold">
                    <KeyRound className="w-4 h-4 text-amber-600" />
                    Two-Factor Verification Required
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Enter your 6-digit authenticator code or backup recovery code.
                  </p>
                  <input
                    required
                    type="text"
                    placeholder="123456"
                    value={mfaCode}
                    onChange={(e) => setMfaCode(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm font-mono-tabular rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                  />
                  {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-2.5 rounded-lg bg-zinc-900 dark:bg-amber-500 text-white dark:text-zinc-950 text-xs font-semibold cursor-pointer"
                  >
                    {busy ? 'Verifying...' : 'Verify & Open Admin Panel'}
                  </button>
                </form>
              ) : (
                <>
                  {needsAdminSetup && (
                    <div className="flex gap-1.5 p-1 rounded-lg bg-zinc-100 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
                      <button
                        type="button"
                        onClick={() => {
                          setAuthStep('signup');
                          setError(null);
                        }}
                        className={`flex-1 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                          authStep === 'signup'
                            ? 'bg-amber-500 text-zinc-950'
                            : 'text-zinc-600 dark:text-zinc-400'
                        }`}
                      >
                        1. 1st Admin Signup
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAuthStep('login');
                          setError(null);
                        }}
                        className={`flex-1 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                          authStep === 'login'
                            ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white'
                            : 'text-zinc-600 dark:text-zinc-400'
                        }`}
                      >
                        2. Admin Login
                      </button>
                    </div>
                  )}

                  {notice && (
                    <div className="p-3 rounded-lg border border-emerald-300 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 text-xs text-emerald-800 dark:text-emerald-300 flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{notice}</span>
                    </div>
                  )}

                  {authStep === 'signup' && needsAdminSetup ? (
                    <form onSubmit={handleFirstAdminSignup} className="space-y-4">
                      <div>
                        <div className="flex items-center gap-2 text-base font-bold text-zinc-900 dark:text-zinc-50">
                          <UserPlus className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                          Step 1: Register 1st Admin Credentials
                        </div>
                        <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                          Create the primary ShopKro administrator account first, then log in to edit products, prices, announcements, discounts, and SEO even after live.
                        </p>
                      </div>

                      <input
                        required
                        type="text"
                        placeholder="Admin Full Name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                      />
                      <input
                        required
                        type="email"
                        placeholder="Admin Email Address"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                      />
                      <input
                        required
                        type="password"
                        minLength={8}
                        placeholder="Create Password (min 8 characters)"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                      />
                      {hasEnvPasscode && (
                        <input
                          required
                          type="password"
                          placeholder="Server Setup Passcode"
                          value={passcode}
                          onChange={(e) => setPasscode(e.target.value)}
                          className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                        />
                      )}

                      {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}

                      <button
                        type="submit"
                        disabled={busy}
                        className="w-full py-2.5 rounded-lg bg-zinc-900 dark:bg-amber-500 text-white dark:text-zinc-950 text-xs font-semibold cursor-pointer disabled:opacity-50"
                      >
                        {busy ? 'Registering 1st Admin...' : 'Sign Up 1st Admin & Proceed to Login'}
                      </button>
                    </form>
                  ) : (
                    <form onSubmit={handleAdminLogin} className="space-y-4">
                      <div>
                        <div className="flex items-center gap-2 text-base font-bold text-zinc-900 dark:text-zinc-50">
                          <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                          Admin Panel Login
                        </div>
                        <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                          Sign in with your administrator credentials to manage live products, pricing, announcements, discounts, appointments, and SEO.
                        </p>
                      </div>

                      <input
                        required
                        type="email"
                        placeholder="Admin Email Address"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                      />
                      <input
                        required
                        type="password"
                        minLength={8}
                        placeholder="Password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                      />

                      {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}

                      <button
                        type="submit"
                        disabled={busy}
                        className="w-full py-2.5 rounded-lg bg-zinc-900 dark:bg-amber-500 text-white dark:text-zinc-950 text-xs font-semibold cursor-pointer disabled:opacity-50"
                      >
                        {busy ? 'Signing In...' : 'Sign In to Admin Panel'}
                      </button>
                    </form>
                  )}
                </>
              )}
            </div>
          </section>
        ) : (
          <AnalyticsDashboard
            user={user}
            authToken={authToken}
            wsConnected={wsConnected}
            siteConfig={siteConfig}
            onSiteConfigUpdated={onSiteConfigUpdated}
            initialTab="admin"
            liveTick={liveTick}
            onOpenAccount={() => {}}
          />
        )}
      </main>
    </div>
  );
}
