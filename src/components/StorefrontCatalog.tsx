import { useState } from 'react';
import {
  Search,
  X,
  Star,
  Plus,
  Check,
  Package,
  Heart,
  Scale,
  LayoutGrid,
  List,
  Share2,
} from 'lucide-react';
import type { Product } from '../types';

interface StorefrontCatalogProps {
  products: Product[];
  loading: boolean;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  selectedCategory: string;
  onCategoryChange: (cat: string) => void;
  selectedFormat: string;
  onFormatChange: (fmt: string) => void;
  priceTier: string;
  onPriceTierChange: (tier: string) => void;
  inStockOnly: boolean;
  onToggleInStockOnly: () => void;
  sortBy: string;
  onSortChange: (sort: string) => void;
  currency: 'PKR' | 'USD';
  onCurrencyChange: (c: 'PKR' | 'USD') => void;
  wishlistIds: number[];
  onToggleWishlist: (id: number) => void;
  savedOnly: boolean;
  onToggleSavedOnly: () => void;
  compareIds: number[];
  onToggleCompare: (product: Product) => void;
  recentlyViewed: Product[];
  onShareProduct: (product: Product) => void;
  onAddToCart: (product: Product) => void;
  onSelectProduct: (product: Product) => void;
  catalogTitle?: string;
  catalogSubtitle?: string;
}

const CATEGORIES = ['All', 'E-Commerce', 'Marketplaces', 'Performance Ads', 'Creator Kits'];
const FORMATS = ['All', 'Physical + Online', 'Live Online', 'Physical Kit', 'Digital Kit'];
const USD_RATE = 278;

