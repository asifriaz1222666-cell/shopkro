import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'shopkro.db');

export const db = new Database(DB_PATH);

// High-concurrency SQLite optimization profile
db.pragma('journal_mode = WAL');
db.pragma('synchronous = NORMAL');
db.pragma('busy_timeout = 5000');
db.pragma('cache_size = -64000');
db.pragma('temp_store = MEMORY');
db.pragma('foreign_keys = ON');

// Initialize normalized schema and composite indexes
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('admin', 'manager', 'analyst', 'customer')),
    password_hash TEXT NOT NULL,
    mfa_enabled INTEGER NOT NULL DEFAULT 0,
    mfa_secret TEXT,
    mfa_backup_codes TEXT,
    privacy_consent_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS mfa_challenges (
    challenge_id TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    expires_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sku TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    category TEXT NOT NULL,
    format TEXT NOT NULL,
    price_pkr INTEGER NOT NULL,
    rating REAL NOT NULL DEFAULT 5.0,
    reviews_count INTEGER NOT NULL DEFAULT 0,
    instructor TEXT NOT NULL,
    description TEXT NOT NULL,
    image_url TEXT NOT NULL,
    badge TEXT,
    stock INTEGER NOT NULL DEFAULT 100,
    active INTEGER NOT NULL DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_number TEXT NOT NULL UNIQUE,
    user_id INTEGER,
    customer_name TEXT NOT NULL,
    customer_email TEXT NOT NULL,
    customer_phone TEXT NOT NULL,
    shipping_address TEXT NOT NULL,
    city TEXT NOT NULL,
    payment_method TEXT NOT NULL,
    encrypted_payment_blob TEXT NOT NULL,
    payment_last4 TEXT,
    payment_digest TEXT NOT NULL,
    receipt_filename TEXT,
    receipt_mime TEXT,
    receipt_sha256 TEXT,
    whatsapp_dispatch_status TEXT,
    items_json TEXT NOT NULL,
    total_pkr INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'confirmed',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS support_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ticket_ref TEXT NOT NULL UNIQUE,
    customer_name TEXT NOT NULL,
    customer_phone TEXT NOT NULL,
    target_whatsapp TEXT NOT NULL,
    order_number TEXT,
    message TEXT NOT NULL,
    delivery_status TEXT NOT NULL,
    api_response TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS telemetry_metrics (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    recorded_at TEXT NOT NULL,
    p50_latency_ms REAL NOT NULL,
    p95_latency_ms REAL NOT NULL,
    p99_latency_ms REAL NOT NULL,
    active_users INTEGER NOT NULL,
    engagement_events INTEGER NOT NULL,
    orders_count INTEGER NOT NULL,
    error_rate_pct REAL NOT NULL,
    db_wal_frames INTEGER NOT NULL DEFAULT 0,
    concurrent_requests INTEGER NOT NULL DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS alert_rules (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    metric_key TEXT NOT NULL,
    operator TEXT NOT NULL DEFAULT 'gt',
    threshold REAL NOT NULL,
    enabled INTEGER NOT NULL DEFAULT 1,
    webhook_url TEXT,
    last_triggered_at TEXT
  );

  CREATE TABLE IF NOT EXISTS alert_incidents (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    rule_id INTEGER NOT NULL,
    rule_name TEXT NOT NULL,
    metric_key TEXT NOT NULL,
    observed_value REAL NOT NULL,
    threshold REAL NOT NULL,
    severity TEXT NOT NULL,
    webhook_status TEXT NOT NULL,
    webhook_response TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    actor_id INTEGER,
    actor_email TEXT NOT NULL,
    actor_role TEXT NOT NULL,
    action TEXT NOT NULL,
    resource TEXT NOT NULL,
    details TEXT NOT NULL,
    ip_address TEXT NOT NULL,
    outcome TEXT NOT NULL DEFAULT 'success'
  );

  CREATE TABLE IF NOT EXISTS site_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS discounts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,
    description TEXT NOT NULL,
    discount_type TEXT NOT NULL DEFAULT 'percent' CHECK (discount_type IN ('percent', 'fixed')),
    value INTEGER NOT NULL,
    min_order_pkr INTEGER NOT NULL DEFAULT 0,
    active INTEGER NOT NULL DEFAULT 1,
    expires_at TEXT,
    usage_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS announcements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    badge TEXT NOT NULL DEFAULT 'Update',
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS appointments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    appointment_ref TEXT NOT NULL UNIQUE,
    customer_name TEXT NOT NULL,
    customer_phone TEXT NOT NULL,
    customer_email TEXT,
    channel TEXT NOT NULL CHECK (channel IN ('zoom', 'whatsapp', 'call')),
    preferred_date TEXT NOT NULL,
    preferred_time TEXT NOT NULL,
    topic TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'completed', 'cancelled')),
    meeting_link TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS product_reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER,
    product_title TEXT NOT NULL,
    category TEXT NOT NULL,
    reviewer_name TEXT NOT NULL,
    city TEXT NOT NULL,
    rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
    headline TEXT NOT NULL,
    comment TEXT NOT NULL,
    verified_purchase INTEGER NOT NULL DEFAULT 1,
    helpful_count INTEGER NOT NULL DEFAULT 0,
    approved INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS faqs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category TEXT NOT NULL DEFAULT 'General',
    question TEXT NOT NULL,
    answer TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS newsletter_subscribers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL UNIQUE,
    city TEXT,
    source TEXT NOT NULL DEFAULT 'storefront',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_products_cat_active ON products(category, active);
  CREATE INDEX IF NOT EXISTS idx_orders_created_status ON orders(created_at, status);
  CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id, created_at);
  CREATE INDEX IF NOT EXISTS idx_telemetry_recorded ON telemetry_metrics(recorded_at);
  CREATE INDEX IF NOT EXISTS idx_audit_created_action ON audit_logs(created_at, action);
  CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);
  CREATE INDEX IF NOT EXISTS idx_discounts_code_active ON discounts(code, active);
  CREATE INDEX IF NOT EXISTS idx_announcements_active ON announcements(active, created_at);
  CREATE INDEX IF NOT EXISTS idx_appointments_status_date ON appointments(status, preferred_date);
  CREATE INDEX IF NOT EXISTS idx_reviews_approved_cat ON product_reviews(approved, category, created_at);
  CREATE INDEX IF NOT EXISTS idx_faqs_active_order ON faqs(active, sort_order);
