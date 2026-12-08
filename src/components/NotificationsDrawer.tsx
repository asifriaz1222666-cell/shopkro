import { X, BellRing, CheckCheck } from 'lucide-react';
import type { PushNotification } from '../types';

interface NotificationsDrawerProps {
  open: boolean;
  onClose: () => void;
  notifications: PushNotification[];
  onMarkAllRead: () => void;
  pushPermission: NotificationPermission | 'unsupported';
  onRequestPushPermission: () => void;
}

export function NotificationsDrawer({
  open,
  onClose,
  notifications,
  onMarkAllRead,
  pushPermission,
  onRequestPushPermission,
}: NotificationsDrawerProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-zinc-950/60 backdrop-blur-sm" onClick={onClose}>
      <aside
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md h-full bg-white dark:bg-zinc-950 border-l border-zinc-200 dark:border-zinc-800 flex flex-col"
      >
        <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-50">Live Order &amp; System Updates</h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">Real-time WebSocket push stream</p>
          </div>
          <div className="flex items-center gap-2">
            {notifications.length > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" /> Clear unread
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close notifications"
              className="p-2 rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-900 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 flex-1 overflow-y-auto space-y-3">
          {pushPermission === 'default' && (
            <div className="p-3.5 rounded-xl border border-amber-300/60 dark:border-amber-700/50 bg-amber-50/70 dark:bg-amber-950/30 flex items-center justify-between gap-3">
              <span className="text-xs text-zinc-700 dark:text-zinc-200">
                Allow browser push notifications for order updates
              </span>
              <button
                type="button"
                onClick={onRequestPushPermission}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500 text-zinc-950 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                <BellRing className="w-3.5 h-3.5" /> Allow
              </button>
            </div>
          )}

          {notifications.length === 0 ? (
            <div className="text-center py-16">
              <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">No notifications yet</p>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                Order confirmations, dispatch status changes, and threshold alerts appear here in real time.
              </p>
            </div>
          ) : (
            notifications.map((n) => (
              <div
                key={n.id}
                className={`p-4 rounded-xl border transition-colors ${
                  n.read
                    ? 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/50'
                    : 'border-amber-400/60 dark:border-amber-500/40 bg-amber-50/40 dark:bg-amber-950/20'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                  <span className="uppercase font-semibold tracking-wider text-amber-700 dark:text-amber-400">
                    {n.category}
                  </span>
                  <span className="font-mono-tabular">
                    {new Date(n.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
                <p className="mt-1 text-sm font-semibold text-zinc-900 dark:text-zinc-50">{n.title}</p>
                <p className="mt-0.5 text-xs text-zinc-600 dark:text-zinc-400">{n.message}</p>
              </div>
            ))
          )}
        </div>
      </aside>
    </div>
  );
}
