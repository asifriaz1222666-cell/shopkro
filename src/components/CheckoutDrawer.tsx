import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  X,
  Lock,
  Plus,
  Minus,
  Trash2,
  CheckCircle2,
  BellRing,
  ShieldCheck,
  Upload,
  FileText,
  ExternalLink,
  Copy,
  Check,
  MessageCircle,
  Tag,
  Printer,
  Truck,
  PackageSearch,
} from 'lucide-react';
import { safeFetchJson } from '../lib/safeFetchJson';
import type { CartItem, DiscountCode, SiteConfig, User } from '../types';
import { encryptPaymentPayload } from '../utils/crypto';

type WalletMethod = 'jazzcash' | 'easypaisa' | 'nayapay';

const DRAFT_KEY = 'shopkro_checkout_draft';
const RECENT_REFS_KEY = 'shopkro_recent_refs';

interface CheckoutDrawerProps {
  open: boolean;
  onClose: () => void;
  items: CartItem[];
  user: User | null;
  authToken: string | null;
  siteConfig: SiteConfig;
  activeDiscounts?: DiscountCode[];
  onTrackOrder?: (orderNumber: string) => void;
  onUpdateQty: (productId: number, delta: number) => void;
  onRemoveItem: (productId: number) => void;
  onClearCart: () => void;
  onOrderConfirmed: (order: {
    orderNumber: string;
    totalPkr: number;
    status: string;
    paymentLast4: string;
    paymentDigest: string;
  }) => void;
  pushPermission: NotificationPermission | 'unsupported';
  onRequestPushPermission: () => void;
}