`);

// Safe migration for existing databases
const orderCols = (db.prepare('PRAGMA table_info(orders)').all() as Array<{ name: string }>).map((c) => c.name);
for (const [col, def] of [
  ['receipt_filename', 'TEXT'],
  ['receipt_mime', 'TEXT'],
  ['receipt_sha256', 'TEXT'],
  ['whatsapp_dispatch_status', 'TEXT'],
  ['promo_code', 'TEXT'],
  ['discount_pkr', 'INTEGER DEFAULT 0'],
] as const) {
  if (!orderCols.includes(col)) {
    db.exec(`ALTER TABLE orders ADD COLUMN ${col} ${def}`);
  }
}

// Seed ShopKro catalog if empty
const productCount = (db.prepare('SELECT COUNT(*) as c FROM products').get() as { c: number }).c;
if (productCount === 0) {
  const insertProduct = db.prepare(`
    INSERT INTO products (sku, title, category, format, price_pkr, rating, reviews_count, instructor, description, image_url, badge, stock)
    VALUES (@sku, @title, @category, @format, @price_pkr, @rating, @reviews_count, @instructor, @description, @image_url, @badge, @stock)
  `);

  const seedProducts = [
    {
      sku: 'SK-SHP-LOC',
      title: 'Shopify Local E-Commerce Mastery',
      category: 'E-Commerce',
      format: 'Physical + Online',
      price_pkr: 18500,
      rating: 5.0,
      reviews_count: 842,
      instructor: 'Muhammad Hamza',
      description: 'Build and manage a profitable Shopify store selling Cash-on-Delivery products right across Pakistan.',
      image_url: '/src/assets/images/product_shopify_kit_1796657335099.jpg',
      badge: 'Bestseller',
      stock: 48,
    },
    {
      sku: 'SK-SHP-INT',
      title: 'Shopify International Dropshipping',
      category: 'E-Commerce',
      format: 'Live Online',
      price_pkr: 24000,
      rating: 4.9,
      reviews_count: 615,
      instructor: 'Shahnila Rajput',
      description: 'Launch a global USD storefront and scale worldwide using verified supplier pipelines.',
      image_url: '/src/assets/images/hero_shopkro_commerce_1796657334209.jpg',
      badge: 'Global Track',
      stock: 60,
    },
    {
      sku: 'SK-KIT-FUL',
      title: 'ShopKro Seller Fulfillment Starter Kit',
      category: 'Creator Kits',
      format: 'Physical Kit',
      price_pkr: 14900,
      rating: 4.9,
      reviews_count: 318,
      instructor: 'Mafia Zaman',
      description: 'Curated shipping parcel bundle, thermal barcode labels, packaging inserts, and SOP launch playbook.',
      image_url: '/src/assets/images/product_marketplace_bundle_1796657336310.jpg',
      badge: 'In Stock',
      stock: 25,
    },
    {
      sku: 'SK-AMZ-FBA',
      title: 'Amazon FBA Wholesale & Private Label',
      category: 'Marketplaces',
      format: 'Physical + Online',
      price_pkr: 29500,
      rating: 5.0,
      reviews_count: 520,
      instructor: 'Muhammad Hamza',
      description: 'Master Fulfilled by Amazon — product hunting, supplier sourcing, listing optimization, and PPC scaling.',
      image_url: '/src/assets/images/product_marketplace_bundle_1796657336310.jpg',
      badge: 'Top Rated',
      stock: 35,
    },
    {
      sku: 'SK-AMZ-FBM',
      title: 'Amazon FBM Fulfilment Operations',
      category: 'Marketplaces',
      format: 'Live Online',
      price_pkr: 19500,
      rating: 4.8,
      reviews_count: 274,
      instructor: 'Malaika Rajput',
      description: 'Sell on Amazon while managing your own inventory, third-party logistics, and fulfillment margins profitably.',
      image_url: '/src/assets/images/product_shopify_kit_1796657335099.jpg',
      badge: null,
      stock: 50,
    },
    {
      sku: 'SK-EBY-PRO',
      title: 'eBay Cross-Border Selling Blueprint',
      category: 'Marketplaces',
      format: 'Live Online',
      price_pkr: 17500,
      rating: 4.8,
      reviews_count: 210,
      instructor: 'Malaika Rajput',
      description: 'Tap into eBay international buyer demand with high-margin sourcing and compliant account management.',
      image_url: '/src/assets/images/product_marketplace_bundle_1796657336310.jpg',
      badge: null,
      stock: 40,
    },
    {
      sku: 'SK-ETS-ART',
      title: 'Etsy Creative & Digital Storefront',
      category: 'Marketplaces',
      format: 'Live Online',
      price_pkr: 16000,
      rating: 4.9,
      reviews_count: 195,
      instructor: 'Shahnila Rajput',
      description: 'Turn digital templates, handmade craft, and print-on-demand goods into consistent Etsy revenue.',
      image_url: '/src/assets/images/product_marketplace_bundle_1796657336310.jpg',
      badge: null,
      stock: 45,
    },
    {
      sku: 'SK-TTK-SHP',
      title: 'TikTok Shop Commerce Accelerator',
      category: 'E-Commerce',
      format: 'Physical + Online',
      price_pkr: 21000,
      rating: 5.0,
      reviews_count: 489,
      instructor: 'Muhammad Sheroz',
      description: 'Set up UK/US TikTok Shops, partner with affiliates, and convert short-form video views into trackable orders.',
      image_url: '/src/assets/images/product_ads_blueprint_1796657336156.jpg',
      badge: 'High Demand',
      stock: 30,
    },
    {
      sku: 'SK-META-AD',
      title: 'Meta Ads ROI Scaling System',
      category: 'Performance Ads',
      format: 'Physical + Online',
      price_pkr: 19000,
      rating: 5.0,
      reviews_count: 640,
      instructor: 'Ayesha',
      description: 'High-converting Facebook and Instagram ad funnels engineered for ROAS stability and profitable scaling.',
      image_url: '/src/assets/images/product_ads_blueprint_1796657336156.jpg',
      badge: 'Bestseller',
      stock: 55,
    },
    {
      sku: 'SK-TTK-ADS',
      title: 'TikTok & Google Ads Performance Lab',
      category: 'Performance Ads',
      format: 'Live Online',
      price_pkr: 20500,
      rating: 4.9,
      reviews_count: 372,
      instructor: 'Muhammad Sheroz',
      description: 'Capture viral impulse buyers on TikTok and high-intent search traffic via Google Shopping campaigns.',
      image_url: '/src/assets/images/product_ads_blueprint_1796657336156.jpg',
      badge: null,
      stock: 42,
    },
    {
      sku: 'SK-DMK-360',
      title: 'Full-Stack Digital Marketing & SEO',
      category: 'Performance Ads',
      format: 'Physical + Online',
      price_pkr: 22000,
      rating: 4.9,
      reviews_count: 410,
      instructor: 'Ahmad Riaz',
      description: 'Master landing pages, conversion rate optimization, technical SEO, and analytics attribution.',
      image_url: '/src/assets/images/hero_shopkro_commerce_1796657334209.jpg',
      badge: null,
      stock: 38,
    },
    {
      sku: 'SK-CRE-KIT',
      title: 'Creator Production & AI Design Studio Kit',
      category: 'Creator Kits',
      format: 'Digital Kit',
      price_pkr: 12500,
      rating: 4.9,
      reviews_count: 290,
      instructor: 'Maryam Ch',
      description: 'Scroll-stopping ad creative templates, AI product photography workflows, and brand asset libraries.',
      image_url: '/src/assets/images/product_ads_blueprint_1796657336156.jpg',
      badge: 'Instant Access',
      stock: 150,
    },
  ];

  const tx = db.transaction((items: typeof seedProducts) => {
    for (const item of items) insertProduct.run(item);
  });
  tx(seedProducts);
}

// Seed 30 days of historical telemetry metrics for custom date range filtering & trend charts
const telemetryCount = (db.prepare('SELECT COUNT(*) as c FROM telemetry_metrics').get() as { c: number }).c;
if (telemetryCount === 0) {
  const insertTelemetry = db.prepare(`
    INSERT INTO telemetry_metrics (recorded_at, p50_latency_ms, p95_latency_ms, p99_latency_ms, active_users, engagement_events, orders_count, error_rate_pct, db_wal_frames, concurrent_requests)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const now = Date.now();
  const points: Array<[string, number, number, number, number, number, number, number, number, number]> = [];
  for (let d = 29; d >= 0; d--) {
    const dt = new Date(now - d * 86400_000);
    const iso = dt.toISOString();
    const wave = Math.sin(d * 0.45);
    const p50 = Number((18 + wave * 3.5 + (d % 3)).toFixed(1));
    const p95 = Number((46 + wave * 9.0 + (d % 5) * 2).toFixed(1));
    const p99 = Number((88 + wave * 15.0 + (d % 4) * 3).toFixed(1));
    const activeUsers = Math.round(145 + wave * 28 + (29 - d) * 1.8);
    const engagement = Math.round(activeUsers * 6.4);
    const ordersCount = Math.round(14 + wave * 4 + (29 - d) * 0.3);
    const errRate = Number((0.25 + Math.abs(wave) * 0.3).toFixed(2));
    points.push([iso, p50, p95, p99, activeUsers, engagement, ordersCount, errRate, 12 + (d % 18), 16 + (d % 12)]);
  }

  const tx = db.transaction((rows: typeof points) => {
    for (const r of rows) insertTelemetry.run(...r);
  });
  tx(points);
}

