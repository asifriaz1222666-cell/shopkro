import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Plus,
  Trash2,
  Save,
  Eye,
  EyeOff,
  Sliders,
  Globe,
  Wallet,
  MessageCircle,
  Search,
  Edit3,
  X,
  Percent,
  Tag,
  Megaphone,
  Calendar,
  Sparkles,
  ExternalLink,
  Star,
  HelpCircle,
  Mail,
  Download,
  Zap,
} from 'lucide-react';
import { safeFetchJson } from '../lib/safeFetchJson';
import type {
  AnnouncementItem,
  AppointmentRecord,
  DiscountCode,
  FaqItem,
  Product,
  ProductReview,
  SiteConfig,
  SubscriberRecord,
  UserRole,
} from '../types';

const IMAGE_PRESETS = [
  {
    label: 'Shopify Kit Studio',
    url: '/src/assets/images/product_shopify_kit_1796657335099.jpg',
  },
  {
    label: 'Commerce Hero Workspace',
    url: '/src/assets/images/hero_shopkro_commerce_1796657334209.jpg',
  },
  {
    label: 'Performance Ads Blueprint',
    url: '/src/assets/images/product_ads_blueprint_1796657336156.jpg',
  },
  {
    label: 'Marketplace Seller Bundle',
    url: '/src/assets/images/product_marketplace_bundle_1796657336310.jpg',
  },
];

interface AdminControlPanelProps {
  authToken: string;
  userRole: UserRole;
  siteConfig: SiteConfig;
  onSiteConfigUpdated: (cfg: SiteConfig) => void;
  onFeedback: (msg: string | null) => void;
  onError: (msg: string | null) => void;
}

