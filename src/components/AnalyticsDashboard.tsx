import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Activity,
  Download,
  FileText,
  Bell,
  Shield,
  Users,
  Lock,
  AlertTriangle,
  Search,
  RefreshCw,
  FileCheck2,
  X,
  Sliders,
} from 'lucide-react';
import type {
  AlertIncident,
  AlertRule,
  AnalyticsSummary,
  AuditLog,
  OrderRecord,
  SiteConfig,
  SupportTicket,
  User,
  UserRole,
} from '../types';
import { exportAnalyticsPdf } from '../utils/crypto';
import { AdminControlPanel } from './AdminControlPanel';

interface AnalyticsDashboardProps {
  user: User | null;
  authToken: string | null;
  wsConnected: boolean;
  siteConfig: SiteConfig;
  onSiteConfigUpdated: (cfg: SiteConfig) => void;
  initialTab?: 'overview' | 'admin' | 'alerts' | 'operations' | 'rbac';
  liveTick: {
    p50_latency_ms: number;
    p95_latency_ms: number;
    p99_latency_ms: number;
    active_users: number;
    engagement_events: number;
    error_rate_pct: number;
    concurrent_requests: number;
  } | null;
  onOpenAccount: () => void;
}

export function AnalyticsDashboard({
  user,
  authToken,
  wsConnected,
  siteConfig,
  onSiteConfigUpdated,
  initialTab = 'overview',
  liveTick,
  onOpenAccount,
}: AnalyticsDashboardProps) {
  const [activeTab, setActiveTab] = useState<'overview' | 'admin' | 'alerts' | 'operations' | 'rbac'>(initialTab);
  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);
  const [fromDate, setFromDate] = useState(() => {
    const d = new Date(Date.now() - 14 * 86400_000);
    return d.toISOString().slice(0, 10);
  });
  const [toDate, setToDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [rules, setRules] = useState<AlertRule[]>([]);
  const [incidents, setIncidents] = useState<AlertIncident[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [auditSearch, setAuditSearch] = useState('');
  const [auditAction, setAuditAction] = useState('All');
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState('all');

  const [ruleWebhookDrafts, setRuleWebhookDrafts] = useState<Record<number, string>>({});
  const [ruleThresholdDrafts, setRuleThresholdDrafts] = useState<Record<number, string>>({});
  const [receiptPreview, setReceiptPreview] = useState<{
    orderNumber: string;
    mime: string;
    url: string;
  } | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const hasAccess = user && ['admin', 'manager', 'analyst'].includes(user.role);

  const fetchSummary = useCallback(async () => {
    if (!authToken || !hasAccess) return;
    const fromIso = new Date(`${fromDate}T00:00:00.000Z`).toISOString();
    const toIso = new Date(`${toDate}T23:59:59.999Z`).toISOString();
    const res = await fetch(
      `/api/analytics/summary?from=${encodeURIComponent(fromIso)}&to=${encodeURIComponent(toIso)}`,
      { headers: { Authorization: `Bearer ${authToken}` } }
    );
    if (res.ok) {
      setSummary(await res.json());
    }
  }, [authToken, hasAccess, fromDate, toDate]);

  const fetchAlerts = useCallback(async () => {
    if (!authToken || !hasAccess) return;
    const res = await fetch('/api/alerts', { headers: { Authorization: `Bearer ${authToken}` } });
    if (res.ok) {
      const data = await res.json();
      setRules(data.rules || []);
      setIncidents(data.incidents || []);
      const wh: Record<number, string> = {};
      const th: Record<number, string> = {};
      for (const r of data.rules || []) {
        wh[r.id] = r.webhook_url || '';
        th[r.id] = String(r.threshold);
      }
      setRuleWebhookDrafts(wh);
      setRuleThresholdDrafts(th);
    }
  }, [authToken, hasAccess]);

  const fetchOperations = useCallback(async () => {
    if (!authToken || !hasAccess) return;
    const [ordRes, tktRes] = await Promise.all([
      fetch('/api/orders', { headers: { Authorization: `Bearer ${authToken}` } }),
      user?.role === 'admin' || user?.role === 'manager'
        ? fetch('/api/support/tickets', { headers: { Authorization: `Bearer ${authToken}` } })
        : Promise.resolve(null),
    ]);
    if (ordRes.ok) {
      const d = await ordRes.json();
      setOrders(d.orders || []);
    }
    if (tktRes && tktRes.ok) {
      const d = await tktRes.json();
      setTickets(d.tickets || []);
    }
  }, [authToken, hasAccess, user?.role]);

  const fetchRbacAndAudit = useCallback(async () => {
    if (!authToken || !hasAccess) return;
    if (user?.role === 'admin') {
      const uRes = await fetch('/api/admin/users', { headers: { Authorization: `Bearer ${authToken}` } });
      if (uRes.ok) {
        const d = await uRes.json();
        setUsers(d.users || []);
      }
    }
    if (user?.role === 'admin' || user?.role === 'analyst') {
      const aRes = await fetch(
        `/api/audit-logs?q=${encodeURIComponent(auditSearch)}&action=${encodeURIComponent(auditAction)}`,
        { headers: { Authorization: `Bearer ${authToken}` } }
      );
      if (aRes.ok) {
        const d = await aRes.json();
        setAuditLogs(d.logs || []);
      }
    }
  }, [authToken, hasAccess, user?.role, auditSearch, auditAction]);

  useEffect(() => {
    fetchSummary();
  }, [fetchSummary]);

  useEffect(() => {
    if (activeTab === 'alerts') fetchAlerts();
    else if (activeTab === 'operations') fetchOperations();
    else if (activeTab === 'rbac') fetchRbacAndAudit();
  }, [activeTab, fetchAlerts, fetchOperations, fetchRbacAndAudit]);

  if (!hasAccess) {
    return (
      <section className="max-w-3xl mx-auto px-4 sm:px-6 py-20 text-center">
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-8 sm:p-10">
          <div className="w-12 h-12 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto mb-4">
            <Lock className="w-6 h-6" />
          </div>
          <h2 className="text-2xl font-bold text-zinc-900 dark:text-zinc-50">
            Role-Protected Operations &amp; Analytics Console
          </h2>
          <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400 max-w-lg mx-auto">
            {user
              ? `Your current role (${user.role}) does not include analytics permissions. Contact an administrator to assign Admin, Manager, or Analyst access.`
              : 'Sign in with an Admin, Manager, or Analyst account—or claim the first-run Admin workspace—to access real-time latency charts, CSV/PDF exports, webhooks, and audit logs.'}
          </p>
          <button
            type="button"
            onClick={onOpenAccount}
            className="mt-6 px-5 py-2.5 rounded-lg bg-zinc-900 dark:bg-amber-500 text-white dark:text-zinc-950 text-sm font-semibold cursor-pointer"
          >
            {user ? 'Manage Account' : 'Sign In / Claim Admin Setup'}
          </button>
        </div>
      </section>
    );
  }

  const applyPreset = (days: number) => {
    const end = new Date();
    const start = new Date(Date.now() - days * 86400_000);
    setFromDate(start.toISOString().slice(0, 10));
    setToDate(end.toISOString().slice(0, 10));
  };

  const handleExportCsv = async () => {
    if (!authToken) return;
    const fromIso = new Date(`${fromDate}T00:00:00.000Z`).toISOString();
    const toIso = new Date(`${toDate}T23:59:59.999Z`).toISOString();
    const res = await fetch(
      `/api/analytics/export?format=csv&from=${encodeURIComponent(fromIso)}&to=${encodeURIComponent(toIso)}`,
      { headers: { Authorization: `Bearer ${authToken}` } }
    );
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `shopkro-analytics-${fromDate}-to-${toDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportOrdersCsv = async () => {
    if (!authToken) return;
    const res = await fetch('/api/admin/orders/export', {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (!res.ok) {
      setError('Unable to export orders CSV');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'shopkro-orders-report.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveRule = async (e: FormEvent, rule: AlertRule) => {
    e.preventDefault();
    if (!authToken) return;
    setError(null);
    setFeedback(null);
    const res = await fetch('/api/alerts/rules', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        id: rule.id,
        threshold: Number(ruleThresholdDrafts[rule.id] || rule.threshold),
        enabled: true,
        webhookUrl: ruleWebhookDrafts[rule.id] || null,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || 'Failed to update alert rule');
      return;
    }
    setFeedback(`Saved threshold and webhook policy for "${rule.name}".`);
    fetchAlerts();
  };

  const handleTestBreach = async (ruleId: number) => {
    if (!authToken) return;
    setError(null);
    setFeedback(null);
    const res = await fetch('/api/alerts/test-breach', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ ruleId }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || 'Failed to trigger threshold test');
      return;
    }
    setFeedback(`Threshold breach triggered (${data.observedValue}). Webhook delivery: ${data.webhookStatus}`);
    fetchAlerts();
  };

  const handleOrderStatus = async (orderId: number, status: string) => {
    if (!authToken) return;
    const res = await fetch(`/api/orders/${orderId}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      setFeedback(`Order status updated to ${status} and broadcast via WebSocket push.`);
      fetchOperations();
    }
  };

  const handleRoleChange = async (userId: number, role: UserRole) => {
    if (!authToken) return;
    const res = await fetch(`/api/admin/users/${userId}/role`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ role }),
    });
    if (res.ok) {
      setFeedback(`Updated user #${userId} role to ${role}.`);
      fetchRbacAndAudit();
    }
  };

  const handleViewReceipt = async (ord: OrderRecord) => {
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

  const series = summary?.series || [];
  const maxEngagement = Math.max(100, ...series.map((s) => s.engagement_events));
  const maxLatency = Math.max(120, ...series.map((s) => s.p99_latency_ms));

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-zinc-200 dark:border-zinc-800">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-zinc-500 dark:text-zinc-400">
            <span>ShopKro Operations</span>
            <span>/</span>
            <span className="text-zinc-900 dark:text-zinc-200 font-semibold">
              Real-Time Analytics &amp; Security
            </span>
          </div>
          <h1 className="mt-1.5 text-2xl sm:text-3xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
            Service Performance &amp; Governance
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs font-medium text-zinc-700 dark:text-zinc-300">
            <span
              className={`w-2 h-2 rounded-full ${wsConnected ? 'bg-emerald-500' : 'bg-zinc-400'}`}
            />
            {wsConnected ? 'WebSocket Stream Live' : 'Reconnecting Stream'}
          </span>

          {summary && (
            <>
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-semibold text-zinc-800 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Export CSV
              </button>
              <button
                type="button"
                onClick={() => exportAnalyticsPdf(summary)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-zinc-900 dark:bg-amber-500 text-white dark:text-zinc-950 text-xs font-semibold hover:bg-zinc-800 dark:hover:bg-amber-400 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" /> Export PDF
              </button>
            </>
          )}
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 p-1 bg-zinc-100 dark:bg-zinc-900 rounded-xl w-fit">
        {[
          { id: 'overview', label: 'Performance & Latency', icon: Activity },
          ...(user?.role === 'admin' || user?.role === 'manager'
            ? [{ id: 'admin', label: 'Admin Control', icon: Sliders }]
            : []),
          { id: 'alerts', label: 'Automated Alerts & Webhooks', icon: Bell },
          { id: 'operations', label: 'Orders & WhatsApp Desk', icon: Users },
          { id: 'rbac', label: 'RBAC & Audit Logs', icon: Shield },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id as typeof activeTab);
                setFeedback(null);
                setError(null);
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
              }`}
            >
              <Icon className="w-3.5 h-3.5" /> {tab.label}
            </button>
          );
        })}
      </div>

      {feedback && (
        <div className="p-3.5 rounded-lg border border-emerald-300 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 text-xs font-medium text-emerald-800 dark:text-emerald-300">
          {feedback}
        </div>
      )}
      {error && (
        <div className="p-3.5 rounded-lg border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-xs font-medium text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Date Range Filter Bar */}
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <label className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                From
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="ml-2 px-2.5 py-1.5 text-xs font-mono-tabular rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
                />
              </label>
              <label className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                To
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="ml-2 px-2.5 py-1.5 text-xs font-mono-tabular rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
                />
              </label>
              <button
                type="button"
                onClick={fetchSummary}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" /> Apply
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              {[
                { label: '24h', days: 1 },
                { label: '7D', days: 7 },
                { label: '14D', days: 14 },
                { label: '30D', days: 30 },
              ].map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => applyPreset(p.days)}
                  className="px-2.5 py-1 text-xs font-semibold rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700 cursor-pointer"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {/* KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Live p95 / p99 Latency</p>
              <p className="mt-2 text-2xl font-bold font-mono-tabular text-zinc-900 dark:text-zinc-50">
                {liveTick?.p95_latency_ms ?? summary?.kpis.liveP95Ms ?? 0}ms{' '}
                <span className="text-sm font-normal text-zinc-500">
                  / {liveTick?.p99_latency_ms ?? summary?.kpis.liveP99Ms ?? 0}ms
                </span>
              </p>
              <p className="mt-1 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                p50 median: {liveTick?.p50_latency_ms ?? summary?.kpis.liveP50Ms ?? 0}ms
              </p>
            </div>

            <div className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Range Revenue &amp; Orders</p>
              <p className="mt-2 text-2xl font-bold font-mono-tabular text-zinc-900 dark:text-zinc-50">
                PKR {(summary?.kpis.totalRevenuePkr ?? 0).toLocaleString()}
              </p>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                {summary?.kpis.totalOrders ?? 0} verified encrypted orders
              </p>
            </div>

            <div className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">User Engagement (Avg/Day)</p>
              <p className="mt-2 text-2xl font-bold font-mono-tabular text-zinc-900 dark:text-zinc-50">
                {(summary?.kpis.avgDailyEngagement ?? 0).toLocaleString()}
              </p>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                Active WS clients: {liveTick?.active_users ?? summary?.kpis.activeWsClients ?? 1}
              </p>
            </div>

            <div className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">DB Concurrency Engine</p>
              <p className="mt-2 text-2xl font-bold font-mono-tabular text-zinc-900 dark:text-zinc-50 uppercase">
                SQLite {summary?.kpis.dbJournalMode || 'WAL'}
              </p>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                Peak concurrent reqs: {liveTick?.concurrent_requests ?? summary?.kpis.peakConcurrentRequests ?? 1}
              </p>
            </div>
          </div>

          {/* Dual Charts: Engagement & System Latency Trends */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Engagement Trend Chart */}
            <div className="p-6 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-50">User Engagement Trend</h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Daily search, catalog views, and checkout actions
                  </p>
                </div>
                <span className="text-xs font-mono-tabular text-amber-600 dark:text-amber-400 font-semibold">
                  {series.length} days
                </span>
              </div>

              {series.length === 0 ? (
                <div className="h-56 flex items-center justify-center text-xs text-zinc-500">
                  No engagement data in selected date range.
                </div>
              ) : (
                <div className="h-56 flex items-end gap-1.5 pt-6">
                  {series.map((pt) => {
                    const pct = Math.max(8, Math.round((pt.engagement_events / maxEngagement) * 100));
                    return (
                      <div key={pt.recorded_at} className="flex-1 flex flex-col items-center group relative h-full justify-end">
                        <div className="hidden group-hover:block absolute -top-2 z-10 px-2 py-1 rounded bg-zinc-900 text-white text-[10px] font-mono-tabular whitespace-nowrap">
                          {pt.recorded_at.slice(5, 10)}: {pt.engagement_events} events ({pt.active_users} users)
                        </div>
                        <div
                          style={{ height: `${pct}%` }}
                          className="w-full rounded-t bg-amber-500/80 dark:bg-amber-400/80 group-hover:bg-amber-600 transition-colors"
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* System Latency Trend Chart */}
            <div className="p-6 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-50">
                    System Latency Trends (p50 / p95 / p99)
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    API &amp; database query response percentiles in milliseconds
                  </p>
                </div>
                <div className="flex items-center gap-3 text-[11px] font-medium">
                  <span className="text-emerald-600 dark:text-emerald-400">p50</span>
                  <span className="text-amber-600 dark:text-amber-400">p95</span>
                  <span className="text-red-600 dark:text-red-400">p99</span>
                </div>
              </div>

              {series.length === 0 ? (
                <div className="h-56 flex items-center justify-center text-xs text-zinc-500">
                  No latency telemetry in selected date range.
                </div>
              ) : (
                <svg viewBox="0 0 600 200" className="w-full h-56 overflow-visible">
                  {[0.25, 0.5, 0.75, 1].map((g) => (
                    <line
                      key={g}
                      x1="0"
                      x2="600"
                      y1={200 - g * 180}
                      y2={200 - g * 180}
                      stroke="currentColor"
                      className="text-zinc-200 dark:text-zinc-800"
                      strokeDasharray="3 3"
                    />
                  ))}
                  {(() => {
                    const mkPath = (selector: (p: (typeof series)[0]) => number) =>
                      series
                        .map((pt, i) => {
                          const x = series.length === 1 ? 300 : (i / (series.length - 1)) * 600;
                          const y = 195 - (selector(pt) / maxLatency) * 180;
                          return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
                        })
                        .join(' ');
                    return (
                      <>
                        <path d={mkPath((p) => p.p99_latency_ms)} fill="none" stroke="#dc2626" strokeWidth="2" />
                        <path d={mkPath((p) => p.p95_latency_ms)} fill="none" stroke="#d97706" strokeWidth="2.5" />
                        <path d={mkPath((p) => p.p50_latency_ms)} fill="none" stroke="#16a34a" strokeWidth="2" />
                      </>
                    );
                  })()}
                </svg>
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'admin' && authToken && user && (user.role === 'admin' || user.role === 'manager') && (
        <AdminControlPanel
          authToken={authToken}
          userRole={user.role}
          siteConfig={siteConfig}
          onSiteConfigUpdated={onSiteConfigUpdated}
          onFeedback={setFeedback}
          onError={setError}
        />
      )}

      {activeTab === 'alerts' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {rules.map((rule) => (
              <form
                key={rule.id}
                onSubmit={(e) => handleSaveRule(e, rule)}
                className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-50">{rule.name}</h3>
                    <p className="text-xs font-mono-tabular text-zinc-500 dark:text-zinc-400">
                      {rule.metric_key} &gt; threshold
                    </p>
                  </div>
                  <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 mb-1">
                    Threshold Value
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={ruleThresholdDrafts[rule.id] ?? rule.threshold}
                    onChange={(e) =>
                      setRuleThresholdDrafts((prev) => ({ ...prev, [rule.id]: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-xs font-mono-tabular rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 mb-1">
                    Webhook Endpoint URL (HMAC-SHA256 Signed)
                  </label>
                  <input
                    type="url"
                    placeholder="https://hooks.example.com/shopkro-alerts"
                    value={ruleWebhookDrafts[rule.id] ?? ''}
                    onChange={(e) =>
                      setRuleWebhookDrafts((prev) => ({ ...prev, [rule.id]: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-xs font-mono-tabular rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                  />
                </div>

                <div className="flex gap-2 pt-1">
                  <button
                    type="submit"
                    className="flex-1 py-2 text-xs font-semibold rounded-lg bg-zinc-900 dark:bg-amber-500 text-white dark:text-zinc-950 cursor-pointer"
                  >
                    Save Rule
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTestBreach(rule.id)}
                    className="px-3 py-2 text-xs font-semibold rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                  >
                    Test Alert
                  </button>
                </div>
              </form>
            ))}
          </div>

          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-50">
                Automated Breach Incidents &amp; Webhook Delivery Log
              </h3>
              <span className="text-xs text-zinc-500 tabular-nums">{incidents.length} incidents</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-zinc-50 dark:bg-zinc-950 text-zinc-500 dark:text-zinc-400">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Timestamp</th>
                    <th className="px-4 py-2.5 font-semibold">Rule</th>
                    <th className="px-4 py-2.5 font-semibold">Observed / Limit</th>
                    <th className="px-4 py-2.5 font-semibold">Webhook Status</th>
                    <th className="px-4 py-2.5 font-semibold">Response</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {incidents.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-zinc-500">
                        No threshold breaches recorded yet. Use &ldquo;Test Alert&rdquo; above to verify webhook delivery.
                      </td>
                    </tr>
                  ) : (
                    incidents.map((inc) => (
                      <tr key={inc.id}>
                        <td className="px-4 py-2.5 font-mono-tabular text-zinc-500">
                          {inc.created_at.slice(0, 19).replace('T', ' ')}
                        </td>
                        <td className="px-4 py-2.5 font-semibold text-zinc-900 dark:text-zinc-100">
                          {inc.rule_name}
                        </td>
                        <td className="px-4 py-2.5 font-mono-tabular text-red-600 dark:text-red-400">
                          {inc.observed_value} &gt; {inc.threshold}
                        </td>
                        <td className="px-4 py-2.5 font-mono-tabular">{inc.webhook_status}</td>
                        <td className="px-4 py-2.5 text-zinc-500 max-w-xs truncate">{inc.webhook_response}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'operations' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-50">
                  Encrypted Orders &amp; Push Dispatch
                </h3>
                <button
                  type="button"
                  onClick={() => void handleExportOrdersCsv()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-semibold hover:border-amber-500 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> Export Orders CSV
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                <div className="relative flex-1 min-w-[160px]">
                  <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder="Filter SK-ref, customer, city..."
                    className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                  />
                </div>
                <select
                  value={orderStatusFilter}
                  onChange={(e) => setOrderStatusFilter(e.target.value)}
                  className="px-2.5 py-1.5 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                >
                  <option value="all">All Statuses</option>
                  <option value="confirmed">Confirmed</option>
                  <option value="processing">Processing</option>
                  <option value="dispatched">Dispatched</option>
                  <option value="delivered">Delivered</option>
                </select>
              </div>
            </div>
            <div className="divide-y divide-zinc-100 dark:divide-zinc-800 max-h-[420px] overflow-y-auto">
              {orders
                .filter((ord) => {
                  if (orderStatusFilter !== 'all' && ord.status !== orderStatusFilter) return false;
                  const q = orderSearch.trim().toLowerCase();
                  if (!q) return true;
                  return (
                    ord.order_number.toLowerCase().includes(q) ||
                    ord.customer_name.toLowerCase().includes(q) ||
                    ord.city.toLowerCase().includes(q)
                  );
                })
                .map((ord) => (
                  <div key={ord.id} className="p-4 flex items-center justify-between gap-4 text-xs">
                    <div className="min-w-0">
                      <p className="font-mono-tabular font-bold text-zinc-900 dark:text-zinc-100">
                        {ord.order_number} · {ord.customer_name}
                      </p>
                      <p className="text-zinc-500 dark:text-zinc-400">
                        {ord.city} · PKR {ord.total_pkr.toLocaleString()} ({ord.payment_method.toUpperCase()} ••••{ord.payment_last4})
                      </p>
                      {ord.receipt_filename && (
                        <button
                          type="button"
                          onClick={() => handleViewReceipt(ord)}
                          className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
                        >
                          <FileCheck2 className="w-3.5 h-3.5" /> View Receipt Proof
                        </button>
                      )}
                    </div>
                    <select
                      value={ord.status}
                      disabled={user?.role === 'analyst'}
                      onChange={(e) => handleOrderStatus(ord.id, e.target.value)}
                      className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 font-semibold capitalize shrink-0"
                    >
                      <option value="confirmed">Confirmed</option>
                      <option value="processing">Processing</option>
                      <option value="dispatched">Dispatched</option>
                      <option value="delivered">Delivered</option>
                    </select>
                  </div>
                ))}
            </div>
          </div>

          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800">
              <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-50">
                WhatsApp Support Queue (03006316551 &amp; 6166551)
              </h3>
            </div>
            <div className="divide-y divide-zinc-100 dark:divide-zinc-800 max-h-[420px] overflow-y-auto">
              {tickets.length === 0 ? (
                <p className="p-8 text-center text-xs text-zinc-500">No support tickets submitted yet.</p>
              ) : (
                tickets.map((t) => (
                  <div key={t.id} className="p-4 space-y-1 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-mono-tabular font-bold text-zinc-900 dark:text-zinc-100">
                        {t.ticket_ref} · {t.customer_name}
                      </span>
                      <span className="font-mono-tabular text-emerald-600 dark:text-emerald-400">
                        {t.target_whatsapp}
                      </span>
                    </div>
                    <p className="text-zinc-600 dark:text-zinc-300">{t.message}</p>
                    <p className="text-[11px] text-zinc-400 font-mono-tabular">
                      {t.delivery_status} · {t.customer_phone}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'rbac' && (
        <div className="space-y-6">
          {user?.role === 'admin' && (
            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
              <div className="px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800">
                <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-50">
                  Role-Based Access Control (RBAC) Directory
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-zinc-50 dark:bg-zinc-950 text-zinc-500">
                    <tr>
                      <th className="px-4 py-2.5">User</th>
                      <th className="px-4 py-2.5">Email</th>
                      <th className="px-4 py-2.5">MFA</th>
                      <th className="px-4 py-2.5">Assigned Role</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                    {users.map((u) => (
                      <tr key={u.id}>
                        <td className="px-4 py-2.5 font-semibold text-zinc-900 dark:text-zinc-100">{u.name}</td>
                        <td className="px-4 py-2.5 font-mono-tabular text-zinc-600 dark:text-zinc-300">{u.email}</td>
                        <td className="px-4 py-2.5">{u.mfa_enabled ? 'TOTP Active' : 'Off'}</td>
                        <td className="px-4 py-2.5">
                          <select
                            value={u.role}
                            disabled={u.id === user.id}
                            onChange={(e) => handleRoleChange(u.id, e.target.value as UserRole)}
                            className="px-2.5 py-1 rounded border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 font-semibold"
                          >
                            <option value="admin">Admin</option>
                            <option value="manager">Manager</option>
                            <option value="analyst">Analyst</option>
                            <option value="customer">Customer</option>
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-50">Detailed Security &amp; Audit Logs</h3>
              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={auditSearch}
                    onChange={(e) => setAuditSearch(e.target.value)}
                    placeholder="Filter actor or details..."
                    className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                  />
                </div>
                <select
                  value={auditAction}
                  onChange={(e) => setAuditAction(e.target.value)}
                  className="px-2.5 py-1.5 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                >
                  <option value="All">All Actions</option>
                  <option value="ORDER_CREATED_ENCRYPTED">Encrypted Orders</option>
                  <option value="WHATSAPP_SUPPORT_DISPATCHED">WhatsApp Support</option>
                  <option value="AUTH_LOGIN">Logins</option>
                  <option value="AUTH_MFA_VERIFIED">MFA Verifications</option>
                  <option value="WEBHOOK_TRIGGERED">Webhook Alerts</option>
                  <option value="ROLE_UPDATED">Role Changes</option>
                  <option value="REPORT_EXPORTED">Report Exports</option>
                </select>
                <button
                  type="button"
                  onClick={fetchRbacAndAudit}
                  className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="overflow-x-auto max-h-[420px]">
              <table className="w-full text-left text-xs">
                <thead className="bg-zinc-50 dark:bg-zinc-950 text-zinc-500 sticky top-0">
                  <tr>
                    <th className="px-4 py-2.5">Timestamp</th>
                    <th className="px-4 py-2.5">Actor</th>
                    <th className="px-4 py-2.5">Action</th>
                    <th className="px-4 py-2.5">Resource</th>
                    <th className="px-4 py-2.5">Details</th>
                    <th className="px-4 py-2.5">Outcome</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {auditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40">
                      <td className="px-4 py-2.5 font-mono-tabular text-zinc-500 whitespace-nowrap">
                        {log.created_at.slice(0, 19).replace('T', ' ')}
                      </td>
                      <td className="px-4 py-2.5">
                        <span className="font-semibold text-zinc-900 dark:text-zinc-100">{log.actor_email}</span>
                        <span className="ml-1.5 text-[10px] uppercase text-zinc-400">{log.actor_role}</span>
                      </td>
                      <td className="px-4 py-2.5 font-mono-tabular font-semibold text-amber-700 dark:text-amber-400">
                        {log.action}
                      </td>
                      <td className="px-4 py-2.5 font-mono-tabular">{log.resource}</td>
                      <td className="px-4 py-2.5 text-zinc-600 dark:text-zinc-300 max-w-xs truncate">
                        {log.details}
                      </td>
                      <td className="px-4 py-2.5 uppercase font-semibold text-[11px]">{log.outcome}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {receiptPreview && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => {
            URL.revokeObjectURL(receiptPreview.url);
            setReceiptPreview(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/75 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
              <h4 className="text-sm font-bold text-zinc-900 dark:text-zinc-50">
                Payment Receipt Proof · {receiptPreview.orderNumber}
              </h4>
              <button
                type="button"
                aria-label="Close receipt preview"
                onClick={() => {
                  URL.revokeObjectURL(receiptPreview.url);
                  setReceiptPreview(null);
                }}
                className="p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 flex flex-col items-center gap-4">
              {receiptPreview.mime.startsWith('image/') ? (
                <img
                  src={receiptPreview.url}
                  alt={`Receipt for ${receiptPreview.orderNumber}`}
                  className="max-h-[68vh] w-auto rounded-lg border border-zinc-200 dark:border-zinc-800 object-contain"
                />
              ) : (
                <a
                  href={receiptPreview.url}
                  download={`receipt-${receiptPreview.orderNumber}.pdf`}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-zinc-900 dark:bg-amber-500 text-white dark:text-zinc-950 text-xs font-semibold"
                >
                  <Download className="w-4 h-4" /> Download PDF Receipt
                </a>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
