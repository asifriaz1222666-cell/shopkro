/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUp,
  BellRing,
  Calendar,
  Check,
  Clock,
  Heart,
  Lock,
  Megaphone,
  MessageCircle,
  Minus,
  Package,
  PackageSearch,
  Plus,
  Scale,
  ShieldCheck,
  Star,
  Tag,
  Wrench,
  X,
} from 'lucide-react';
import type {
  AnnouncementItem,
  CartItem,
  DiscountCode,
  Product,
  ProductReview,
  PushNotification,
  SiteConfig,
  User,
} from './types';
import { safeFetchJson } from './lib/safeFetchJson';
import { Navbar } from './components/Navbar';
import { StorefrontCatalog } from './components/StorefrontCatalog';
import { ClientReviewsSection } from './components/ClientReviewsSection';
import { WhatsAppSupportSection } from './components/WhatsAppSupportSection';
import { FaqNewsletterSection } from './components/FaqNewsletterSection';
import { CommandPaletteModal } from './components/CommandPaletteModal';
import { CheckoutDrawer } from './components/CheckoutDrawer';
import { NotificationsDrawer } from './components/NotificationsDrawer';
import { AccountSecurityModal } from './components/AccountSecurityModal';
import { AnalyticsDashboard } from './components/AnalyticsDashboard';
import { AdminPortal } from './components/AdminPortal';
import { OrderTrackerModal } from './components/OrderTrackerModal';
import { CompareModal } from './components/CompareModal';

const DEFAULT_SITE_CONFIG: SiteConfig = {
  brandName: 'ShopKro',
  announcementEnabled: true,
  announcementText:
    'JazzCash, Easypaisa & NayaPay: 03267622033 (Muhammad Asif Riaz) · Book Zoom, WhatsApp & Call Appointments',
  maintenanceMode: false,
  flashSaleEnabled: true,
  flashSaleLabel: 'Limited-Time Cohort & Seller Kit Offer · Use SHOPKRO10 for 10% OFF',
  flashSaleEndsAt: new Date(Date.now() + 48 * 3600_000).toISOString(),
  heroEyebrow: 'ShopKro Commerce & Training Platform',
  heroTitle: 'Launch, Scale & Ship Your Online Brand with Confidence.',
  heroSubtitle:
    'ShopKro unites practical e-commerce programs, ready-to-ship seller kits, JazzCash/Easypaisa/NayaPay checkout, online Zoom/WhatsApp/Call appointments, and direct WhatsApp customer support.',
  catalogTitle: 'Commerce Programs & Seller Kits',
  catalogSubtitle:
    'Filter in real time across Shopify, Amazon, TikTok Shop, performance ads, and ready-to-ship seller starter bundles.',
  whatsappPriority: '03006316551',
  whatsappDesk: '6166551',
  campusAddress: '3 Marla Scheme, 100 Foota Road, near Family Park, Bahawalpur',
  supportHours: 'Mon – Sat · Morning & Evening',
  jazzcashTitle: 'Muhammad Asif Riaz',
  jazzcashNumber: '03267622033',
  easypaisaTitle: 'Muhammad Asif Riaz',
  easypaisaNumber: '03267622033',
  nayapayTitle: 'Muhammad Asif Riaz',
  nayapayNumber: '03267622033',
  seoTitle: 'ShopKro – E-Commerce Store, Seller Kits & Online Appointments',
  seoDescription:
    'ShopKro offers e-commerce programs, seller kits, JazzCash/Easypaisa/NayaPay checkout, and Zoom/WhatsApp/Call appointments in Bahawalpur & across Pakistan.',
  seoKeywords:
    'ShopKro, ShopKro Bahawalpur, Shopify Pakistan, Amazon FBA, TikTok Shop, JazzCash checkout, Easypaisa, NayaPay, e-commerce training',
};

