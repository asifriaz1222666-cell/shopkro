import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Star,
  ThumbsUp,
  CheckCircle2,
  PenLine,
  Search,
  X,
} from 'lucide-react';
import { safeFetchJson } from '../lib/safeFetchJson';
import type { Product, ProductReview, User } from '../types';

const REVIEW_CATEGORIES = ['All', 'E-Commerce', 'Marketplaces', 'Performance Ads', 'Creator Kits'];

interface ClientReviewsSectionProps {
  products: Product[];
  user: User | null;
  authToken: string | null;
  reviewsRevision?: number;
}

export function ClientReviewsSection({
  products,
  user,
  authToken,
  reviewsRevision = 0,
}: ClientReviewsSectionProps) {
  // Relevant Written Program & Product Reviews (DB-backed)
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [avgRating, setAvgRating] = useState(4.9);
  const [totalReviews, setTotalReviews] = useState(0);
  const [breakdown, setBreakdown] = useState<Array<{ rating: number; count: number }>>([]);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [ratingFilter, setRatingFilter] = useState<number | 'all'>('all');
  const [reviewSearch, setReviewSearch] = useState('');
  const [reviewSort, setReviewSort] = useState<'helpful' | 'newest' | 'highest'>('helpful');
  const [votedIds, setVotedIds] = useState<Record<number, boolean>>({});

  // Submit Review Drawer State
  const [showWriteForm, setShowWriteForm] = useState(false);
  const [reviewerName, setReviewerName] = useState(user?.name || '');
  const [city, setCity] = useState('Bahawalpur');
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [rating, setRating] = useState(5);
  const [headline, setHeadline] = useState('');
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (user?.name && !reviewerName) {
      setReviewerName(user.name);
    }
  }, [user, reviewerName]);

  const loadReviews = useCallback(async () => {
    try {
      const qs = selectedCategory !== 'All' ? `?category=${encodeURIComponent(selectedCategory)}` : '';
      const { res, data } = await safeFetchJson<{
        reviews?: ProductReview[];
        summary?: { total: number; avgRating: number; breakdown: Array<{ rating: number; count: number }> };
      }>(`/api/reviews${qs}`);
      if (res.ok) {
        setReviews(data.reviews || []);
        if (data.summary) {
          setTotalReviews(data.summary.total);
          setAvgRating(data.summary.avgRating);
          setBreakdown(data.summary.breakdown || []);
        }
      }
    } catch {
      // Ignore transient network errors
    }
  }, [selectedCategory]);

  useEffect(() => {
    void loadReviews();
  }, [loadReviews, reviewsRevision]);

  const filteredReviews = useMemo(() => {
    const q = reviewSearch.trim().toLowerCase();
    const list = reviews.filter((rev) => {
      if (ratingFilter !== 'all' && rev.rating !== ratingFilter) return false;
      if (!q) return true;
      return (
        rev.headline.toLowerCase().includes(q) ||
        rev.comment.toLowerCase().includes(q) ||
        rev.reviewer_name.toLowerCase().includes(q) ||
        rev.city.toLowerCase().includes(q) ||
        rev.product_title.toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      if (reviewSort === 'newest') {
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      }
      if (reviewSort === 'highest') {
        return b.rating - a.rating || b.helpful_count - a.helpful_count;
      }
      return b.helpful_count - a.helpful_count || b.id - a.id;
    });
  }, [reviews, ratingFilter, reviewSearch, reviewSort]);

  const handleHelpful = async (reviewId: number) => {
    if (votedIds[reviewId]) return;
    setVotedIds((prev) => ({ ...prev, [reviewId]: true }));
    try {
      const { res, data } = await safeFetchJson<{ helpful_count?: number }>(`/api/reviews/${reviewId}/helpful`, {
        method: 'POST',
      });
      if (res.ok && typeof data.helpful_count === 'number') {
        setReviews((prev) =>
          prev.map((r) => (r.id === reviewId ? { ...r, helpful_count: data.helpful_count! } : r))
        );
      }
    } catch {
      // Ignore network error on vote
    }
  };

  const handleSubmitReview = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setSubmitSuccess(null);
    setSubmitting(true);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;

      const chosenProduct = products.find((p) => String(p.id) === selectedProductId);
      const { res, data } = await safeFetchJson<{ error?: string; review?: ProductReview }>('/api/reviews', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          productId: chosenProduct?.id || null,
          productTitle: chosenProduct?.title || 'ShopKro Storefront',
          category: chosenProduct?.category || 'E-Commerce',
          reviewerName,
          city,
          rating,
          headline,
          comment,
        }),
      });
      if (!res.ok) throw new Error(data.error || 'Could not submit review');

      setHeadline('');
      setComment('');
      setShowWriteForm(false);
      setSubmitSuccess('Thank you! Your review has been published to ShopKro.');
      void loadReviews();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to submit review');
    } finally {
      setSubmitting(false);
    }
  };

  const getBreakdownPct = (star: number) => {
    if (totalReviews === 0) return 0;
    const found = breakdown.find((b) => b.rating === star);
    return Math.round(((found?.count || 0) / totalReviews) * 100);
  };

  return (
    <section id="reviews" className="py-16 sm:py-20 border-t border-zinc-200 dark:border-zinc-800/80">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-10">
        {/* Section Header + Rating Breakdown Summary */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end">
          <div className="lg:col-span-7">
            <p className="text-xs font-semibold uppercase tracking-widest text-amber-600 dark:text-amber-400 mb-2">
              Real Clients &amp; Verified Students
            </p>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50 text-balance">
              Relevant Outcomes &amp; Verified Client Reviews
            </h2>
            <p className="mt-3 text-base text-zinc-600 dark:text-zinc-400 max-w-2xl">
              Explore program-specific reviews from Shopify, Amazon, TikTok Shop, and Seller Kit clients across Pakistan, filterable by track, rating, or city.
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-6 text-xs font-medium text-zinc-600 dark:text-zinc-300">
              <span className="inline-flex items-center gap-1.5">
                <Star className="w-4 h-4 fill-amber-500 text-amber-500" />
                <strong className="text-zinc-900 dark:text-white tabular-nums">{avgRating.toFixed(1)}</strong> Average Rating
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                <strong className="text-zinc-900 dark:text-white">6,000+</strong> Students &amp; Clients
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                <strong className="text-zinc-900 dark:text-white">{totalReviews}</strong> Verified Program &amp; Seller Reviews
              </span>
            </div>
          </div>

          <div className="lg:col-span-5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-2xl font-extrabold text-zinc-900 dark:text-zinc-50 tabular-nums">
                  {avgRating.toFixed(1)} / 5.0
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Click any bar below to filter by star rating
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowWriteForm((v) => !v);
                  setSubmitError(null);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-zinc-900 dark:bg-amber-500 text-white dark:text-zinc-950 text-xs font-semibold hover:bg-zinc-800 dark:hover:bg-amber-400 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <PenLine className="w-3.5 h-3.5" />
                {showWriteForm ? 'Close Form' : 'Write a Review'}
              </button>
            </div>
            <div className="space-y-1.5 pt-1">
              {[5, 4, 3].map((star) => {
                const pct = getBreakdownPct(star);
                const activeStar = ratingFilter === star;
                return (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRatingFilter((prev) => (prev === star ? 'all' : star))}
                    className={`w-full flex items-center gap-2.5 text-xs tabular-nums rounded px-1 py-0.5 transition-colors cursor-pointer ${
                      activeStar ? 'bg-amber-500/10' : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/60'
                    }`}
                  >
                    <span className="w-10 text-left text-zinc-600 dark:text-zinc-400 font-medium">{star} star</span>
                    <div className="flex-1 h-1.5 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                      <div
                        className="h-full bg-amber-500 rounded-full transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="w-9 text-right text-zinc-500 dark:text-zinc-400">{pct}%</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {submitSuccess && (
          <div className="p-4 rounded-xl border border-emerald-300 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{submitSuccess}</span>
          </div>
        )}

        {/* Interactive Write a Review Form */}
        {showWriteForm && (
          <form
            onSubmit={handleSubmitReview}
            className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-50">
                Share Your ShopKro Experience
              </h3>
              <button
                type="button"
                onClick={() => setShowWriteForm(false)}
                className="text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
              >
                Cancel
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <input
                required
                type="text"
                placeholder="Your Full Name"
                value={reviewerName}
                onChange={(e) => setReviewerName(e.target.value)}
                className="px-3.5 py-2.5 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
              />
              <input
                required
                type="text"
                placeholder="City (e.g. Bahawalpur)"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="px-3.5 py-2.5 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
              />
              <select
                value={selectedProductId}
                onChange={(e) => setSelectedProductId(e.target.value)}
                aria-label="Select program or seller kit"
                className="px-3.5 py-2.5 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
              >
                <option value="">General ShopKro Experience</option>
                {products.map((p) => (
                  <option key={p.id} value={String(p.id)}>
                    {p.title}
                  </option>
                ))}
              </select>
              <div className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950">
                <span className="text-xs text-zinc-500 dark:text-zinc-400 mr-1">Rating:</span>
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-label={`Rate ${n} stars`}
                    onClick={() => setRating(n)}
                    className="p-0.5 cursor-pointer"
                  >
                    <Star
                      className={`w-4 h-4 ${
                        n <= rating ? 'fill-amber-500 text-amber-500' : 'text-zinc-300 dark:text-zinc-600'
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>

            <input
              required
              type="text"
              placeholder="Review Headline (e.g. Launched my Shopify COD store in 3 weeks)"
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
            />
            <textarea
              required
              rows={3}
              minLength={10}
              placeholder="Describe what program or kit you purchased and your experience..."
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
            />

            {submitError && <p className="text-xs text-red-600 dark:text-red-400">{submitError}</p>}

            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 rounded-lg bg-zinc-900 dark:bg-amber-500 text-white dark:text-zinc-950 text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {submitting ? 'Publishing...' : 'Publish Verified Review'}
            </button>
          </form>
        )}

        {/* Filter, Search & Sort Controls for Relevant Written Program & Kit Reviews */}
        <div className="space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 w-fit">
              {REVIEW_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedCategory === cat
                      ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-xs'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={reviewSearch}
                  onChange={(e) => setReviewSearch(e.target.value)}
                  placeholder="Search city, keyword, program..."
                  aria-label="Search verified reviews"
                  className="pl-8 pr-7 py-1.5 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 w-52 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
                {reviewSearch && (
                  <button
                    type="button"
                    onClick={() => setReviewSearch('')}
                    aria-label="Clear review search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>

              <select
                value={reviewSort}
                onChange={(e) => setReviewSort(e.target.value as 'helpful' | 'newest' | 'highest')}
                aria-label="Sort reviews"
                className="px-3 py-1.5 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-100"
              >
                <option value="helpful">Most Helpful</option>
                <option value="newest">Newest First</option>
                <option value="highest">Highest Rated</option>
              </select>

              {ratingFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setRatingFilter('all')}
                  className="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 cursor-pointer"
                >
                  {ratingFilter}★ Clear
                </button>
              )}

              <span className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                {filteredReviews.length} shown
              </span>
            </div>
          </div>

          {filteredReviews.length === 0 ? (
            <div className="p-10 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-center space-y-2">
              <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                No matching reviews for the selected filters
              </p>
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('All');
                  setRatingFilter('all');
                  setReviewSearch('');
                }}
                className="px-3.5 py-1.5 rounded-lg bg-zinc-900 dark:bg-amber-500 text-white dark:text-zinc-950 text-xs font-semibold cursor-pointer"
              >
                Reset Review Filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
              {filteredReviews.map((rev) => (
                <article
                  key={rev.id}
                  className="flex flex-col justify-between bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 space-y-4"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-0.5" aria-label={`${rev.rating} out of 5 stars`}>
                        {Array.from({ length: 5 }).map((_, i) => (
                          <Star
                            key={i}
                            className={`w-3.5 h-3.5 ${
                              i < rev.rating ? 'fill-amber-500 text-amber-500' : 'text-zinc-300 dark:text-zinc-700'
                            }`}
                          />
                        ))}
                      </div>
                      <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                        {rev.verified_purchase ? 'Verified Buyer' : 'Client'}
                      </span>
                    </div>

                    <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                      {rev.category} · {rev.product_title}
                    </p>

                    <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-50 leading-snug">
                      {rev.headline}
                    </h3>

                    <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                      {rev.comment}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                        {rev.reviewer_name}
                      </p>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        {rev.city} · {new Date(rev.created_at).toLocaleDateString()}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => void handleHelpful(rev.id)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] font-medium tabular-nums shrink-0 cursor-pointer transition-colors ${
                        votedIds[rev.id]
                          ? 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                          : 'border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:border-amber-500'
                      }`}
                    >
                      <ThumbsUp className="w-3 h-3" />
                      <span>{rev.helpful_count}</span>
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
