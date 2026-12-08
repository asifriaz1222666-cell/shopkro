import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  X,
  ArrowRight,
  PackageSearch,
  Calendar,
  Shield,
  Sun,
  Moon,
  Plus,
} from 'lucide-react';
import type { Product } from '../types';

interface CommandPaletteModalProps {
  open: boolean;
  onClose: () => void;
  products: Product[];
  currency: 'PKR' | 'USD';
  darkMode: boolean;
  onToggleDark: () => void;
  onToggleCurrency: () => void;
  onSelectProduct: (product: Product) => void;
  onAddToCart: (product: Product) => void;
  onNavigateView: (view: 'store' | 'analytics', anchorOrTab?: string) => void;
  onOpenTracker: () => void;
  onOpenAdminPortal: () => void;
}

export function CommandPaletteModal({
  open,
  onClose,
  products,
  currency,
  darkMode,
  onToggleDark,
  onToggleCurrency,
  onSelectProduct,
  onAddToCart,
  onNavigateView,
  onOpenTracker,
  onOpenAdminPortal,
}: CommandPaletteModalProps) {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    const timer = setTimeout(() => inputRef.current?.focus(), 30);
    return () => clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const matchedProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return products.slice(0, 5);
    return products
      .filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          p.instructor.toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [products, query]);

  if (!open) return null;

  const formatPrice = (pkr: number) =>
    currency === 'USD' ? `~$${Math.round(pkr / 278).toLocaleString()} USD` : `PKR ${pkr.toLocaleString()}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-24 p-4 bg-zinc-950/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Quick search and command palette"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden shadow-2xl"
      >
        <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center gap-3">
          <Search className="w-4 h-4 text-zinc-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search courses, kits, SKU, or jump to a ShopKro action..."
            className="flex-1 bg-transparent text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close quick search"
            className="p-1 rounded text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[70vh] overflow-y-auto divide-y divide-zinc-100 dark:divide-zinc-800/80">
          {/* Quick Actions */}
          <div className="p-3 space-y-2">
            <p className="px-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Quick Actions
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 text-xs">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenTracker();
                }}
                className="flex items-center gap-2 px-3 py-2 rounded-lg text-left hover:bg-zinc-100 dark:hover:bg-zinc-900 text-zinc-700 dark:text-zinc-200 cursor-pointer"
              >
                <PackageSearch className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>Track Order / APT</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onNavigateView('store', 'support');
                }}
                className="flex items-center gap-2 px-3 py-2 rounded-lg text-left hover:bg-zinc-100 dark:hover:bg-zinc-900 text-zinc-700 dark:text-zinc-200 cursor-pointer"
              >
                <Calendar className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>Book Appointment</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAdminPortal();
                }}
                className="flex items-center gap-2 px-3 py-2 rounded-lg text-left hover:bg-zinc-100 dark:hover:bg-zinc-900 text-zinc-700 dark:text-zinc-200 cursor-pointer"
              >
                <Shield className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>Admin Panel</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onToggleDark();
                  onClose();
                }}
                className="flex items-center gap-2 px-3 py-2 rounded-lg text-left hover:bg-zinc-100 dark:hover:bg-zinc-900 text-zinc-700 dark:text-zinc-200 cursor-pointer"
              >
                {darkMode ? <Sun className="w-3.5 h-3.5 shrink-0" /> : <Moon className="w-3.5 h-3.5 shrink-0" />}
                <span>{darkMode ? 'Light Theme' : 'Dark Theme'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onToggleCurrency();
                  onClose();
                }}
                className="flex items-center gap-2 px-3 py-2 rounded-lg text-left hover:bg-zinc-100 dark:hover:bg-zinc-900 text-zinc-700 dark:text-zinc-200 cursor-pointer"
              >
                <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                <span>Switch to {currency === 'PKR' ? 'USD' : 'PKR'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onNavigateView('store', 'faq');
                }}
                className="flex items-center gap-2 px-3 py-2 rounded-lg text-left hover:bg-zinc-100 dark:hover:bg-zinc-900 text-zinc-700 dark:text-zinc-200 cursor-pointer"
              >
                <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                <span>FAQs &amp; Guide</span>
              </button>
            </div>
          </div>

          {/* Matching Products */}
          <div className="p-3 space-y-1.5">
            <p className="px-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Programs &amp; Seller Kits ({matchedProducts.length})
            </p>
            {matchedProducts.length === 0 ? (
              <p className="px-2 py-6 text-center text-xs text-zinc-500">
                No catalog items match &ldquo;{query}&rdquo;.
              </p>
            ) : (
              matchedProducts.map((prod) => (
                <div
                  key={prod.id}
                  className="flex items-center justify-between gap-3 px-2.5 py-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-900"
                >
                  <button
                    type="button"
                    onClick={() => {
                      onSelectProduct(prod);
                      onClose();
                    }}
                    className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <img
                      src={prod.image_url}
                      alt={prod.title}
                      className="w-10 h-10 rounded-md object-cover shrink-0 bg-zinc-200 dark:bg-zinc-800"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                        {prod.title}
                      </p>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                        {prod.category} · {prod.format} · {prod.sku}
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-xs font-bold tabular-nums text-zinc-900 dark:text-zinc-100">
                      {formatPrice(prod.price_pkr)}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onAddToCart(prod);
                        onClose();
                      }}
                      className="p-1.5 rounded-md bg-zinc-900 dark:bg-amber-500 text-white dark:text-zinc-950 cursor-pointer"
                      aria-label={`Add ${prod.title} to cart`}
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