export default function App() {
  // Light / Dark Mode aesthetic (stored non-sensitive preference only)
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem('shopkro_theme');
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
      return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      window.localStorage.setItem('shopkro_theme', darkMode ? 'dark' : 'light');
    } catch {
      // Ignore storage errors in restricted contexts
    }
  }, [darkMode]);

  // Auth tokens kept strictly in memory (never localStorage/sessionStorage)
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);

  // Live Website Configuration, Announcements & Discounts synced from server & WebSocket
  const [siteConfig, setSiteConfig] = useState<SiteConfig>(DEFAULT_SITE_CONFIG);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [activeDiscounts, setActiveDiscounts] = useState<DiscountCode[]>([]);
  const [catalogRevision, setCatalogRevision] = useState(0);

  // Separate Admin Portal SPA Route (/admin)
  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.location.pathname.startsWith('/admin')
  );

  useEffect(() => {
    const onPopState = () => {
      setIsAdminRoute(window.location.pathname.startsWith('/admin'));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigateAdminPortal = useCallback((openAdmin: boolean) => {
    const targetPath = openAdmin ? '/admin' : '/';
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
    setIsAdminRoute(openAdmin);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Navigation & Modal/Drawer states
  const [activeView, setActiveView] = useState<'store' | 'analytics'>('store');
  const [analyticsTab, setAnalyticsTab] = useState<'overview' | 'admin' | 'alerts' | 'operations' | 'rbac'>('overview');
  const [cartOpen, setCartOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [trackerOpen, setTrackerOpen] = useState(false);
  const [trackerInitialRef, setTrackerInitialRef] = useState<string | null>(null);
  const [commandOpen, setCommandOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [pdpQty, setPdpQty] = useState(1);
  const [pdpReviews, setPdpReviews] = useState<ProductReview[]>([]);
  const [toast, setToast] = useState<{ title: string; message: string } | null>(null);
  const [showBackToTop, setShowBackToTop] = useState(false);

  // Catalog, Currency, Wishlist, Compare & Real-Time Search/Filter states
  const [products, setProducts] = useState<Product[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedFormat, setSelectedFormat] = useState('All');
  const [priceTier, setPriceTier] = useState('all');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [sortBy, setSortBy] = useState('featured');
  const [currency, setCurrency] = useState<'PKR' | 'USD'>('PKR');
  const [wishlistIds, setWishlistIds] = useState<number[]>(() => {
    try {
      const raw = window.localStorage.getItem('shopkro_wishlist');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'number') : [];
    } catch {
      return [];
    }
  });
  const [recentlyViewedIds, setRecentlyViewedIds] = useState<number[]>(() => {
    try {
      const raw = window.localStorage.getItem('shopkro_recently_viewed');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'number').slice(0, 4) : [];
    } catch {
      return [];
    }
  });
  const [savedOnly, setSavedOnly] = useState(false);
  const [compareIds, setCompareIds] = useState<number[]>([]);
  const [reviewsRevision, setReviewsRevision] = useState(0);
  const [faqsRevision, setFaqsRevision] = useState(0);
  const [countdownText, setCountdownText] = useState<string>('');
  const deepLinkHandledRef = useRef(false);

  useEffect(() => {
    try {
      window.localStorage.setItem('shopkro_wishlist', JSON.stringify(wishlistIds));
    } catch {
      // Ignore storage errors
    }
  }, [wishlistIds]);

  useEffect(() => {
    try {
      window.localStorage.setItem('shopkro_recently_viewed', JSON.stringify(recentlyViewedIds));
    } catch {
      // Ignore storage errors
    }
  }, [recentlyViewedIds]);

  // Global Ctrl+K / Cmd+K quick search & Back-to-top scroll listener
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((v) => !v);
      }
    };
    const onScroll = () => {
      setShowBackToTop(window.scrollY > 600);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

  // Flash Sale Live Countdown Timer
  useEffect(() => {
    if (!siteConfig.flashSaleEnabled || !siteConfig.flashSaleEndsAt) {
      setCountdownText('');
      return;
    }
    const updateTimer = () => {
      const targetMs = new Date(siteConfig.flashSaleEndsAt).getTime();
      if (!Number.isFinite(targetMs)) {
        setCountdownText('');
        return;
      }
      const diffSec = Math.max(0, Math.floor((targetMs - Date.now()) / 1000));
      if (diffSec <= 0) {
        setCountdownText('00:00:00');
        return;
      }
      const hrs = Math.floor(diffSec / 3600);
      const mins = Math.floor((diffSec % 3600) / 60);
      const secs = diffSec % 60;
      const pad = (n: number) => String(n).padStart(2, '0');
      setCountdownText(`${pad(hrs)}h : ${pad(mins)}m : ${pad(secs)}s`);
    };
    updateTimer();
    const timer = setInterval(updateTimer, 1000);
    return () => clearInterval(timer);
  }, [siteConfig.flashSaleEnabled, siteConfig.flashSaleEndsAt]);

  useEffect(() => {
    setPdpQty(1);
    if (!selectedProduct) {
      setPdpReviews([]);
      return;
    }
    setRecentlyViewedIds((prev) => [selectedProduct.id, ...prev.filter((id) => id !== selectedProduct.id)].slice(0, 4));
    let cancelled = false;
    safeFetchJson<{ reviews?: ProductReview[] }>(
      `/api/reviews?productId=${encodeURIComponent(String(selectedProduct.id))}`
    )
      .then(({ res, data }) => {
        if (!cancelled && res.ok) {
          setPdpReviews(data.reviews || []);
        }
      })
      .catch(() => {
        if (!cancelled) setPdpReviews([]);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedProduct]);

  // Open shared ?product=SKU deep link once products load
  useEffect(() => {
    if (deepLinkHandledRef.current || products.length === 0) return;
    const params = new URLSearchParams(window.location.search);
    const skuParam = params.get('product');
    if (skuParam) {
      deepLinkHandledRef.current = true;
      const match = products.find((p) => p.sku.toLowerCase() === skuParam.toLowerCase());
      if (match) setSelectedProduct(match);
    }
  }, [products]);

  // Cart & Notifications
  const [cart, setCart] = useState<CartItem[]>([]);
  const [notifications, setNotifications] = useState<PushNotification[]>([]);
  const [pushPermission, setPushPermission] = useState<NotificationPermission | 'unsupported'>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    return Notification.permission;
  });

  // Real-Time WebSocket & Telemetry states
  const [wsConnected, setWsConnected] = useState(false);
  const [liveTick, setLiveTick] = useState<{
    p50_latency_ms: number;
    p95_latency_ms: number;
    p99_latency_ms: number;
    active_users: number;
    engagement_events: number;
    error_rate_pct: number;
    concurrent_requests: number;
  } | null>(null);

  const pushPermissionRef = useRef(pushPermission);
  pushPermissionRef.current = pushPermission;

  const pushNotification = useCallback(
    (entry: Omit<PushNotification, 'id' | 'read'>) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const item: PushNotification = { ...entry, id, read: false };
      setNotifications((prev) => [item, ...prev].slice(0, 40));
      setToast({ title: entry.title, message: entry.message });

      if (typeof window !== 'undefined' && 'Notification' in window && pushPermissionRef.current === 'granted') {
        try {
          new Notification(`${siteConfig.brandName} · ${entry.title}`, { body: entry.message });
        } catch {
          // Browser may restrict Notification constructor inside sandboxed iframes
        }
      }
    },
    [siteConfig.brandName]
  );

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4800);
    return () => clearTimeout(t);
  }, [toast]);

  const loadFeedExtras = useCallback(() => {
    fetch('/api/announcements')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.announcements) setAnnouncements(d.announcements);
      })
      .catch(() => {});
    fetch('/api/discounts/active')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.discounts) setActiveDiscounts(d.discounts);
      })
      .catch(() => {});
  }, []);

  // Initial load of live website handles, announcements, discounts & dynamic SEO
  useEffect(() => {
    fetch('/api/site-config')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.config) setSiteConfig(d.config);
      })
      .catch(() => {});
    loadFeedExtras();
  }, [loadFeedExtras]);

  // Dynamic SEO syncing (title, meta description, keywords, OpenGraph, Twitter, canonical, JSON-LD)
  useEffect(() => {
    const title = isAdminRoute
      ? `${siteConfig.brandName} Admin Panel – Live Storefront Management`
      : siteConfig.seoTitle || DEFAULT_SITE_CONFIG.seoTitle;
    const desc = siteConfig.seoDescription || DEFAULT_SITE_CONFIG.seoDescription;
    document.title = title;

    const setMeta = (attr: 'name' | 'property', key: string, value: string) => {
      let el = document.querySelector(`meta[${attr}="${key}"]`);
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attr, key);
        document.head.appendChild(el);
      }
      el.setAttribute('content', value);
    };

    setMeta('name', 'description', desc);
    setMeta('name', 'keywords', siteConfig.seoKeywords || DEFAULT_SITE_CONFIG.seoKeywords);
    setMeta('property', 'og:title', title);
    setMeta('property', 'og:description', desc);
    setMeta('property', 'og:site_name', siteConfig.brandName || 'ShopKro');
    setMeta('property', 'og:url', window.location.origin + window.location.pathname);
    setMeta('name', 'twitter:title', title);
    setMeta('name', 'twitter:description', desc);

    let canonical = document.querySelector('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.setAttribute('rel', 'canonical');
      document.head.appendChild(canonical);
    }
    canonical.setAttribute('href', window.location.origin + window.location.pathname);

    const jsonLdEl = document.getElementById('shopkro-jsonld');
    if (jsonLdEl) {
      jsonLdEl.textContent = JSON.stringify({
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'LocalBusiness',
            name: siteConfig.brandName || 'ShopKro',
            description: desc,
            url: window.location.origin,
            telephone: `+92-${(siteConfig.whatsappPriority || '03006316551').replace(/^0/, '')}`,
            address: {
              '@type': 'PostalAddress',
              streetAddress: siteConfig.campusAddress,
              addressLocality: 'Bahawalpur',
              addressCountry: 'PK',
            },
          },
          {
            '@type': 'WebApplication',
            name: siteConfig.brandName || 'ShopKro',
            applicationCategory: 'ShoppingApplication',
            operatingSystem: 'All',
            description: desc,
          },
        ],
      });
    }
  }, [siteConfig, isAdminRoute]);

  // Connect WebSocket for live telemetry, order status updates, catalog updates, and site config sync
  useEffect(() => {
    let ws: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let closedByEffect = false;

    const connect = () => {
      if (closedByEffect) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      ws = new WebSocket(`${protocol}//${window.location.host}/ws`);

      ws.onopen = () => setWsConnected(true);
      ws.onclose = () => {
        setWsConnected(false);
        if (!closedByEffect) {
          reconnectTimer = setTimeout(connect, 3000);
        }
      };
      ws.onerror = () => {
        ws?.close();
      };
      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data);
          if (msg.type === 'telemetry:tick' && msg.payload) {
            setLiveTick(msg.payload);
          } else if (msg.type === 'site:config_updated' && msg.payload?.config) {
            setSiteConfig(msg.payload.config);
          } else if (msg.type === 'catalog:updated') {
            setCatalogRevision((r) => r + 1);
          } else if (msg.type === 'reviews:updated') {
            setReviewsRevision((r) => r + 1);
          } else if (msg.type === 'faqs:updated') {
            setFaqsRevision((r) => r + 1);
          } else if (msg.type === 'announcements:updated' || msg.type === 'discounts:updated') {
            loadFeedExtras();
          } else if (msg.type === 'order:created' && msg.payload) {
            pushNotification({
              title: `Order ${msg.payload.orderNumber} Confirmed`,
              message: msg.payload.message || 'Encrypted payment verified and order confirmed.',
              category: 'order',
              timestamp: msg.timestamp || new Date().toISOString(),
            });
          } else if (msg.type === 'order:updated' && msg.payload) {
            pushNotification({
              title: `Order ${msg.payload.orderNumber} Update`,
              message: msg.payload.message || `Status updated to ${msg.payload.status}.`,
              category: 'order',
              timestamp: msg.timestamp || new Date().toISOString(),
            });
          } else if (msg.type === 'alert:breach' && msg.payload) {
            pushNotification({
              title: `Threshold Alert: ${msg.payload.ruleName}`,
              message: `Observed ${msg.payload.observedValue} exceeded limit ${msg.payload.threshold} (${msg.payload.webhookStatus})`,
              category: 'alert',
              timestamp: msg.timestamp || new Date().toISOString(),
            });
          } else if (msg.type === 'support:dispatched' && msg.payload) {
            pushNotification({
              title: `WhatsApp Ticket ${msg.payload.ticketRef}`,
              message: `Routed to ${msg.payload.targets} (${msg.payload.deliveryStatus})`,
              category: 'support',
              timestamp: msg.timestamp || new Date().toISOString(),
            });
          }
        } catch {
          // Ignore malformed frame
        }
      };
    };

    connect();
    return () => {
      closedByEffect = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, [pushNotification, loadFeedExtras]);

  // Real-time catalog fetch with debounce on search query and instant reload on admin catalog updates
  useEffect(() => {
    const controller = new AbortController();
    const delay = searchQuery ? 180 : 0;

    const timer = setTimeout(async () => {
      setLoadingProducts(true);
      try {
        const params = new URLSearchParams({
          q: searchQuery,
          category: selectedCategory,
          format: selectedFormat,
          sort: sortBy,
        });
        const res = await fetch(`/api/products?${params.toString()}`, { signal: controller.signal });
        if (res.ok) {
          const data = await res.json();
          setProducts(data.items || []);
        }
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setProducts([]);
        }
      } finally {
        setLoadingProducts(false);
      }
    }, delay);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery, selectedCategory, selectedFormat, sortBy, catalogRevision]);

  const handleRequestPushPermission = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const perm = await Notification.requestPermission();
      setPushPermission(perm);
      if (perm === 'granted') {
        pushNotification({
          title: 'Push Alerts Active',
          message: 'You will receive real-time order confirmation and dispatch alerts.',
          category: 'order',
          timestamp: new Date().toISOString(),
        });
      }
    } catch {
      // Ignore permission prompt errors
    }
  };

  const handleNavigateView = (view: 'store' | 'analytics', anchorOrTab?: string) => {
    setActiveView(view);
    if (view === 'store') {
      setTimeout(() => {
        if (!anchorOrTab || anchorOrTab === 'top') {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        } else {
          document.getElementById(anchorOrTab)?.scrollIntoView({ behavior: 'smooth' });
        }
      }, 40);
    } else {
      const validTabs = ['overview', 'admin', 'alerts', 'operations', 'rbac'] as const;
      if (anchorOrTab && (validTabs as readonly string[]).includes(anchorOrTab)) {
        setAnalyticsTab(anchorOrTab as typeof analyticsTab);
      } else {
        setAnalyticsTab('overview');
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleAddToCart = (product: Product, qtyToAdd = 1) => {
    const safeDelta = Math.max(1, Math.min(20, Math.floor(qtyToAdd)));
    setCart((prev) => {
      const existing = prev.find((i) => i.product.id === product.id);
      if (existing) {
        return prev.map((i) =>
          i.product.id === product.id ? { ...i, qty: Math.min(20, i.qty + safeDelta) } : i
        );
      }
      return [...prev, { product, qty: safeDelta }];
    });
  };

  const handleToggleWishlist = (productId: number) => {
    setWishlistIds((prev) =>
      prev.includes(productId) ? prev.filter((id) => id !== productId) : [...prev, productId]
    );
  };

  const handleToggleCompare = (product: Product) => {
    setCompareIds((prev) => {
      if (prev.includes(product.id)) {
        return prev.filter((id) => id !== product.id);
      }
      if (prev.length >= 3) {
        setToast({
          title: 'Comparison Limit Reached',
          message: 'Compare up to 3 items at once. Remove an item first.',
        });
        return prev;
      }
      return [...prev, product.id];
    });
  };

  const handleUpdateQty = (productId: number, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.product.id === productId ? { ...item, qty: item.qty + delta } : item
        )
        .filter((item) => item.qty > 0)
    );
  };

  const handleRemoveItem = (productId: number) => {
    setCart((prev) => prev.filter((item) => item.product.id !== productId));
  };

  const handleLogout = async () => {
    if (authToken) {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      }).catch(() => {});
    }
    setAuthToken(null);
    setUser(null);
  };

  const handleShareProduct = async (product: Product) => {
    const shareUrl = `${window.location.origin}/?product=${encodeURIComponent(product.sku)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setToast({
        title: 'Product Link Copied',
        message: `Direct link for ${product.title} copied to clipboard.`,
      });
    } catch {
      setToast({
        title: 'Share Link Ready',
        message: shareUrl,
      });
    }
  };

  const handleReorderItems = (orderItems: Array<{ title: string; qty: number }>) => {
    let addedCount = 0;
    for (const oi of orderItems) {
      const match = products.find((p) => p.title.toLowerCase() === oi.title.toLowerCase());
      if (match && match.stock > 0) {
        handleAddToCart(match, oi.qty);
        addedCount++;
      }
    }
    if (addedCount > 0) {
      setCartOpen(true);
      setToast({
        title: 'Items Added to Cart',
        message: `Restored ${addedCount} item${addedCount === 1 ? '' : 's'} from your previous order.`,
      });
    } else {
      setToast({
        title: 'Reorder Unavailable',
        message: 'Previous items are currently out of stock or unlisted.',
      });
    }
  };

  const cartCount = cart.reduce((sum, item) => sum + item.qty, 0);
  const unreadNotifications = notifications.filter((n) => !n.read).length;
  const isStaffAdmin = user && (user.role === 'admin' || user.role === 'manager');
  const compareProducts = products.filter((p) => compareIds.includes(p.id));
  const recentlyViewedProducts = recentlyViewedIds
    .map((id) => products.find((p) => p.id === id))
    .filter((p): p is Product => Boolean(p));
  const formatPriceDisplay = (pkr: number) =>
    currency === 'USD' ? `~$${Math.round(pkr / 278).toLocaleString()} USD` : `PKR ${pkr.toLocaleString()}`;

  if (isAdminRoute) {
    return (
      <AdminPortal
        user={user}
        authToken={authToken}
        wsConnected={wsConnected}
        darkMode={darkMode}
        onToggleDark={() => setDarkMode((d) => !d)}
        siteConfig={siteConfig}
        onSiteConfigUpdated={setSiteConfig}
        onAuthSuccess={(token, loggedUser) => {
          setAuthToken(token);
          setUser(loggedUser);
        }}
        onLogout={handleLogout}
        onExitAdminPortal={() => navigateAdminPortal(false)}
        liveTick={liveTick}
      />
    );
  }

  return (
    <div
      id="top"
      className="min-h-screen flex flex-col bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 transition-colors"
    >
      {siteConfig.announcementEnabled && siteConfig.announcementText && (
        <div className="bg-zinc-900 dark:bg-amber-500 text-zinc-100 dark:text-zinc-950 text-xs font-medium py-2 px-4 text-center">
          {siteConfig.announcementText}
        </div>
      )}

      <Navbar
        brandName={siteConfig.brandName}
        darkMode={darkMode}
        onToggleDark={() => setDarkMode((d) => !d)}
        cartCount={cartCount}
        unreadNotifications={unreadNotifications}
        user={user}
        activeView={activeView}
        analyticsTab={analyticsTab}
        onNavigateView={handleNavigateView}
        onOpenAdminPortal={() => navigateAdminPortal(true)}
        onOpenCart={() => setCartOpen(true)}
        onOpenTracker={() => {
          setTrackerInitialRef(null);
          setTrackerOpen(true);
        }}
        onOpenCommandPalette={() => setCommandOpen(true)}
        onOpenAccount={() => setAccountOpen(true)}
        onOpenNotifications={() => setNotificationsOpen(true)}
      />

      <main className="flex-1">
        {activeView === 'analytics' ? (
          <AnalyticsDashboard
            user={user}
            authToken={authToken}
            wsConnected={wsConnected}
            siteConfig={siteConfig}
            onSiteConfigUpdated={setSiteConfig}
            initialTab={analyticsTab}
            liveTick={liveTick}
            onOpenAccount={() => setAccountOpen(true)}
          />
        ) : siteConfig.maintenanceMode && !isStaffAdmin ? (
          <section className="max-w-2xl mx-auto px-4 py-24 text-center">
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-10 space-y-4">
              <div className="w-12 h-12 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
                <Wrench className="w-6 h-6" />
              </div>
              <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-50">
                {siteConfig.brandName} Storefront Under Scheduled Maintenance
              </h1>
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                We are updating our live catalog and systems. For urgent orders or queries, message us directly on WhatsApp at{' '}
                <span className="font-mono-tabular font-semibold">{siteConfig.whatsappPriority}</span> or{' '}
                <span className="font-mono-tabular font-semibold">{siteConfig.whatsappDesk}</span>.
              </p>
              <button
                type="button"
                onClick={() => setAccountOpen(true)}
                className="px-4 py-2 rounded-lg bg-zinc-900 dark:bg-amber-500 text-white dark:text-zinc-950 text-xs font-semibold cursor-pointer"
              >
                Admin Sign In
              </button>
            </div>
          </section>
        ) : (
          <>
            {/* Editorial ShopKro Hero Section */}
            <section className="relative overflow-hidden py-14 sm:py-20 bg-white dark:bg-zinc-950">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
                <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
                  <p className="text-xs font-semibold uppercase tracking-widest text-amber-700 dark:text-amber-400">
                    {siteConfig.heroEyebrow}
                  </p>
                  <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-zinc-900 dark:text-zinc-50 leading-[1.08] text-balance">
                    {siteConfig.heroTitle}
                  </h1>
                  <p className="text-base sm:text-lg text-zinc-600 dark:text-zinc-400 leading-relaxed max-w-xl">
                    {siteConfig.heroSubtitle}
                  </p>

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => handleNavigateView('store', 'catalog')}
                      className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-zinc-900 dark:bg-amber-500 text-white dark:text-zinc-950 text-sm font-semibold hover:bg-zinc-800 dark:hover:bg-amber-400 transition-colors cursor-pointer"
                    >
                      Explore Catalog <ArrowRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleNavigateView('store', 'support')}
                      className="inline-flex items-center gap-2 px-4 py-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 text-sm font-semibold hover:border-amber-500 transition-colors cursor-pointer"
                    >
                      <Calendar className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                      Book Appointment
                    </button>
                    <button
                      type="button"
                      onClick={() => setTrackerOpen(true)}
                      className="inline-flex items-center gap-2 px-4 py-3 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 text-sm font-medium hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors cursor-pointer"
                    >
                      <PackageSearch className="w-4 h-4" />
                      Track Order
                    </button>
                  </div>

                  <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-zinc-600 dark:text-zinc-400">
                    <span className="inline-flex items-center gap-1.5 text-zinc-900 dark:text-zinc-100 font-semibold">
                      <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                      5.0 Verified Rating
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Bahawalpur &amp; Online Pakistan</span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                      <Lock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      JazzCash, Easypaisa &amp; NayaPay
                    </span>
                  </div>
                </div>

                <div className="lg:col-span-6">
                  <div className="relative rounded-2xl overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900 aspect-[16/10] lg:h-full">
                    <img
                      src="/src/assets/images/hero_shopkro_commerce_1796657334209.jpg"
                      alt="ShopKro modern e-commerce workspace and order fulfillment"
                      className="w-full h-full object-cover"
                    />
                  </div>
                </div>
              </div>
            </section>

            {/* Key Storefront Metrics & Payment Proof Strip */}
            <section className="border-t border-zinc-200 dark:border-zinc-800/80 bg-zinc-50 dark:bg-zinc-900/50 py-6">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-2 lg:grid-cols-4 gap-6">
                <div>
                  <p className="text-2xl font-extrabold tracking-tight text-zinc-900 dark:text-zinc-50 tabular-nums">
                    6,000+
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Clients &amp; Commerce Students
                  </p>
                </div>
                <div>
                  <p className="text-2xl font-extrabold tracking-tight text-zinc-900 dark:text-zinc-50 tabular-nums">
                    5.0 / 5.0
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Verified Client &amp; Student Rating
                  </p>
                </div>
                <div>
                  <p className="text-2xl font-extrabold tracking-tight text-zinc-900 dark:text-zinc-50 font-mono-tabular">
                    {siteConfig.jazzcashNumber}
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    JazzCash · Easypaisa · NayaPay ({siteConfig.jazzcashTitle})
                  </p>
                </div>
                <div>
                  <p className="text-2xl font-extrabold tracking-tight text-zinc-900 dark:text-zinc-50">
                    Zoom · WA · Call
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Online Appointments &amp; Direct Dispatch
                  </p>
                </div>
              </div>
            </section>

            {/* Live Flash Sale Countdown Bar */}
            {siteConfig.flashSaleEnabled && countdownText && (
              <section className="border-t border-amber-500/30 bg-amber-50/70 dark:bg-amber-950/20 py-3">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2 font-semibold text-zinc-900 dark:text-zinc-100">
                    <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    <span>{siteConfig.flashSaleLabel}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono-tabular font-bold text-amber-700 dark:text-amber-300">
                      Ends in {countdownText}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleNavigateView('store', 'catalog')}
                      className="px-3 py-1 rounded-md bg-zinc-900 dark:bg-amber-500 text-white dark:text-zinc-950 font-semibold cursor-pointer"
                    >
                      Claim Offer
                    </button>
                  </div>
                </div>
              </section>
            )}

            {(announcements.length > 0 || activeDiscounts.length > 0) && (
              <section className="border-t border-zinc-200 dark:border-zinc-800/80 bg-white/70 dark:bg-zinc-900/40 py-6">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {announcements[0] && (
                    <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex items-start gap-3">
                      <div className="p-2 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400 shrink-0">
                        <Megaphone className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                            {announcements[0].badge}
                          </span>
                          <span className="font-bold text-zinc-900 dark:text-zinc-50 truncate">
                            {announcements[0].title}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
                          {announcements[0].message}
                        </p>
                      </div>
                    </div>
                  )}

                  {activeDiscounts[0] && (
                    <div className="p-4 rounded-xl border border-emerald-200/80 dark:border-emerald-900/50 bg-emerald-50/50 dark:bg-emerald-950/20 flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div className="p-2 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 shrink-0">
                          <Tag className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2 text-xs">
                            <span className="font-mono-tabular font-bold text-emerald-800 dark:text-emerald-300">
                              CODE: {activeDiscounts[0].code}
                            </span>
                            <span className="font-semibold text-zinc-700 dark:text-zinc-200">
                              (
                              {activeDiscounts[0].discount_type === 'percent'
                                ? `${activeDiscounts[0].value}% OFF`
                                : `PKR ${activeDiscounts[0].value.toLocaleString()} OFF`}
                              )
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
                            {activeDiscounts[0].description}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleNavigateView('store', 'catalog')}
                        className="px-3 py-1.5 rounded-lg bg-zinc-900 dark:bg-amber-500 text-white dark:text-zinc-950 text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Shop Now
                      </button>
                    </div>
                  )}
                </div>
              </section>
            )}

            <StorefrontCatalog
              products={products}
              loading={loadingProducts}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              selectedCategory={selectedCategory}
              onCategoryChange={setSelectedCategory}
              selectedFormat={selectedFormat}
              onFormatChange={setSelectedFormat}
              priceTier={priceTier}
              onPriceTierChange={setPriceTier}
              inStockOnly={inStockOnly}
              onToggleInStockOnly={() => setInStockOnly((v) => !v)}
              sortBy={sortBy}
              onSortChange={setSortBy}
              currency={currency}
              onCurrencyChange={setCurrency}
              wishlistIds={wishlistIds}
              onToggleWishlist={handleToggleWishlist}
              savedOnly={savedOnly}
              onToggleSavedOnly={() => setSavedOnly((v) => !v)}
              compareIds={compareIds}
              onToggleCompare={handleToggleCompare}
              recentlyViewed={recentlyViewedProducts}
              onShareProduct={(p) => void handleShareProduct(p)}
              onAddToCart={(product) => handleAddToCart(product, 1)}
              onSelectProduct={setSelectedProduct}
              catalogTitle={siteConfig.catalogTitle}
              catalogSubtitle={siteConfig.catalogSubtitle}
            />

            <ClientReviewsSection
              products={products}
              user={user}
              authToken={authToken}
              reviewsRevision={reviewsRevision}
            />

            <WhatsAppSupportSection user={user} authToken={authToken} siteConfig={siteConfig} />

            <FaqNewsletterSection faqsRevision={faqsRevision} />
          </>
        )}
      </main>

      {/* Clean Minimal Footer */}
      <footer className="border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 py-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-1">
            <p className="text-lg font-extrabold tracking-tight text-zinc-900 dark:text-zinc-50">
              {siteConfig.brandName}
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {siteConfig.campusAddress} · Support: {siteConfig.whatsappPriority} &amp; {siteConfig.whatsappDesk}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-xs font-medium text-zinc-600 dark:text-zinc-400">
            <button
              type="button"
              onClick={() => handleNavigateView('store', 'catalog')}
              className="hover:text-zinc-900 dark:hover:text-white cursor-pointer"
            >
              Catalog
            </button>
            <button
              type="button"
              onClick={() => handleNavigateView('store', 'reviews')}
              className="hover:text-zinc-900 dark:hover:text-white cursor-pointer"
            >
              Client Reviews
            </button>
            <button
              type="button"
              onClick={() => handleNavigateView('store', 'support')}
              className="hover:text-zinc-900 dark:hover:text-white cursor-pointer"
            >
              WhatsApp Support
            </button>
            <button
              type="button"
              onClick={() => setTrackerOpen(true)}
              className="hover:text-zinc-900 dark:hover:text-white cursor-pointer"
            >
              Track Order
            </button>
            <button
              type="button"
              onClick={() => navigateAdminPortal(true)}
              className="hover:text-zinc-900 dark:hover:text-white cursor-pointer"
            >
              Separate Admin Panel
            </button>
            <button
              type="button"
              onClick={() => setAccountOpen(true)}
              className="hover:text-zinc-900 dark:hover:text-white cursor-pointer"
            >
              Account &amp; Privacy
            </button>
          </div>

          <p className="text-xs text-zinc-400 dark:text-zinc-500">
            © 2026 {siteConfig.brandName}. All rights reserved.
          </p>
        </div>
      </footer>

      {/* Contiguous 2-Column Product Detail Modal */}
      {selectedProduct && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setSelectedProduct(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden shadow-2xl max-h-[92vh] overflow-y-auto"
          >
            <div className="grid grid-cols-1 md:grid-cols-12">
              {/* Left Column: Image + Program Reviews */}
              <div className="md:col-span-6 bg-zinc-50 dark:bg-zinc-900/60 border-b md:border-b-0 md:border-r border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
                <div className="relative aspect-[4/3] rounded-lg overflow-hidden bg-zinc-200 dark:bg-zinc-800">
                  <img
                    src={selectedProduct.image_url}
                    alt={selectedProduct.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
                  <span className="font-mono-tabular">SKU: {selectedProduct.sku}</span>
                  <span className="inline-flex items-center gap-1">
                    <Package className="w-3.5 h-3.5" /> {selectedProduct.format}
                  </span>
                </div>

                {pdpReviews.length > 0 && (
                  <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-2.5">
                    <p className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Recent Buyer Feedback ({pdpReviews.length})
                    </p>
                    {pdpReviews.slice(0, 2).map((rev) => (
                      <div
                        key={rev.id}
                        className="p-3 rounded-lg bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-1 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                            {rev.reviewer_name} · {rev.city}
                          </span>
                          <span className="inline-flex items-center gap-0.5 text-amber-500 font-semibold tabular-nums">
                            <Star className="w-3 h-3 fill-amber-500" /> {rev.rating}.0
                          </span>
                        </div>
                        <p className="font-medium text-zinc-800 dark:text-zinc-200">{rev.headline}</p>
                        <p className="text-zinc-500 dark:text-zinc-400 line-clamp-2">{rev.comment}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Right Column: Contiguous Purchase Module */}
              <div className="md:col-span-6 p-6 flex flex-col justify-between space-y-5">
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs uppercase font-semibold tracking-wider text-amber-700 dark:text-amber-400">
                      {selectedProduct.category}
                    </span>
                    <button
                      type="button"
                      aria-label="Close product details"
                      onClick={() => setSelectedProduct(null)}
                      className="p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-900 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <h3 className="text-2xl font-bold text-zinc-900 dark:text-zinc-50 leading-snug">
                    {selectedProduct.title}
                  </h3>

                  <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-500 dark:text-zinc-400">
                    <span className="inline-flex items-center gap-1 text-zinc-900 dark:text-zinc-100 font-semibold tabular-nums">
                      <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                      {selectedProduct.rating.toFixed(1)} ({selectedProduct.reviews_count} reviews)
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Lead: {selectedProduct.instructor}</span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium tabular-nums">
                      <ShieldCheck className="w-3.5 h-3.5" /> {selectedProduct.stock} available
                    </span>
                  </div>

                  <p className="text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
                    {selectedProduct.description}
                  </p>
                </div>

                <div className="pt-5 border-t border-zinc-200 dark:border-zinc-800 space-y-4">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <span className="text-2xl font-bold text-zinc-900 dark:text-white tabular-nums">
                        {formatPriceDisplay(selectedProduct.price_pkr * pdpQty)}
                      </span>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        JazzCash, Easypaisa &amp; NayaPay ({siteConfig.jazzcashNumber})
                      </p>
                    </div>

                    <div className="inline-flex items-center rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900">
                      <button
                        type="button"
                        aria-label="Decrease quantity"
                        onClick={() => setPdpQty((q) => Math.max(1, q - 1))}
                        className="p-2 text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white cursor-pointer"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="px-3 text-xs font-bold tabular-nums">{pdpQty}</span>
                      <button
                        type="button"
                        aria-label="Increase quantity"
                        onClick={() => setPdpQty((q) => Math.min(20, q + 1))}
                        className="p-2 text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleToggleWishlist(selectedProduct.id)}
                      aria-label="Save to wishlist"
                      className={`p-3 rounded-lg border transition-colors cursor-pointer ${
                        wishlistIds.includes(selectedProduct.id)
                          ? 'border-amber-500 bg-amber-500/10 text-amber-600 dark:text-amber-400'
                          : 'border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:border-amber-500'
                      }`}
                    >
                      <Heart
                        className={`w-4 h-4 ${
                          wishlistIds.includes(selectedProduct.id) ? 'fill-amber-500 text-amber-500' : ''
                        }`}
                      />
                    </button>

                    <button
                      type="button"
                      disabled={selectedProduct.stock <= 0}
                      onClick={() => {
                        handleAddToCart(selectedProduct, pdpQty);
                        setSelectedProduct(null);
                        setCartOpen(true);
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-zinc-900 dark:bg-amber-500 text-white dark:text-zinc-950 text-sm font-semibold hover:bg-zinc-800 dark:hover:bg-amber-400 cursor-pointer disabled:opacity-50"
                    >
                      <Check className="w-4 h-4" /> Add &amp; Express Checkout
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Floating Compare Shortlist Tray */}
      {compareProducts.length > 0 && activeView === 'store' && (
        <div className="fixed bottom-5 left-5 z-40 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl px-4 py-3 shadow-xl flex items-center gap-3">
          <Scale className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
          <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-100 tabular-nums">
            {compareProducts.length} / 3 Selected
          </span>
          <button
            type="button"
            onClick={() => setCompareOpen(true)}
            className="px-3 py-1.5 rounded-lg bg-zinc-900 dark:bg-amber-500 text-white dark:text-zinc-950 text-xs font-semibold cursor-pointer"
          >
            Compare
          </button>
          <button
            type="button"
            onClick={() => setCompareIds([])}
            aria-label="Clear comparison list"
            className="p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Real-Time Push Notification Toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 max-w-sm w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl p-4 shadow-xl flex items-start gap-3"
        >
          <BellRing className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <p className="text-xs font-bold text-zinc-900 dark:text-zinc-50">{toast.title}</p>
            <p className="mt-0.5 text-xs text-zinc-600 dark:text-zinc-400">{toast.message}</p>
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="text-zinc-400 hover:text-zinc-600 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {showBackToTop && activeView === 'store' && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label="Back to top"
          className="fixed bottom-5 right-5 z-30 p-3 rounded-full bg-zinc-900 dark:bg-amber-500 text-white dark:text-zinc-950 shadow-lg hover:bg-zinc-800 dark:hover:bg-amber-400 transition-colors cursor-pointer"
        >
          <ArrowUp className="w-4 h-4" />
        </button>
      )}

      <CheckoutDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        items={cart}
        user={user}
        authToken={authToken}
        siteConfig={siteConfig}
        activeDiscounts={activeDiscounts}
        onTrackOrder={(orderNumber) => {
          setTrackerInitialRef(orderNumber);
          setTrackerOpen(true);
        }}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveItem}
        onClearCart={() => setCart([])}
        onOrderConfirmed={(order) => {
          pushNotification({
            title: `Order ${order.orderNumber} Confirmed`,
            message: `PKR ${order.totalPkr.toLocaleString()} verified via encrypted checkout.`,
            category: 'order',
            timestamp: new Date().toISOString(),
          });
        }}
        pushPermission={pushPermission}
        onRequestPushPermission={handleRequestPushPermission}
      />

      <NotificationsDrawer
        open={notificationsOpen}
        onClose={() => setNotificationsOpen(false)}
        notifications={notifications}
        onMarkAllRead={() =>
          setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
        }
        pushPermission={pushPermission}
        onRequestPushPermission={handleRequestPushPermission}
      />

      <AccountSecurityModal
        open={accountOpen}
        onClose={() => setAccountOpen(false)}
        user={user}
        authToken={authToken}
        onAuthSuccess={(token, loggedUser) => {
          setAuthToken(token);
          setUser(loggedUser);
        }}
        onLogout={handleLogout}
        onUserUpdated={setUser}
      />

      <OrderTrackerModal
        open={trackerOpen}
        onClose={() => {
          setTrackerOpen(false);
          setTrackerInitialRef(null);
        }}
        initialRef={trackerInitialRef}
        onReorder={handleReorderItems}
      />

      <CommandPaletteModal
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        products={products}
        currency={currency}
        darkMode={darkMode}
        onToggleDark={() => setDarkMode((d) => !d)}
        onToggleCurrency={() => setCurrency((c) => (c === 'PKR' ? 'USD' : 'PKR'))}
        onSelectProduct={setSelectedProduct}
        onAddToCart={(product) => {
          handleAddToCart(product, 1);
          setCartOpen(true);
        }}
        onNavigateView={handleNavigateView}
        onOpenTracker={() => {
          setTrackerInitialRef(null);
          setTrackerOpen(true);
        }}
        onOpenAdminPortal={() => navigateAdminPortal(true)}
      />

      <CompareModal
        open={compareOpen}
        onClose={() => setCompareOpen(false)}
        items={compareProducts}
        currency={currency}
        onRemove={(id) => setCompareIds((prev) => prev.filter((item) => item !== id))}
        onAddToCart={(product) => {
          handleAddToCart(product, 1);
          setCartOpen(true);
        }}
      />
    </div>
  );
}