export function CheckoutDrawer({
  open,
  onClose,
  items,
  user,
  authToken,
  siteConfig,
  activeDiscounts = [],
  onTrackOrder,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  onOrderConfirmed,
  pushPermission,
  onRequestPushPermission,
}: CheckoutDrawerProps) {
  const WALLET_CONFIG: Record<
    WalletMethod,
    { label: string; accountTitle: string; accountNumber: string; note: string }
  > = {
    jazzcash: {
      label: 'JazzCash',
      accountTitle: siteConfig.jazzcashTitle,
      accountNumber: siteConfig.jazzcashNumber,
      note: 'Send total via JazzCash App or *786# and upload your payment screenshot/PDF below.',
    },
    easypaisa: {
      label: 'Easypaisa',
      accountTitle: siteConfig.easypaisaTitle,
      accountNumber: siteConfig.easypaisaNumber,
      note: 'Transfer total via Easypaisa App and upload your transaction receipt below.',
    },
    nayapay: {
      label: 'NayaPay',
      accountTitle: siteConfig.nayapayTitle,
      accountNumber: siteConfig.nayapayNumber,
      note: 'Pay via NayaPay wallet or IBFT and attach the receipt proof below.',
    },
  };

  const loadDraft = () => {
    try {
      const raw = window.localStorage.getItem(DRAFT_KEY);
      return raw ? (JSON.parse(raw) as Record<string, string>) : {};
    } catch {
      return {};
    }
  };
  const initialDraft = loadDraft();

  const [customerName, setCustomerName] = useState(user?.name || initialDraft.customerName || '');
  const [customerEmail, setCustomerEmail] = useState(user?.email || initialDraft.customerEmail || '');
  const [customerPhone, setCustomerPhone] = useState(initialDraft.customerPhone || '');
  const [shippingAddress, setShippingAddress] = useState(initialDraft.shippingAddress || '');
  const [city, setCity] = useState(initialDraft.city || 'Bahawalpur');
  const [paymentMethod, setPaymentMethod] = useState<WalletMethod>('jazzcash');
  const [senderName, setSenderName] = useState('');
  const [walletNumber, setWalletNumber] = useState('');
  const [transactionId, setTransactionId] = useState('');
  const [whatsappTargetLine, setWhatsappTargetLine] = useState<'both' | '03006316551' | '6166551'>('both');

  // Promo / Discount Code State
  const [promoInput, setPromoInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<{
    code: string;
    discountPkr: number;
    description: string;
  } | null>(null);
  const [promoError, setPromoError] = useState<string | null>(null);
  const [applyingPromo, setApplyingPromo] = useState(false);

  const [receiptFile, setReceiptFile] = useState<{
    name: string;
    mime: string;
    sizeBytes: number;
    dataUrl: string;
  } | null>(null);
  const [copiedAccount, setCopiedAccount] = useState(false);
  const [copiedOrderSummary, setCopiedOrderSummary] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receiptOrder, setReceiptOrder] = useState<{
    orderNumber: string;
    totalPkr: number;
    status: string;
    paymentMethod: WalletMethod;
    paymentLast4: string;
    paymentDigest: string;
    receiptSha256?: string;
    whatsappDispatchStatus?: string;
    whatsappDirectLinks?: Array<{ label: string; url: string }>;
  } | null>(null);

  useEffect(() => {
    if (user) {
      setCustomerName((prev) => prev || user.name);
      setCustomerEmail((prev) => prev || user.email);
    }
  }, [user]);

  // Persist ONLY non-sensitive delivery draft fields locally (never wallet numbers or receipts)
  useEffect(() => {
    try {
      window.localStorage.setItem(
        DRAFT_KEY,
        JSON.stringify({ customerName, customerEmail, customerPhone, shippingAddress, city })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [customerName, customerEmail, customerPhone, shippingAddress, city]);

  if (!open) return null;

  const subtotal = items.reduce((sum, item) => sum + item.product.price_pkr * item.qty, 0);
  const discountPkr = appliedPromo ? Math.min(appliedPromo.discountPkr, Math.max(0, subtotal - 100)) : 0;
  const finalTotal = Math.max(subtotal > 0 ? 100 : 0, subtotal - discountPkr);
  const activeWallet = WALLET_CONFIG[paymentMethod];

  const handleApplyPromo = async (overrideCode?: string) => {
    setPromoError(null);
    const codeToTry = (overrideCode ?? promoInput).trim().toUpperCase();
    if (!codeToTry) return;
    if (overrideCode) setPromoInput(codeToTry);
    setApplyingPromo(true);
    try {
      const { res, data } = await safeFetchJson<{
        valid?: boolean;
        error?: string;
        code?: string;
        discountPkr?: number;
        description?: string;
      }>('/api/discounts/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: codeToTry, subtotalPkr: subtotal }),
      });
      if (!res.ok || !data.valid || !data.code || data.discountPkr === undefined) {
        setAppliedPromo(null);
        setPromoError(data.error || 'Invalid promo code');
        return;
      }
      setAppliedPromo({
        code: data.code,
        discountPkr: data.discountPkr,
        description: data.description || '',
      });
    } catch (err) {
      setPromoError(err instanceof Error ? err.message : 'Unable to validate promo code right now');
    } finally {
      setApplyingPromo(false);
    }
  };

  const handleCopyOrderSummary = async () => {
    if (!receiptOrder) return;
    const summaryText = [
      `${siteConfig.brandName} Order ${receiptOrder.orderNumber}`,
      `Total: PKR ${receiptOrder.totalPkr.toLocaleString()}`,
      `Payment: ${WALLET_CONFIG[receiptOrder.paymentMethod]?.label || receiptOrder.paymentMethod.toUpperCase()} ••••${receiptOrder.paymentLast4}`,
      `Receipt SHA-256: ${receiptOrder.receiptSha256 || receiptOrder.paymentDigest}`,
      `WhatsApp Support: ${siteConfig.whatsappPriority} / ${siteConfig.whatsappDesk}`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(summaryText);
      setCopiedOrderSummary(true);
      setTimeout(() => setCopiedOrderSummary(false), 1800);
    } catch {
      // Ignore clipboard restriction
    }
  };

  const estimatedDispatch =
    city.trim().toLowerCase().includes('bahawalpur')
      ? 'Same-day / Next-day Bahawalpur campus pickup or courier'
      : '2–3 business days nationwide courier + instant digital access';

  const handleCopyAccount = async () => {
    try {
      const copyVal = activeWallet.accountNumber.split(' ')[0];
      await navigator.clipboard.writeText(copyVal);
      setCopiedAccount(true);
      setTimeout(() => setCopiedAccount(false), 1500);
    } catch {
      // Ignore clipboard failures in restricted frames
    }
  };

  const handleReceiptSelect = (e: ChangeEvent<HTMLInputElement>) => {
    setError(null);
    const file = e.target.files?.[0];
    if (!file) return;

    const allowedTypes = ['image/png', 'image/jpeg', 'image/webp', 'application/pdf'];
    if (!allowedTypes.includes(file.type)) {
      setError('Please upload a PNG, JPG, WEBP image or PDF payment receipt.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Receipt file must be 5 MB or smaller.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setReceiptFile({
          name: file.name,
          mime: file.type,
          sizeBytes: file.size,
          dataUrl: reader.result,
        });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCheckout = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!receiptFile) {
      setError('Please upload your JazzCash, Easypaisa, or NayaPay payment receipt for proof.');
      return;
    }

    setSubmitting(true);
    try {
      const { res: keyRes, data: keyData } = await safeFetchJson<{ publicKeyPem: string }>('/api/crypto/public-key');
      if (!keyRes.ok || !keyData.publicKeyPem) throw new Error('Unable to obtain encryption key');

      const encryptedPayment = await encryptPaymentPayload(keyData.publicKeyPem, {
        method: paymentMethod,
        senderName: senderName || customerName,
        walletNumber,
        transactionId: transactionId.trim() || undefined,
      });

      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;

      const { res, data } = await safeFetchJson<{
        error?: string;
        order: {
          orderNumber: string;
          totalPkr: number;
          status: string;
          paymentMethod: WalletMethod;
          paymentLast4: string;
          paymentDigest: string;
          receiptSha256?: string;
          whatsappDispatchStatus?: string;
          whatsappDirectLinks?: Array<{ label: string; url: string }>;
        };
      }>('/api/checkout', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          customerName,
          customerEmail,
          customerPhone,
          shippingAddress,
          city,
          whatsappTargetLine,
          promoCode: appliedPromo?.code || undefined,
          items: items.map((i) => ({ id: i.product.id, qty: i.qty })),
          encryptedPayment,
          receiptProof: {
            fileName: receiptFile.name,
            dataUrl: receiptFile.dataUrl,
          },
        }),
      });

      if (!res.ok) throw new Error(data.error || 'Checkout failed');

      try {
        const raw = window.localStorage.getItem(RECENT_REFS_KEY);
        const existing = raw ? (JSON.parse(raw) as string[]) : [];
        const nextRefs = [data.order.orderNumber, ...existing.filter((r) => r !== data.order.orderNumber)].slice(0, 5);
        window.localStorage.setItem(RECENT_REFS_KEY, JSON.stringify(nextRefs));
      } catch {
        // Ignore storage errors
      }

      setReceiptOrder(data.order);
      onOrderConfirmed(data.order);
      onClearCart();
      setWalletNumber('');
      setTransactionId('');
      setReceiptFile(null);
      setAppliedPromo(null);
      setPromoInput('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Checkout error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-zinc-950/60 backdrop-blur-sm" onClick={onClose}>
      <aside
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg h-full bg-white dark:bg-zinc-950 border-l border-zinc-200 dark:border-zinc-800 flex flex-col overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-50">
              {receiptOrder ? 'Order Confirmed & Routed' : 'Express Checkout'}
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              JazzCash, Easypaisa &amp; NayaPay · Verified Receipt Proof &amp; Direct WhatsApp Dispatch
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close checkout drawer"
            className="p-2 rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-900 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {receiptOrder ? (
            <div className="space-y-5">
              <div className="p-5 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-50">
                      Order {receiptOrder.orderNumber} Confirmed
                    </h3>
                    <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-300">
                      Your payment receipt has been verified and stored securely, and your order summary has been dispatched to ShopKro WhatsApp support.
                    </p>
                  </div>
                </div>

                <div className="mt-4 pt-4 border-t border-emerald-200/70 dark:border-emerald-900/50 grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-zinc-500 dark:text-zinc-400 block">Total Paid</span>
                    <span className="font-bold text-zinc-900 dark:text-white tabular-nums">
                      PKR {receiptOrder.totalPkr.toLocaleString()}
                    </span>
                  </div>
                  <div>
                    <span className="text-zinc-500 dark:text-zinc-400 block">Wallet Method</span>
                    <span className="font-mono-tabular font-semibold text-zinc-900 dark:text-white">
                      {WALLET_CONFIG[receiptOrder.paymentMethod]?.label || receiptOrder.paymentMethod.toUpperCase()} · ••••{receiptOrder.paymentLast4}
                    </span>
                  </div>
                  <div>
                    <span className="text-zinc-500 dark:text-zinc-400 block">Receipt Proof SHA-256</span>
                    <span className="font-mono-tabular text-zinc-700 dark:text-zinc-300">
                      {receiptOrder.receiptSha256 || receiptOrder.paymentDigest}…
                    </span>
                  </div>
                  <div>
                    <span className="text-zinc-500 dark:text-zinc-400 block">WhatsApp Dispatch</span>
                    <span className="font-mono-tabular text-emerald-700 dark:text-emerald-300 font-semibold">
                      {receiptOrder.whatsappDispatchStatus || 'dispatched'}
                    </span>
                  </div>
                </div>
              </div>

              {receiptOrder.whatsappDirectLinks && receiptOrder.whatsappDirectLinks.length > 0 && (
                <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    <MessageCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    Send Order &amp; Receipt Screenshot Directly on WhatsApp
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Tap below to open your pre-filled order message directly in WhatsApp chat with our support desk:
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {receiptOrder.whatsappDirectLinks.map((lnk) => (
                      <a
                        key={lnk.label}
                        href={lnk.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors"
                      >
                        WhatsApp {lnk.label} <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyOrderSummary()}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-semibold text-zinc-800 dark:text-zinc-200 hover:border-amber-500 cursor-pointer"
                >
                  {copiedOrderSummary ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedOrderSummary ? 'Copied Summary' : 'Copy Summary'}
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-semibold text-zinc-800 dark:text-zinc-200 hover:border-amber-500 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" /> Print Receipt
                </button>
                {onTrackOrder && (
                  <button
                    type="button"
                    onClick={() => {
                      const ref = receiptOrder.orderNumber;
                      setReceiptOrder(null);
                      onClose();
                      onTrackOrder(ref);
                    }}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-amber-500/50 bg-amber-500/10 text-xs font-semibold text-amber-700 dark:text-amber-300 cursor-pointer"
                  >
                    <PackageSearch className="w-3.5 h-3.5" /> Track Live
                  </button>
                )}
              </div>

              {pushPermission === 'default' && (
                <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 flex items-center justify-between gap-4">
                  <div className="text-xs text-zinc-600 dark:text-zinc-300">
                    Enable browser push alerts for real-time dispatch &amp; delivery updates.
                  </div>
                  <button
                    type="button"
                    onClick={onRequestPushPermission}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-amber-500 text-zinc-950 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <BellRing className="w-3.5 h-3.5" /> Enable Alerts
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  setReceiptOrder(null);
                  onClose();
                }}
                className="w-full py-2.5 text-sm font-semibold rounded-lg bg-zinc-900 dark:bg-amber-500 text-white dark:text-zinc-950 cursor-pointer"
              >
                Continue Shopping
              </button>
            </div>
          ) : items.length === 0 ? (
            <div className="text-center py-16">
              <p className="text-base font-semibold text-zinc-900 dark:text-zinc-100">Your cart is empty</p>
              <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                Add courses or seller kits from the ShopKro catalog for JazzCash, Easypaisa, or NayaPay checkout.
              </p>
            </div>
          ) : (
            <form onSubmit={handleCheckout} className="space-y-6">
              {/* Cart Items */}
              <div className="space-y-3">
                {items.map(({ product, qty }) => (
                  <div
                    key={product.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/60"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                        {product.title}
                      </p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                        PKR {product.price_pkr.toLocaleString()} each
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onUpdateQty(product.id, -1)}
                        aria-label="Decrease quantity"
                        className="p-1.5 rounded border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-200 dark:hover:bg-zinc-800 cursor-pointer"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="w-6 text-center text-xs font-semibold tabular-nums">{qty}</span>
                      <button
                        type="button"
                        onClick={() => onUpdateQty(product.id, 1)}
                        aria-label="Increase quantity"
                        className="p-1.5 rounded border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-200 dark:hover:bg-zinc-800 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveItem(product.id)}
                        aria-label="Remove item"
                        className="p-1.5 text-zinc-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Shipping & Contact */}
              <div className="space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  1. Customer &amp; Delivery Details
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    required
                    type="text"
                    placeholder="Full Name"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    className="px-3.5 py-2.5 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                  <input
                    required
                    type="email"
                    placeholder="Email Address"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    className="px-3.5 py-2.5 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                  <input
                    required
                    type="tel"
                    placeholder="WhatsApp / Mobile (e.g. 0300-1234567)"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    className="px-3.5 py-2.5 text-sm font-mono-tabular rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                  <input
                    required
                    type="text"
                    placeholder="City"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="px-3.5 py-2.5 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
                <input
                  required
                  type="text"
                  placeholder="Street Address / Delivery Note"
                  value={shippingAddress}
                  onChange={(e) => setShippingAddress(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              {/* Payment Method: ONLY JazzCash, Easypaisa, NayaPay */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    2. Wallet Payment &amp; Receipt Proof
                  </h3>
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                    <ShieldCheck className="w-3.5 h-3.5" /> Encrypted
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {(['jazzcash', 'easypaisa', 'nayapay'] as WalletMethod[]).map((methodKey) => (
                    <button
                      key={methodKey}
                      type="button"
                      onClick={() => setPaymentMethod(methodKey)}
                      className={`py-2.5 px-2.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                        paymentMethod === methodKey
                          ? 'border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          : 'border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:border-zinc-300 dark:hover:border-zinc-600'
                      }`}
                    >
                      {WALLET_CONFIG[methodKey].label}
                    </button>
                  ))}
                </div>

                {/* ShopKro Recipient Wallet Instructions */}
                <div className="p-3.5 rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/60 dark:bg-amber-950/20 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                      {activeWallet.accountTitle}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyAccount}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-[11px] font-semibold cursor-pointer"
                    >
                      {copiedAccount ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                      {copiedAccount ? 'Copied' : 'Copy Number'}
                    </button>
                  </div>
                  <p className="font-mono-tabular font-bold text-sm text-zinc-900 dark:text-zinc-50">
                    {activeWallet.accountNumber} · PKR {finalTotal.toLocaleString()}
                  </p>
                  <p className="text-zinc-600 dark:text-zinc-400">{activeWallet.note}</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    required
                    type="tel"
                    placeholder={`Your ${activeWallet.label} Mobile / Account`}
                    value={walletNumber}
                    onChange={(e) => setWalletNumber(e.target.value)}
                    className="px-3.5 py-2.5 text-sm font-mono-tabular rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                  <input
                    type="text"
                    placeholder="Sender Account Name"
                    value={senderName}
                    onChange={(e) => setSenderName(e.target.value)}
                    className="px-3.5 py-2.5 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    placeholder="Transaction ID / TID (Optional)"
                    value={transactionId}
                    onChange={(e) => setTransactionId(e.target.value)}
                    className="px-3.5 py-2.5 text-sm font-mono-tabular rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                  <select
                    value={whatsappTargetLine}
                    onChange={(e) =>
                      setWhatsappTargetLine(e.target.value as 'both' | '03006316551' | '6166551')
                    }
                    aria-label="WhatsApp order notification line"
                    className="px-3.5 py-2.5 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  >
                    <option value="both">
                      WhatsApp Both ({siteConfig.whatsappPriority} &amp; {siteConfig.whatsappDesk})
                    </option>
                    <option value="03006316551">WhatsApp {siteConfig.whatsappPriority}</option>
                    <option value="6166551">WhatsApp {siteConfig.whatsappDesk}</option>
                  </select>
                </div>

                {/* Upload Receipt for Proof */}
                <div className="space-y-2 pt-1">
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Upload Payment Receipt Proof (PNG, JPG, WEBP, or PDF · Max 5 MB) *
                  </label>

                  {!receiptFile ? (
                    <label className="flex flex-col items-center justify-center p-5 rounded-xl border-2 border-dashed border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900/50 hover:border-amber-500 transition-colors cursor-pointer text-center">
                      <Upload className="w-5 h-5 text-amber-600 dark:text-amber-400 mb-1.5" />
                      <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                        Click to upload payment screenshot or PDF receipt
                      </span>
                      <span className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                        Required for {activeWallet.label} order verification
                      </span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,application/pdf"
                        onChange={handleReceiptSelect}
                        className="sr-only"
                      />
                    </label>
                  ) : (
                    <div className="p-3 rounded-xl border border-emerald-300 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/20 flex items-center gap-3">
                      {receiptFile.mime.startsWith('image/') ? (
                        <img
                          src={receiptFile.dataUrl}
                          alt="Uploaded payment receipt preview"
                          className="w-14 h-14 rounded-lg object-cover border border-zinc-200 dark:border-zinc-700 shrink-0"
                        />
                      ) : (
                        <div className="w-14 h-14 rounded-lg bg-zinc-200 dark:bg-zinc-800 flex items-center justify-center shrink-0">
                          <FileText className="w-6 h-6 text-amber-600 dark:text-amber-400" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                          {receiptFile.name}
                        </p>
                        <p className="text-[11px] font-mono-tabular text-zinc-500 dark:text-zinc-400">
                          {(receiptFile.sizeBytes / 1024).toFixed(1)} KB · Ready for verification
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setReceiptFile(null)}
                        className="p-1.5 rounded-lg text-zinc-500 hover:text-red-600 cursor-pointer"
                        aria-label="Remove uploaded receipt"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Promo / Discount Code */}
              <div className="p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/60 space-y-2">
                <label className="flex items-center gap-1.5 text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  <Tag className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  Promo / Discount Code
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="e.g. SHOPKRO10"
                    value={promoInput}
                    onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                    className="flex-1 px-3 py-2 text-xs font-mono-tabular uppercase rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950"
                  />
                  <button
                    type="button"
                    disabled={applyingPromo || !promoInput.trim()}
                    onClick={() => void handleApplyPromo()}
                    className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 cursor-pointer disabled:opacity-50"
                  >
                    {applyingPromo ? 'Checking...' : 'Apply'}
                  </button>
                </div>
                {activeDiscounts.length > 0 && !appliedPromo && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400">Available:</span>
                    {activeDiscounts.slice(0, 3).map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => void handleApplyPromo(d.code)}
                        className="px-2 py-0.5 rounded border border-amber-500/40 bg-amber-500/10 text-[11px] font-mono-tabular font-semibold text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 cursor-pointer"
                      >
                        {d.code} ({d.discount_type === 'percent' ? `${d.value}%` : `PKR ${d.value}`})
                      </button>
                    ))}
                  </div>
                )}
                {promoError && <p className="text-[11px] text-red-600 dark:text-red-400">{promoError}</p>}
                {appliedPromo && (
                  <div className="flex items-center justify-between text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold">
                    <span>
                      {appliedPromo.code} applied ({appliedPromo.description})
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setAppliedPromo(null);
                        setPromoInput('');
                      }}
                      className="underline cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400 bg-zinc-50 dark:bg-zinc-900/50 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3.5 py-2.5">
                <Truck className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>{estimatedDispatch}</span>
              </div>

              {error && (
                <div className="p-3 rounded-lg border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-xs font-medium text-red-700 dark:text-red-300">
                  {error}
                </div>
              )}

              <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 space-y-2.5">
                <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
                  <span>Subtotal</span>
                  <span className="tabular-nums">PKR {subtotal.toLocaleString()}</span>
                </div>
                {discountPkr > 0 && (
                  <div className="flex items-center justify-between text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                    <span>Discount ({appliedPromo?.code})</span>
                    <span className="tabular-nums">- PKR {discountPkr.toLocaleString()}</span>
                  </div>
                )}
                <div className="flex items-center justify-between text-xs">
                  <span className="text-zinc-500 dark:text-zinc-400">Delivery</span>
                  <span className="font-medium text-emerald-600 dark:text-emerald-400">Free Nationwide</span>
                </div>
                <div className="flex items-center justify-between text-base font-bold text-zinc-900 dark:text-white pt-1">
                  <span>Total</span>
                  <span className="tabular-nums">PKR {finalTotal.toLocaleString()}</span>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 px-4 rounded-lg bg-zinc-900 dark:bg-amber-500 text-white dark:text-zinc-950 font-semibold text-sm flex items-center justify-center gap-2 hover:bg-zinc-800 dark:hover:bg-amber-400 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <Lock className="w-4 h-4" />
                  {submitting
                    ? 'Verifying Receipt & Sending Order to WhatsApp...'
                    : `Submit Order & Send to WhatsApp · PKR ${finalTotal.toLocaleString()}`}
                </button>
              </div>
            </form>
          )}
        </div>
      </aside>
    </div>
  );
}