// Seed default automated alert rules
const rulesCount = (db.prepare('SELECT COUNT(*) as c FROM alert_rules').get() as { c: number }).c;
if (rulesCount === 0) {
  const insertRule = db.prepare(`
    INSERT INTO alert_rules (name, metric_key, operator, threshold, enabled, webhook_url)
    VALUES (?, ?, ?, ?, 1, NULL)
  `);
  insertRule.run('High API p95 Latency', 'p95_latency_ms', 'gt', 220);
  insertRule.run('Elevated HTTP Error Rate (%)', 'error_rate_pct', 'gt', 2.5);
  insertRule.run('High Concurrency Queue Saturation', 'concurrent_requests', 'gt', 120);
}

// Seed sample historical orders so Analytics & Order views start with realistic context (no PII secrets)
const ordersCount = (db.prepare('SELECT COUNT(*) as c FROM orders').get() as { c: number }).c;
if (ordersCount === 0) {
  const insertOrder = db.prepare(`
    INSERT INTO orders (order_number, user_id, customer_name, customer_email, customer_phone, shipping_address, city, payment_method, encrypted_payment_blob, payment_last4, payment_digest, whatsapp_dispatch_status, items_json, total_pkr, status, created_at, updated_at)
    VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const now = Date.now();
  const sampleOrders = [
    [
      'SK-1041',
      'Zainab Tariq',
      'zainab.t@example.pk',
      '0301-5550192',
      'Model Town Block C',
      'Lahore',
      'jazzcash',
      '{"v":1,"alg":"AES-256-GCM"}',
      '0192',
      'a8f1d9c401',
      'queued_backend_handoff',
      JSON.stringify([{ sku: 'SK-SHP-LOC', title: 'Shopify Local E-Commerce Mastery', qty: 1, price_pkr: 18500 }]),
      18500,
      'delivered',
      new Date(now - 3 * 86400_000).toISOString(),
      new Date(now - 2 * 86400_000).toISOString(),
    ],
    [
      'SK-1042',
      'Usman Ghani',
      'usman.g@example.pk',
      '0321-5550411',
      'Bosan Road Sector 4',
      'Bahawalpur',
      'easypaisa',
      '{"v":1,"alg":"AES-256-GCM"}',
      '0411',
      'b3e2c7a118',
      'queued_backend_handoff',
      JSON.stringify([{ sku: 'SK-KIT-FUL', title: 'ShopKro Seller Fulfillment Starter Kit', qty: 2, price_pkr: 14900 }]),
      29800,
      'dispatched',
      new Date(now - 1 * 86400_000).toISOString(),
      new Date(now - 12 * 3600_000).toISOString(),
    ],
  ];
  const tx = db.transaction((rows: typeof sampleOrders) => {
    for (const r of rows) insertOrder.run(...r);
  });
  tx(sampleOrders);
}

// Seed default promo discount if empty
const discountCount = (db.prepare('SELECT COUNT(*) as c FROM discounts').get() as { c: number }).c;
if (discountCount === 0) {
  db.prepare(`
    INSERT INTO discounts (code, description, discount_type, value, min_order_pkr, active)
    VALUES (?, ?, ?, ?, ?, 1)
  `).run('SHOPKRO10', '10% Welcome Discount on orders PKR 5,000+', 'percent', 10, 5000);
}

// Seed default announcement if empty
const announcementCount = (db.prepare('SELECT COUNT(*) as c FROM announcements').get() as { c: number }).c;
if (announcementCount === 0) {
  db.prepare(`
    INSERT INTO announcements (title, message, badge, active)
    VALUES (?, ?, ?, 1)
  `).run(
    'Bahawalpur Office & Online Appointments Open',
    'Book a 1-on-1 session via Zoom, WhatsApp, or Phone Call, or visit us at 3 Marla Scheme, 100 Foota Road, near Family Park, Bahawalpur.',
    'Latest'
  );
}

// Seed relevant verified ShopKro client & student reviews if empty
const reviewsCount = (db.prepare('SELECT COUNT(*) as c FROM product_reviews').get() as { c: number }).c;
if (reviewsCount === 0) {
  const insertReview = db.prepare(`
    INSERT INTO product_reviews (product_id, product_title, category, reviewer_name, city, rating, headline, comment, verified_purchase, helpful_count, approved, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, 1, ?)
  `);
  const allProds = db.prepare('SELECT id, title, category FROM products').all() as Array<{
    id: number;
    title: string;
    category: string;
  }>;
  const findProd = (kw: string) => allProds.find((p) => p.title.includes(kw));
  const now = Date.now();
  const seedReviews: Array<[number | null, string, string, string, string, number, string, string, number, string]> = [
    [
      findProd('Shopify Local')?.id ?? null,
      findProd('Shopify Local')?.title ?? 'Shopify Local E-Commerce Mastery',
      'E-Commerce',
      'Bilal Nawaz',
      'Bahawalpur',
      5,
      'Scaled from 0 to 42 daily COD orders in 7 weeks',
      'Attended both the Bahawalpur sessions and live Zoom audits. Product testing sheets, courier COD integration, and Meta pixel setup worked straight out of the box without wasted ad spend.',
      28,
      new Date(now - 2 * 86400_000).toISOString(),
    ],
    [
      findProd('Amazon FBA')?.id ?? null,
      findProd('Amazon FBA')?.title ?? 'Amazon FBA Wholesale & Private Label',
      'Marketplaces',
      'Hira Sultan',
      'Lahore',
      5,
      'Clear brand approval workflow & supplier scripts',
      'Before joining ShopKro I was stuck with rejected wholesale distributor emails. Their supplier outreach templates and FBA margin calculator helped me close my first two UK brand accounts.',
      21,
      new Date(now - 4 * 86400_000).toISOString(),
    ],
    [
      findProd('Seller Fulfillment')?.id ?? null,
      findProd('Seller Fulfillment')?.title ?? 'ShopKro Seller Fulfillment Starter Kit',
      'Creator Kits',
      'Hamza Qureshi',
      'Multan',
      5,
      'Packaging bundle & thermal labels arrived next day',
      'Paid via JazzCash and uploaded the receipt at checkout—WhatsApp confirmation arrived within minutes. The barcode rolls, flyers, and SOP launch guide immediately standardized our dispatch desk.',
      19,
      new Date(now - 5 * 86400_000).toISOString(),
    ],
    [
      findProd('TikTok Shop')?.id ?? null,
      findProd('TikTok Shop')?.title ?? 'TikTok Shop Commerce Accelerator',
      'E-Commerce',
      'Sanaullah Tariq',
      'Islamabad',
      5,
      'Affiliate outreach script brought consistent daily GMV',
      'Followed the UK TikTok Shop compliance checklist and creator commission structure step-by-step. Support on WhatsApp answered my payout and tax questions the same afternoon.',
      16,
      new Date(now - 7 * 86400_000).toISOString(),
    ],
    [
      findProd('Meta Ads')?.id ?? null,
      findProd('Meta Ads')?.title ?? 'Meta Ads ROI Scaling System',
      'Performance Ads',
      'Ayesha Siddiqa',
      'Karachi',
      5,
      'Cut cost-per-purchase by 34% in two campaigns',
      'The creative testing matrix and CBO scaling rules completely replaced guesswork. Our local fashion brand hit stable 4.2x ROAS while keeping COD return ratios under control.',
      24,
      new Date(now - 9 * 86400_000).toISOString(),
    ],
    [
      findProd('Shopify International')?.id ?? null,
      findProd('Shopify International')?.title ?? 'Shopify International Dropshipping',
      'E-Commerce',
      'Usman Farooq',
      'Faisalabad',
      5,
      'Clean USD store structure with reliable 6-day shipping',
      'Booked a 1-on-1 Zoom consultation with the team to review my product page and checkout funnel before launch. Practical, direct feedback with real store numbers.',
      14,
      new Date(now - 11 * 86400_000).toISOString(),
    ],
    [
      findProd('Creator Production')?.id ?? null,
      findProd('Creator Production')?.title ?? 'Creator Production & AI Design Studio Kit',
      'Creator Kits',
      'Maryam Khalid',
      'Bahawalpur',
      5,
      'Saved days on product photography & ad creatives',
      'NayaPay payment was verified instantly and the studio templates made our skincare storefront look cohesive from day one. Worth every rupee for new solo founders.',
      12,
      new Date(now - 14 * 86400_000).toISOString(),
    ],
    [
      findProd('Digital Marketing')?.id ?? null,
      findProd('Digital Marketing')?.title ?? 'Full-Stack Digital Marketing & SEO',
      'Performance Ads',
      'Zohaib Hassan',
      'Rawalpindi',
      4,
      'Technical SEO & CRO checklist boosted organic signups',
      'Very thorough coverage of landing page speed, conversion copy, and Search Console setup. Would love even more B2B service examples, though the e-commerce modules are top-notch.',
      9,
      new Date(now - 18 * 86400_000).toISOString(),
    ],
  ];

  const tx = db.transaction((rows: typeof seedReviews) => {
    for (const r of rows) insertReview.run(...r);
  });
  tx(seedReviews);
}

// Seed relevant ShopKro FAQs if empty
const faqCount = (db.prepare('SELECT COUNT(*) as c FROM faqs').get() as { c: number }).c;
if (faqCount === 0) {
  const insertFaq = db.prepare(
    'INSERT INTO faqs (category, question, answer, sort_order, active) VALUES (?, ?, ?, ?, 1)'
  );
  const seedFaqs: Array<[string, string, string, number]> = [
    [
      'Payments',
      'Which payment methods are accepted on ShopKro?',
      'ShopKro exclusively supports JazzCash, Easypaisa, and NayaPay transfers to 03267622033 (Account Title: Muhammad Asif Riaz). Upload your screenshot or PDF receipt at checkout for encrypted verification and instant WhatsApp routing.',
      1,
    ],
    [
      'Orders & Shipping',
      'How quickly are physical Seller Kits and digital programs delivered?',
      'Digital kits and live online course access are verified and shared immediately after receipt check. Physical seller fulfillment kits dispatch within 24 hours across Pakistan (same-day courier pickup available in Bahawalpur).',
      2,
    ],
    [
      'Appointments',
      'How do I book an online Zoom, WhatsApp, or Phone Call consultation?',
      'Open the Support & Appointments section on the storefront, switch to Online Appointment, choose Zoom, WhatsApp, or Phone Call, pick your preferred date and time, and submit. You receive an APT- reference you can track live.',
      3,
    ],
    [
      'Campus & Location',
      'Where is the physical ShopKro office located?',
      'Visit our physical office at 3 Marla Scheme, 100 Foota Road, near Family Park, Bahawalpur during standard operating hours (Monday–Saturday). You can also inspect the live map pin in the Support section.',
      4,
    ],
    [
      'Tracking',
      'How can I track my order or appointment status?',
      'Click Track in the top navigation bar and enter your Order number (e.g. SK-1042) or Appointment ID (APT-...) to view live confirmation, processing, courier dispatch, or Zoom meeting link details.',
      5,
    ],
    [
      'Support',
      'What are the direct ShopKro WhatsApp support numbers?',
      'You can route orders and queries directly to Priority Support on 03006316551 or our Support Desk on 6166551 from checkout or the WhatsApp Support form.',
      6,
    ],
  ];
  const tx = db.transaction((rows: typeof seedFaqs) => {
    for (const r of rows) insertFaq.run(...r);
  });
  tx(seedFaqs);
}

export function writeAuditLog(params: {
  actorId: number | null;
  actorEmail: string;
  actorRole: string;
  action: string;
  resource: string;
  details: string;
  ipAddress: string;
  outcome?: 'success' | 'denied' | 'error';
}): void {
  db.prepare(`
    INSERT INTO audit_logs (actor_id, actor_email, actor_role, action, resource, details, ip_address, outcome)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    params.actorId,
    params.actorEmail,
    params.actorRole,
    params.action,
    params.resource,
    params.details,
    params.ipAddress,
    params.outcome || 'success'
  );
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

export const DEFAULT_SITE_CONFIG: SiteConfig = {
  brandName: 'ShopKro',
  announcementEnabled: true,
  announcementText:
    'JazzCash, Easypaisa & NayaPay: 03267622033 (Muhammad Asif Riaz) · Book Zoom, WhatsApp & Call Appointments',
  maintenanceMode: false,
  flashSaleEnabled: true,
  flashSaleLabel: 'Use code SHOPKRO10 for 10% OFF orders PKR 5,000+ · Instant WhatsApp Dispatch',
  flashSaleEndsAt: new Date(Date.now() + 48 * 3600_000).toISOString().slice(0, 16),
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

export function getSiteConfig(): SiteConfig {
  const row = db
    .prepare(`SELECT value FROM site_settings WHERE key = 'site_config'`)
    .get() as { value: string } | undefined;
  if (!row) {
    db.prepare(`INSERT OR IGNORE INTO site_settings (key, value) VALUES ('site_config', ?)`).run(
      JSON.stringify(DEFAULT_SITE_CONFIG)
    );
    return { ...DEFAULT_SITE_CONFIG };
  }
  try {
    const parsed = JSON.parse(row.value) as Partial<SiteConfig>;
    let migrated = false;
    // One-time non-destructive migration of outdated Multan / old wallet placeholders
    if (parsed.campusAddress && parsed.campusAddress.includes('Multan')) {
      parsed.campusAddress = DEFAULT_SITE_CONFIG.campusAddress;
      migrated = true;
    }
    if (parsed.jazzcashTitle === 'ShopKro Business (JazzCash)' || parsed.jazzcashNumber === '03006316551') {
      parsed.jazzcashTitle = DEFAULT_SITE_CONFIG.jazzcashTitle;
      parsed.jazzcashNumber = DEFAULT_SITE_CONFIG.jazzcashNumber;
      migrated = true;
    }
    if (parsed.easypaisaTitle === 'ShopKro Business (Easypaisa)' || parsed.easypaisaNumber === '03006316551') {
      parsed.easypaisaTitle = DEFAULT_SITE_CONFIG.easypaisaTitle;
      parsed.easypaisaNumber = DEFAULT_SITE_CONFIG.easypaisaNumber;
      migrated = true;
    }
    if (
      parsed.nayapayTitle === 'ShopKro Business (NayaPay)' ||
      (parsed.nayapayNumber && parsed.nayapayNumber.includes('03006316551'))
    ) {
      parsed.nayapayTitle = DEFAULT_SITE_CONFIG.nayapayTitle;
      parsed.nayapayNumber = DEFAULT_SITE_CONFIG.nayapayNumber;
      migrated = true;
    }
    if (
      parsed.announcementText &&
      parsed.announcementText === 'JazzCash, Easypaisa & NayaPay accepted · Upload payment receipt for instant WhatsApp verification'
    ) {
      parsed.announcementText = DEFAULT_SITE_CONFIG.announcementText;
      migrated = true;
    }

    const merged = { ...DEFAULT_SITE_CONFIG, ...parsed };
    if (migrated) {
      db.prepare(`UPDATE site_settings SET value = ?, updated_at = datetime('now') WHERE key = 'site_config'`).run(
        JSON.stringify(merged)
      );
    }
    return merged;
  } catch {
    return { ...DEFAULT_SITE_CONFIG };
  }
}

export function updateSiteConfig(next: Partial<SiteConfig>): SiteConfig {
  const current = getSiteConfig();
  const merged: SiteConfig = {
    ...current,
    ...next,
  };
  db.prepare(`
    INSERT INTO site_settings (key, value, updated_at)
    VALUES ('site_config', ?, datetime('now'))
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')
  `).run(JSON.stringify(merged));
  return merged;
}
