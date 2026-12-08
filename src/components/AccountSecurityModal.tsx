import { useEffect, useState, type FormEvent } from 'react';
import { X, ShieldCheck, KeyRound, Download, Trash2, LogOut, CheckCircle2, FileCheck2 } from 'lucide-react';
import type { OrderRecord, User } from '../types';
import { safeFetchJson } from '../lib/safeFetchJson';

interface AccountSecurityModalProps {
  open: boolean;
  onClose: () => void;
  user: User | null;
  authToken: string | null;
  onAuthSuccess: (token: string, user: User) => void;
  onLogout: () => void;
  onUserUpdated: (user: User) => void;
}

export function AccountSecurityModal({
  open,
  onClose,
  user,
  authToken,
  onAuthSuccess,
  onLogout,
  onUserUpdated,
}: AccountSecurityModalProps) {
  const [mode, setMode] = useState<'login' | 'register' | 'bootstrap'>('login');
  const [needsAdminSetup, setNeedsAdminSetup] = useState(false);
  const [hasEnvPasscode, setHasEnvPasscode] = useState(false);

  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [passcode, setPasscode] = useState('');
  const [privacyConsent, setPrivacyConsent] = useState(true);
  const [mfaChallengeId, setMfaChallengeId] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [tab, setTab] = useState<'security' | 'orders' | 'privacy'>('security');
  const [totpSetup, setTotpSetup] = useState<{ secret: string; otpAuthUri: string } | null>(null);
  const [enableCode, setEnableCode] = useState('');
  const [disableCode, setDisableCode] = useState('');
  const [backupCodes, setBackupCodes] = useState<string[] | null>(null);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [receiptPreview, setReceiptPreview] = useState<{
    orderNumber: string;
    mime: string;
    url: string;
  } | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    safeFetchJson<{ needsAdminSetup?: boolean; hasEnvPasscode?: boolean }>('/api/auth/bootstrap-status')
      .then(({ data }) => {
        setNeedsAdminSetup(Boolean(data.needsAdminSetup));
        setHasEnvPasscode(Boolean(data.hasEnvPasscode));
        if (data.needsAdminSetup && !user) {
          setMode('bootstrap');
        }
      })
      .catch(() => {});
  }, [open, user]);

  useEffect(() => {
    if (!open || !authToken || !user || tab !== 'orders') return;
    safeFetchJson<{ orders?: OrderRecord[] }>('/api/orders', {
      headers: { Authorization: `Bearer ${authToken}` },
    })
      .then(({ data }) => setOrders(data.orders || []))
      .catch(() => {});
  }, [open, authToken, user, tab]);

  if (!open) return null;

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const endpoint =
        mode === 'bootstrap'
          ? '/api/auth/bootstrap-admin'
          : mode === 'register'
            ? '/api/auth/register'
            : '/api/auth/login';

      const body =
        mode === 'bootstrap'
          ? { email, name, password, passcode }
          : mode === 'register'
            ? { email, name, password, privacyConsent }
            : { email, password };

      const { res, data } = await safeFetchJson<{
        error?: string;
        registered?: boolean;
        email?: string;
        mfaRequired?: boolean;
        challengeId?: string;
        token?: string;
        user?: User;
      }>(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error(data.error || 'Authentication failed');

      if (data.registered) {
        setNeedsAdminSetup(false);
        setMode('login');
        setPassword('');
        setPasscode('');
        setStatusMessage(
          `1st Admin account registered (${data.email}). Please sign in with your credentials.`
        );
        return;
      }

      if (data.mfaRequired && data.challengeId) {
        setMfaChallengeId(data.challengeId);
        return;
      }

      if (!data.token || !data.user) {
        throw new Error('Unexpected authentication response');
      }

      onAuthSuccess(data.token, data.user);
      setPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication error');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyMfaLogin = async (e: FormEvent) => {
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
      setError(err instanceof Error ? err.message : 'MFA verification failed');
    } finally {
      setBusy(false);
    }
  };

  const handleInitMfa = async () => {
    if (!authToken) return;
    setError(null);
    try {
      const { res, data } = await safeFetchJson<{ secret: string; otpAuthUri: string; error?: string }>(
        '/api/auth/mfa/setup',
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${authToken}` },
        }
      );
      if (res.ok) setTotpSetup(data);
      else setError(data.error || 'Unable to start MFA setup');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start MFA setup');
    }
  };

  const handleEnableMfa = async (e: FormEvent) => {
    e.preventDefault();
    if (!authToken || !user) return;
    setError(null);
    const res = await fetch('/api/auth/mfa/enable', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ code: enableCode }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || 'Failed to activate MFA');
      return;
    }
    setBackupCodes(data.backupCodes || []);
    setTotpSetup(null);
    setEnableCode('');
    onUserUpdated({ ...user, mfa_enabled: 1 });
    setStatusMessage('TOTP Multi-Factor Authentication is now active.');
  };

  const handleDisableMfa = async (e: FormEvent) => {
    e.preventDefault();
    if (!authToken || !user) return;
    setError(null);
    const res = await fetch('/api/auth/mfa/disable', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ code: disableCode }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || 'Failed to disable MFA');
      return;
    }
    setDisableCode('');
    setBackupCodes(null);
    onUserUpdated({ ...user, mfa_enabled: 0 });
    setStatusMessage('MFA has been disabled.');
  };

  const handleExportData = async () => {
    if (!authToken) return;
    const res = await fetch('/api/privacy/export', {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    const data = await res.json();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `shopkro-personal-data-${user?.id || 'export'}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMessage('Personal data archive exported.');
  };

  const handleConsent = async () => {
    if (!authToken || !user) return;
    const res = await fetch('/api/privacy/consent', {
      method: 'POST',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    const data = await res.json();
    if (res.ok) {
      onUserUpdated({ ...user, privacy_consent_at: data.privacy_consent_at });
      setStatusMessage('Privacy consent updated.');
    }
  };

  const handleDeleteAccount = async () => {
    if (!authToken) return;
    const res = await fetch('/api/privacy/account', {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (res.ok) {
      onLogout();
      onClose();
    }
  };

  const handleViewOrderReceipt = async (ord: OrderRecord) => {
    if (!authToken) return;
    setError(null);
    const res = await fetch(`/api/orders/${ord.id}/receipt`, {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (!res.ok) {
      setError('Unable to load payment receipt proof.');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    setReceiptPreview({
      orderNumber: ord.order_number,
      mime: ord.receipt_mime || blob.type,
      url,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-sm" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden max-h-[90vh] flex flex-col"
      >
        <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-amber-600 dark:text-amber-400" />
            <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-50">
              {user ? `Account & Security · ${user.name}` : 'ShopKro Account & Security'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5">
          {!user ? (
            mfaChallengeId ? (
              <form onSubmit={handleVerifyMfaLogin} className="space-y-4">
                <div className="p-4 rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/70 dark:bg-amber-950/30">
                  <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-50">
                    Multi-Factor Authentication Required
                  </h3>
                  <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-300">
                    Enter the 6-digit code from your authenticator app or a single-use backup code.
                  </p>
                </div>
                <input
                  required
                  type="text"
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value)}
                  placeholder="123456 or XXXX-XXXX"
                  className="w-full px-4 py-2.5 text-sm font-mono-tabular rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100"
                />
                {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={busy}
                    className="flex-1 py-2.5 text-sm font-semibold rounded-lg bg-zinc-900 dark:bg-amber-500 text-white dark:text-zinc-950 cursor-pointer"
                  >
                    {busy ? 'Verifying...' : 'Verify & Sign In'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMfaChallengeId(null)}
                    className="px-4 py-2.5 text-sm font-semibold rounded-lg border border-zinc-200 dark:border-zinc-700 cursor-pointer"
                  >
                    Back
                  </button>
                </div>
              </form>
            ) : (
              <>
                <div className="flex flex-wrap gap-1.5 p-1 bg-zinc-100 dark:bg-zinc-900 rounded-lg">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setError(null);
                    }}
                    className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                      mode === 'login'
                        ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white'
                        : 'text-zinc-600 dark:text-zinc-400'
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('register');
                      setError(null);
                    }}
                    className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                      mode === 'register'
                        ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white'
                        : 'text-zinc-600 dark:text-zinc-400'
                    }`}
                  >
                    Create Account
                  </button>
                  {needsAdminSetup && (
                    <button
                      type="button"
                      onClick={() => {
                        setMode('bootstrap');
                        setError(null);
                      }}
                      className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                        mode === 'bootstrap'
                          ? 'bg-amber-500 text-zinc-950'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      Claim Admin Setup
                    </button>
                  )}
                </div>

                {mode === 'bootstrap' && (
                  <div className="p-3.5 rounded-lg border border-amber-300/60 dark:border-amber-800/60 bg-amber-50/60 dark:bg-amber-950/30 text-xs text-zinc-700 dark:text-zinc-300">
                    First-run setup: Create the primary ShopKro Administrator account to unlock real-time analytics, RBAC management, webhooks, and audit logs.
                  </div>
                )}

                <form onSubmit={handleAuthSubmit} className="space-y-3.5">
                  {(mode === 'register' || mode === 'bootstrap') && (
                    <input
                      required
                      type="text"
                      placeholder="Full Name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100"
                    />
                  )}
                  <input
                    required
                    type="email"
                    placeholder="Email Address"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100"
                  />
                  <input
                    required
                    type="password"
                    minLength={8}
                    placeholder="Password (minimum 8 characters)"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100"
                  />
                  {mode === 'bootstrap' && hasEnvPasscode && (
                    <input
                      required
                      type="password"
                      placeholder="Server Admin Passcode"
                      value={passcode}
                      onChange={(e) => setPasscode(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100"
                    />
                  )}
                  {mode === 'register' && (
                    <label className="flex items-start gap-2 text-xs text-zinc-600 dark:text-zinc-400">
                      <input
                        type="checkbox"
                        checked={privacyConsent}
                        onChange={(e) => setPrivacyConsent(e.target.checked)}
                        className="mt-0.5 rounded"
                      />
                      <span>
                        I consent to ShopKro processing my order and account data in compliance with GDPR/PDPA privacy protections.
                      </span>
                    </label>
                  )}

                  {error && (
                    <p className="text-xs font-medium text-red-600 dark:text-red-400">{error}</p>
                  )}

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-2.5 text-sm font-semibold rounded-lg bg-zinc-900 dark:bg-amber-500 text-white dark:text-zinc-950 hover:bg-zinc-800 dark:hover:bg-amber-400 cursor-pointer disabled:opacity-50"
                  >
                    {busy
                      ? 'Processing...'
                      : mode === 'bootstrap'
                        ? 'Claim Administrator Workspace'
                        : mode === 'register'
                          ? 'Create Account'
                          : 'Sign In'}
                  </button>
                </form>
              </>
            )
          ) : (
            <div className="space-y-5">
              <div className="flex items-center justify-between gap-4 pb-4 border-b border-zinc-200 dark:border-zinc-800">
                <div>
                  <p className="text-sm font-bold text-zinc-900 dark:text-zinc-50">{user.email}</p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Role: <span className="uppercase font-semibold text-amber-600 dark:text-amber-400">{user.role}</span>
                    <span className="mx-1.5">·</span>
                    MFA: {user.mfa_enabled ? 'Enabled' : 'Not Configured'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onLogout}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" /> Sign Out
                </button>
              </div>

              <div className="flex gap-1.5 p-1 bg-zinc-100 dark:bg-zinc-900 rounded-lg">
                {[
                  { id: 'security', label: 'MFA Security' },
                  { id: 'orders', label: 'My Orders' },
                  { id: 'privacy', label: 'Privacy & Data' },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setTab(t.id as 'security' | 'orders' | 'privacy');
                      setError(null);
                      setStatusMessage(null);
                    }}
                    className={`flex-1 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                      tab === t.id
                        ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white'
                        : 'text-zinc-600 dark:text-zinc-400'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {statusMessage && (
                <div className="p-3 rounded-lg border border-emerald-300 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{statusMessage}</span>
                </div>
              )}

              {error && (
                <p className="text-xs font-medium text-red-600 dark:text-red-400">{error}</p>
              )}

              {tab === 'security' && (
                <div className="space-y-4">
                  {user.mfa_enabled ? (
                    <div className="space-y-4">
                      <div className="p-4 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/60 dark:bg-emerald-950/20 text-xs text-zinc-700 dark:text-zinc-300">
                        Two-factor authentication (RFC 6238 TOTP) is active on your account.
                      </div>
                      {backupCodes && (
                        <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900">
                          <p className="text-xs font-bold text-zinc-900 dark:text-zinc-100 mb-2">
                            Save Your Single-Use Backup Recovery Codes
                          </p>
                          <div className="grid grid-cols-3 gap-2 font-mono-tabular text-xs text-zinc-700 dark:text-zinc-300">
                            {backupCodes.map((c) => (
                              <div key={c} className="p-1.5 rounded bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-center">
                                {c}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                      <form onSubmit={handleDisableMfa} className="flex gap-2">
                        <input
                          required
                          type="text"
                          placeholder="Current 6-digit TOTP to disable"
                          value={disableCode}
                          onChange={(e) => setDisableCode(e.target.value)}
                          className="flex-1 px-3 py-2 text-sm font-mono-tabular rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                        />
                        <button
                          type="submit"
                          className="px-4 py-2 text-xs font-semibold rounded-lg border border-red-300 dark:border-red-900 text-red-600 dark:text-red-400 cursor-pointer"
                        >
                          Disable MFA
                        </button>
                      </form>
                    </div>
                  ) : totpSetup ? (
                    <form onSubmit={handleEnableMfa} className="space-y-4">
                      <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 space-y-2">
                        <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                          Add this secret key to Google Authenticator, Authy, or 1Password:
                        </p>
                        <div className="p-2.5 rounded-lg bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 font-mono-tabular text-xs select-all break-all">
                          {totpSetup.secret}
                        </div>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 break-all">
                          URI: {totpSetup.otpAuthUri}
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <input
                          required
                          type="text"
                          maxLength={6}
                          placeholder="Enter 6-digit code"
                          value={enableCode}
                          onChange={(e) => setEnableCode(e.target.value)}
                          className="flex-1 px-3.5 py-2 text-sm font-mono-tabular rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                        />
                        <button
                          type="submit"
                          className="px-4 py-2 text-xs font-semibold rounded-lg bg-zinc-900 dark:bg-amber-500 text-white dark:text-zinc-950 cursor-pointer"
                        >
                          Verify &amp; Activate
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 flex items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                          Enable TOTP Multi-Factor Authentication
                        </p>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                          Protect your account and checkout history with 6-digit authenticator verification.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleInitMfa}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-zinc-900 dark:bg-amber-500 text-white dark:text-zinc-950 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <KeyRound className="w-3.5 h-3.5" /> Setup MFA
                      </button>
                    </div>
                  )}
                </div>
              )}

              {tab === 'orders' && (
                <div className="space-y-3">
                  {orders.length === 0 ? (
                    <p className="text-sm text-zinc-500 dark:text-zinc-400 py-6 text-center">
                      No orders linked to {user.email} yet.
                    </p>
                  ) : (
                    orders.map((ord) => (
                      <div
                        key={ord.id}
                        className="p-3.5 rounded-lg border border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-4 text-xs"
                      >
                        <div>
                          <p className="font-mono-tabular font-bold text-zinc-900 dark:text-zinc-100">
                            {ord.order_number}
                          </p>
                          <p className="text-zinc-500 dark:text-zinc-400">
                            {ord.city} · {ord.payment_method.toUpperCase()} ••••{ord.payment_last4}
                          </p>
                          {ord.receipt_filename && (
                            <button
                              type="button"
                              onClick={() => handleViewOrderReceipt(ord)}
                              className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
                            >
                              <FileCheck2 className="w-3.5 h-3.5" /> View Receipt Proof
                            </button>
                          )}
                        </div>
                        <div className="text-right">
                          <p className="font-bold text-zinc-900 dark:text-zinc-100 tabular-nums">
                            PKR {ord.total_pkr.toLocaleString()}
                          </p>
                          <p className="uppercase font-semibold text-amber-600 dark:text-amber-400">
                            {ord.status}
                          </p>
                        </div>
                      </div>
                    ))
                  )}
                  {receiptPreview && (
                    <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 space-y-3">
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span>Receipt Proof · {receiptPreview.orderNumber}</span>
                        <button
                          type="button"
                          onClick={() => {
                            URL.revokeObjectURL(receiptPreview.url);
                            setReceiptPreview(null);
                          }}
                          className="text-zinc-500 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
                        >
                          Close
                        </button>
                      </div>
                      {receiptPreview.mime.startsWith('image/') ? (
                        <img
                          src={receiptPreview.url}
                          alt={`Receipt for ${receiptPreview.orderNumber}`}
                          className="max-h-64 w-auto rounded-lg border border-zinc-200 dark:border-zinc-700"
                        />
                      ) : (
                        <a
                          href={receiptPreview.url}
                          download={`receipt-${receiptPreview.orderNumber}.pdf`}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-900 dark:bg-amber-500 text-white dark:text-zinc-950 text-xs font-semibold"
                        >
                          <Download className="w-3.5 h-3.5" /> Download PDF Receipt
                        </a>
                      )}
                    </div>
                  )}
                </div>
              )}

              {tab === 'privacy' && (
                <div className="space-y-3">
                  <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Privacy Consent</p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        {user.privacy_consent_at
                          ? `Recorded on ${user.privacy_consent_at.slice(0, 10)}`
                          : 'Consent not yet recorded'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleConsent}
                      className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-zinc-300 dark:border-zinc-700 cursor-pointer"
                    >
                      Confirm Consent
                    </button>
                  </div>

                  <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                        Data Portability Export
                      </p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        Download your profile and order history in JSON format.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleExportData}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" /> Export JSON
                    </button>
                  </div>

                  <div className="p-4 rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50/40 dark:bg-red-950/20 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-semibold text-red-700 dark:text-red-400">
                        Right to Erasure
                      </p>
                      <p className="text-xs text-zinc-600 dark:text-zinc-400">
                        Delete your account and anonymize stored personal contact details.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleDeleteAccount}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-red-600 text-white hover:bg-red-700 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete Account
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
