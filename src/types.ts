export type UserRole = 'admin' | 'manager' | 'analyst' | 'customer';

export interface User {
  id: number;
  email: string;
  name: string;
  role: UserRole;
  mfa_enabled: number;
  privacy_consent_at: string | null;
  created_at?: string;
}

export interface Product {
  id: number;
  sku: string;
  title: string;
  category: string;
  format: string;
  price_pkr: number;
  rating: number;
  reviews_count: number;
  instructor: string;
  description: string;
  image_url: string;
  badge: string | null;
  stock: number;
  active?: number;
}

export interface SiteConfig {
  brandName: string;
  announcementEnabled: boolean;
  announcementText: string;
  maintenanceMode: boolean;
  flashSaleEnabled: boolean;
  flashSaleLabel: string;
  flashSaleEndsAt: string;
  heroEyebrow: string;
  heroTitle: string;
  heroSubtitle: string;
  catalogTitle: string;
  catalogSubtitle: string;
  whatsappPriority: string;
  whatsappDesk: string;
  campusAddress: string;
  supportHours: string;
  jazzcashTitle: string;
  jazzcashNumber: string;
  easypaisaTitle: string;
  easypaisaNumber: string;
  nayapayTitle: string;
  nayapayNumber: string;
  seoTitle: string;
  seoDescription: string;
  seoKeywords: string;
}

export interface DiscountCode {
  id: number;
  code: string;
  description: string;
  discount_type: 'percent' | 'fixed';
  value: number;
  min_order_pkr: number;
  active: number;
  expires_at: string | null;
  usage_count: number;
  created_at: string;
}

export interface AnnouncementItem {
  id: number;
  title: string;
  message: string;
  badge: string;
  active: number;
  created_at: string;
}

export interface AppointmentRecord {
  id: number;
  appointment_ref: string;
  customer_name: string;
  customer_phone: string;
  customer_email: string | null;
  channel: 'zoom' | 'whatsapp' | 'call';
  preferred_date: string;
  preferred_time: string;
  topic: string;
  status: 'pending' | 'confirmed' | 'completed' | 'cancelled';
  meeting_link: string | null;
  created_at: string;
}

export interface CartItem {
  product: Product;
  qty: number;
}

export interface OrderRecord {
  id: number;
  order_number: string;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  city: string;
  payment_method: 'jazzcash' | 'easypaisa' | 'nayapay' | string;
  payment_last4: string;
  receipt_filename?: string | null;
  receipt_mime?: string | null;
  receipt_sha256?: string | null;
  whatsapp_dispatch_status?: string | null;
  promo_code?: string | null;
  discount_pkr?: number;
  items_json: string;
  total_pkr: number;
  status: 'confirmed' | 'processing' | 'dispatched' | 'delivered';
  created_at: string;
  updated_at: string;
}

export interface PushNotification {
  id: string;
  title: string;
  message: string;
  category: 'order' | 'alert' | 'support';
  timestamp: string;
  read: boolean;
}

export interface TelemetryPoint {
  recorded_at: string;
  p50_latency_ms: number;
  p95_latency_ms: number;
  p99_latency_ms: number;
  active_users: number;
  engagement_events: number;
  orders_count: number;
  error_rate_pct: number;
  db_wal_frames: number;
  concurrent_requests: number;
}

export interface AnalyticsSummary {
  range: { from: string; to: string };
  kpis: {
    totalRevenuePkr: number;
    totalOrders: number;
    liveP50Ms: number;
    liveP95Ms: number;
    liveP99Ms: number;
    activeWsClients: number;
    avgDailyEngagement: number;
    peakConcurrentRequests: number;
    dbJournalMode: string;
  };
  series: TelemetryPoint[];
}

export interface AlertRule {
  id: number;
  name: string;
  metric_key: string;
  operator: string;
  threshold: number;
  enabled: number;
  webhook_url: string | null;
  last_triggered_at: string | null;
}

export interface AlertIncident {
  id: number;
  rule_id: number;
  rule_name: string;
  metric_key: string;
  observed_value: number;
  threshold: number;
  severity: string;
  webhook_status: string;
  webhook_response: string;
  created_at: string;
}

export interface AuditLog {
  id: number;
  created_at: string;
  actor_id: number | null;
  actor_email: string;
  actor_role: string;
  action: string;
  resource: string;
  details: string;
  ip_address: string;
  outcome: string;
}

export interface SupportTicket {
  id: number;
  ticket_ref: string;
  customer_name: string;
  customer_phone: string;
  target_whatsapp: string;
  order_number: string | null;
  message: string;
  delivery_status: string;
  api_response: string;
  created_at: string;
}

export interface ProductReview {
  id: number;
  product_id: number | null;
  product_title: string;
  category: string;
  reviewer_name: string;
  city: string;
  rating: number;
  headline: string;
  comment: string;
  verified_purchase: number;
  helpful_count: number;
  approved: number;
  created_at: string;
}

export type TrackedRecord =
  | {
      type: 'order';
      reference: string;
      customerFirstName: string;
      city: string;
      paymentMethod: string;
      paymentLast4: string;
      promoCode: string | null;
      discountPkr: number;
      items: Array<{ title: string; qty: number; price_pkr: number }>;
      totalPkr: number;
      status: 'confirmed' | 'processing' | 'dispatched' | 'delivered';
      whatsappStatus: string | null;
      createdAt: string;
      updatedAt: string;
    }
  | {
      type: 'appointment';
      reference: string;
      customerFirstName: string;
      channel: 'zoom' | 'whatsapp' | 'call';
      preferredDate: string;
      preferredTime: string;
      topic: string;
      status: 'pending' | 'confirmed' | 'completed' | 'cancelled';
      meetingLink: string | null;
      createdAt: string;
    };

export interface FaqItem {
  id: number;
  category: string;
  question: string;
  answer: string;
  sort_order: number;
  active: number;
  created_at: string;
}

export interface SubscriberRecord {
  id: number;
  email: string;
  city: string | null;
  source: string;
  created_at: string;
}
