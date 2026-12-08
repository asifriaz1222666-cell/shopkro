import { useState } from 'react';
import { ShoppingBag, Sun, Moon, Shield, Bell, Menu, X, PackageSearch, Search } from 'lucide-react';
import type { User } from '../types';

interface NavbarProps {
  brandName: string;
  darkMode: boolean;
  onToggleDark: () => void;
  cartCount: number;
  unreadNotifications: number;
  user: User | null;
  activeView: 'store' | 'analytics';
  analyticsTab?: 'overview' | 'admin' | 'alerts' | 'operations' | 'rbac';
  onNavigateView: (
    view: 'store' | 'analytics',
    anchorOrTab?: string
  ) => void;
  onOpenAdminPortal: () => void;
  onOpenCart: () => void;
  onOpenTracker: () => void;
  onOpenCommandPalette: () => void;
  onOpenAccount: () => void;
  onOpenNotifications: () => void;
}

export function Navbar({
  brandName,
  darkMode,
  onToggleDark,
  cartCount,
  unreadNotifications,
  user,
  activeView,
  analyticsTab,
  onNavigateView,
  onOpenAdminPortal,
  onOpenCart,
  onOpenTracker,
  onOpenCommandPalette,
  onOpenAccount,
  onOpenNotifications,
}: NavbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navigateMobile = (view: 'store' | 'analytics', anchorOrTab?: string) => {
    setMobileMenuOpen(false);
    onNavigateView(view, anchorOrTab);
  };

  const leadBrand = brandName.toLowerCase().startsWith('shop') ? brandName.slice(0, 4) : brandName;
  const tailBrand = brandName.toLowerCase().startsWith('shop') ? brandName.slice(4) : '';

  return (
    <header className="sticky top-0 z-40 border-b border-zinc-200 dark:border-zinc-800 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-8">
        {/* Zone 1: Single-element Brand Wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            navigateMobile('store', 'top');
          }}
          className="text-xl font-extrabold tracking-tight text-zinc-900 dark:text-zinc-50 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 rounded"
        >
          {leadBrand}
          {tailBrand && <span className="text-amber-600 dark:text-amber-400">{tailBrand}</span>}
        </a>

        {/* Zone 2: Concise single-line text navigation links */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-zinc-600 dark:text-zinc-300">
          <button
            type="button"
            onClick={() => onNavigateView('store', 'catalog')}
            className={`hover:text-zinc-950 dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeView === 'store' ? 'text-zinc-950 dark:text-white' : ''
            }`}
          >
            Catalog
          </button>
          <button
            type="button"
            onClick={() => onNavigateView('store', 'reviews')}
            className="hover:text-zinc-950 dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Reviews
          </button>
          <button
            type="button"
            onClick={() => onNavigateView('store', 'support')}
            className="hover:text-zinc-950 dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Support
          </button>
          <button
            type="button"
            onClick={() => onNavigateView('analytics', 'overview')}
            className={`hover:text-zinc-950 dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeView === 'analytics' && analyticsTab !== 'admin'
                ? 'text-amber-600 dark:text-amber-400 font-semibold'
                : ''
            }`}
          >
            Analytics
          </button>
          <button
            type="button"
            onClick={onOpenAdminPortal}
            className="hover:text-zinc-950 dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Admin Panel
          </button>
        </nav>

        {/* Zone 3: Functional Action Controls & Primary Cart CTA */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenCommandPalette}
            aria-label="Quick search (Ctrl+K)"
            title="Quick search (Ctrl+K)"
            className="p-2.5 rounded-lg text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors cursor-pointer"
          >
            <Search className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onOpenTracker}
            aria-label="Track order or appointment"
            title="Track Order / Appointment"
            className="hidden lg:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <PackageSearch className="w-3.5 h-3.5" />
            <span>Track</span>
          </button>

          <button
            type="button"
            onClick={onOpenNotifications}
            aria-label="Order notifications"
            className="relative p-2.5 rounded-lg text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors cursor-pointer"
          >
            <Bell className="w-4 h-4" />
            {unreadNotifications > 0 && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-amber-500" />
            )}
          </button>

          <button
            type="button"
            onClick={onToggleDark}
            aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            className="p-2.5 rounded-lg text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors cursor-pointer"
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onOpenAccount}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Shield className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            {user ? user.name.split(' ')[0] : 'Sign In'}
          </button>

          <button
            type="button"
            onClick={onOpenCart}
            className="inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 text-xs font-semibold rounded-lg bg-zinc-900 dark:bg-amber-500 text-white dark:text-zinc-950 hover:bg-zinc-800 dark:hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span>Cart</span>
            <span className="tabular-nums">({cartCount})</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            className="md:hidden p-2 rounded-lg text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900 cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <div className="md:hidden border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-4 py-3 flex flex-col gap-1 text-sm font-medium text-zinc-700 dark:text-zinc-200">
          <button
            type="button"
            onClick={() => navigateMobile('store', 'catalog')}
            className="text-left px-3 py-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-900"
          >
            Catalog
          </button>
          <button
            type="button"
            onClick={() => navigateMobile('store', 'reviews')}
            className="text-left px-3 py-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-900"
          >
            Reviews
          </button>
          <button
            type="button"
            onClick={() => navigateMobile('store', 'support')}
            className="text-left px-3 py-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-900"
          >
            Support &amp; Appointments
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              onOpenTracker();
            }}
            className="text-left px-3 py-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-900"
          >
            Track Order / Appointment
          </button>
          <button
            type="button"
            onClick={() => navigateMobile('analytics', 'overview')}
            className="text-left px-3 py-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-900"
          >
            Analytics
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              onOpenAdminPortal();
            }}
            className="text-left px-3 py-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-900 text-amber-600 dark:text-amber-400 font-semibold"
          >
            Admin Panel
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              onOpenAccount();
            }}
            className="text-left px-3 py-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-900 sm:hidden"
          >
            {user ? `Account (${user.name.split(' ')[0]})` : 'Sign In / Security'}
          </button>
        </div>
      )}
    </header>
  );
}