export function AdminControlPanel({
  authToken,
  userRole,
  siteConfig,
  onSiteConfigUpdated,
  onFeedback,
  onError,
}: AdminControlPanelProps) {
  const [section, setSection] = useState<
    'catalog' | 'discounts' | 'announcements' | 'appointments' | 'reviews' | 'faqs' | 'settings'
  >('catalog');

  // Catalog State
  const [products, setProducts] = useState<Product[]>([]);
  const [searchFilter, setSearchFilter] = useState('');
  const [priceDrafts, setPriceDrafts] = useState<Record<number, string>>({});
  const [stockDrafts, setStockDrafts] = useState<Record<number, string>>({});
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);

  const [showAddForm, setShowAddForm] = useState(false);
  const [newSku, setNewSku] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState('E-Commerce');
  const [newFormat, setNewFormat] = useState('Physical + Online');
  const [newPrice, setNewPrice] = useState('');
  const [newStock, setNewStock] = useState('50');
  const [newInstructor, setNewInstructor] = useState('ShopKro Team');
  const [newBadge, setNewBadge] = useState('');
  const [newImageUrl, setNewImageUrl] = useState(IMAGE_PRESETS[0].url);
  const [newDescription, setNewDescription] = useState('');
  const [bulkCategory, setBulkCategory] = useState('All');
  const [bulkPct, setBulkPct] = useState('');

  // Discounts State
  const [discounts, setDiscounts] = useState<DiscountCode[]>([]);
  const [discCode, setDiscCode] = useState('');
  const [discDesc, setDiscDesc] = useState('');
  const [discType, setDiscType] = useState<'percent' | 'fixed'>('percent');
  const [discValue, setDiscValue] = useState('15');
  const [discMinOrder, setDiscMinOrder] = useState('0');
  const [discExpires, setDiscExpires] = useState('');

  // Latest Announcements State
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [annTitle, setAnnTitle] = useState('');
  const [annMessage, setAnnMessage] = useState('');
  const [annBadge, setAnnBadge] = useState('Latest');
  const [annSetBanner, setAnnSetBanner] = useState(true);

  // Appointments State (Zoom, WhatsApp, Call)
  const [appointments, setAppointments] = useState<AppointmentRecord[]>([]);
  const [meetingLinkDrafts, setMeetingLinkDrafts] = useState<Record<number, string>>({});

  // Reviews Moderation State
  const [reviews, setReviews] = useState<ProductReview[]>([]);

  // FAQs & Subscribers State
  const [faqs, setFaqs] = useState<FaqItem[]>([]);
  const [faqCategory, setFaqCategory] = useState('Payments');
  const [faqQuestion, setFaqQuestion] = useState('');
  const [faqAnswer, setFaqAnswer] = useState('');
  const [subscribers, setSubscribers] = useState<SubscriberRecord[]>([]);

  // Live Site Config & SEO Draft
  const [cfgDraft, setCfgDraft] = useState<SiteConfig>(siteConfig);
  const [savingConfig, setSavingConfig] = useState(false);

  useEffect(() => {
    setCfgDraft(siteConfig);
  }, [siteConfig]);

  const loadAdminProducts = useCallback(async () => {
    const res = await fetch('/api/admin/products', {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (res.ok) {
      const data = await res.json();
      const list = (data.items || []) as Product[];
      setProducts(list);
      const pMap: Record<number, string> = {};
      const sMap: Record<number, string> = {};
      for (const item of list) {
        pMap[item.id] = String(item.price_pkr);
        sMap[item.id] = String(item.stock);
      }
      setPriceDrafts(pMap);
      setStockDrafts(sMap);
    }
  }, [authToken]);

  const loadDiscounts = useCallback(async () => {
    const res = await fetch('/api/admin/discounts', {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (res.ok) {
      const data = await res.json();
      setDiscounts(data.discounts || []);
    }
  }, [authToken]);

  const loadAnnouncements = useCallback(async () => {
    const res = await fetch('/api/admin/announcements', {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (res.ok) {
      const data = await res.json();
      setAnnouncements(data.announcements || []);
    }
  }, [authToken]);

  const loadAppointments = useCallback(async () => {
    const res = await fetch('/api/admin/appointments', {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (res.ok) {
      const data = await res.json();
      const list = (data.appointments || []) as AppointmentRecord[];
      setAppointments(list);
      const links: Record<number, string> = {};
      for (const a of list) links[a.id] = a.meeting_link || '';
      setMeetingLinkDrafts(links);
    }
  }, [authToken]);

  const loadReviews = useCallback(async () => {
    try {
      const { res, data } = await safeFetchJson<{ reviews?: ProductReview[] }>('/api/admin/reviews', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) setReviews(data.reviews || []);
    } catch {
      // Ignore transient load error
    }
  }, [authToken]);

  const loadFaqsAndSubscribers = useCallback(async () => {
    try {
      const [faqResp, subResp] = await Promise.all([
        safeFetchJson<{ faqs?: FaqItem[] }>('/api/admin/faqs', {
          headers: { Authorization: `Bearer ${authToken}` },
        }),
        safeFetchJson<{ subscribers?: SubscriberRecord[] }>('/api/admin/subscribers', {
          headers: { Authorization: `Bearer ${authToken}` },
        }),
      ]);
      if (faqResp.res.ok) setFaqs(faqResp.data.faqs || []);
      if (subResp.res.ok) setSubscribers(subResp.data.subscribers || []);
    } catch {
      // Ignore transient load error
    }
  }, [authToken]);

  useEffect(() => {
    loadAdminProducts();
    loadDiscounts();
    loadAnnouncements();
    loadAppointments();
    loadReviews();
    loadFaqsAndSubscribers();
  }, [loadAdminProducts, loadDiscounts, loadAnnouncements, loadAppointments, loadReviews, loadFaqsAndSubscribers]);

  const handleAddProduct = async (e: FormEvent) => {
    e.preventDefault();
    onError(null);
    onFeedback(null);

    const res = await fetch('/api/admin/products', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        sku: newSku,
        title: newTitle,
        category: newCategory,
        format: newFormat,
        price_pkr: Number(newPrice),
        stock: Number(newStock),
        instructor: newInstructor,
        badge: newBadge.trim() || null,
        image_url: newImageUrl,
        description: newDescription,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      onError(data.error || 'Unable to add product');
      return;
    }

    onFeedback(`Added "${data.product.title}" (PKR ${data.product.price_pkr.toLocaleString()}) to the live catalog.`);
    setNewSku('');
    setNewTitle('');
    setNewPrice('');
    setNewStock('50');
    setNewBadge('');
    setNewDescription('');
    setShowAddForm(false);
    loadAdminProducts();
  };

  const handleQuickSaveProduct = async (prod: Product) => {
    onError(null);
    onFeedback(null);
    const nextPrice = Number(priceDrafts[prod.id] ?? prod.price_pkr);
    const nextStock = Number(stockDrafts[prod.id] ?? prod.stock);

    const { res, data } = await safeFetchJson<{ error?: string }>(`/api/admin/products/${prod.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ price_pkr: nextPrice, stock: nextStock }),
    });
    if (!res.ok) {
      onError(data.error || 'Failed to update product price or stock');
      return;
    }
    onFeedback(`Updated "${prod.title}" to PKR ${nextPrice.toLocaleString()} (stock: ${nextStock}).`);
    loadAdminProducts();
  };

  const handleQuickRestock = async (prod: Product, delta = 10) => {
    onError(null);
    onFeedback(null);
    const nextStock = Math.max(0, prod.stock + delta);
    try {
      const { res, data } = await safeFetchJson<{ error?: string }>(`/api/admin/products/${prod.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ stock: nextStock }),
      });
      if (!res.ok) {
        onError(data.error || 'Failed to restock item');
        return;
      }
      onFeedback(`Added +${delta} stock to "${prod.title}" (now ${nextStock}).`);
      loadAdminProducts();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to update stock');
    }
  };

  const handleToggleVisibility = async (prod: Product) => {
    onError(null);
    onFeedback(null);
    const nextActive = prod.active ? 0 : 1;
    const res = await fetch(`/api/admin/products/${prod.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ active: nextActive }),
    });
    if (!res.ok) {
      onError('Unable to change product visibility');
      return;
    }
    onFeedback(`"${prod.title}" is now ${nextActive ? 'Live on Storefront' : 'Hidden from Storefront'}.`);
    loadAdminProducts();
  };

  const handleSaveEditedProduct = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;
    onError(null);
    onFeedback(null);

    const res = await fetch(`/api/admin/products/${editingProduct.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        title: editingProduct.title,
        category: editingProduct.category,
        format: editingProduct.format,
        price_pkr: editingProduct.price_pkr,
        stock: editingProduct.stock,
        instructor: editingProduct.instructor,
        badge: editingProduct.badge,
        image_url: editingProduct.image_url,
        description: editingProduct.description,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      onError(data.error || 'Failed to save product updates');
      return;
    }
    onFeedback(`Saved all updates for "${editingProduct.title}".`);
    setEditingProduct(null);
    loadAdminProducts();
  };

  const handleDeleteProduct = async (prod: Product) => {
    onError(null);
    onFeedback(null);
    const res = await fetch(`/api/admin/products/${prod.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    const data = await res.json();
    if (!res.ok) {
      onError(data.error || 'Only administrators can permanently delete products');
      return;
    }
    setConfirmDeleteId(null);
    onFeedback(`Removed "${prod.title}" (${prod.sku}) from catalog.`);
    loadAdminProducts();
  };

  const handleBulkPriceAdjust = async (e: FormEvent) => {
    e.preventDefault();
    onError(null);
    onFeedback(null);
    const res = await fetch('/api/admin/catalog/bulk-price', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ category: bulkCategory, percentage: Number(bulkPct) }),
    });
    const data = await res.json();
    if (!res.ok) {
      onError(data.error || 'Bulk price adjustment failed');
      return;
    }
    onFeedback(`Adjusted prices by ${bulkPct}% across ${data.updatedCount} catalog items.`);
    setBulkPct('');
    loadAdminProducts();
  };

  // Discounts handlers
  const handleCreateDiscount = async (e: FormEvent) => {
    e.preventDefault();
    onError(null);
    onFeedback(null);
    const res = await fetch('/api/admin/discounts', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        code: discCode,
        description: discDesc,
        discount_type: discType,
        value: Number(discValue),
        min_order_pkr: Number(discMinOrder) || 0,
        expires_at: discExpires || null,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      onError(data.error || 'Unable to create discount');
      return;
    }
    onFeedback(`Promo code ${data.discount.code} is now live.`);
    setDiscCode('');
    setDiscDesc('');
    setDiscExpires('');
    loadDiscounts();
  };

  const handleToggleDiscount = async (d: DiscountCode) => {
    const res = await fetch(`/api/admin/discounts/${d.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ active: d.active ? 0 : 1 }),
    });
    if (res.ok) {
      onFeedback(`Promo ${d.code} is now ${d.active ? 'paused' : 'active'}.`);
      loadDiscounts();
    }
  };

  const handleDeleteDiscount = async (d: DiscountCode) => {
    const res = await fetch(`/api/admin/discounts/${d.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (res.ok) {
      onFeedback(`Deleted discount code ${d.code}.`);
      loadDiscounts();
    } else {
      const data = await res.json();
      onError(data.error || 'Unable to delete discount');
    }
  };

  // Announcements handlers
  const handlePublishAnnouncement = async (e: FormEvent) => {
    e.preventDefault();
    onError(null);
    onFeedback(null);
    const res = await fetch('/api/admin/announcements', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        title: annTitle,
        message: annMessage,
        badge: annBadge,
        setAsBanner: annSetBanner,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      onError(data.error || 'Unable to publish announcement');
      return;
    }
    onFeedback(`Published latest announcement "${data.announcement.title}".`);
    setAnnTitle('');
    setAnnMessage('');
    loadAnnouncements();
  };

  const handleToggleAnnouncement = async (a: AnnouncementItem) => {
    const res = await fetch(`/api/admin/announcements/${a.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ active: a.active ? 0 : 1 }),
    });
    if (res.ok) {
      onFeedback(`Announcement "${a.title}" ${a.active ? 'hidden' : 'activated'}.`);
      loadAnnouncements();
    }
  };

  const handleDeleteAnnouncement = async (a: AnnouncementItem) => {
    const res = await fetch(`/api/admin/announcements/${a.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (res.ok) {
      onFeedback(`Deleted announcement "${a.title}".`);
      loadAnnouncements();
    }
  };

  // Appointments handler
  const handleUpdateAppointment = async (apt: AppointmentRecord, nextStatus: string) => {
    onError(null);
    onFeedback(null);
    const res = await fetch(`/api/admin/appointments/${apt.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        status: nextStatus,
        meeting_link: meetingLinkDrafts[apt.id] ?? apt.meeting_link ?? '',
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      onError(data.error || 'Failed to update appointment');
      return;
    }
    onFeedback(`Updated appointment ${apt.appointment_ref} (${nextStatus}).`);
    loadAppointments();
  };

  // Reviews moderation handlers
  const handleModerateReview = async (rev: ProductReview, patch: { approved?: number; verified_purchase?: number }) => {
    onError(null);
    onFeedback(null);
    try {
      const { res, data } = await safeFetchJson<{ error?: string }>(`/api/admin/reviews/${rev.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(patch),
      });
      if (!res.ok) {
        onError(data.error || 'Failed to update review');
        return;
      }
      onFeedback(`Updated review #${rev.id} (${rev.product_title}).`);
      void loadReviews();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to moderate review');
    }
  };

  const handleDeleteReview = async (rev: ProductReview) => {
    onError(null);
    onFeedback(null);
    try {
      const { res, data } = await safeFetchJson<{ error?: string }>(`/api/admin/reviews/${rev.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (!res.ok) {
        onError(data.error || 'Only administrators can delete reviews');
        return;
      }
      onFeedback(`Removed review by ${rev.reviewer_name}.`);
      void loadReviews();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to delete review');
    }
  };

  // FAQs & Subscribers handlers
  const handleAddFaq = async (e: FormEvent) => {
    e.preventDefault();
    onError(null);
    onFeedback(null);
    try {
      const { res, data } = await safeFetchJson<{ error?: string; faq?: FaqItem }>('/api/admin/faqs', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          category: faqCategory,
          question: faqQuestion,
          answer: faqAnswer,
        }),
      });
      if (!res.ok) {
        onError(data.error || 'Unable to add FAQ');
        return;
      }
      setFaqQuestion('');
      setFaqAnswer('');
      onFeedback('Published new FAQ item to the live storefront.');
      void loadFaqsAndSubscribers();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to publish FAQ');
    }
  };

  const handleToggleFaq = async (faq: FaqItem) => {
    try {
      const { res } = await safeFetchJson(`/api/admin/faqs/${faq.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ active: faq.active ? 0 : 1 }),
      });
      if (res.ok) {
        onFeedback(`FAQ "${faq.question.slice(0, 40)}..." is now ${faq.active ? 'hidden' : 'live'}.`);
        void loadFaqsAndSubscribers();
      }
    } catch {
      onError('Unable to update FAQ visibility');
    }
  };

  const handleDeleteFaq = async (faq: FaqItem) => {
    try {
      const { res, data } = await safeFetchJson<{ error?: string }>(`/api/admin/faqs/${faq.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (!res.ok) {
        onError(data.error || 'Only administrators can delete FAQs');
        return;
      }
      onFeedback('Removed FAQ item.');
      void loadFaqsAndSubscribers();
    } catch {
      onError('Unable to delete FAQ');
    }
  };

  const handleExportSubscribersCsv = async () => {
    try {
      const res = await fetch('/api/admin/subscribers/export', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (!res.ok) {
        onError('Unable to export subscriber CSV');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'shopkro-subscribers.csv';
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      onError('Subscriber export failed');
    }
  };

  // Website & SEO config save
  const handleSaveSiteConfig = async (e: FormEvent) => {
    e.preventDefault();
    onError(null);
    onFeedback(null);
    setSavingConfig(true);
    try {
      const { res, data } = await safeFetchJson<{ error?: string; config: SiteConfig }>('/api/admin/site-config', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(cfgDraft),
      });
      if (!res.ok) {
        onError(data.error || 'Failed to update live website handles');
        return;
      }
      onSiteConfigUpdated(data.config);
      onFeedback('Live website handles, flash deal timer, wallets, Bahawalpur address, and SEO metadata published.');
    } finally {
      setSavingConfig(false);
    }
  };

  const filteredProducts = products.filter((p) => {
    const q = searchFilter.trim().toLowerCase();
    if (!q) return true;
    return (
      p.title.toLowerCase().includes(q) ||
      p.sku.toLowerCase().includes(q) ||
      p.category.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      {/* Sub-Section Switcher */}
      <div className="flex flex-wrap gap-1.5 p-1 bg-zinc-100 dark:bg-zinc-900 rounded-xl w-fit border border-zinc-200 dark:border-zinc-800">
        {[
          { id: 'catalog', label: 'Products & Pricing', icon: Sliders },
          { id: 'discounts', label: 'Discounts & Promos', icon: Tag },
          { id: 'announcements', label: 'Latest Announcements', icon: Megaphone },
          { id: 'appointments', label: `Appointments (${appointments.length})`, icon: Calendar },
          { id: 'reviews', label: `Client Reviews (${reviews.length})`, icon: Star },
          { id: 'faqs', label: `FAQs & Leads (${faqs.length})`, icon: HelpCircle },
          ...(userRole === 'admin' ? [{ id: 'settings', label: 'Website, Wallets & SEO', icon: Globe }] : []),
        ].map((tab) => {
          const Icon = tab.icon;
          const active = section === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSection(tab.id as typeof section)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* SECTION 1: Products, Price & Stock */}
      {section === 'catalog' && (
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
          <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-50 flex items-center gap-2">
                <Sliders className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                Live Product, Price &amp; Stock Control
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Add new items, adjust PKR prices, toggle visibility, or remove products in real time.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-zinc-900 dark:bg-amber-500 text-white dark:text-zinc-950 text-xs font-semibold cursor-pointer"
            >
              {showAddForm ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
              {showAddForm ? 'Close Add Form' : 'Add Product'}
            </button>
          </div>

          {showAddForm && (
            <form
              onSubmit={handleAddProduct}
              className="p-5 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-950/60 space-y-4"
            >
              <h4 className="text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                Create New Catalog Product / Program
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <input
                  required
                  type="text"
                  placeholder="SKU (e.g. SK-PRO-01)"
                  value={newSku}
                  onChange={(e) => setNewSku(e.target.value)}
                  className="px-3 py-2 text-xs font-mono-tabular rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                />
                <input
                  required
                  type="text"
                  placeholder="Product / Course Title"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className="px-3 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 sm:col-span-2"
                />
                <input
                  required
                  type="number"
                  min={100}
                  placeholder="Price (PKR)"
                  value={newPrice}
                  onChange={(e) => setNewPrice(e.target.value)}
                  className="px-3 py-2 text-xs font-mono-tabular rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                />
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  className="px-3 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                >
                  <option value="E-Commerce">E-Commerce</option>
                  <option value="Marketplaces">Marketplaces</option>
                  <option value="Performance Ads">Performance Ads</option>
                  <option value="Creator Kits">Creator Kits</option>
                </select>
                <select
                  value={newFormat}
                  onChange={(e) => setNewFormat(e.target.value)}
                  className="px-3 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                >
                  <option value="Physical + Online">Physical + Online</option>
                  <option value="Live Online">Live Online</option>
                  <option value="Physical Kit">Physical Kit</option>
                  <option value="Digital Kit">Digital Kit</option>
                </select>
                <input
                  required
                  type="number"
                  min={0}
                  placeholder="Initial Stock"
                  value={newStock}
                  onChange={(e) => setNewStock(e.target.value)}
                  className="px-3 py-2 text-xs font-mono-tabular rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                />
                <input
                  type="text"
                  placeholder="Instructor / Lead"
                  value={newInstructor}
                  onChange={(e) => setNewInstructor(e.target.value)}
                  className="px-3 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                />
                <input
                  type="text"
                  placeholder="Badge (optional, e.g. New)"
                  value={newBadge}
                  onChange={(e) => setNewBadge(e.target.value)}
                  className="px-3 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                />
                <select
                  value={IMAGE_PRESETS.some((p) => p.url === newImageUrl) ? newImageUrl : ''}
                  onChange={(e) => {
                    if (e.target.value) setNewImageUrl(e.target.value);
                  }}
                  className="px-3 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                >
                  <option value="">Custom Image URL</option>
                  {IMAGE_PRESETS.map((p) => (
                    <option key={p.url} value={p.url}>
                      Preset: {p.label}
                    </option>
                  ))}
                </select>
                <input
                  required
                  type="text"
                  placeholder="Image URL (https:// or /src/assets/...)"
                  value={newImageUrl}
                  onChange={(e) => setNewImageUrl(e.target.value)}
                  className="px-3 py-2 text-xs font-mono-tabular rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 sm:col-span-2"
                />
              </div>
              <textarea
                required
                rows={2}
                placeholder="Product or program description..."
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Publish Product Live
                </button>
              </div>
            </form>
          )}

          <div className="px-5 py-3 border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3 bg-zinc-50/40 dark:bg-zinc-950/30">
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                placeholder="Search products or SKU..."
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900"
              />
            </div>

            {userRole === 'admin' && (
              <form onSubmit={handleBulkPriceAdjust} className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 inline-flex items-center gap-1">
                  <Percent className="w-3 h-3" /> Bulk Price Adjust:
                </span>
                <select
                  value={bulkCategory}
                  onChange={(e) => setBulkCategory(e.target.value)}
                  className="px-2.5 py-1.5 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                >
                  <option value="All">All Categories</option>
                  <option value="E-Commerce">E-Commerce</option>
                  <option value="Marketplaces">Marketplaces</option>
                  <option value="Performance Ads">Performance Ads</option>
                  <option value="Creator Kits">Creator Kits</option>
                </select>
                <input
                  required
                  type="number"
                  placeholder="% (e.g. -10 or +15)"
                  value={bulkPct}
                  onChange={(e) => setBulkPct(e.target.value)}
                  className="w-32 px-2.5 py-1.5 text-xs font-mono-tabular rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  Apply %
                </button>
              </form>
            )}
          </div>

          <div className="overflow-x-auto max-h-[460px]">
            <table className="w-full text-left text-xs">
              <thead className="bg-zinc-50 dark:bg-zinc-950 text-zinc-500 sticky top-0 z-10">
                <tr>
                  <th className="px-4 py-2.5">SKU &amp; Product</th>
                  <th className="px-4 py-2.5">Category</th>
                  <th className="px-4 py-2.5">Price (PKR)</th>
                  <th className="px-4 py-2.5">Stock</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {filteredProducts.map((prod) => {
                  const isActive = prod.active !== 0;
                  return (
                    <tr key={prod.id} className={!isActive ? 'opacity-60' : ''}>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-zinc-900 dark:text-zinc-100">{prod.title}</p>
                        <p className="text-[11px] font-mono-tabular text-zinc-500">
                          {prod.sku} · {prod.format}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-zinc-600 dark:text-zinc-300">{prod.category}</td>
                      <td className="px-4 py-3">
                        <input
                          type="number"
                          min={100}
                          value={priceDrafts[prod.id] ?? prod.price_pkr}
                          onChange={(e) =>
                            setPriceDrafts((prev) => ({ ...prev, [prod.id]: e.target.value }))
                          }
                          className="w-24 px-2 py-1 text-xs font-mono-tabular rounded border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                        />
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            min={0}
                            value={stockDrafts[prod.id] ?? prod.stock}
                            onChange={(e) =>
                              setStockDrafts((prev) => ({ ...prev, [prod.id]: e.target.value }))
                            }
                            className={`w-16 px-2 py-1 text-xs font-mono-tabular rounded border bg-zinc-50 dark:bg-zinc-950 ${
                              prod.stock <= 25
                                ? 'border-amber-500 text-amber-700 dark:text-amber-300 font-bold'
                                : 'border-zinc-200 dark:border-zinc-700'
                            }`}
                          />
                          <button
                            type="button"
                            onClick={() => void handleQuickRestock(prod, 10)}
                            title="Quick +10 restock"
                            className="px-1.5 py-1 rounded border border-zinc-200 dark:border-zinc-700 text-[10px] font-mono-tabular font-semibold hover:border-emerald-500 hover:text-emerald-600 cursor-pointer"
                          >
                            +10
                          </button>
                        </div>
                        {prod.stock <= 25 && (
                          <span className="block text-[10px] font-semibold text-amber-600 dark:text-amber-400 mt-0.5">
                            Low stock
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => handleToggleVisibility(prod)}
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                            isActive
                              ? 'text-emerald-700 dark:text-emerald-400 bg-emerald-500/10'
                              : 'text-zinc-500 bg-zinc-200 dark:bg-zinc-800'
                          }`}
                        >
                          {isActive ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                          {isActive ? 'Live' : 'Hidden'}
                        </button>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleQuickSaveProduct(prod)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-zinc-900 dark:bg-amber-500 text-white dark:text-zinc-950 text-[11px] font-semibold cursor-pointer"
                          >
                            <Save className="w-3 h-3" /> Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingProduct(prod)}
                            title="Edit full product details"
                            className="p-1.5 rounded border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          {userRole === 'admin' &&
                            (confirmDeleteId === prod.id ? (
                              <button
                                type="button"
                                onClick={() => handleDeleteProduct(prod)}
                                className="px-2 py-1 rounded bg-red-600 text-white text-[11px] font-semibold cursor-pointer"
                              >
                                Confirm Delete
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(prod.id)}
                                title="Remove product"
                                className="p-1.5 rounded border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            ))}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SECTION 2: Discounts & Promo Codes */}
      {section === 'discounts' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleCreateDiscount}
            className="lg:col-span-5 p-6 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-4 h-fit"
          >
            <div className="flex items-center gap-2 text-sm font-bold text-zinc-900 dark:text-zinc-50">
              <Tag className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              Create New Discount / Promo Code
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-zinc-500 mb-1">Promo Code *</label>
                <input
                  required
                  type="text"
                  placeholder="EID20"
                  value={discCode}
                  onChange={(e) => setDiscCode(e.target.value.toUpperCase())}
                  className="w-full px-3 py-2 font-mono-tabular uppercase rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-zinc-500 mb-1">Discount Type</label>
                <select
                  value={discType}
                  onChange={(e) => setDiscType(e.target.value as 'percent' | 'fixed')}
                  className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                >
                  <option value="percent">Percentage (%)</option>
                  <option value="fixed">Fixed PKR Off</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-zinc-500 mb-1">
                  {discType === 'percent' ? 'Percent (1–90%)' : 'Amount (PKR)'} *
                </label>
                <input
                  required
                  type="number"
                  min={1}
                  max={discType === 'percent' ? 90 : 500000}
                  value={discValue}
                  onChange={(e) => setDiscValue(e.target.value)}
                  className="w-full px-3 py-2 font-mono-tabular rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-zinc-500 mb-1">Min Order (PKR)</label>
                <input
                  type="number"
                  min={0}
                  value={discMinOrder}
                  onChange={(e) => setDiscMinOrder(e.target.value)}
                  className="w-full px-3 py-2 font-mono-tabular rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                />
              </div>
            </div>
            <div className="text-xs">
              <label className="block text-[11px] font-semibold text-zinc-500 mb-1">Description *</label>
              <input
                required
                type="text"
                placeholder="e.g. 15% Seasonal Discount across all courses"
                value={discDesc}
                onChange={(e) => setDiscDesc(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
              />
            </div>
            <div className="text-xs">
              <label className="block text-[11px] font-semibold text-zinc-500 mb-1">Expiry Date (Optional)</label>
              <input
                type="date"
                value={discExpires}
                onChange={(e) => setDiscExpires(e.target.value)}
                className="w-full px-3 py-2 font-mono-tabular rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-lg bg-zinc-900 dark:bg-amber-500 text-white dark:text-zinc-950 text-xs font-semibold cursor-pointer"
            >
              Publish Promo Code
            </button>
          </form>

          <div className="lg:col-span-7 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
            <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800">
              <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-50">Active &amp; Scheduled Discounts</h3>
            </div>
            <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {discounts.length === 0 ? (
                <p className="p-8 text-center text-xs text-zinc-500">No promo codes created yet.</p>
              ) : (
                discounts.map((d) => (
                  <div key={d.id} className="p-4 flex items-center justify-between gap-4 text-xs">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono-tabular font-bold text-sm text-zinc-900 dark:text-zinc-50">
                          {d.code}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 font-semibold">
                          {d.discount_type === 'percent' ? `${d.value}% OFF` : `PKR ${d.value.toLocaleString()} OFF`}
                        </span>
                      </div>
                      <p className="text-zinc-600 dark:text-zinc-400 mt-1">{d.description}</p>
                      <p className="text-[11px] font-mono-tabular text-zinc-400 mt-0.5">
                        Min order: PKR {d.min_order_pkr.toLocaleString()} · Used {d.usage_count} times
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleToggleDiscount(d)}
                        className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                          d.active
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-500'
                        }`}
                      >
                        {d.active ? 'Active' : 'Paused'}
                      </button>
                      {userRole === 'admin' && (
                        <button
                          type="button"
                          onClick={() => handleDeleteDiscount(d)}
                          className="p-1.5 rounded border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* SECTION 3: Latest Announcements */}
      {section === 'announcements' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handlePublishAnnouncement}
            className="lg:col-span-5 p-6 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-4 h-fit"
          >
            <div className="flex items-center gap-2 text-sm font-bold text-zinc-900 dark:text-zinc-50">
              <Megaphone className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              Add Latest Announcement
            </div>
            <div className="grid grid-cols-3 gap-3 text-xs">
              <div className="col-span-2">
                <label className="block text-[11px] font-semibold text-zinc-500 mb-1">Announcement Title *</label>
                <input
                  required
                  type="text"
                  placeholder="New Cohort Batch / Flash Discount"
                  value={annTitle}
                  onChange={(e) => setAnnTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-zinc-500 mb-1">Label</label>
                <input
                  type="text"
                  value={annBadge}
                  onChange={(e) => setAnnBadge(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                />
              </div>
            </div>
            <div className="text-xs">
              <label className="block text-[11px] font-semibold text-zinc-500 mb-1">Message *</label>
              <textarea
                required
                rows={3}
                placeholder="Write the announcement details shown to visitors on the live ShopKro site..."
                value={annMessage}
                onChange={(e) => setAnnMessage(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={annSetBanner}
                onChange={(e) => setAnnSetBanner(e.target.checked)}
                className="rounded"
              />
              Also set as live top storefront banner immediately
            </label>
            <button
              type="submit"
              className="w-full py-2.5 rounded-lg bg-zinc-900 dark:bg-amber-500 text-white dark:text-zinc-950 text-xs font-semibold cursor-pointer"
            >
              Publish Announcement Live
            </button>
          </form>

          <div className="lg:col-span-7 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
            <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800">
              <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-50">Published Announcements</h3>
            </div>
            <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {announcements.length === 0 ? (
                <p className="p-8 text-center text-xs text-zinc-500">No announcements published yet.</p>
              ) : (
                announcements.map((a) => (
                  <div key={a.id} className="p-4 flex items-start justify-between gap-4 text-xs">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 font-semibold text-[11px]">
                          {a.badge}
                        </span>
                        <span className="font-bold text-zinc-900 dark:text-zinc-100">{a.title}</span>
                      </div>
                      <p className="text-zinc-600 dark:text-zinc-300 mt-1">{a.message}</p>
                      <p className="text-[11px] font-mono-tabular text-zinc-400 mt-1">{a.created_at}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleToggleAnnouncement(a)}
                        className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                          a.active
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-500'
                        }`}
                      >
                        {a.active ? 'Live' : 'Hidden'}
                      </button>
                      {userRole === 'admin' && (
                        <button
                          type="button"
                          onClick={() => handleDeleteAnnouncement(a)}
                          className="p-1.5 rounded border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* SECTION 4: Online Appointments (Zoom / WhatsApp / Call) */}
      {section === 'appointments' && (
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
          <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-50">
                Online Appointments (Zoom, WhatsApp &amp; Phone Call)
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Confirm bookings and attach Zoom meeting links for scheduled customer sessions.
              </p>
            </div>
          </div>
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {appointments.length === 0 ? (
              <p className="p-8 text-center text-xs text-zinc-500">No online appointments booked yet.</p>
            ) : (
              appointments.map((apt) => (
                <div key={apt.id} className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-tabular font-bold text-zinc-900 dark:text-zinc-100">
                        {apt.appointment_ref}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 font-semibold uppercase">
                        {apt.channel}
                      </span>
                      <span className="font-semibold text-zinc-700 dark:text-zinc-200">{apt.customer_name}</span>
                      <span className="font-mono-tabular text-zinc-500">{apt.customer_phone}</span>
                    </div>
                    <p className="text-zinc-600 dark:text-zinc-300">
                      {apt.preferred_date} at {apt.preferred_time} · Topic: {apt.topic}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="url"
                      placeholder="https://zoom.us/j/... (optional)"
                      value={meetingLinkDrafts[apt.id] ?? ''}
                      onChange={(e) =>
                        setMeetingLinkDrafts((prev) => ({ ...prev, [apt.id]: e.target.value }))
                      }
                      className="w-56 px-2.5 py-1.5 text-xs font-mono-tabular rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                    />
                    {apt.meeting_link && (
                      <a
                        href={apt.meeting_link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-1.5 rounded border border-zinc-200 dark:border-zinc-700 text-amber-600"
                        title="Open meeting link"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                    <select
                      value={apt.status}
                      onChange={(e) => handleUpdateAppointment(apt, e.target.value)}
                      className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 font-semibold capitalize"
                    >
                      <option value="pending">Pending</option>
                      <option value="confirmed">Confirmed</option>
                      <option value="completed">Completed</option>
                      <option value="cancelled">Cancelled</option>
                    </select>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* SECTION 4B: Client Reviews Moderation */}
      {section === 'reviews' && (
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
          <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-50">
                Client &amp; Product Reviews Moderation
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Approve, hide, mark verified purchase status, or delete customer reviews published on the storefront.
              </p>
            </div>
          </div>
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {reviews.length === 0 ? (
              <p className="p-8 text-center text-xs text-zinc-500">No written client reviews found.</p>
            ) : (
              reviews.map((rev) => (
                <div key={rev.id} className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs">
                  <div className="space-y-1 max-w-2xl">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-zinc-900 dark:text-zinc-100">{rev.reviewer_name}</span>
                      <span className="text-zinc-500">({rev.city})</span>
                      <span className="font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                        {rev.rating}/5 ★
                      </span>
                      <span className="text-zinc-500">· {rev.product_title}</span>
                    </div>
                    <p className="font-semibold text-zinc-800 dark:text-zinc-200">{rev.headline}</p>
                    <p className="text-zinc-600 dark:text-zinc-400">{rev.comment}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleModerateReview(rev, { verified_purchase: rev.verified_purchase ? 0 : 1 })}
                      className={`px-3 py-1.5 rounded-lg border font-semibold cursor-pointer ${
                        rev.verified_purchase
                          ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                          : 'border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400'
                      }`}
                    >
                      {rev.verified_purchase ? 'Verified Buyer' : 'Mark Verified'}
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleModerateReview(rev, { approved: rev.approved ? 0 : 1 })}
                      className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border font-semibold cursor-pointer ${
                        rev.approved
                          ? 'border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200'
                          : 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {rev.approved ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      {rev.approved ? 'Visible' : 'Hidden'}
                    </button>

                    {userRole === 'admin' && (
                      <button
                        type="button"
                        onClick={() => void handleDeleteReview(rev)}
                        aria-label={`Delete review by ${rev.reviewer_name}`}
                        className="p-1.5 rounded-lg border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* SECTION 4C: FAQs & Subscribers */}
      {section === 'faqs' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleAddFaq}
            className="lg:col-span-5 p-6 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-4 h-fit"
          >
            <div className="flex items-center gap-2 text-sm font-bold text-zinc-900 dark:text-zinc-50">
              <HelpCircle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              Add Live Storefront FAQ
            </div>
            <div className="text-xs space-y-3">
              <div>
                <label className="block text-[11px] font-semibold text-zinc-500 mb-1">Category</label>
                <select
                  value={faqCategory}
                  onChange={(e) => setFaqCategory(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                >
                  <option value="Payments">Payments</option>
                  <option value="Orders & Shipping">Orders &amp; Shipping</option>
                  <option value="Appointments">Appointments</option>
                  <option value="Campus & Location">Campus &amp; Location</option>
                  <option value="Tracking">Tracking</option>
                  <option value="Support">Support</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-zinc-500 mb-1">Question *</label>
                <input
                  required
                  type="text"
                  placeholder="How fast is Bahawalpur kit delivery?"
                  value={faqQuestion}
                  onChange={(e) => setFaqQuestion(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-zinc-500 mb-1">Answer *</label>
                <textarea
                  required
                  rows={3}
                  placeholder="Clear, accurate answer for visitors..."
                  value={faqAnswer}
                  onChange={(e) => setFaqAnswer(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 rounded-lg bg-zinc-900 dark:bg-amber-500 text-white dark:text-zinc-950 text-xs font-semibold cursor-pointer"
              >
                Publish FAQ Live
              </button>
            </div>
          </form>

          <div className="lg:col-span-7 space-y-6">
            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
              <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800">
                <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-50">
                  Active Storefront FAQs ({faqs.length})
                </h3>
              </div>
              <div className="divide-y divide-zinc-100 dark:divide-zinc-800 max-h-80 overflow-y-auto">
                {faqs.map((faq) => (
                  <div key={faq.id} className="p-4 flex items-start justify-between gap-3 text-xs">
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                        {faq.category}
                      </span>
                      <p className="font-semibold text-zinc-900 dark:text-zinc-100 mt-0.5">{faq.question}</p>
                      <p className="text-zinc-500 dark:text-zinc-400 mt-1 line-clamp-2">{faq.answer}</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleToggleFaq(faq)}
                        className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                          faq.active
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-500'
                        }`}
                      >
                        {faq.active ? 'Live' : 'Hidden'}
                      </button>
                      {userRole === 'admin' && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteFaq(faq)}
                          aria-label="Delete FAQ"
                          className="p-1.5 rounded border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
              <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Mail className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-50">
                    Cohort &amp; Restock Subscribers ({subscribers.length})
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => void handleExportSubscribersCsv()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-semibold hover:border-amber-500 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> Export CSV
                </button>
              </div>
              <div className="divide-y divide-zinc-100 dark:divide-zinc-800 max-h-60 overflow-y-auto">
                {subscribers.length === 0 ? (
                  <p className="p-6 text-center text-xs text-zinc-500">No newsletter subscribers yet.</p>
                ) : (
                  subscribers.map((sub) => (
                    <div key={sub.id} className="px-5 py-3 flex items-center justify-between gap-3 text-xs">
                      <div>
                        <p className="font-mono-tabular font-semibold text-zinc-900 dark:text-zinc-100">
                          {sub.email}
                        </p>
                        <p className="text-[11px] text-zinc-500">{sub.city || 'Pakistan'}</p>
                      </div>
                      <span className="text-[11px] font-mono-tabular text-zinc-400">
                        {sub.created_at.slice(0, 10)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 5: Website Handles, Wallets, Bahawalpur Address & SEO Settings */}
      {section === 'settings' && userRole === 'admin' && (
        <form onSubmit={handleSaveSiteConfig} className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="p-6 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-4">
              <div className="flex items-center gap-2 text-sm font-bold text-zinc-900 dark:text-zinc-50">
                <Globe className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                Live Storefront Handles &amp; Maintenance
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-zinc-500 mb-1">Website Brand Name</label>
                  <input
                    type="text"
                    value={cfgDraft.brandName}
                    onChange={(e) => setCfgDraft({ ...cfgDraft, brandName: e.target.value })}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-zinc-500 mb-1">Hero Eyebrow</label>
                  <input
                    type="text"
                    value={cfgDraft.heroEyebrow}
                    onChange={(e) => setCfgDraft({ ...cfgDraft, heroEyebrow: e.target.value })}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-zinc-500 mb-1">Hero Headline</label>
                <input
                  type="text"
                  value={cfgDraft.heroTitle}
                  onChange={(e) => setCfgDraft({ ...cfgDraft, heroTitle: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-zinc-500 mb-1">Hero Subtitle</label>
                <textarea
                  rows={2}
                  value={cfgDraft.heroSubtitle}
                  onChange={(e) => setCfgDraft({ ...cfgDraft, heroSubtitle: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                />
              </div>

              <div>
                <label className="flex items-center gap-2 text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cfgDraft.announcementEnabled}
                    onChange={(e) => setCfgDraft({ ...cfgDraft, announcementEnabled: e.target.checked })}
                    className="rounded"
                  />
                  Show Live Top Announcement Banner
                </label>
                <input
                  type="text"
                  value={cfgDraft.announcementText}
                  onChange={(e) => setCfgDraft({ ...cfgDraft, announcementText: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                />
              </div>

              {/* Flash Deal Countdown Strip Controls */}
              <div className="p-3.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 space-y-2.5">
                <label className="flex items-center gap-2 text-xs font-semibold text-zinc-800 dark:text-zinc-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cfgDraft.flashSaleEnabled}
                    onChange={(e) => setCfgDraft({ ...cfgDraft, flashSaleEnabled: e.target.checked })}
                    className="rounded"
                  />
                  <Zap className="w-3.5 h-3.5 text-amber-500" />
                  Enable Live Flash Sale Countdown Bar
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <input
                    type="text"
                    placeholder="Flash deal label"
                    value={cfgDraft.flashSaleLabel}
                    onChange={(e) => setCfgDraft({ ...cfgDraft, flashSaleLabel: e.target.value })}
                    className="px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                  />
                  <input
                    type="text"
                    placeholder="ISO End Time (2026-12-31T23:59:59Z)"
                    value={cfgDraft.flashSaleEndsAt}
                    onChange={(e) => setCfgDraft({ ...cfgDraft, flashSaleEndsAt: e.target.value })}
                    className="px-3 py-2 font-mono-tabular rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                  />
                </div>
              </div>

              <label className="flex items-start gap-2.5 p-3 rounded-lg border border-amber-300/60 dark:border-amber-900/60 bg-amber-50/50 dark:bg-amber-950/20 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={cfgDraft.maintenanceMode}
                  onChange={(e) => setCfgDraft({ ...cfgDraft, maintenanceMode: e.target.checked })}
                  className="mt-0.5 rounded"
                />
                <span>
                  <strong className="text-zinc-900 dark:text-zinc-100 block">Storefront Maintenance Mode</strong>
                  <span className="text-zinc-600 dark:text-zinc-400">
                    Temporarily pause public storefront browsing while keeping the Admin Portal accessible.
                  </span>
                </span>
              </label>

              {/* SEO Metadata Editor */}
              <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold text-zinc-900 dark:text-zinc-50">
                  <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  Live SEO &amp; Search Engine Metadata
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-zinc-500 mb-1">SEO Page Title (30–60 chars)</label>
                  <input
                    type="text"
                    value={cfgDraft.seoTitle}
                    onChange={(e) => setCfgDraft({ ...cfgDraft, seoTitle: e.target.value })}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-zinc-500 mb-1">SEO Meta Description (120–160 chars)</label>
                  <textarea
                    rows={2}
                    value={cfgDraft.seoDescription}
                    onChange={(e) => setCfgDraft({ ...cfgDraft, seoDescription: e.target.value })}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-zinc-500 mb-1">SEO Keywords</label>
                  <input
                    type="text"
                    value={cfgDraft.seoKeywords}
                    onChange={(e) => setCfgDraft({ ...cfgDraft, seoKeywords: e.target.value })}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-6">
              <div className="p-6 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-3">
                <div className="flex items-center gap-2 text-sm font-bold text-zinc-900 dark:text-zinc-50">
                  <Wallet className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  Payment Wallets (JazzCash, Easypaisa &amp; NayaPay)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block text-[11px] font-semibold text-zinc-500 mb-1">JazzCash Title</label>
                    <input
                      type="text"
                      value={cfgDraft.jazzcashTitle}
                      onChange={(e) => setCfgDraft({ ...cfgDraft, jazzcashTitle: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-zinc-500 mb-1">JazzCash Number</label>
                    <input
                      type="text"
                      value={cfgDraft.jazzcashNumber}
                      onChange={(e) => setCfgDraft({ ...cfgDraft, jazzcashNumber: e.target.value })}
                      className="w-full px-3 py-2 font-mono-tabular rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-zinc-500 mb-1">Easypaisa Title</label>
                    <input
                      type="text"
                      value={cfgDraft.easypaisaTitle}
                      onChange={(e) => setCfgDraft({ ...cfgDraft, easypaisaTitle: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-zinc-500 mb-1">Easypaisa Number</label>
                    <input
                      type="text"
                      value={cfgDraft.easypaisaNumber}
                      onChange={(e) => setCfgDraft({ ...cfgDraft, easypaisaNumber: e.target.value })}
                      className="w-full px-3 py-2 font-mono-tabular rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-zinc-500 mb-1">NayaPay Title</label>
                    <input
                      type="text"
                      value={cfgDraft.nayapayTitle}
                      onChange={(e) => setCfgDraft({ ...cfgDraft, nayapayTitle: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-zinc-500 mb-1">NayaPay Number</label>
                    <input
                      type="text"
                      value={cfgDraft.nayapayNumber}
                      onChange={(e) => setCfgDraft({ ...cfgDraft, nayapayNumber: e.target.value })}
                      className="w-full px-3 py-2 font-mono-tabular rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                    />
                  </div>
                </div>
              </div>

              <div className="p-6 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-3">
                <div className="flex items-center gap-2 text-sm font-bold text-zinc-900 dark:text-zinc-50">
                  <MessageCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  WhatsApp Support &amp; Physical Address
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block text-[11px] font-semibold text-zinc-500 mb-1">Priority WhatsApp Line</label>
                    <input
                      type="text"
                      value={cfgDraft.whatsappPriority}
                      onChange={(e) => setCfgDraft({ ...cfgDraft, whatsappPriority: e.target.value })}
                      className="w-full px-3 py-2 font-mono-tabular rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-zinc-500 mb-1">Support Desk WhatsApp</label>
                    <input
                      type="text"
                      value={cfgDraft.whatsappDesk}
                      onChange={(e) => setCfgDraft({ ...cfgDraft, whatsappDesk: e.target.value })}
                      className="w-full px-3 py-2 font-mono-tabular rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-semibold text-zinc-500 mb-1">Physical Address (Updates Map Live)</label>
                    <input
                      type="text"
                      value={cfgDraft.campusAddress}
                      onChange={(e) => setCfgDraft({ ...cfgDraft, campusAddress: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-semibold text-zinc-500 mb-1">Support Hours</label>
                    <input
                      type="text"
                      value={cfgDraft.supportHours}
                      onChange={(e) => setCfgDraft({ ...cfgDraft, supportHours: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingConfig}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-zinc-900 dark:bg-amber-500 text-white dark:text-zinc-950 text-xs font-semibold hover:bg-zinc-800 dark:hover:bg-amber-400 cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              {savingConfig ? 'Publishing Live Changes...' : 'Save & Publish All Website & SEO Changes'}
            </button>
          </div>
        </form>
      )}

      {/* Full Product Edit Modal */}
      {editingProduct && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setEditingProduct(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/70 backdrop-blur-sm"
        >
          <form
            onSubmit={handleSaveEditedProduct}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-3">
              <h4 className="text-sm font-bold text-zinc-900 dark:text-zinc-50">
                Edit Product · {editingProduct.sku}
              </h4>
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                className="p-1 rounded hover:bg-zinc-100 dark:hover:bg-zinc-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-zinc-500 mb-1">Title</label>
                <input
                  required
                  type="text"
                  value={editingProduct.title}
                  onChange={(e) => setEditingProduct({ ...editingProduct, title: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-zinc-500 mb-1">Price (PKR)</label>
                <input
                  required
                  type="number"
                  min={100}
                  value={editingProduct.price_pkr}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, price_pkr: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 font-mono-tabular rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-zinc-500 mb-1">Stock</label>
                <input
                  required
                  type="number"
                  min={0}
                  value={editingProduct.stock}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, stock: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 font-mono-tabular rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-zinc-500 mb-1">Category</label>
                <select
                  value={editingProduct.category}
                  onChange={(e) => setEditingProduct({ ...editingProduct, category: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                >
                  <option value="E-Commerce">E-Commerce</option>
                  <option value="Marketplaces">Marketplaces</option>
                  <option value="Performance Ads">Performance Ads</option>
                  <option value="Creator Kits">Creator Kits</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-zinc-500 mb-1">Format</label>
                <select
                  value={editingProduct.format}
                  onChange={(e) => setEditingProduct({ ...editingProduct, format: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                >
                  <option value="Physical + Online">Physical + Online</option>
                  <option value="Live Online">Live Online</option>
                  <option value="Physical Kit">Physical Kit</option>
                  <option value="Digital Kit">Digital Kit</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-zinc-500 mb-1">Instructor / Lead</label>
                <input
                  type="text"
                  value={editingProduct.instructor}
                  onChange={(e) => setEditingProduct({ ...editingProduct, instructor: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-zinc-500 mb-1">Badge (Optional)</label>
                <input
                  type="text"
                  value={editingProduct.badge || ''}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, badge: e.target.value || null })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-zinc-500 mb-1">Image URL</label>
                <input
                  required
                  type="text"
                  value={editingProduct.image_url}
                  onChange={(e) => setEditingProduct({ ...editingProduct, image_url: e.target.value })}
                  className="w-full px-3 py-2 font-mono-tabular rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-zinc-500 mb-1">Description</label>
                <textarea
                  required
                  rows={3}
                  value={editingProduct.description}
                  onChange={(e) => setEditingProduct({ ...editingProduct, description: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                className="px-4 py-2 text-xs font-semibold rounded-lg border border-zinc-200 dark:border-zinc-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-zinc-900 dark:bg-amber-500 text-white dark:text-zinc-950 cursor-pointer"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
