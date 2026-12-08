import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ChevronDown, Mail, CheckCircle2, HelpCircle } from 'lucide-react';
import { safeFetchJson } from '../lib/safeFetchJson';
import type { FaqItem } from '../types';

interface FaqNewsletterSectionProps {
  faqsRevision?: number;
}

export function FaqNewsletterSection({ faqsRevision = 0 }: FaqNewsletterSectionProps) {
  const [faqs, setFaqs] = useState<FaqItem[]>([]);
  const [openId, setOpenId] = useState<number | null>(null);
  const [selectedCat, setSelectedCat] = useState('All');

  const [email, setEmail] = useState('');
  const [city, setCity] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [subResult, setSubResult] = useState<string | null>(null);
  const [subError, setSubError] = useState<string | null>(null);

  const loadFaqs = useCallback(async () => {
    try {
      const { res, data } = await safeFetchJson<{ faqs?: FaqItem[] }>('/api/faqs');
      if (res.ok && data.faqs) {
        setFaqs(data.faqs);
        setOpenId((prev) => prev ?? data.faqs![0]?.id ?? null);
      }
    } catch {
      // Ignore transient load error
    }
  }, []);

  useEffect(() => {
    void loadFaqs();
  }, [loadFaqs, faqsRevision]);

  const categories = ['All', ...Array.from(new Set(faqs.map((f) => f.category)))];
  const visibleFaqs = selectedCat === 'All' ? faqs : faqs.filter((f) => f.category === selectedCat);

  const handleSubscribe = async (e: FormEvent) => {
    e.preventDefault();
    setSubError(null);
    setSubResult(null);
    setSubmitting(true);
    try {
      const { res, data } = await safeFetchJson<{ error?: string; message?: string }>('/api/newsletter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, city: city || undefined }),
      });
      if (!res.ok) throw new Error(data.error || 'Could not subscribe');
      setSubResult(data.message || 'Subscribed to ShopKro updates.');
      setEmail('');
      setCity('');
    } catch (err) {
      setSubError(err instanceof Error ? err.message : 'Subscription failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section id="faq" className="py-16 sm:py-20 border-t border-zinc-200 dark:border-zinc-800/80">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        {/* Left: Interactive FAQ Accordion */}
        <div className="lg:col-span-7 space-y-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-amber-600 dark:text-amber-400 mb-2 flex items-center gap-1.5">
              <HelpCircle className="w-3.5 h-3.5" /> Frequently Asked Questions
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
              Payments, Delivery &amp; Appointment Answers
            </h2>
          </div>

          {categories.length > 1 && (
            <div className="flex flex-wrap gap-1.5">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCat(cat)}
                  className={`px-3 py-1 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                    selectedCat === cat
                      ? 'bg-zinc-900 dark:bg-amber-500 text-white dark:text-zinc-950'
                      : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          )}

          <div className="divide-y divide-zinc-200 dark:divide-zinc-800 border border-zinc-200 dark:border-zinc-800 rounded-xl bg-white dark:bg-zinc-900 overflow-hidden">
            {visibleFaqs.map((faq) => {
              const isOpen = openId === faq.id;
              return (
                <div key={faq.id}>
                  <button
                    type="button"
                    onClick={() => setOpenId(isOpen ? null : faq.id)}
                    aria-expanded={isOpen}
                    className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left hover:bg-zinc-50 dark:hover:bg-zinc-800/50 transition-colors cursor-pointer"
                  >
                    <div>
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400 block">
                        {faq.category}
                      </span>
                      <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                        {faq.question}
                      </span>
                    </div>
                    <ChevronDown
                      className={`w-4 h-4 text-zinc-400 shrink-0 transition-transform duration-200 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-4 text-xs sm:text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
                      {faq.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: ShopKro Updates & Promo Subscriber Box */}
        <div className="lg:col-span-5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-6 sm:p-8 space-y-5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-amber-600 dark:text-amber-400">
            <Mail className="w-4 h-4" /> Cohort &amp; Restock Alerts
          </div>
          <h3 className="text-xl font-bold text-zinc-900 dark:text-zinc-50">
            Get Restock Alerts &amp; Instant 10% Welcome Code
          </h3>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
            Receive new ShopKro program cohorts, Seller Kit restock alerts, and seasonal discount drops directly—unlock{' '}
            <strong className="font-mono-tabular text-zinc-900 dark:text-zinc-100">SHOPKRO10</strong> immediately.
          </p>

          <form onSubmit={handleSubscribe} className="space-y-3">
            <input
              required
              type="email"
              placeholder="Enter your email address"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
            <input
              type="text"
              placeholder="City (Optional, e.g. Bahawalpur)"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />

            {subError && <p className="text-xs text-red-600 dark:text-red-400">{subError}</p>}

            {subResult && (
              <div className="p-3 rounded-lg border border-emerald-300 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 text-xs text-emerald-800 dark:text-emerald-300 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{subResult}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 rounded-lg bg-zinc-900 dark:bg-amber-500 text-white dark:text-zinc-950 text-xs font-semibold hover:bg-zinc-800 dark:hover:bg-amber-400 cursor-pointer disabled:opacity-50"
            >
              {submitting ? 'Subscribing...' : 'Subscribe & Unlock Promo Code'}
            </button>
          </form>
        </div>
      </div>
    </section>
  );
}
