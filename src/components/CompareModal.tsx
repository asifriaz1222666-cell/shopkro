import { X, Star, Plus, CheckCircle2 } from 'lucide-react';
import type { Product } from '../types';

interface CompareModalProps {
  open: boolean;
  onClose: () => void;
  items: Product[];
  currency: 'PKR' | 'USD';
  onRemove: (id: number) => void;
  onAddToCart: (product: Product) => void;
}

const USD_RATE = 278;

export function CompareModal({
  open,
  onClose,
  items,
  currency,
  onRemove,
  onAddToCart,
}: CompareModalProps) {
  if (!open || items.length === 0) return null;

  const formatPrice = (pkr: number) =>
    currency === 'USD'
      ? `$${Math.round(pkr / USD_RATE).toLocaleString()} USD`
      : `PKR ${pkr.toLocaleString()}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Compare ShopKro Programs and Kits"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden shadow-2xl max-h-[90vh] flex flex-col"
      >
        <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-50">
              Side-by-Side Comparison ({items.length})
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Compare pricing, delivery format, lead mentor, and stock across your shortlisted items.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close comparison"
            className="p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[600px]">
            <thead>
              <tr className="border-b border-zinc-200 dark:border-zinc-800">
                <th className="py-3 pr-4 text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 w-36">
                  Specification
                </th>
                {items.map((item) => (
                  <th key={item.id} className="py-3 px-4 align-top">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-[11px] uppercase tracking-wider text-amber-600 dark:text-amber-400 font-semibold">
                          {item.category}
                        </p>
                        <p className="text-sm font-bold text-zinc-900 dark:text-zinc-50 mt-0.5">
                          {item.title}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onRemove(item.id)}
                        aria-label={`Remove ${item.title} from compare`}
                        className="p-1 text-zinc-400 hover:text-red-500 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800 text-xs">
              <tr>
                <td className="py-3 pr-4 font-semibold text-zinc-500 dark:text-zinc-400">Price</td>
                {items.map((item) => (
                  <td key={item.id} className="py-3 px-4 font-bold text-sm text-zinc-900 dark:text-zinc-50 tabular-nums">
                    {formatPrice(item.price_pkr)}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-3 pr-4 font-semibold text-zinc-500 dark:text-zinc-400">Format</td>
                {items.map((item) => (
                  <td key={item.id} className="py-3 px-4 text-zinc-700 dark:text-zinc-200">
                    {item.format}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-3 pr-4 font-semibold text-zinc-500 dark:text-zinc-400">Lead Instructor</td>
                {items.map((item) => (
                  <td key={item.id} className="py-3 px-4 text-zinc-700 dark:text-zinc-200">
                    {item.instructor}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-3 pr-4 font-semibold text-zinc-500 dark:text-zinc-400">Rating</td>
                {items.map((item) => (
                  <td key={item.id} className="py-3 px-4 tabular-nums text-zinc-800 dark:text-zinc-200">
                    <span className="inline-flex items-center gap-1 font-semibold">
                      <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                      {item.rating.toFixed(1)} ({item.reviews_count} reviews)
                    </span>
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-3 pr-4 font-semibold text-zinc-500 dark:text-zinc-400">Availability</td>
                {items.map((item) => (
                  <td key={item.id} className="py-3 px-4 tabular-nums">
                    <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {item.stock > 0 ? `${item.stock} available` : 'Out of stock'}
                    </span>
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-3 pr-4 font-semibold text-zinc-500 dark:text-zinc-400">Overview</td>
                {items.map((item) => (
                  <td key={item.id} className="py-3 px-4 text-zinc-600 dark:text-zinc-300 leading-relaxed align-top">
                    {item.description}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-4 pr-4" />
                {items.map((item) => (
                  <td key={item.id} className="py-4 px-4">
                    <button
                      type="button"
                      disabled={item.stock <= 0}
                      onClick={() => {
                        onAddToCart(item);
                        onClose();
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-zinc-900 dark:bg-amber-500 text-white dark:text-zinc-950 text-xs font-semibold hover:bg-zinc-800 dark:hover:bg-amber-400 whitespace-nowrap cursor-pointer disabled:opacity-50"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add to Cart
                    </button>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