export function StorefrontCatalog({
  products,
  loading,
  searchQuery,
  onSearchChange,
  selectedCategory,
  onCategoryChange,
  selectedFormat,
  onFormatChange,
  priceTier,
  onPriceTierChange,
  inStockOnly,
  onToggleInStockOnly,
  sortBy,
  onSortChange,
  currency,
  onCurrencyChange,
  wishlistIds,
  onToggleWishlist,
  savedOnly,
  onToggleSavedOnly,
  compareIds,
  onToggleCompare,
  recentlyViewed,
  onShareProduct,
  onAddToCart,
  onSelectProduct,
  catalogTitle = 'Commerce Programs & Seller Kits',
  catalogSubtitle = 'Filter in real time across Shopify, Amazon, TikTok Shop, performance ads, and ready-to-ship seller starter bundles.',
}: StorefrontCatalogProps) {
  const [addedId, setAddedId] = useState<number | null>(null);
  const [failedImages, setFailedImages] = useState<Record<number, boolean>>({});
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  const visibleProducts = products.filter((p) => {
    if (savedOnly && !wishlistIds.includes(p.id)) return false;
    if (inStockOnly && p.stock <= 0) return false;
    if (priceTier === 'under15' && p.price_pkr >= 15000) return false;
    if (priceTier === '15to22' && (p.price_pkr < 15000 || p.price_pkr > 22000)) return false;
    if (priceTier === 'over22' && p.price_pkr <= 22000) return false;
    return true;
  });

  const handleQuickAdd = (product: Product) => {
    onAddToCart(product);
    setAddedId(product.id);
    setTimeout(() => setAddedId((prev) => (prev === product.id ? null : prev)), 1200);
  };

  const formatPrice = (pkr: number) =>
    currency === 'USD'
      ? `~$${Math.round(pkr / USD_RATE).toLocaleString()} USD`
      : `PKR ${pkr.toLocaleString()}`;

  const hasActiveFilters =
    Boolean(searchQuery) ||
    selectedCategory !== 'All' ||
    selectedFormat !== 'All' ||
    priceTier !== 'all' ||
    inStockOnly ||
    savedOnly;

  const resetAllFilters = () => {
    onSearchChange('');
    onCategoryChange('All');
    onFormatChange('All');
    onPriceTierChange('all');
    if (inStockOnly) onToggleInStockOnly();
    if (savedOnly) onToggleSavedOnly();
  };

  return (
    <section id="catalog" className="py-16 sm:py-20 border-t border-zinc-200 dark:border-zinc-800/80">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-widest text-amber-600 dark:text-amber-400 mb-2">
              ShopKro Catalog
            </p>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50 text-balance">
              {catalogTitle}
            </h2>
            <p className="mt-3 text-base text-zinc-600 dark:text-zinc-400">
              {catalogSubtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-zinc-500 dark:text-zinc-400 tabular-nums">
            <span>
              Showing {visibleProducts.length} {visibleProducts.length === 1 ? 'item' : 'items'}
            </span>
            <span aria-hidden="true">·</span>

            {/* Grid / List View Switcher */}
            <div className="inline-flex rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-0.5">
              <button
                type="button"
                aria-label="Grid view"
                onClick={() => setViewMode('grid')}
                className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                  viewMode === 'grid'
                    ? 'bg-zinc-900 dark:bg-amber-500 text-white dark:text-zinc-950'
                    : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="List view"
                onClick={() => setViewMode('list')}
                className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                  viewMode === 'list'
                    ? 'bg-zinc-900 dark:bg-amber-500 text-white dark:text-zinc-950'
                    : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                }`}
              >
                <List className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Currency Switcher */}
            <div className="inline-flex rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-0.5">
              {(['PKR', 'USD'] as const).map((curr) => (
                <button
                  key={curr}
                  type="button"
                  onClick={() => onCurrencyChange(curr)}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
                    currency === curr
                      ? 'bg-zinc-900 dark:bg-amber-500 text-white dark:text-zinc-950'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                  }`}
                >
                  {curr}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Integrated Real-Time Search & Multi-Facet Filter Toolbar */}
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 mb-8 space-y-4">
          <div className="flex flex-col xl:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search Shopify, Amazon FBA, TikTok, instructor, or SKU..."
                aria-label="Search products and programs"
                className="w-full pl-10 pr-9 py-2.5 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap sm:flex-nowrap gap-2.5">
              <select
                value={selectedFormat}
                onChange={(e) => onFormatChange(e.target.value)}
                aria-label="Filter by delivery format"
                className="px-3 py-2.5 text-xs sm:text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-800 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
              >
                {FORMATS.map((fmt) => (
                  <option key={fmt} value={fmt}>
                    {fmt === 'All' ? 'All Formats' : fmt}
                  </option>
                ))}
              </select>

              <select
                value={priceTier}
                onChange={(e) => onPriceTierChange(e.target.value)}
                aria-label="Filter by price range"
                className="px-3 py-2.5 text-xs sm:text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-800 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
              >
                <option value="all">All Prices</option>
                <option value="under15">Under PKR 15,000</option>
                <option value="15to22">PKR 15,000 – 22,000</option>
                <option value="over22">Above PKR 22,000</option>
              </select>

              <select
                value={sortBy}
                onChange={(e) => onSortChange(e.target.value)}
                aria-label="Sort products"
                className="px-3 py-2.5 text-xs sm:text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-800 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
              >
                <option value="featured">Sort: Featured</option>
                <option value="rating">Sort: Top Rated</option>
                <option value="price_asc">Price: Low to High</option>
                <option value="price_desc">Price: High to Low</option>
              </select>

              <button
                type="button"
                onClick={onToggleSavedOnly}
                className={`inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  savedOnly
                    ? 'border-amber-500 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                    : 'border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-700 dark:text-zinc-200 hover:border-amber-500'
                }`}
              >
                <Heart className={`w-3.5 h-3.5 ${savedOnly ? 'fill-amber-500 text-amber-500' : ''}`} />
                <span className="tabular-nums">Saved ({wishlistIds.length})</span>
              </button>
            </div>
          </div>

          {/* Interactive Category Segmented Filter + In-Stock Toggle */}
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            {CATEGORIES.map((cat) => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => onCategoryChange(cat)}
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-zinc-900 dark:bg-amber-500 text-white dark:text-zinc-950'
                      : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white'
                  }`}
                >
                  {cat}
                </button>
              );
            })}

            <label className="ml-2 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={inStockOnly}
                onChange={onToggleInStockOnly}
                className="rounded"
              />
              In Stock Only
            </label>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="ml-auto text-xs font-semibold text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
              >
                Reset Filters
              </button>
            )}
          </div>
        </div>

        {/* Product Grid or List */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="h-96 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 animate-pulse"
              />
            ))}
          </div>
        ) : visibleProducts.length === 0 ? (
          <div className="text-center py-16 px-6 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
            <p className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
              {savedOnly ? 'No saved items in your wishlist yet' : 'No matching products or programs found'}
            </p>
            <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
              {savedOnly
                ? 'Click the heart button on any product card to bookmark it for later.'
                : 'Try adjusting your search query or clearing your active category, price, and format filters.'}
            </p>
            <button
              type="button"
              onClick={resetAllFilters}
              className="mt-5 px-4 py-2 text-sm font-semibold rounded-lg bg-zinc-900 dark:bg-amber-500 text-white dark:text-zinc-950 cursor-pointer"
            >
              Show All Catalog Items
            </button>
          </div>
        ) : viewMode === 'list' ? (
          <div className="space-y-3">
            {visibleProducts.map((product) => {
              const isAdded = addedId === product.id;
              const isWishlisted = wishlistIds.includes(product.id);
              const isCompared = compareIds.includes(product.id);
              return (
                <article
                  key={product.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4"
                >
                  <div className="flex items-start sm:items-center gap-4 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => onSelectProduct(product)}
                      className="w-24 h-20 rounded-lg overflow-hidden bg-zinc-100 dark:bg-zinc-800 shrink-0 cursor-pointer"
                    >
                      <img
                        src={product.image_url}
                        alt={product.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </button>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                        <span className="uppercase font-semibold tracking-wider">{product.category}</span>
                        <span>·</span>
                        <span>{product.format}</span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1 text-zinc-700 dark:text-zinc-200 font-medium tabular-nums">
                          <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                          {product.rating.toFixed(1)}
                        </span>
                      </div>
                      <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-50">
                        <button
                          type="button"
                          onClick={() => onSelectProduct(product)}
                          className="text-left hover:text-amber-600 dark:hover:text-amber-400 cursor-pointer"
                        >
                          {product.title}
                        </button>
                      </h3>
                      <p className="text-xs text-zinc-600 dark:text-zinc-400 line-clamp-1">
                        {product.description}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                    <div className="text-left sm:text-right">
                      <span className="text-base font-bold text-zinc-900 dark:text-zinc-50 tabular-nums">
                        {formatPrice(product.price_pkr)}
                      </span>
                      <p className="text-[11px] text-zinc-500 tabular-nums">
                        {product.stock} left · {product.instructor}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onToggleWishlist(product.id)}
                        aria-label={`Save ${product.title}`}
                        className="p-2 rounded-lg border border-zinc-200 dark:border-zinc-700 hover:border-amber-500 cursor-pointer"
                      >
                        <Heart className={`w-3.5 h-3.5 ${isWishlisted ? 'fill-amber-500 text-amber-500' : ''}`} />
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleCompare(product)}
                        aria-label={`Compare ${product.title}`}
                        className={`p-2 rounded-lg border cursor-pointer ${
                          isCompared
                            ? 'border-amber-500 bg-amber-500/10 text-amber-600 dark:text-amber-300'
                            : 'border-zinc-200 dark:border-zinc-700 text-zinc-500 hover:border-amber-500'
                        }`}
                      >
                        <Scale className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleQuickAdd(product)}
                        disabled={product.stock <= 0}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg whitespace-nowrap cursor-pointer ${
                          isAdded
                            ? 'bg-emerald-600 text-white'
                            : 'bg-zinc-900 dark:bg-amber-500 text-white dark:text-zinc-950'
                        }`}
                      >
                        {isAdded ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                        {isAdded ? 'Added' : 'Add'}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {visibleProducts.map((product) => {
              const isAdded = addedId === product.id;
              const imgFailed = failedImages[product.id];
              const isWishlisted = wishlistIds.includes(product.id);
              const isCompared = compareIds.includes(product.id);
              return (
                <article
                  key={product.id}
                  className="group flex flex-col bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden transition-transform duration-200 hover:-translate-y-0.5"
                >
                  <div className="relative aspect-[4/3] w-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                    <button
                      type="button"
                      onClick={() => onSelectProduct(product)}
                      className="w-full h-full text-left cursor-pointer block"
                    >
                      {!imgFailed ? (
                        <img
                          src={product.image_url}
                          alt={product.title}
                          referrerPolicy="no-referrer"
                          loading="lazy"
                          onError={() => setFailedImages((prev) => ({ ...prev, [product.id]: true }))}
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center p-6 bg-gradient-to-br from-zinc-100 to-zinc-200 dark:from-zinc-800 dark:to-zinc-900 text-zinc-500 dark:text-zinc-400">
                          <Package className="w-8 h-8 mb-2 text-amber-600 dark:text-amber-400" />
                          <span className="text-xs font-semibold text-center">{product.title}</span>
                        </div>
                      )}
                    </button>

                    <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onShareProduct(product)}
                        aria-label={`Copy shareable link for ${product.title}`}
                        title="Copy product link"
                        className="p-2 rounded-lg bg-white/90 dark:bg-zinc-950/85 text-zinc-700 dark:text-zinc-200 border border-zinc-200/80 dark:border-zinc-700 hover:border-amber-500 transition-colors cursor-pointer"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleWishlist(product.id)}
                        aria-label={isWishlisted ? `Remove ${product.title} from saved` : `Save ${product.title}`}
                        className="p-2 rounded-lg bg-white/90 dark:bg-zinc-950/85 text-zinc-700 dark:text-zinc-200 border border-zinc-200/80 dark:border-zinc-700 hover:border-amber-500 transition-colors cursor-pointer"
                      >
                        <Heart className={`w-3.5 h-3.5 ${isWishlisted ? 'fill-amber-500 text-amber-500' : ''}`} />
                      </button>
                    </div>
                  </div>

                  <div className="p-5 flex-1 flex flex-col">
                    <div className="flex items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                      <span className="uppercase tracking-wider font-semibold">{product.category}</span>
                      {product.badge && (
                        <span className="font-semibold text-amber-700 dark:text-amber-400">
                          {product.badge}
                        </span>
                      )}
                    </div>

                    <h3 className="mt-2 text-base font-semibold text-zinc-900 dark:text-zinc-50 leading-snug">
                      <button
                        type="button"
                        onClick={() => onSelectProduct(product)}
                        className="text-left hover:text-amber-600 dark:hover:text-amber-400 transition-colors cursor-pointer"
                      >
                        {product.title}
                      </button>
                    </h3>

                    <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400 line-clamp-2 flex-1">
                      {product.description}
                    </p>

                    <div className="mt-4 flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                      <span>{product.format}</span>
                      <span aria-hidden="true">·</span>
                      <span>{product.instructor}</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 text-zinc-700 dark:text-zinc-200 font-medium tabular-nums">
                        <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                        {product.rating.toFixed(1)}
                      </span>
                    </div>

                    <div className="mt-4 pt-4 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-2">
                      <div>
                        <span className="text-base font-bold text-zinc-900 dark:text-zinc-50 tabular-nums">
                          {formatPrice(product.price_pkr)}
                        </span>
                        {currency === 'USD' && (
                          <p className="text-[11px] text-zinc-400 tabular-nums">
                            PKR {product.price_pkr.toLocaleString()}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onToggleCompare(product)}
                          aria-label={isCompared ? `Remove ${product.title} from comparison` : `Compare ${product.title}`}
                          title="Compare up to 3 items"
                          className={`p-2 rounded-lg border text-xs transition-colors cursor-pointer ${
                            isCompared
                              ? 'border-amber-500 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                              : 'border-zinc-200 dark:border-zinc-700 text-zinc-500 dark:text-zinc-400 hover:border-amber-500'
                          }`}
                        >
                          <Scale className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleQuickAdd(product)}
                          disabled={product.stock <= 0}
                          className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            isAdded
                              ? 'bg-emerald-600 text-white'
                              : 'bg-zinc-900 dark:bg-amber-500 text-white dark:text-zinc-950 hover:bg-zinc-800 dark:hover:bg-amber-400'
                          }`}
                        >
                          {isAdded ? (
                            <>
                              <Check className="w-3.5 h-3.5" /> Added
                            </>
                          ) : (
                            <>
                              <Plus className="w-3.5 h-3.5" /> Add to Cart
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Recently Viewed Shelf */}
        {recentlyViewed.length > 0 && (
          <div className="mt-12 pt-8 border-t border-zinc-200 dark:border-zinc-800/80 space-y-4">
            <p className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Recently Viewed Items
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {recentlyViewed.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectProduct(item)}
                  className="flex items-center gap-3 p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-amber-500 text-left transition-colors cursor-pointer"
                >
                  <img
                    src={item.image_url}
                    alt={item.title}
                    className="w-12 h-12 rounded-lg object-cover shrink-0 bg-zinc-100 dark:bg-zinc-800"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                      {item.title}
                    </p>
                    <p className="text-[11px] font-bold text-amber-600 dark:text-amber-400 tabular-nums mt-0.5">
                      {formatPrice(item.price_pkr)}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
