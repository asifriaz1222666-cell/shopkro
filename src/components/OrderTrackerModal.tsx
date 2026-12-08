import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { X, Search, PackageCheck, Calendar, CheckCircle2, Clock, Truck, ExternalLink, RotateCcw } from 'lucide-react';
import { safeFetchJson } from '../lib/safeFetchJson';
import type { TrackedRecord } from '../types';

interface OrderTrackerModalProps {
  open: boolean;
  onClose: () => void;
  initialRef?: string | null;
  onReorder?: (items: Array<{ title: string; qty: number }>) => void;
}

const ORDER_STEPS = ['confirmed', 'processing', 'dispatched', 'delivered'] as const;
const RECENT_REFS_KEY = 'shopkro_recent_refs';

export function OrderTrackerModal({ open, onClose, initialRef, onReorder }: OrderTrackerModalProps) {
  const [refInput, setRefInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<TrackedRecord | null>(null);
  const [recentRefs, setRecentRefs] = useState<string[]>([]);

  const lookupReference = useCallback(async (targetRef: string) => {
    const cleaned = targetRef.trim().toUpperCase();
    if (!cleaned) return;
    setError(null);
    setLoading(true);
    try {
      const { res, data } = await safeFetchJson<TrackedRecord & { error?: string }>(
        `/api/track?ref=${encodeURIComponent(cleaned)}`
      );
      if (!res.ok) {
        setResult(null);
        throw new Error(data.error || `Reference ${cleaned} not found`);
      }
      setResult(data);
    } catch (err) {
      setResult(null);
      setError(err instanceof Error ? err.message : 'Unable to track reference');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    try {
      const raw = window.localStorage.getItem(RECENT_REFS_KEY);
      const parsed = raw ? (JSON.parse(raw) as string[]) : [];
      const merged = Array.from(new Set([...(Array.isArray(parsed) ? parsed : []), 'SK-1041', 'SK-1042'])).slice(0, 6);
      setRecentRefs(merged);
    } catch {
      setRecentRefs(['SK-1041', 'SK-1042']);
    }
    if (initialRef) {
      setRefInput(initialRef);
      void lookupReference(initialRef);
    }
  }, [open, initialRef, lookupReference]);

  if (!open) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void lookupReference(refInput);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Live Order and Appointment Tracker"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden shadow-2xl"
      >
        <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-50">
              Track Order or Online Appointment
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Enter your ShopKro Order number (e.g. SK-1042) or Appointment ID (APT-...)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close tracker"
            className="p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
          <form onSubmit={handleSubmit} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                required
                type="text"
                placeholder="SK-1042 or APT-..."
                value={refInput}
                onChange={(e) => setRefInput(e.target.value)}
                className="w-full pl-10 pr-3.5 py-2.5 text-sm font-mono-tabular uppercase rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2.5 rounded-lg bg-zinc-900 dark:bg-amber-500 text-white dark:text-zinc-950 text-xs font-semibold hover:bg-zinc-800 dark:hover:bg-amber-400 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              {loading ? 'Checking...' : 'Track Now'}
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
            <span>Quick lookup:</span>
            {recentRefs.map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => {
                  setRefInput(sample);
                  void lookupReference(sample);
                }}
                className="px-2.5 py-1 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 font-mono-tabular font-semibold text-zinc-700 dark:text-zinc-300 hover:border-amber-500 cursor-pointer"
              >
                {sample}
              </button>
            ))}
          </div>

          {error && (
            <div className="p-3.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          {result && result.type === 'order' && (
            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/70 p-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-zinc-200 dark:border-zinc-800">
                <div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Order for {result.customerFirstName} · {result.city}
                  </p>
                  <p className="text-lg font-mono-tabular font-bold text-zinc-900 dark:text-zinc-50">
                    {result.reference}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-base font-bold text-zinc-900 dark:text-zinc-50 tabular-nums">
                    PKR {result.totalPkr.toLocaleString()}
                  </p>
                  <p className="text-xs font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                    {result.status}
                  </p>
                </div>
              </div>

              {/* 4-Step Live Fulfillment Progress */}
              <div className="grid grid-cols-4 gap-2">
                {ORDER_STEPS.map((step, idx) => {
                  const currentIdx = ORDER_STEPS.indexOf(result.status);
                  const reached = idx <= currentIdx;
                  const StepIcon = idx === 0 ? CheckCircle2 : idx === 1 ? Clock : idx === 2 ? Truck : PackageCheck;
                  return (
                    <div
                      key={step}
                      className={`p-2.5 rounded-lg border text-center transition-colors ${
                        reached
                          ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                          : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-zinc-400 dark:text-zinc-600'
                      }`}
                    >
                      <StepIcon className="w-4 h-4 mx-auto mb-1" />
                      <p className="text-[11px] font-semibold capitalize">{step}</p>
                    </div>
                  );
                })}
              </div>

              <div className="space-y-1.5 text-xs text-zinc-600 dark:text-zinc-300">
                <p className="font-semibold text-zinc-900 dark:text-zinc-100">Items Summary</p>
                {result.items.map((item, i) => (
                  <div key={i} className="flex justify-between gap-2 tabular-nums">
                    <span>
                      {item.title} × {item.qty}
                    </span>
                    <span className="font-medium">
                      PKR {(item.price_pkr * item.qty).toLocaleString()}
                    </span>
                  </div>
                ))}
                {result.promoCode && result.discountPkr > 0 && (
                  <div className="flex justify-between gap-2 text-emerald-700 dark:text-emerald-400 tabular-nums">
                    <span>Promo Applied ({result.promoCode})</span>
                    <span>-PKR {result.discountPkr.toLocaleString()}</span>
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                <span>
                  Payment: {result.paymentMethod.toUpperCase()} ••••{result.paymentLast4} · Updated{' '}
                  {new Date(result.updatedAt).toLocaleDateString()}
                </span>
                {onReorder && result.items.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      onReorder(result.items.map((i) => ({ title: i.title, qty: i.qty })));
                      onClose();
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-zinc-900 dark:bg-amber-500 text-white dark:text-zinc-950 font-semibold cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" /> Reorder Items
                  </button>
                )}
              </div>
            </div>
          )}

          {result && result.type === 'appointment' && (
            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/70 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-zinc-200 dark:border-zinc-800">
                <div className="flex items-center gap-2.5">
                  <Calendar className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                  <div>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      Online Appointment · {result.customerFirstName}
                    </p>
                    <p className="text-base font-mono-tabular font-bold text-zinc-900 dark:text-zinc-50">
                      {result.reference}
                    </p>
                  </div>
                </div>
                <span className="text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                  {result.status}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <p className="text-zinc-500 dark:text-zinc-400">Channel</p>
                  <p className="font-semibold text-zinc-900 dark:text-zinc-100 uppercase">
                    {result.channel}
                  </p>
                </div>
                <div>
                  <p className="text-zinc-500 dark:text-zinc-400">Scheduled Slot</p>
                  <p className="font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                    {result.preferredDate} · {result.preferredTime}
                  </p>
                </div>
              </div>

              <p className="text-xs text-zinc-600 dark:text-zinc-300">{result.topic}</p>

              {result.meetingLink && (
                <a
                  href={result.meetingLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-zinc-900 dark:bg-amber-500 text-white dark:text-zinc-950 text-xs font-semibold"
                >
                  Join Session Link <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
