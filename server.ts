import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import http from 'node:http';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import { db, getSiteConfig, updateSiteConfig, writeAuditLog, type SiteConfig } from './server/db.ts';
import {
  buildOtpAuthUri,
  decryptPaymentEnvelope,
  generateBackupCodes,
  generateSessionToken,
  generateTotpSecret,
  getPublicKeyPem,
  hashPassword,
  hashToken,
  resolveConfinedReceiptPath,
  sealPaymentDigestAtRest,
  signWebhookPayload,
  validateAndSaveReceipt,
  validateWebhookUrl,
  verifyPassword,
  verifyTotpCode,
  type EncryptedPaymentEnvelope,
} from './server/security.ts';

type UserRole = 'admin' | 'manager' | 'analyst' | 'customer';

interface AuthUser {
  id: number;
  email: string;
  name: string;
  role: UserRole;
  mfa_enabled: number;
  privacy_consent_at: string | null;
}

interface AuthedRequest extends Request {
  user?: AuthUser;
  tokenHash?: string;
}

const PORT = 3000;
const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '8mb' }));

// =========================================================
// Real-Time Performance & Concurrency Telemetry Tracker
// =========================================================
const latencyBuffer: number[] = [18, 22, 24, 19, 28, 34, 21, 26, 42, 31];
let totalRequestsWindow = 0;
let errorRequestsWindow = 0;
let engagementEventsWindow = 0;
let activeConcurrentRequests = 0;
let peakConcurrentRequests = 1;

function computePercentile(arr: number[], p: number): number {
  if (arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Number(sorted[idx].toFixed(1));
}

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length > 0) return fwd.split(',')[0].trim();
  return req.socket.remoteAddress || 'unknown';
}

// Measure real request latency on all /api routes
app.use('/api', (req: Request, res: Response, next: NextFunction) => {
  const start = process.hrtime.bigint();
  activeConcurrentRequests++;
  if (activeConcurrentRequests > peakConcurrentRequests) {
    peakConcurrentRequests = activeConcurrentRequests;
  }
  totalRequestsWindow++;

  res.on('finish', () => {
    activeConcurrentRequests = Math.max(0, activeConcurrentRequests - 1);
    const durationMs = Number(process.hrtime.bigint() - start) / 1_000_000;
    latencyBuffer.push(Number(durationMs.toFixed(2)));
    if (latencyBuffer.length > 200) latencyBuffer.shift();
    if (res.statusCode >= 500) errorRequestsWindow++;
  });
  next();
});

// =========================================================
// Authentication & RBAC Middleware
// =========================================================
const findSessionStmt = db.prepare(`
  SELECT u.id, u.email, u.name, u.role, u.mfa_enabled, u.privacy_consent_at, s.expires_at
  FROM sessions s
  JOIN users u ON u.id = s.user_id
  WHERE s.token_hash = ?
`);

function optionalAuth(req: AuthedRequest, _res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    const raw = authHeader.slice(7).trim();
    if (raw) {
      const tokenHash = hashToken(raw);
      const row = findSessionStmt.get(tokenHash) as (AuthUser & { expires_at: string }) | undefined;
      if (row && new Date(row.expires_at).getTime() > Date.now()) {
        req.user = {
          id: row.id,
          email: row.email,
          name: row.name,
          role: row.role,
          mfa_enabled: row.mfa_enabled,
          privacy_consent_at: row.privacy_consent_at,
        };
        req.tokenHash = tokenHash;
      }
    }
  }
  next();
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  optionalAuth(req, res, () => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    next();
  });
}

function requireRole(allowedRoles: UserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      writeAuditLog({
        actorId: req.user.id,
        actorEmail: req.user.email,
        actorRole: req.user.role,
        action: 'RBAC_ACCESS_DENIED',
        resource: req.originalUrl,
        details: `Role ${req.user.role} attempted access requiring [${allowedRoles.join(', ')}]`,
        ipAddress: getClientIp(req),
        outcome: 'denied',
      });
      res.status(403).json({ error: 'Insufficient role permissions' });
      return;
    }
    next();
  };
}

// =========================================================
// WebSocket Hub (Real-Time Analytics, Push Orders, Alerts)
// =========================================================
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });
const wsClients = new Set<WebSocket>();

wss.on('connection', (ws) => {
  wsClients.add(ws);
  ws.send(
    JSON.stringify({
      type: 'connected',
      timestamp: new Date().toISOString(),
      activeConnections: wsClients.size,
    })
  );
  ws.on('close', () => {
    wsClients.delete(ws);
  });
});

function broadcastWs(event: string, payload: unknown): void {
  const msg = JSON.stringify({ type: event, payload, timestamp: new Date().toISOString() });
  for (const client of wsClients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(msg);
    }
  }
}

// =========================================================
// Webhook & Automated Threshold Alert Dispatcher
// =========================================================
async function triggerWebhookForIncident(
  rule: { id: number; name: string; metric_key: string; threshold: number; webhook_url: string | null },
  observedValue: number,
  severity: 'critical' | 'warning'
): Promise<{ status: string; responseText: string }> {
  let webhookStatus = 'no_webhook_configured';
  let webhookResponse = 'Alert recorded internally; no external webhook URL configured';

  if (rule.webhook_url) {
    const check = await validateWebhookUrl(rule.webhook_url);
    if (!check.valid || !check.parsed) {
      webhookStatus = 'blocked_ssrf_policy';
      webhookResponse = check.reason || 'Blocked by SSRF policy';
    } else {
      const ts = new Date().toISOString();
      const body = JSON.stringify({
        event: 'shopkro.alert.threshold_breach',
        severity,
        ruleId: rule.id,
        ruleName: rule.name,
        metric: rule.metric_key,
        observedValue,
        threshold: rule.threshold,
        timestamp: ts,
      });
      const sig = signWebhookPayload(body, ts);

      try {
        const resp = await fetch(check.parsed.toString(), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-ShopKro-Signature': `sha256=${sig}`,
            'X-ShopKro-Timestamp': ts,
          },
          body,
          signal: AbortSignal.timeout(5000),
        });
        webhookStatus = resp.ok ? `delivered_${resp.status}` : `failed_${resp.status}`;
        webhookResponse = (await resp.text()).slice(0, 240) || `HTTP ${resp.status}`;
      } catch (err) {
        webhookStatus = 'delivery_error';
        webhookResponse = err instanceof Error ? err.message : 'Network error';
      }
    }
  }

  db.prepare(`
    INSERT INTO alert_incidents (rule_id, rule_name, metric_key, observed_value, threshold, severity, webhook_status, webhook_response)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(rule.id, rule.name, rule.metric_key, observedValue, rule.threshold, severity, webhookStatus, webhookResponse);

  db.prepare(`UPDATE alert_rules SET last_triggered_at = datetime('now') WHERE id = ?`).run(rule.id);

  broadcastWs('alert:breach', {
    ruleName: rule.name,
    metricKey: rule.metric_key,
    observedValue,
    threshold: rule.threshold,
    severity,
    webhookStatus,
  });

  return { status: webhookStatus, responseText: webhookResponse };
}

// =========================================================
// API Routes: Health & Public Key
// =========================================================
app.get('/api/health', (_req, res) => {
  const walMode = db.pragma('journal_mode', { simple: true });
  res.json({
    status: 'ok',
    service: 'ShopKro Platform',
    dbJournalMode: walMode,
    wsConnections: wsClients.size,
    p95LatencyMs: computePercentile(latencyBuffer, 95),
  });
});

app.get('/api/crypto/public-key', (_req, res) => {
  res.json({
    algorithm: 'RSA-OAEP-256+AES-256-GCM',
    publicKeyPem: getPublicKeyPem(),
  });
});

app.get('/api/site-config', (_req, res) => {
  res.json({ config: getSiteConfig() });
});

// =========================================================
// API Routes: Real-Time Catalog & Engagement
// =========================================================
app.get('/api/products', (req, res) => {
  engagementEventsWindow++;
  const q = String(req.query.q || '').trim().toLowerCase();
  const category = String(req.query.category || 'All');
  const format = String(req.query.format || 'All');
  const sort = String(req.query.sort || 'featured');
  const minPrice = req.query.minPrice ? Number(req.query.minPrice) : null;
  const maxPrice = req.query.maxPrice ? Number(req.query.maxPrice) : null;
  const inStockOnly = req.query.inStock === 'true' || req.query.inStock === '1';

  const conditions: string[] = ['active = 1'];
  const params: unknown[] = [];

  if (q) {
    conditions.push('(LOWER(title) LIKE ? OR LOWER(description) LIKE ? OR LOWER(sku) LIKE ? OR LOWER(instructor) LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like, like);
  }
  if (category && category !== 'All') {
    conditions.push('category = ?');
    params.push(category);
  }
  if (format && format !== 'All') {
    conditions.push('format = ?');
    params.push(format);
  }
  if (minPrice !== null && Number.isFinite(minPrice) && minPrice > 0) {
    conditions.push('price_pkr >= ?');
    params.push(minPrice);
  }
  if (maxPrice !== null && Number.isFinite(maxPrice) && maxPrice > 0) {
    conditions.push('price_pkr <= ?');
    params.push(maxPrice);
  }
  if (inStockOnly) {
    conditions.push('stock > 0');
  }

  let orderBy = 'id ASC';
  if (sort === 'price_asc') orderBy = 'price_pkr ASC';
  else if (sort === 'price_desc') orderBy = 'price_pkr DESC';
  else if (sort === 'rating') orderBy = 'rating DESC, reviews_count DESC';

  const sql = `SELECT * FROM products WHERE ${conditions.join(' AND ')} ORDER BY ${orderBy}`;
  const items = db.prepare(sql).all(...params);
  res.json({ items, total: items.length });
});

app.post('/api/engagement', (req, res) => {
  engagementEventsWindow++;
  const eventType = String(req.body?.eventType || 'view').slice(0, 40);
  broadcastWs('engagement:event', { eventType, activeUsers: Math.max(1, wsClients.size) });
  res.json({ ok: true });
});

// =========================================================
// API Routes: Authentication, Bootstrap Admin, RBAC & MFA
// =========================================================
app.get('/api/auth/bootstrap-status', (_req, res) => {
  const adminRow = db.prepare(`SELECT COUNT(*) as c FROM users WHERE role = 'admin'`).get() as { c: number };
  res.json({
    needsAdminSetup: adminRow.c === 0,
    hasEnvPasscode: Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0),
  });
});

app.post('/api/auth/bootstrap-admin', (req, res) => {
  try {
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    const adminCount = (db.prepare(`SELECT COUNT(*) as c FROM users WHERE role = 'admin'`).get() as { c: number }).c;

    if (adminCount > 0 && !envPasscode) {
      res.status(409).json({ error: 'Admin account already claimed. Please sign in.' });
      return;
    }

    const email = String(req.body?.email || '').trim().toLowerCase();
    const name = String(req.body?.name || '').trim();
    const password = String(req.body?.password || '');
    const passcode = String(req.body?.passcode || '');

    if (!email || !email.includes('@') || !name || password.length < 8) {
      res.status(400).json({ error: 'Valid email, name, and password (min 8 chars) required.' });
      return;
    }

    if (envPasscode) {
      const a = Buffer.from(passcode);
      const b = Buffer.from(envPasscode);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        res.status(400).json({ error: 'Invalid admin setup passcode. Check your ADMIN_PASSCODE secret.' });
        return;
      }
    }

    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email) as { id: number } | undefined;
    const pwHash = hashPassword(password);
    let userId: number;

    if (existing) {
      db.prepare(`UPDATE users SET role = 'admin', password_hash = ?, name = ? WHERE id = ?`).run(pwHash, name, existing.id);
      userId = existing.id;
    } else {
      const info = db
        .prepare(`INSERT INTO users (email, name, role, password_hash, privacy_consent_at) VALUES (?, ?, 'admin', ?, datetime('now'))`)
        .run(email, name, pwHash);
      userId = Number(info.lastInsertRowid);
    }

    writeAuditLog({
      actorId: userId,
      actorEmail: email,
      actorRole: 'admin',
      action: 'ADMIN_BOOTSTRAP_CLAIMED',
      resource: '/api/auth/bootstrap-admin',
      details: 'First-run administrator account registered with scrypt hash (awaiting explicit credential login)',
      ipAddress: getClientIp(req),
    });

    res.status(201).json({
      registered: true,
      email,
      name,
      message: 'Primary administrator registered. Please sign in with your credentials to open the Admin Panel.',
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Admin registration failed' });
  }
});

app.post('/api/auth/register', (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const name = String(req.body?.name || '').trim();
    const password = String(req.body?.password || '');
    const consent = Boolean(req.body?.privacyConsent);

    if (!email || !email.includes('@') || !name || password.length < 8) {
      res.status(400).json({ error: 'Valid email, name, and password (8+ chars) are required' });
      return;
    }

    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists' });
      return;
    }

    const pwHash = hashPassword(password);
    const consentAt = consent ? new Date().toISOString() : null;
    const info = db
      .prepare(`INSERT INTO users (email, name, role, password_hash, privacy_consent_at) VALUES (?, ?, 'customer', ?, ?)`)
      .run(email, name, pwHash, consentAt);
    const userId = Number(info.lastInsertRowid);

    const { raw, hash } = generateSessionToken();
    const expiresAt = new Date(Date.now() + 24 * 3600_000).toISOString();
    db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').run(hash, userId, expiresAt);

    writeAuditLog({
      actorId: userId,
      actorEmail: email,
      actorRole: 'customer',
      action: 'USER_REGISTERED',
      resource: '/api/auth/register',
      details: `Customer registered (privacy consent: ${Boolean(consentAt)})`,
      ipAddress: getClientIp(req),
    });

    res.status(201).json({
      token: raw,
      user: { id: userId, email, name, role: 'customer', mfa_enabled: 0, privacy_consent_at: consentAt },
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Registration failed' });
  }
});

app.post('/api/auth/login', (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  const ip = getClientIp(req);

  const user = db
    .prepare('SELECT id, email, name, role, password_hash, mfa_enabled, privacy_consent_at FROM users WHERE email = ?')
    .get(email) as (AuthUser & { password_hash: string }) | undefined;

  if (!user || !verifyPassword(password, user.password_hash)) {
    writeAuditLog({
      actorId: user?.id || null,
      actorEmail: email || 'unknown',
      actorRole: user?.role || 'anonymous',
      action: 'AUTH_LOGIN_FAILED',
      resource: '/api/auth/login',
      details: 'Invalid credentials submitted',
      ipAddress: ip,
      outcome: 'denied',
    });
    res.status(401).json({ error: 'Invalid email or password' });
    return;
  }

  if (user.mfa_enabled) {
    const challengeId = crypto.randomBytes(16).toString('hex');
    const expiresAt = new Date(Date.now() + 5 * 60_000).toISOString();
    db.prepare('INSERT INTO mfa_challenges (challenge_id, user_id, expires_at) VALUES (?, ?, ?)').run(
      challengeId,
      user.id,
      expiresAt
    );
    res.json({ mfaRequired: true, challengeId });
    return;
  }

  const { raw, hash } = generateSessionToken();
  const expiresAt = new Date(Date.now() + 24 * 3600_000).toISOString();
  db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').run(hash, user.id, expiresAt);

  writeAuditLog({
    actorId: user.id,
    actorEmail: user.email,
    actorRole: user.role,
    action: 'AUTH_LOGIN',
    resource: '/api/auth/login',
    details: 'Password authentication succeeded',
    ipAddress: ip,
  });

  res.json({
    token: raw,
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      mfa_enabled: user.mfa_enabled,
      privacy_consent_at: user.privacy_consent_at,
    },
  });
});

app.post('/api/auth/mfa/verify-login', (req, res) => {
  const challengeId = String(req.body?.challengeId || '');
  const code = String(req.body?.code || '').trim();
  const ip = getClientIp(req);

  const challenge = db
    .prepare('SELECT user_id, expires_at FROM mfa_challenges WHERE challenge_id = ?')
    .get(challengeId) as { user_id: number; expires_at: string } | undefined;

  if (!challenge || new Date(challenge.expires_at).getTime() < Date.now()) {
    res.status(401).json({ error: 'MFA challenge expired or invalid' });
    return;
  }

  const user = db
    .prepare('SELECT id, email, name, role, mfa_enabled, mfa_secret, mfa_backup_codes, privacy_consent_at FROM users WHERE id = ?')
    .get(challenge.user_id) as (AuthUser & { mfa_secret: string | null; mfa_backup_codes: string | null }) | undefined;

  if (!user || !user.mfa_secret) {
    res.status(401).json({ error: 'MFA configuration not found' });
    return;
  }

  let verified = verifyTotpCode(user.mfa_secret, code);
  let usedBackup = false;

  if (!verified && user.mfa_backup_codes) {
    const hashes = JSON.parse(user.mfa_backup_codes) as string[];
    const candidateHash = hashToken(code.toUpperCase());
    const idx = hashes.indexOf(candidateHash);
    if (idx !== -1) {
      verified = true;
      usedBackup = true;
      hashes.splice(idx, 1);
      db.prepare('UPDATE users SET mfa_backup_codes = ? WHERE id = ?').run(JSON.stringify(hashes), user.id);
    }
  }

  if (!verified) {
    writeAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.role,
      action: 'AUTH_MFA_FAILED',
      resource: '/api/auth/mfa/verify-login',
      details: 'Invalid 6-digit TOTP or backup code',
      ipAddress: ip,
      outcome: 'denied',
    });
    res.status(401).json({ error: 'Invalid MFA verification code' });
    return;
  }

  db.prepare('DELETE FROM mfa_challenges WHERE challenge_id = ?').run(challengeId);
  const { raw, hash } = generateSessionToken();
  const expiresAt = new Date(Date.now() + 24 * 3600_000).toISOString();
  db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').run(hash, user.id, expiresAt);

  writeAuditLog({
    actorId: user.id,
    actorEmail: user.email,
    actorRole: user.role,
    action: 'AUTH_MFA_VERIFIED',
    resource: '/api/auth/mfa/verify-login',
    details: usedBackup ? 'Verified via single-use backup recovery code' : 'Verified via TOTP authenticator',
    ipAddress: ip,
  });

  res.json({
    token: raw,
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      mfa_enabled: user.mfa_enabled,
      privacy_consent_at: user.privacy_consent_at,
    },
  });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
  res.json({ user: req.user });
});

app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res) => {
  if (req.tokenHash) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(req.tokenHash);
  }
  res.json({ ok: true });
});

app.post('/api/auth/mfa/setup', requireAuth, (req: AuthedRequest, res) => {
  const secret = generateTotpSecret();
  db.prepare('UPDATE users SET mfa_secret = ? WHERE id = ?').run(secret, req.user!.id);
  const otpAuthUri = buildOtpAuthUri(req.user!.email, secret);
  res.json({ secret, otpAuthUri });
});

app.post('/api/auth/mfa/enable', requireAuth, (req: AuthedRequest, res) => {
  const code = String(req.body?.code || '').trim();
  const row = db.prepare('SELECT mfa_secret FROM users WHERE id = ?').get(req.user!.id) as
    | { mfa_secret: string | null }
    | undefined;

  if (!row?.mfa_secret) {
    res.status(400).json({ error: 'Initialize MFA setup first' });
    return;
  }

  if (!verifyTotpCode(row.mfa_secret, code)) {
    res.status(400).json({ error: 'Invalid 6-digit authenticator code' });
    return;
  }

  const backup = generateBackupCodes(6);
  db.prepare('UPDATE users SET mfa_enabled = 1, mfa_backup_codes = ? WHERE id = ?').run(
    JSON.stringify(backup.hashes),
    req.user!.id
  );

  writeAuditLog({
    actorId: req.user!.id,
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'AUTH_MFA_ENABLED',
    resource: '/api/auth/mfa/enable',
    details: 'TOTP Multi-Factor Authentication activated with 6 backup codes',
    ipAddress: getClientIp(req),
  });

  res.json({ enabled: true, backupCodes: backup.plain });
});

app.post('/api/auth/mfa/disable', requireAuth, (req: AuthedRequest, res) => {
  const code = String(req.body?.code || '').trim();
  const row = db.prepare('SELECT mfa_secret FROM users WHERE id = ?').get(req.user!.id) as
    | { mfa_secret: string | null }
    | undefined;

  if (!row?.mfa_secret || !verifyTotpCode(row.mfa_secret, code)) {
    res.status(400).json({ error: 'Valid current TOTP code required to disable MFA' });
    return;
  }

  db.prepare('UPDATE users SET mfa_enabled = 0, mfa_secret = NULL, mfa_backup_codes = NULL WHERE id = ?').run(
    req.user!.id
  );

  writeAuditLog({
    actorId: req.user!.id,
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'AUTH_MFA_DISABLED',
    resource: '/api/auth/mfa/disable',
    details: 'TOTP MFA disabled by authenticated user',
    ipAddress: getClientIp(req),
  });

  res.json({ enabled: false });
});

// =========================================================
// Helper: Direct WhatsApp Dispatch (03006316551 & 6166551)
// =========================================================
function toWhatsAppE164(raw: string, fallbackPrefix = '9261'): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '923006316551';
  if (digits.startsWith('92')) return digits;
  if (digits.startsWith('0')) return `92${digits.slice(1)}`;
  if (digits.length === 7) return `${fallbackPrefix}${digits}`;
  return `92${digits}`;
}

async function dispatchWhatsAppMessage(params: {
  customerName: string;
  customerPhone: string;
  targetLine: string;
  orderNumber: string | null;
  message: string;
  actorId: number | null;
  actorEmail: string;
  actorRole: string;
  ipAddress: string;
  ticketPrefix?: string;
}) {
  const siteCfg = getSiteConfig();
  const priorityNum = siteCfg.whatsappPriority || '03006316551';
  const deskNum = siteCfg.whatsappDesk || '6166551';

  const targets: Array<{ display: string; e164: string }> = [];
  if (params.targetLine === '03006316551' || params.targetLine === priorityNum || params.targetLine === 'both') {
    targets.push({ display: priorityNum, e164: toWhatsAppE164(priorityNum) });
  }
  if (params.targetLine === '6166551' || params.targetLine === deskNum || params.targetLine === 'both') {
    targets.push({ display: deskNum, e164: toWhatsAppE164(deskNum, '9261') });
  }
  if (targets.length === 0) {
    targets.push({ display: priorityNum, e164: toWhatsAppE164(priorityNum) });
    targets.push({ display: deskNum, e164: toWhatsAppE164(deskNum, '9261') });
  }

  const prefix = params.ticketPrefix || 'WA';
  const ticketRef = `${prefix}-${Date.now().toString(36).toUpperCase()}`;
  const formattedBody = `[${siteCfg.brandName || 'ShopKro'} ${ticketRef}] From: ${params.customerName} (${params.customerPhone})${params.orderNumber ? ` | Order: ${params.orderNumber}` : ''}\n${params.message}`;

  const waToken = process.env.WHATSAPP_API_TOKEN?.trim();
  const waPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();

  let deliveryStatus = 'queued_backend_handoff';
  let apiResponse = 'Saved to WhatsApp dispatch queue with direct chat handoff';

  if (waToken && waPhoneId) {
    try {
      const results: string[] = [];
      for (const t of targets) {
        const resp = await fetch(`https://graph.facebook.com/v20.0/${waPhoneId}/messages`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${waToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            to: t.e164,
            type: 'text',
            text: { body: formattedBody },
          }),
          signal: AbortSignal.timeout(5000),
        });
        results.push(`${t.display}:${resp.status}`);
      }
      deliveryStatus = 'dispatched_via_whatsapp_api';
      apiResponse = results.join(', ');
    } catch (err) {
      deliveryStatus = 'queued_fallback_after_api_error';
      apiResponse = err instanceof Error ? err.message : 'WhatsApp API dispatch failed';
    }
  }

  const targetSummary = targets.map((t) => t.display).join(' & ');
  db.prepare(`
    INSERT INTO support_messages (ticket_ref, customer_name, customer_phone, target_whatsapp, order_number, message, delivery_status, api_response)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    ticketRef,
    params.customerName,
    params.customerPhone,
    targetSummary,
    params.orderNumber,
    params.message,
    deliveryStatus,
    apiResponse
  );

  writeAuditLog({
    actorId: params.actorId,
    actorEmail: params.actorEmail,
    actorRole: params.actorRole,
    action: 'WHATSAPP_SUPPORT_DISPATCHED',
    resource: ticketRef,
    details: `WhatsApp message routed to ${targetSummary} (${deliveryStatus})`,
    ipAddress: params.ipAddress,
  });

  broadcastWs('support:dispatched', {
    ticketRef,
    targets: targetSummary,
    deliveryStatus,
    customerName: params.customerName,
  });

  return {
    ticketRef,
    targets: targetSummary,
    deliveryStatus,
    directLinks: targets.map((t) => ({
      label: t.display,
      url: `https://wa.me/${t.e164}?text=${encodeURIComponent(formattedBody)}`,
    })),
  };
}

// =========================================================
// Helper: Server-Authoritative Discount Validation
// =========================================================
function evaluateDiscountCode(rawCode: string, subtotalPkr: number): {
  valid: boolean;
  reason?: string;
  discountId?: number;
  code?: string;
  discountType?: 'percent' | 'fixed';
  value?: number;
  discountPkr: number;
  description?: string;
} {
  const code = rawCode.trim().toUpperCase();
  if (!code) return { valid: false, reason: 'Promo code is required', discountPkr: 0 };

  const row = db
    .prepare('SELECT id, code, description, discount_type, value, min_order_pkr, active, expires_at FROM discounts WHERE UPPER(code) = ?')
    .get(code) as
    | {
        id: number;
        code: string;
        description: string;
        discount_type: 'percent' | 'fixed';
        value: number;
        min_order_pkr: number;
        active: number;
        expires_at: string | null;
      }
    | undefined;

  if (!row || !row.active) {
    return { valid: false, reason: 'Promo code is invalid or inactive', discountPkr: 0 };
  }
  if (row.expires_at && new Date(row.expires_at).getTime() < Date.now()) {
    return { valid: false, reason: 'This promo code has expired', discountPkr: 0 };
  }
  if (subtotalPkr < row.min_order_pkr) {
    return {
      valid: false,
      reason: `Minimum order of PKR ${row.min_order_pkr.toLocaleString()} required for ${row.code}`,
      discountPkr: 0,
    };
  }

  const rawDiscount =
    row.discount_type === 'percent' ? Math.round((subtotalPkr * row.value) / 100) : Math.round(row.value);
  const discountPkr = Math.max(0, Math.min(rawDiscount, Math.max(0, subtotalPkr - 100)));

  return {
    valid: true,
    discountId: row.id,
    code: row.code,
    discountType: row.discount_type,
    value: row.value,
    discountPkr,
    description: row.description,
  };
}

// =========================================================
// API Routes: Encrypted Checkout (JazzCash / Easypaisa / NayaPay + Receipt Proof)
// =========================================================
app.post('/api/checkout', optionalAuth, async (req: AuthedRequest, res) => {
  engagementEventsWindow += 3;
  const customerName = String(req.body?.customerName || '').trim();
  const customerEmail = String(req.body?.customerEmail || '').trim().toLowerCase();
  const customerPhone = String(req.body?.customerPhone || '').trim();
  const shippingAddress = String(req.body?.shippingAddress || '').trim();
  const city = String(req.body?.city || '').trim();
  const whatsappTargetLine = String(req.body?.whatsappTargetLine || 'both');
  const promoCodeInput = String(req.body?.promoCode || '').trim().toUpperCase();
  const items = Array.isArray(req.body?.items) ? req.body.items : [];
  const encryptedPayment = req.body?.encryptedPayment as EncryptedPaymentEnvelope | undefined;
  const receiptProofDataUrl = String(req.body?.receiptProof?.dataUrl || '');

  if (!customerName || !customerEmail || !customerPhone || !shippingAddress || !city || items.length === 0) {
    res.status(400).json({ error: 'Complete customer shipping details and at least 1 item are required' });
    return;
  }

  if (!encryptedPayment) {
    res.status(400).json({ error: 'Encrypted payment envelope is required' });
    return;
  }

  let decryptedPayment;
  try {
    decryptedPayment = decryptPaymentEnvelope(encryptedPayment);
  } catch {
    res.status(400).json({ error: 'Payment decryption failed: invalid cryptographic envelope' });
    return;
  }

  const allowedMethods = ['jazzcash', 'easypaisa', 'nayapay'] as const;
  if (!allowedMethods.includes(decryptedPayment.method)) {
    res.status(400).json({ error: 'Only JazzCash, Easypaisa, and NayaPay payment methods are accepted' });
    return;
  }

  const walletDigits = String(decryptedPayment.walletNumber || '').replace(/\D/g, '');
  if (walletDigits.length < 7) {
    res.status(400).json({ error: 'Valid JazzCash, Easypaisa, or NayaPay sender account number is required' });
    return;
  }
  const last4 = walletDigits.slice(-4);

  let savedReceipt;
  try {
    savedReceipt = validateAndSaveReceipt(receiptProofDataUrl);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid payment receipt proof' });
    return;
  }

  const { encryptedBlob, digest } = sealPaymentDigestAtRest({
    method: decryptedPayment.method,
    last4,
    senderName: decryptedPayment.senderName || customerName,
    transactionId: decryptedPayment.transactionId || null,
    receiptSha256: savedReceipt.sha256,
    verifiedAt: new Date().toISOString(),
  });

  const findProductStmt = db.prepare('SELECT id, sku, title, price_pkr, stock FROM products WHERE id = ? AND active = 1');
  const updateStockStmt = db.prepare('UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ?');

  try {
    const result = db.transaction(() => {
      let computedSubtotal = 0;
      const lineItems: Array<{ id: number; sku: string; title: string; qty: number; price_pkr: number }> = [];

      for (const reqItem of items) {
        const prodId = Number(reqItem.id);
        const qty = Math.max(1, Math.min(20, Math.floor(Number(reqItem.qty) || 1)));
        const prod = findProductStmt.get(prodId) as
          | { id: number; sku: string; title: string; price_pkr: number; stock: number }
          | undefined;
        if (!prod) throw new Error(`Product ${prodId} not found`);
        const updated = updateStockStmt.run(qty, prod.id, qty);
        if (updated.changes === 0) throw new Error(`Insufficient stock for ${prod.title}`);
        computedSubtotal += prod.price_pkr * qty;
        lineItems.push({ id: prod.id, sku: prod.sku, title: prod.title, qty, price_pkr: prod.price_pkr });
      }

      let appliedPromoCode: string | null = null;
      let discountPkr = 0;
      if (promoCodeInput) {
        const disc = evaluateDiscountCode(promoCodeInput, computedSubtotal);
        if (!disc.valid) {
          throw new Error(disc.reason || 'Invalid promo code');
        }
        appliedPromoCode = disc.code || promoCodeInput;
        discountPkr = disc.discountPkr;
        if (disc.discountId) {
          db.prepare('UPDATE discounts SET usage_count = usage_count + 1 WHERE id = ?').run(disc.discountId);
        }
      }

      const computedTotal = Math.max(100, computedSubtotal - discountPkr);
      const orderNumber = `SK-${1043 + (db.prepare('SELECT COUNT(*) as c FROM orders').get() as { c: number }).c}`;
      const info = db
        .prepare(`
          INSERT INTO orders (
            order_number, user_id, customer_name, customer_email, customer_phone,
            shipping_address, city, payment_method, encrypted_payment_blob,
            payment_last4, payment_digest, receipt_filename, receipt_mime, receipt_sha256,
            whatsapp_dispatch_status, promo_code, discount_pkr, items_json, total_pkr, status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, 'confirmed')
        `)
        .run(
          orderNumber,
          req.user?.id || null,
          customerName,
          customerEmail,
          customerPhone,
          shippingAddress,
          city,
          decryptedPayment.method,
          encryptedBlob,
          last4,
          digest,
          savedReceipt.filename,
          savedReceipt.mime,
          savedReceipt.sha256,
          appliedPromoCode,
          discountPkr,
          JSON.stringify(lineItems),
          computedTotal
        );

      return {
        id: Number(info.lastInsertRowid),
        orderNumber,
        totalPkr: computedTotal,
        discountPkr,
        promoCode: appliedPromoCode,
        items: lineItems,
      };
    })();

    const methodLabel =
      decryptedPayment.method === 'jazzcash'
        ? 'JazzCash'
        : decryptedPayment.method === 'easypaisa'
          ? 'Easypaisa'
          : 'NayaPay';
    const itemsSummary = result.items.map((i) => `${i.title} x${i.qty}`).join(', ');
    const orderWaMessage =
      `New ShopKro Order ${result.orderNumber}\n` +
      `Items: ${itemsSummary}\n` +
      (result.promoCode ? `Promo: ${result.promoCode} (-PKR ${result.discountPkr.toLocaleString()})\n` : '') +
      `Total: PKR ${result.totalPkr.toLocaleString()}\n` +
      `Payment: ${methodLabel} (Sender ••••${last4}${decryptedPayment.transactionId ? ` | TID: ${decryptedPayment.transactionId}` : ''})\n` +
      `Receipt Proof: Uploaded (${savedReceipt.mime}, SHA256:${savedReceipt.sha256.slice(0, 12)})\n` +
      `City/Address: ${city} — ${shippingAddress}`;

    const waResult = await dispatchWhatsAppMessage({
      customerName,
      customerPhone,
      targetLine: whatsappTargetLine,
      orderNumber: result.orderNumber,
      message: orderWaMessage,
      actorId: req.user?.id || null,
      actorEmail: req.user?.email || customerEmail,
      actorRole: req.user?.role || 'customer',
      ipAddress: getClientIp(req),
      ticketPrefix: 'ORD',
    });

    db.prepare('UPDATE orders SET whatsapp_dispatch_status = ? WHERE id = ?').run(waResult.deliveryStatus, result.id);

    writeAuditLog({
      actorId: req.user?.id || null,
      actorEmail: req.user?.email || customerEmail,
      actorRole: req.user?.role || 'customer',
      action: 'ORDER_CREATED_ENCRYPTED',
      resource: result.orderNumber,
      details: `Order ${result.orderNumber} (${methodLabel} ••••${last4}, receipt ${savedReceipt.filename}, WA: ${waResult.deliveryStatus})`,
      ipAddress: getClientIp(req),
    });

    broadcastWs('order:created', {
      id: result.id,
      orderNumber: result.orderNumber,
      status: 'confirmed',
      totalPkr: result.totalPkr,
      customerName,
      message: `Order ${result.orderNumber} confirmed (${methodLabel}) with receipt proof & WhatsApp notification.`,
    });

    res.status(201).json({
      order: {
        id: result.id,
        orderNumber: result.orderNumber,
        status: 'confirmed',
        totalPkr: result.totalPkr,
        discountPkr: result.discountPkr,
        promoCode: result.promoCode,
        paymentMethod: decryptedPayment.method,
        paymentLast4: last4,
        paymentDigest: digest.slice(0, 16),
        receiptSha256: savedReceipt.sha256.slice(0, 16),
        receiptMime: savedReceipt.mime,
        whatsappDispatchStatus: waResult.deliveryStatus,
        whatsappDirectLinks: waResult.directLinks,
        items: result.items,
      },
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Checkout failed' });
  }
});

app.get('/api/orders', requireAuth, (req: AuthedRequest, res) => {
  const isStaff = req.user!.role === 'admin' || req.user!.role === 'manager' || req.user!.role === 'analyst';
  const rows = isStaff
    ? db.prepare('SELECT id, order_number, customer_name, customer_email, customer_phone, city, payment_method, payment_last4, receipt_filename, receipt_mime, receipt_sha256, whatsapp_dispatch_status, promo_code, discount_pkr, items_json, total_pkr, status, created_at, updated_at FROM orders ORDER BY id DESC LIMIT 100').all()
    : db.prepare('SELECT id, order_number, customer_name, customer_email, customer_phone, city, payment_method, payment_last4, receipt_filename, receipt_mime, receipt_sha256, whatsapp_dispatch_status, promo_code, discount_pkr, items_json, total_pkr, status, created_at, updated_at FROM orders WHERE user_id = ? OR customer_email = ? ORDER BY id DESC LIMIT 50').all(req.user!.id, req.user!.email);
  res.json({ orders: rows });
});

app.get('/api/orders/:id/receipt', requireAuth, (req: AuthedRequest, res) => {
  const orderId = Number(req.params.id);
  const order = db
    .prepare('SELECT id, user_id, customer_email, receipt_filename, receipt_mime FROM orders WHERE id = ?')
    .get(orderId) as
    | { id: number; user_id: number | null; customer_email: string; receipt_filename: string | null; receipt_mime: string | null }
    | undefined;

  if (!order || !order.receipt_filename) {
    res.status(404).json({ error: 'Receipt proof not found for this order' });
    return;
  }

  const isStaff = req.user!.role === 'admin' || req.user!.role === 'manager' || req.user!.role === 'analyst';
  const isOwner = order.user_id === req.user!.id || order.customer_email === req.user!.email;
  if (!isStaff && !isOwner) {
    res.status(403).json({ error: 'Not authorized to view this payment receipt' });
    return;
  }

  const resolvedPath = resolveConfinedReceiptPath(order.receipt_filename);
  if (!resolvedPath) {
    res.status(404).json({ error: 'Receipt file unavailable' });
    return;
  }

  res.setHeader('Content-Type', order.receipt_mime || 'application/octet-stream');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
  res.setHeader('Content-Disposition', `inline; filename="${order.receipt_filename}"`);
  res.sendFile(resolvedPath);
});

app.patch('/api/orders/:id/status', requireAuth, requireRole(['admin', 'manager']), (req: AuthedRequest, res) => {
  const orderId = Number(req.params.id);
  const status = String(req.body?.status || '').trim();
  const validStatuses = ['confirmed', 'processing', 'dispatched', 'delivered'];
  if (!validStatuses.includes(status)) {
    res.status(400).json({ error: 'Invalid order status' });
    return;
  }

  const order = db.prepare('SELECT id, order_number, customer_name FROM orders WHERE id = ?').get(orderId) as
    | { id: number; order_number: string; customer_name: string }
    | undefined;
  if (!order) {
    res.status(404).json({ error: 'Order not found' });
    return;
  }

  db.prepare(`UPDATE orders SET status = ?, updated_at = datetime('now') WHERE id = ?`).run(status, orderId);

  writeAuditLog({
    actorId: req.user!.id,
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'ORDER_STATUS_UPDATED',
    resource: order.order_number,
    details: `Order ${order.order_number} status updated to ${status}`,
    ipAddress: getClientIp(req),
  });

  broadcastWs('order:updated', {
    id: order.id,
    orderNumber: order.order_number,
    status,
    customerName: order.customer_name,
    message: `Order ${order.order_number} is now ${status.toUpperCase()}.`,
  });

  res.json({ ok: true, orderNumber: order.order_number, status });
});

// =========================================================
// API Routes: Direct WhatsApp Support (03006316551 & 6166551)
// =========================================================
app.post('/api/support/whatsapp', optionalAuth, async (req: AuthedRequest, res) => {
  engagementEventsWindow++;
  const customerName = String(req.body?.customerName || '').trim();
  const customerPhone = String(req.body?.customerPhone || '').trim();
  const targetLine = String(req.body?.targetLine || 'both');
  const orderNumber = req.body?.orderNumber ? String(req.body.orderNumber).trim() : null;
  const message = String(req.body?.message || '').trim();

  if (!customerName || !customerPhone || !message) {
    res.status(400).json({ error: 'Name, phone number, and support query message are required' });
    return;
  }

  const result = await dispatchWhatsAppMessage({
    customerName,
    customerPhone,
    targetLine,
    orderNumber,
    message,
    actorId: req.user?.id || null,
    actorEmail: req.user?.email || customerPhone,
    actorRole: req.user?.role || 'customer',
    ipAddress: getClientIp(req),
    ticketPrefix: 'WA',
  });

  res.status(201).json(result);
});

app.get('/api/support/tickets', requireAuth, requireRole(['admin', 'manager']), (_req, res) => {
  const tickets = db.prepare('SELECT * FROM support_messages ORDER BY id DESC LIMIT 100').all();
  res.json({ tickets });
});

// =========================================================
// API Routes: Discounts & Promo Codes
// =========================================================
app.get('/api/discounts/active', (_req, res) => {
  const rows = db
    .prepare('SELECT id, code, description, discount_type, value, min_order_pkr, expires_at FROM discounts WHERE active = 1 ORDER BY id DESC')
    .all();
  res.json({ discounts: rows });
});

app.post('/api/discounts/validate', (req, res) => {
  const code = String(req.body?.code || '');
  const subtotalPkr = Math.max(0, Number(req.body?.subtotalPkr) || 0);
  const evalResult = evaluateDiscountCode(code, subtotalPkr);
  if (!evalResult.valid) {
    res.status(400).json({ valid: false, error: evalResult.reason });
    return;
  }
  res.json({
    valid: true,
    code: evalResult.code,
    discountType: evalResult.discountType,
    value: evalResult.value,
    discountPkr: evalResult.discountPkr,
    finalTotalPkr: Math.max(100, subtotalPkr - evalResult.discountPkr),
    description: evalResult.description,
  });
});

app.get('/api/admin/discounts', requireAuth, requireRole(['admin', 'manager']), (_req, res) => {
  const discounts = db.prepare('SELECT * FROM discounts ORDER BY id DESC').all();
  res.json({ discounts });
});

app.post('/api/admin/discounts', requireAuth, requireRole(['admin', 'manager']), (req: AuthedRequest, res) => {
  const code = String(req.body?.code || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 24);
  const description = String(req.body?.description || '').trim().slice(0, 200);
  const discountType = req.body?.discount_type === 'fixed' ? 'fixed' : 'percent';
  const value = Math.round(Number(req.body?.value));
  const minOrderPkr = Math.max(0, Math.round(Number(req.body?.min_order_pkr || 0)));
  const expiresAt = req.body?.expires_at ? String(req.body.expires_at).trim().slice(0, 40) : null;

  if (!code || !description || !Number.isFinite(value) || value <= 0) {
    res.status(400).json({ error: 'Valid promo code, description, and positive discount value are required' });
    return;
  }
  if (discountType === 'percent' && value > 90) {
    res.status(400).json({ error: 'Percentage discount cannot exceed 90%' });
    return;
  }
  if (db.prepare('SELECT id FROM discounts WHERE UPPER(code) = ?').get(code)) {
    res.status(409).json({ error: `Promo code "${code}" already exists` });
    return;
  }

  const info = db
    .prepare('INSERT INTO discounts (code, description, discount_type, value, min_order_pkr, active, expires_at) VALUES (?, ?, ?, ?, ?, 1, ?)')
    .run(code, description, discountType, value, minOrderPkr, expiresAt);

  const created = db.prepare('SELECT * FROM discounts WHERE id = ?').get(Number(info.lastInsertRowid));
  writeAuditLog({
    actorId: req.user!.id,
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'DISCOUNT_CREATED',
    resource: code,
    details: `Created ${discountType} discount ${code} (${value}${discountType === 'percent' ? '%' : ' PKR'})`,
    ipAddress: getClientIp(req),
  });
  broadcastWs('discounts:updated', { action: 'created', code });
  res.status(201).json({ discount: created });
});

app.patch('/api/admin/discounts/:id', requireAuth, requireRole(['admin', 'manager']), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM discounts WHERE id = ?').get(id) as
    | { id: number; code: string; active: number; value: number; min_order_pkr: number; description: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Discount not found' });
    return;
  }

  const active = req.body?.active !== undefined ? (req.body.active ? 1 : 0) : existing.active;
  const value = req.body?.value !== undefined ? Math.max(1, Math.round(Number(req.body.value))) : existing.value;
  const minOrderPkr =
    req.body?.min_order_pkr !== undefined ? Math.max(0, Math.round(Number(req.body.min_order_pkr))) : existing.min_order_pkr;
  const description =
    req.body?.description !== undefined ? String(req.body.description).trim().slice(0, 200) : existing.description;

  db.prepare('UPDATE discounts SET active = ?, value = ?, min_order_pkr = ?, description = ? WHERE id = ?').run(
    active,
    value,
    minOrderPkr,
    description,
    id
  );
  const updated = db.prepare('SELECT * FROM discounts WHERE id = ?').get(id);
  writeAuditLog({
    actorId: req.user!.id,
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'DISCOUNT_UPDATED',
    resource: existing.code,
    details: `Updated promo ${existing.code} (active=${active}, value=${value})`,
    ipAddress: getClientIp(req),
  });
  broadcastWs('discounts:updated', { action: 'updated', code: existing.code });
  res.json({ discount: updated });
});

app.delete('/api/admin/discounts/:id', requireAuth, requireRole(['admin']), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT id, code FROM discounts WHERE id = ?').get(id) as
    | { id: number; code: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Discount not found' });
    return;
  }
  db.prepare('DELETE FROM discounts WHERE id = ?').run(id);
  writeAuditLog({
    actorId: req.user!.id,
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'DISCOUNT_DELETED',
    resource: existing.code,
    details: `Removed discount code ${existing.code}`,
    ipAddress: getClientIp(req),
  });
  broadcastWs('discounts:updated', { action: 'deleted', code: existing.code });
  res.json({ deleted: true });
});

// =========================================================
// API Routes: Latest Announcements
// =========================================================
app.get('/api/announcements', (_req, res) => {
  const announcements = db.prepare('SELECT * FROM announcements WHERE active = 1 ORDER BY id DESC LIMIT 10').all();
  res.json({ announcements });
});

app.get('/api/admin/announcements', requireAuth, requireRole(['admin', 'manager']), (_req, res) => {
  const announcements = db.prepare('SELECT * FROM announcements ORDER BY id DESC').all();
  res.json({ announcements });
});

app.post('/api/admin/announcements', requireAuth, requireRole(['admin', 'manager']), (req: AuthedRequest, res) => {
  const title = String(req.body?.title || '').trim().slice(0, 140);
  const message = String(req.body?.message || '').trim().slice(0, 400);
  const badge = String(req.body?.badge || 'Latest').trim().slice(0, 32);
  const setAsBanner = Boolean(req.body?.setAsBanner);

  if (!title || !message) {
    res.status(400).json({ error: 'Announcement title and message are required' });
    return;
  }

  const info = db
    .prepare('INSERT INTO announcements (title, message, badge, active) VALUES (?, ?, ?, 1)')
    .run(title, message, badge || 'Latest');
  const created = db.prepare('SELECT * FROM announcements WHERE id = ?').get(Number(info.lastInsertRowid));

  if (setAsBanner) {
    const updatedCfg = updateSiteConfig({
      announcementEnabled: true,
      announcementText: `${title} — ${message}`.slice(0, 300),
    });
    broadcastWs('site:config_updated', { config: updatedCfg });
  }

  writeAuditLog({
    actorId: req.user!.id,
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'ANNOUNCEMENT_PUBLISHED',
    resource: `announcement:${info.lastInsertRowid}`,
    details: `Published announcement "${title}"`,
    ipAddress: getClientIp(req),
  });
  broadcastWs('announcements:updated', { action: 'created', title });
  res.status(201).json({ announcement: created });
});

app.patch('/api/admin/announcements/:id', requireAuth, requireRole(['admin', 'manager']), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM announcements WHERE id = ?').get(id) as
    | { id: number; title: string; active: number }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Announcement not found' });
    return;
  }
  const active = req.body?.active !== undefined ? (req.body.active ? 1 : 0) : existing.active;
  db.prepare('UPDATE announcements SET active = ? WHERE id = ?').run(active, id);
  const updated = db.prepare('SELECT * FROM announcements WHERE id = ?').get(id);
  broadcastWs('announcements:updated', { action: 'updated', id });
  res.json({ announcement: updated });
});

app.delete('/api/admin/announcements/:id', requireAuth, requireRole(['admin']), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT id, title FROM announcements WHERE id = ?').get(id) as
    | { id: number; title: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Announcement not found' });
    return;
  }
  db.prepare('DELETE FROM announcements WHERE id = ?').run(id);
  writeAuditLog({
    actorId: req.user!.id,
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'ANNOUNCEMENT_DELETED',
    resource: `announcement:${id}`,
    details: `Deleted announcement "${existing.title}"`,
    ipAddress: getClientIp(req),
  });
  broadcastWs('announcements:updated', { action: 'deleted', id });
  res.json({ deleted: true });
});

// =========================================================
// API Routes: Online Appointments (Zoom, WhatsApp, Call)
// =========================================================
app.post('/api/appointments', optionalAuth, async (req: AuthedRequest, res) => {
  engagementEventsWindow += 2;
  const customerName = String(req.body?.customerName || '').trim().slice(0, 100);
  const customerPhone = String(req.body?.customerPhone || '').trim().slice(0, 32);
  const customerEmail = req.body?.customerEmail ? String(req.body.customerEmail).trim().toLowerCase().slice(0, 120) : null;
  const channel = String(req.body?.channel || '').trim().toLowerCase();
  const preferredDate = String(req.body?.preferredDate || '').trim().slice(0, 20);
  const preferredTime = String(req.body?.preferredTime || '').trim().slice(0, 20);
  const topic = String(req.body?.topic || '').trim().slice(0, 300);

  if (!customerName || !customerPhone || !['zoom', 'whatsapp', 'call'].includes(channel) || !preferredDate || !preferredTime || !topic) {
    res.status(400).json({ error: 'Name, phone, channel (Zoom/WhatsApp/Call), preferred date, time, and topic are required' });
    return;
  }

  const appointmentRef = `APT-${Date.now().toString(36).toUpperCase()}`;
  const info = db
    .prepare(`
      INSERT INTO appointments (appointment_ref, customer_name, customer_phone, customer_email, channel, preferred_date, preferred_time, topic, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending')
    `)
    .run(appointmentRef, customerName, customerPhone, customerEmail, channel, preferredDate, preferredTime, topic);

  const channelLabel = channel === 'zoom' ? 'Zoom Video Meeting' : channel === 'whatsapp' ? 'WhatsApp Session' : 'Direct Phone Call';
  const waResult = await dispatchWhatsAppMessage({
    customerName,
    customerPhone,
    targetLine: 'both',
    orderNumber: appointmentRef,
    message: `New Online Appointment ${appointmentRef}\nChannel: ${channelLabel}\nDate & Time: ${preferredDate} at ${preferredTime}\nTopic: ${topic}`,
    actorId: req.user?.id || null,
    actorEmail: req.user?.email || customerEmail || customerPhone,
    actorRole: req.user?.role || 'customer',
    ipAddress: getClientIp(req),
    ticketPrefix: 'APT',
  });

  broadcastWs('appointment:created', {
    appointmentRef,
    customerName,
    channel,
    preferredDate,
    preferredTime,
  });

  res.status(201).json({
    appointment: {
      id: Number(info.lastInsertRowid),
      appointment_ref: appointmentRef,
      customer_name: customerName,
      customer_phone: customerPhone,
      channel,
      preferred_date: preferredDate,
      preferred_time: preferredTime,
      topic,
      status: 'pending',
    },
    whatsappDirectLinks: waResult.directLinks,
  });
});

app.get('/api/admin/appointments', requireAuth, requireRole(['admin', 'manager']), (_req, res) => {
  const appointments = db.prepare('SELECT * FROM appointments ORDER BY id DESC LIMIT 100').all();
  res.json({ appointments });
});

app.patch('/api/admin/appointments/:id', requireAuth, requireRole(['admin', 'manager']), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM appointments WHERE id = ?').get(id) as
    | { id: number; appointment_ref: string; status: string; meeting_link: string | null }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Appointment not found' });
    return;
  }

  const nextStatus = req.body?.status ? String(req.body.status).trim() : existing.status;
  if (!['pending', 'confirmed', 'completed', 'cancelled'].includes(nextStatus)) {
    res.status(400).json({ error: 'Invalid appointment status' });
    return;
  }

  let meetingLink = existing.meeting_link;
  if (req.body?.meeting_link !== undefined) {
    const rawLink = String(req.body.meeting_link || '').trim();
    if (!rawLink) {
      meetingLink = null;
    } else {
      try {
        const parsed = new URL(rawLink);
        if (parsed.protocol !== 'https:') {
          res.status(400).json({ error: 'Meeting link must start with https://' });
          return;
        }
        meetingLink = parsed.toString();
      } catch {
        res.status(400).json({ error: 'Invalid meeting link URL' });
        return;
      }
    }
  }

  db.prepare('UPDATE appointments SET status = ?, meeting_link = ? WHERE id = ?').run(nextStatus, meetingLink, id);
  const updated = db.prepare('SELECT * FROM appointments WHERE id = ?').get(id);

  writeAuditLog({
    actorId: req.user!.id,
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'APPOINTMENT_UPDATED',
    resource: existing.appointment_ref,
    details: `Appointment ${existing.appointment_ref} status -> ${nextStatus}`,
    ipAddress: getClientIp(req),
  });
  res.json({ appointment: updated });
});

// =========================================================
// API Routes: Verified Client & Product Reviews
// =========================================================
app.get('/api/reviews', (req, res) => {
  const category = String(req.query.category || 'All').trim();
  const productId = req.query.productId ? Number(req.query.productId) : null;

  const conditions: string[] = ['approved = 1'];
  const params: unknown[] = [];
  if (category && category !== 'All') {
    conditions.push('category = ?');
    params.push(category);
  }
  if (productId && Number.isFinite(productId)) {
    conditions.push('product_id = ?');
    params.push(productId);
  }

  const reviews = db
    .prepare(`SELECT * FROM product_reviews WHERE ${conditions.join(' AND ')} ORDER BY helpful_count DESC, id DESC LIMIT 60`)
    .all(...params);

  const stats = db
    .prepare('SELECT COUNT(*) as total, COALESCE(AVG(rating), 5.0) as avgRating FROM product_reviews WHERE approved = 1')
    .get() as { total: number; avgRating: number };

  const breakdown = db
    .prepare('SELECT rating, COUNT(*) as count FROM product_reviews WHERE approved = 1 GROUP BY rating')
    .all() as Array<{ rating: number; count: number }>;

  res.json({
    reviews,
    summary: {
      total: stats.total,
      avgRating: Number((stats.avgRating || 5.0).toFixed(2)),
      breakdown,
    },
  });
});

app.post('/api/reviews', optionalAuth, (req: AuthedRequest, res) => {
  engagementEventsWindow++;
  const productId = req.body?.productId ? Number(req.body.productId) : null;
  const reviewerName = String(req.body?.reviewerName || req.user?.name || '').trim().slice(0, 80);
  const city = String(req.body?.city || 'Bahawalpur').trim().slice(0, 60);
  const rating = Math.min(5, Math.max(1, Math.round(Number(req.body?.rating) || 5)));
  const headline = String(req.body?.headline || '').trim().slice(0, 120);
  const comment = String(req.body?.comment || '').trim().slice(0, 800);

  if (!reviewerName || !headline || !comment || comment.length < 10) {
    res.status(400).json({ error: 'Name, review headline, and review details (min 10 characters) are required' });
    return;
  }

  let productTitle = String(req.body?.productTitle || 'ShopKro Storefront').trim().slice(0, 140);
  let category = String(req.body?.category || 'E-Commerce').trim().slice(0, 60);
  if (productId) {
    const prod = db.prepare('SELECT id, title, category FROM products WHERE id = ?').get(productId) as
      | { id: number; title: string; category: string }
      | undefined;
    if (prod) {
      productTitle = prod.title;
      category = prod.category;
    }
  }

  const verifiedPurchase = req.user ? 1 : 0;
  const info = db
    .prepare(`
      INSERT INTO product_reviews (product_id, product_title, category, reviewer_name, city, rating, headline, comment, verified_purchase, helpful_count, approved)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 1)
    `)
    .run(productId, productTitle, category, reviewerName, city, rating, headline, comment, verifiedPurchase);

  const created = db.prepare('SELECT * FROM product_reviews WHERE id = ?').get(Number(info.lastInsertRowid));

  writeAuditLog({
    actorId: req.user?.id || null,
    actorEmail: req.user?.email || reviewerName,
    actorRole: req.user?.role || 'customer',
    action: 'REVIEW_SUBMITTED',
    resource: productTitle,
    details: `${rating}-star review submitted by ${reviewerName} (${city})`,
    ipAddress: getClientIp(req),
  });

  broadcastWs('reviews:updated', { action: 'created', productTitle, rating });
  res.status(201).json({ review: created });
});

app.post('/api/reviews/:id/helpful', (req, res) => {
  const id = Number(req.params.id);
  const info = db.prepare('UPDATE product_reviews SET helpful_count = helpful_count + 1 WHERE id = ? AND approved = 1').run(id);
  if (info.changes === 0) {
    res.status(404).json({ error: 'Review not found' });
    return;
  }
  const updated = db.prepare('SELECT id, helpful_count FROM product_reviews WHERE id = ?').get(id);
  res.json(updated);
});

app.get('/api/admin/reviews', requireAuth, requireRole(['admin', 'manager']), (_req, res) => {
  const reviews = db.prepare('SELECT * FROM product_reviews ORDER BY id DESC LIMIT 120').all();
  res.json({ reviews });
});

app.patch('/api/admin/reviews/:id', requireAuth, requireRole(['admin', 'manager']), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT id, approved, verified_purchase, product_title FROM product_reviews WHERE id = ?').get(id) as
    | { id: number; approved: number; verified_purchase: number; product_title: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Review not found' });
    return;
  }
  const approved = req.body?.approved !== undefined ? (req.body.approved ? 1 : 0) : existing.approved;
  const verifiedPurchase =
    req.body?.verified_purchase !== undefined ? (req.body.verified_purchase ? 1 : 0) : existing.verified_purchase;
  db.prepare('UPDATE product_reviews SET approved = ?, verified_purchase = ? WHERE id = ?').run(approved, verifiedPurchase, id);
  const updated = db.prepare('SELECT * FROM product_reviews WHERE id = ?').get(id);
  writeAuditLog({
    actorId: req.user!.id,
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'REVIEW_MODERATED',
    resource: `review:${id}`,
    details: `Review on "${existing.product_title}" approved=${approved}, verified=${verifiedPurchase}`,
    ipAddress: getClientIp(req),
  });
  broadcastWs('reviews:updated', { action: 'moderated', id });
  res.json({ review: updated });
});

app.delete('/api/admin/reviews/:id', requireAuth, requireRole(['admin']), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const info = db.prepare('DELETE FROM product_reviews WHERE id = ?').run(id);
  if (info.changes === 0) {
    res.status(404).json({ error: 'Review not found' });
    return;
  }
  writeAuditLog({
    actorId: req.user!.id,
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'REVIEW_DELETED',
    resource: `review:${id}`,
    details: `Removed review #${id}`,
    ipAddress: getClientIp(req),
  });
  broadcastWs('reviews:updated', { action: 'deleted', id });
  res.json({ deleted: true });
});

// =========================================================
// API Routes: Privacy-Safe Live Order & Appointment Tracker
// =========================================================
app.get('/api/track', (req, res) => {
  const ref = String(req.query.ref || '').trim().toUpperCase();
  if (!ref || ref.length < 4) {
    res.status(400).json({ error: 'Enter a valid Order (e.g. SK-1042) or Appointment (APT-...) reference' });
    return;
  }

  if (ref.startsWith('APT-')) {
    const apt = db
      .prepare('SELECT appointment_ref, customer_name, channel, preferred_date, preferred_time, topic, status, meeting_link, created_at FROM appointments WHERE UPPER(appointment_ref) = ?')
      .get(ref) as
      | {
          appointment_ref: string;
          customer_name: string;
          channel: string;
          preferred_date: string;
          preferred_time: string;
          topic: string;
          status: string;
          meeting_link: string | null;
          created_at: string;
        }
      | undefined;

    if (!apt) {
      res.status(404).json({ error: `No appointment found for reference ${ref}` });
      return;
    }

    const firstInitial = apt.customer_name.split(' ')[0] || 'Client';
    res.json({
      type: 'appointment',
      reference: apt.appointment_ref,
      customerFirstName: firstInitial,
      channel: apt.channel,
      preferredDate: apt.preferred_date,
      preferredTime: apt.preferred_time,
      topic: apt.topic,
      status: apt.status,
      meetingLink: apt.status === 'confirmed' ? apt.meeting_link : null,
      createdAt: apt.created_at,
    });
    return;
  }

  const ord = db
    .prepare('SELECT order_number, customer_name, city, payment_method, payment_last4, promo_code, discount_pkr, items_json, total_pkr, status, whatsapp_dispatch_status, created_at, updated_at FROM orders WHERE UPPER(order_number) = ?')
    .get(ref) as
    | {
        order_number: string;
        customer_name: string;
        city: string;
        payment_method: string;
        payment_last4: string | null;
        promo_code: string | null;
        discount_pkr: number | null;
        items_json: string;
        total_pkr: number;
        status: string;
        whatsapp_dispatch_status: string | null;
        created_at: string;
        updated_at: string;
      }
    | undefined;

  if (!ord) {
    res.status(404).json({ error: `No order found for reference ${ref}` });
    return;
  }

  let itemsSummary: Array<{ title: string; qty: number; price_pkr: number }> = [];
  try {
    itemsSummary = JSON.parse(ord.items_json);
  } catch {
    itemsSummary = [];
  }

  res.json({
    type: 'order',
    reference: ord.order_number,
    customerFirstName: ord.customer_name.split(' ')[0] || 'Customer',
    city: ord.city,
    paymentMethod: ord.payment_method,
    paymentLast4: ord.payment_last4 || '****',
    promoCode: ord.promo_code,
    discountPkr: ord.discount_pkr || 0,
    items: itemsSummary,
    totalPkr: ord.total_pkr,
    status: ord.status,
    whatsappStatus: ord.whatsapp_dispatch_status,
    createdAt: ord.created_at,
    updatedAt: ord.updated_at,
  });
});

// =========================================================
// API Routes: FAQs, Newsletter Subscribers & Admin CSV Exports
// =========================================================
app.get('/api/faqs', (_req, res) => {
  const faqs = db.prepare('SELECT * FROM faqs WHERE active = 1 ORDER BY sort_order ASC, id ASC').all();
  res.json({ faqs });
});

app.get('/api/admin/faqs', requireAuth, requireRole(['admin', 'manager']), (_req, res) => {
  const faqs = db.prepare('SELECT * FROM faqs ORDER BY sort_order ASC, id ASC').all();
  res.json({ faqs });
});

app.post('/api/admin/faqs', requireAuth, requireRole(['admin', 'manager']), (req: AuthedRequest, res) => {
  const category = String(req.body?.category || 'General').trim().slice(0, 60);
  const question = String(req.body?.question || '').trim().slice(0, 240);
  const answer = String(req.body?.answer || '').trim().slice(0, 1200);
  const sortOrder = Math.max(0, Math.round(Number(req.body?.sort_order ?? 10)));

  if (!question || !answer) {
    res.status(400).json({ error: 'FAQ question and answer are required' });
    return;
  }

  const info = db
    .prepare('INSERT INTO faqs (category, question, answer, sort_order, active) VALUES (?, ?, ?, ?, 1)')
    .run(category || 'General', question, answer, sortOrder);
  const created = db.prepare('SELECT * FROM faqs WHERE id = ?').get(Number(info.lastInsertRowid));
  writeAuditLog({
    actorId: req.user!.id,
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'FAQ_CREATED',
    resource: `faq:${info.lastInsertRowid}`,
    details: `Published FAQ "${question.slice(0, 80)}"`,
    ipAddress: getClientIp(req),
  });
  broadcastWs('faqs:updated', { action: 'created' });
  res.status(201).json({ faq: created });
});

app.patch('/api/admin/faqs/:id', requireAuth, requireRole(['admin', 'manager']), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM faqs WHERE id = ?').get(id) as
    | { id: number; active: number; question: string; answer: string; category: string; sort_order: number }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'FAQ not found' });
    return;
  }
  const active = req.body?.active !== undefined ? (req.body.active ? 1 : 0) : existing.active;
  const question = req.body?.question !== undefined ? String(req.body.question).trim().slice(0, 240) : existing.question;
  const answer = req.body?.answer !== undefined ? String(req.body.answer).trim().slice(0, 1200) : existing.answer;
  const category = req.body?.category !== undefined ? String(req.body.category).trim().slice(0, 60) : existing.category;
  db.prepare('UPDATE faqs SET active = ?, question = ?, answer = ?, category = ? WHERE id = ?').run(
    active,
    question,
    answer,
    category,
    id
  );
  const updated = db.prepare('SELECT * FROM faqs WHERE id = ?').get(id);
  broadcastWs('faqs:updated', { action: 'updated', id });
  res.json({ faq: updated });
});

app.delete('/api/admin/faqs/:id', requireAuth, requireRole(['admin']), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const info = db.prepare('DELETE FROM faqs WHERE id = ?').run(id);
  if (info.changes === 0) {
    res.status(404).json({ error: 'FAQ not found' });
    return;
  }
  broadcastWs('faqs:updated', { action: 'deleted', id });
  res.json({ deleted: true });
});

app.post('/api/newsletter', (req, res) => {
  engagementEventsWindow++;
  const email = String(req.body?.email || '').trim().toLowerCase().slice(0, 140);
  const city = req.body?.city ? String(req.body.city).trim().slice(0, 60) : null;
  if (!email || !email.includes('@') || !email.includes('.')) {
    res.status(400).json({ error: 'Please enter a valid email address' });
    return;
  }
  const existing = db.prepare('SELECT id FROM newsletter_subscribers WHERE email = ?').get(email);
  if (!existing) {
    db.prepare('INSERT INTO newsletter_subscribers (email, city, source) VALUES (?, ?, ?)').run(
      email,
      city,
      'storefront'
    );
  }
  res.status(201).json({
    subscribed: true,
    email,
    promoCode: 'SHOPKRO10',
    message: 'Subscribed! Use code SHOPKRO10 at checkout for 10% OFF orders PKR 5,000+.',
  });
});

app.get('/api/admin/subscribers', requireAuth, requireRole(['admin', 'manager']), (_req, res) => {
  const subscribers = db.prepare('SELECT * FROM newsletter_subscribers ORDER BY id DESC LIMIT 200').all();
  res.json({ subscribers });
});

app.get('/api/admin/subscribers/export', requireAuth, requireRole(['admin', 'manager']), (_req, res) => {
  const rows = db
    .prepare('SELECT id, email, city, source, created_at FROM newsletter_subscribers ORDER BY id DESC')
    .all() as Array<Record<string, unknown>>;
  const headers = ['id', 'email', 'city', 'source', 'created_at'];
  const lines = [headers.join(',')];
  for (const r of rows) {
    lines.push(headers.map((h) => escapeCsvCell(r[h])).join(','));
  }
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="shopkro-subscribers.csv"');
  res.send(lines.join('\n'));
});

app.get('/api/admin/orders/export', requireAuth, requireRole(['admin', 'manager', 'analyst']), (req: AuthedRequest, res) => {
  const rows = db
    .prepare(
      'SELECT order_number, customer_name, customer_email, customer_phone, city, payment_method, payment_last4, promo_code, discount_pkr, total_pkr, status, whatsapp_dispatch_status, created_at FROM orders ORDER BY id DESC'
    )
    .all() as Array<Record<string, unknown>>;
  const headers = [
    'order_number',
    'customer_name',
    'customer_email',
    'customer_phone',
    'city',
    'payment_method',
    'payment_last4',
    'promo_code',
    'discount_pkr',
    'total_pkr',
    'status',
    'whatsapp_dispatch_status',
    'created_at',
  ];
  const lines = [headers.join(',')];
  for (const r of rows) {
    lines.push(headers.map((h) => escapeCsvCell(r[h])).join(','));
  }
  writeAuditLog({
    actorId: req.user!.id,
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'ORDERS_EXPORTED_CSV',
    resource: 'orders.csv',
    details: `Exported ${rows.length} order records`,
    ipAddress: getClientIp(req),
  });
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="shopkro-orders-report.csv"');
  res.send(lines.join('\n'));
});

// =========================================================
// API Routes: Privacy Compliance (GDPR / PDPA)
// =========================================================
app.post('/api/privacy/consent', requireAuth, (req: AuthedRequest, res) => {
  const now = new Date().toISOString();
  db.prepare('UPDATE users SET privacy_consent_at = ? WHERE id = ?').run(now, req.user!.id);
  writeAuditLog({
    actorId: req.user!.id,
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'PRIVACY_CONSENT_UPDATED',
    resource: `user:${req.user!.id}`,
    details: 'User recorded explicit data privacy consent',
    ipAddress: getClientIp(req),
  });
  res.json({ privacy_consent_at: now });
});

app.get('/api/privacy/export', requireAuth, (req: AuthedRequest, res) => {
  const user = db
    .prepare('SELECT id, email, name, role, mfa_enabled, privacy_consent_at, created_at FROM users WHERE id = ?')
    .get(req.user!.id);
  const orders = db
    .prepare('SELECT order_number, city, payment_method, payment_last4, items_json, total_pkr, status, created_at FROM orders WHERE user_id = ? OR customer_email = ?')
    .all(req.user!.id, req.user!.email);

  writeAuditLog({
    actorId: req.user!.id,
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'PRIVACY_DATA_EXPORTED',
    resource: `user:${req.user!.id}`,
    details: 'User downloaded personal data portability archive',
    ipAddress: getClientIp(req),
  });

  res.json({ exportedAt: new Date().toISOString(), profile: user, orders });
});

app.delete('/api/privacy/account', requireAuth, (req: AuthedRequest, res) => {
  const userId = req.user!.id;
  const email = req.user!.email;
  const role = req.user!.role;

  db.transaction(() => {
    db.prepare(`UPDATE orders SET customer_name = 'Anonymized User', customer_email = 'redacted@privacy.local', customer_phone = 'REDACTED', shipping_address = 'REDACTED' WHERE user_id = ?`).run(userId);
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM users WHERE id = ?').run(userId);
  })();

  writeAuditLog({
    actorId: null,
    actorEmail: email,
    actorRole: role,
    action: 'PRIVACY_ACCOUNT_DELETED',
    resource: `user:${userId}`,
    details: 'User invoked right-to-erasure; account removed and order PII anonymized',
    ipAddress: getClientIp(req),
  });

  res.json({ deleted: true });
});

// =========================================================
// API Routes: Real-Time Analytics, Date Filter, CSV Export
// =========================================================
app.get('/api/analytics/summary', requireAuth, requireRole(['admin', 'manager', 'analyst']), (req: AuthedRequest, res) => {
  const from = String(req.query.from || new Date(Date.now() - 30 * 86400_000).toISOString());
  const to = String(req.query.to || new Date(Date.now() + 86400_000).toISOString());

  const series = db
    .prepare('SELECT * FROM telemetry_metrics WHERE datetime(recorded_at) >= datetime(?) AND datetime(recorded_at) <= datetime(?) ORDER BY datetime(recorded_at) ASC')
    .all(from, to) as Array<{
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
    }>;

  const orderTotals = db
    .prepare('SELECT COUNT(*) as totalOrders, COALESCE(SUM(total_pkr), 0) as totalRevenuePkr FROM orders WHERE datetime(created_at) >= datetime(?) AND datetime(created_at) <= datetime(?)')
    .get(from, to) as { totalOrders: number; totalRevenuePkr: number };

  const liveP50 = computePercentile(latencyBuffer, 50);
  const liveP95 = computePercentile(latencyBuffer, 95);
  const liveP99 = computePercentile(latencyBuffer, 99);

  const avgEngagement =
    series.length > 0
      ? Math.round(series.reduce((s, r) => s + r.engagement_events, 0) / series.length)
      : engagementEventsWindow;

  res.json({
    range: { from, to },
    kpis: {
      totalRevenuePkr: orderTotals.totalRevenuePkr,
      totalOrders: orderTotals.totalOrders,
      liveP50Ms: liveP50,
      liveP95Ms: liveP95,
      liveP99Ms: liveP99,
      activeWsClients: wsClients.size,
      avgDailyEngagement: avgEngagement,
      peakConcurrentRequests,
      dbJournalMode: db.pragma('journal_mode', { simple: true }),
    },
    series,
  });
});

function escapeCsvCell(val: unknown): string {
  const s = String(val ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

app.get('/api/analytics/export', requireAuth, requireRole(['admin', 'manager', 'analyst']), (req: AuthedRequest, res) => {
  const from = String(req.query.from || new Date(Date.now() - 30 * 86400_000).toISOString());
  const to = String(req.query.to || new Date(Date.now() + 86400_000).toISOString());

  const rows = db
    .prepare('SELECT recorded_at, p50_latency_ms, p95_latency_ms, p99_latency_ms, active_users, engagement_events, orders_count, error_rate_pct, concurrent_requests FROM telemetry_metrics WHERE datetime(recorded_at) >= datetime(?) AND datetime(recorded_at) <= datetime(?) ORDER BY datetime(recorded_at) ASC')
    .all(from, to) as Array<Record<string, unknown>>;

  const headers = [
    'recorded_at',
    'p50_latency_ms',
    'p95_latency_ms',
    'p99_latency_ms',
    'active_users',
    'engagement_events',
    'orders_count',
    'error_rate_pct',
    'concurrent_requests',
  ];

  const lines = [headers.join(',')];
  for (const row of rows) {
    lines.push(headers.map((h) => escapeCsvCell(row[h])).join(','));
  }

  writeAuditLog({
    actorId: req.user!.id,
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'REPORT_EXPORTED',
    resource: 'analytics.csv',
    details: `Exported ${rows.length} telemetry rows (${from.slice(0, 10)} to ${to.slice(0, 10)})`,
    ipAddress: getClientIp(req),
  });

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="shopkro-analytics-report.csv"');
  res.send(lines.join('\n'));
});

// =========================================================
// API Routes: Automated Alerts, Webhooks, RBAC & Audit Logs
// =========================================================
app.get('/api/alerts', requireAuth, requireRole(['admin', 'manager', 'analyst']), (_req, res) => {
  const rules = db.prepare('SELECT * FROM alert_rules ORDER BY id ASC').all();
  const incidents = db.prepare('SELECT * FROM alert_incidents ORDER BY id DESC LIMIT 50').all();
  res.json({ rules, incidents });
});

app.post('/api/alerts/rules', requireAuth, requireRole(['admin', 'manager']), async (req: AuthedRequest, res) => {
  const id = req.body?.id ? Number(req.body.id) : null;
  const threshold = Number(req.body?.threshold);
  const enabled = req.body?.enabled !== undefined ? (req.body.enabled ? 1 : 0) : 1;
  const webhookUrlRaw = req.body?.webhookUrl ? String(req.body.webhookUrl).trim() : null;

  if (webhookUrlRaw) {
    const check = await validateWebhookUrl(webhookUrlRaw);
    if (!check.valid) {
      res.status(400).json({ error: `Webhook URL rejected: ${check.reason}` });
      return;
    }
  }

  if (id) {
    if (!Number.isFinite(threshold) || threshold <= 0) {
      res.status(400).json({ error: 'Valid positive threshold required' });
      return;
    }
    db.prepare('UPDATE alert_rules SET threshold = ?, enabled = ?, webhook_url = ? WHERE id = ?').run(
      threshold,
      enabled,
      webhookUrlRaw,
      id
    );
    writeAuditLog({
      actorId: req.user!.id,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'ALERT_RULE_UPDATED',
      resource: `rule:${id}`,
      details: `Threshold=${threshold}, enabled=${enabled}, webhook=${webhookUrlRaw ? 'configured' : 'none'}`,
      ipAddress: getClientIp(req),
    });
    res.json({ ok: true });
    return;
  }

  const name = String(req.body?.name || '').trim();
  const metricKey = String(req.body?.metricKey || 'p95_latency_ms');
  if (!name || !Number.isFinite(threshold) || threshold <= 0) {
    res.status(400).json({ error: 'Rule name and positive threshold required' });
    return;
  }

  const info = db
    .prepare(`INSERT INTO alert_rules (name, metric_key, operator, threshold, enabled, webhook_url) VALUES (?, ?, 'gt', ?, ?, ?)`)
    .run(name, metricKey, threshold, enabled, webhookUrlRaw);

  writeAuditLog({
    actorId: req.user!.id,
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'ALERT_RULE_CREATED',
    resource: `rule:${info.lastInsertRowid}`,
    details: `Created rule "${name}" (${metricKey} > ${threshold})`,
    ipAddress: getClientIp(req),
  });

  res.status(201).json({ id: Number(info.lastInsertRowid) });
});

app.post('/api/alerts/test-breach', requireAuth, requireRole(['admin', 'manager']), async (req: AuthedRequest, res) => {
  const ruleId = Number(req.body?.ruleId || 1);
  const rule = db.prepare('SELECT * FROM alert_rules WHERE id = ?').get(ruleId) as
    | { id: number; name: string; metric_key: string; threshold: number; webhook_url: string | null }
    | undefined;

  if (!rule) {
    res.status(404).json({ error: 'Alert rule not found' });
    return;
  }

  const simulatedObserved = Number((rule.threshold * 1.28).toFixed(2));
  const result = await triggerWebhookForIncident(rule, simulatedObserved, 'critical');

  writeAuditLog({
    actorId: req.user!.id,
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'WEBHOOK_TRIGGERED',
    resource: `rule:${rule.id}`,
    details: `Threshold breach evaluated (${simulatedObserved} > ${rule.threshold}); webhook status: ${result.status}`,
    ipAddress: getClientIp(req),
  });

  res.json({ ok: true, observedValue: simulatedObserved, webhookStatus: result.status, webhookResponse: result.responseText });
});

app.get('/api/admin/users', requireAuth, requireRole(['admin']), (_req, res) => {
  const users = db
    .prepare('SELECT id, email, name, role, mfa_enabled, privacy_consent_at, created_at FROM users ORDER BY id ASC')
    .all();
  res.json({ users });
});

app.patch('/api/admin/users/:id/role', requireAuth, requireRole(['admin']), (req: AuthedRequest, res) => {
  const targetId = Number(req.params.id);
  const newRole = String(req.body?.role || '') as UserRole;
  if (!['admin', 'manager', 'analyst', 'customer'].includes(newRole)) {
    res.status(400).json({ error: 'Invalid role' });
    return;
  }

  const target = db.prepare('SELECT id, email, role FROM users WHERE id = ?').get(targetId) as
    | { id: number; email: string; role: string }
    | undefined;
  if (!target) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  db.prepare('UPDATE users SET role = ? WHERE id = ?').run(newRole, targetId);

  writeAuditLog({
    actorId: req.user!.id,
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'ROLE_UPDATED',
    resource: target.email,
    details: `Changed role from ${target.role} to ${newRole}`,
    ipAddress: getClientIp(req),
  });

  res.json({ ok: true });
});

function isSafeProductImageUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/src/assets/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

app.patch('/api/admin/site-config', requireAuth, requireRole(['admin']), (req: AuthedRequest, res) => {
  const body = (req.body || {}) as Partial<SiteConfig>;
  const patch: Partial<SiteConfig> = {};

  const strFields: Array<keyof SiteConfig> = [
    'brandName',
    'announcementText',
    'flashSaleLabel',
    'flashSaleEndsAt',
    'heroEyebrow',
    'heroTitle',
    'heroSubtitle',
    'catalogTitle',
    'catalogSubtitle',
    'whatsappPriority',
    'whatsappDesk',
    'campusAddress',
    'supportHours',
    'jazzcashTitle',
    'jazzcashNumber',
    'easypaisaTitle',
    'easypaisaNumber',
    'nayapayTitle',
    'nayapayNumber',
    'seoTitle',
    'seoDescription',
    'seoKeywords',
  ];

  for (const key of strFields) {
    if (body[key] !== undefined) {
      const val = String(body[key]).trim().slice(0, 320);
      if (val.length > 0 || key === 'announcementText' || key === 'flashSaleLabel' || key === 'flashSaleEndsAt') {
        (patch as Record<string, unknown>)[key] = val;
      }
    }
  }

  if (typeof body.announcementEnabled === 'boolean') {
    patch.announcementEnabled = body.announcementEnabled;
  }
  if (typeof body.maintenanceMode === 'boolean') {
    patch.maintenanceMode = body.maintenanceMode;
  }
  if (typeof body.flashSaleEnabled === 'boolean') {
    patch.flashSaleEnabled = body.flashSaleEnabled;
  }

  const updated = updateSiteConfig(patch);

  writeAuditLog({
    actorId: req.user!.id,
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'SITE_CONFIG_UPDATED',
    resource: 'site_config',
    details: `Updated website handles (${Object.keys(patch).join(', ') || 'none'})`,
    ipAddress: getClientIp(req),
  });

  broadcastWs('site:config_updated', { config: updated });
  res.json({ config: updated });
});

app.get('/api/admin/products', requireAuth, requireRole(['admin', 'manager']), (_req, res) => {
  const items = db.prepare('SELECT * FROM products ORDER BY id DESC').all();
  res.json({ items });
});

app.post('/api/admin/products', requireAuth, requireRole(['admin', 'manager']), (req: AuthedRequest, res) => {
  const sku = String(req.body?.sku || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 24);
  const title = String(req.body?.title || '').trim().slice(0, 140);
  const category = String(req.body?.category || 'E-Commerce').trim().slice(0, 60);
  const format = String(req.body?.format || 'Physical + Online').trim().slice(0, 60);
  const pricePkr = Math.round(Number(req.body?.price_pkr));
  const stock = Math.max(0, Math.round(Number(req.body?.stock ?? 50)));
  const instructor = String(req.body?.instructor || 'ShopKro Team').trim().slice(0, 80);
  const description = String(req.body?.description || '').trim().slice(0, 600);
  const badge = req.body?.badge ? String(req.body.badge).trim().slice(0, 40) : null;
  const imageUrl = String(
    req.body?.image_url || '/src/assets/images/product_shopify_kit_1796657335099.jpg'
  ).trim();
  const active = req.body?.active === 0 || req.body?.active === false ? 0 : 1;

  if (!sku || !title || !description || !Number.isFinite(pricePkr) || pricePkr <= 0 || pricePkr > 10_000_000) {
    res.status(400).json({ error: 'Valid SKU, title, description, and positive price (PKR) are required' });
    return;
  }

  if (!isSafeProductImageUrl(imageUrl)) {
    res.status(400).json({ error: 'Image URL must be an https:// URL or a local /src/assets/ image path' });
    return;
  }

  const existingSku = db.prepare('SELECT id FROM products WHERE sku = ?').get(sku);
  if (existingSku) {
    res.status(409).json({ error: `Product with SKU "${sku}" already exists` });
    return;
  }

  const info = db
    .prepare(`
      INSERT INTO products (sku, title, category, format, price_pkr, rating, reviews_count, instructor, description, image_url, badge, stock, active)
      VALUES (?, ?, ?, ?, ?, 5.0, 0, ?, ?, ?, ?, ?, ?)
    `)
    .run(sku, title, category, format, pricePkr, instructor, description, imageUrl, badge, stock, active);

  const created = db.prepare('SELECT * FROM products WHERE id = ?').get(Number(info.lastInsertRowid));

  writeAuditLog({
    actorId: req.user!.id,
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'PRODUCT_CREATED',
    resource: sku,
    details: `Added product "${title}" at PKR ${pricePkr.toLocaleString()} (stock ${stock})`,
    ipAddress: getClientIp(req),
  });

  broadcastWs('catalog:updated', { action: 'created', sku, title });
  res.status(201).json({ product: created });
});

app.patch('/api/admin/products/:id', requireAuth, requireRole(['admin', 'manager']), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(id) as
    | {
        id: number;
        sku: string;
        title: string;
        category: string;
        format: string;
        price_pkr: number;
        stock: number;
        instructor: string;
        description: string;
        badge: string | null;
        image_url: string;
        active: number;
      }
    | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Product not found' });
    return;
  }

  const title = req.body?.title !== undefined ? String(req.body.title).trim().slice(0, 140) : existing.title;
  const category = req.body?.category !== undefined ? String(req.body.category).trim().slice(0, 60) : existing.category;
  const format = req.body?.format !== undefined ? String(req.body.format).trim().slice(0, 60) : existing.format;
  const pricePkr =
    req.body?.price_pkr !== undefined ? Math.round(Number(req.body.price_pkr)) : existing.price_pkr;
  const stock =
    req.body?.stock !== undefined ? Math.max(0, Math.round(Number(req.body.stock))) : existing.stock;
  const instructor =
    req.body?.instructor !== undefined ? String(req.body.instructor).trim().slice(0, 80) : existing.instructor;
  const description =
    req.body?.description !== undefined ? String(req.body.description).trim().slice(0, 600) : existing.description;
  const badge =
    req.body?.badge !== undefined ? (req.body.badge ? String(req.body.badge).trim().slice(0, 40) : null) : existing.badge;
  const imageUrl =
    req.body?.image_url !== undefined ? String(req.body.image_url).trim() : existing.image_url;
  const active =
    req.body?.active !== undefined ? (req.body.active ? 1 : 0) : existing.active;

  if (!title || !description || !Number.isFinite(pricePkr) || pricePkr <= 0 || pricePkr > 10_000_000) {
    res.status(400).json({ error: 'Valid title, description, and positive price (PKR) are required' });
    return;
  }
  if (!isSafeProductImageUrl(imageUrl)) {
    res.status(400).json({ error: 'Image URL must be an https:// URL or a local /src/assets/ image path' });
    return;
  }

  db.prepare(`
    UPDATE products
    SET title = ?, category = ?, format = ?, price_pkr = ?, stock = ?, instructor = ?, description = ?, badge = ?, image_url = ?, active = ?
    WHERE id = ?
  `).run(title, category, format, pricePkr, stock, instructor, description, badge, imageUrl, active, id);

  const updated = db.prepare('SELECT * FROM products WHERE id = ?').get(id);

  writeAuditLog({
    actorId: req.user!.id,
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'PRODUCT_UPDATED',
    resource: existing.sku,
    details: `Updated "${title}" (Price: ${existing.price_pkr} -> ${pricePkr} PKR, Stock: ${stock}, Active: ${active})`,
    ipAddress: getClientIp(req),
  });

  broadcastWs('catalog:updated', { action: 'updated', sku: existing.sku, title });
  res.json({ product: updated });
});

app.delete('/api/admin/products/:id', requireAuth, requireRole(['admin']), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT id, sku, title FROM products WHERE id = ?').get(id) as
    | { id: number; sku: string; title: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Product not found' });
    return;
  }

  db.prepare('DELETE FROM products WHERE id = ?').run(id);

  writeAuditLog({
    actorId: req.user!.id,
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'PRODUCT_DELETED',
    resource: existing.sku,
    details: `Removed product "${existing.title}" (${existing.sku})`,
    ipAddress: getClientIp(req),
  });

  broadcastWs('catalog:updated', { action: 'deleted', sku: existing.sku, title: existing.title });
  res.json({ deleted: true });
});

app.post('/api/admin/catalog/bulk-price', requireAuth, requireRole(['admin']), (req: AuthedRequest, res) => {
  const category = String(req.body?.category || 'All').trim();
  const pct = Number(req.body?.percentage);

  if (!Number.isFinite(pct) || pct < -80 || pct > 200 || pct === 0) {
    res.status(400).json({ error: 'Percentage must be between -80% and +200% (non-zero)' });
    return;
  }

  const multiplier = 1 + pct / 100;
  const info =
    category === 'All'
      ? db.prepare('UPDATE products SET price_pkr = MAX(100, ROUND(price_pkr * ? / 10.0) * 10)').run(multiplier)
      : db
          .prepare('UPDATE products SET price_pkr = MAX(100, ROUND(price_pkr * ? / 10.0) * 10) WHERE category = ?')
          .run(multiplier, category);

  writeAuditLog({
    actorId: req.user!.id,
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'CATALOG_BULK_PRICE_ADJUSTED',
    resource: category,
    details: `Adjusted prices by ${pct > 0 ? '+' : ''}${pct}% across ${info.changes} products (${category})`,
    ipAddress: getClientIp(req),
  });

  broadcastWs('catalog:updated', { action: 'bulk_price', category, pct });
  res.json({ ok: true, updatedCount: info.changes });
});

app.get('/api/audit-logs', requireAuth, requireRole(['admin', 'analyst']), (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  const action = String(req.query.action || 'All');

  const conditions: string[] = ['1=1'];
  const params: unknown[] = [];

  if (q) {
    conditions.push('(LOWER(actor_email) LIKE ? OR LOWER(resource) LIKE ? OR LOWER(details) LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like);
  }
  if (action && action !== 'All') {
    conditions.push('action = ?');
    params.push(action);
  }

  const logs = db
    .prepare(`SELECT * FROM audit_logs WHERE ${conditions.join(' AND ')} ORDER BY id DESC LIMIT 150`)
    .all(...params);

  res.json({ logs });
});

// =========================================================
// Periodic Real-Time Telemetry Snapshot & Threshold Monitor
// =========================================================
setInterval(() => {
  const p50 = computePercentile(latencyBuffer, 50);
  const p95 = computePercentile(latencyBuffer, 95);
  const p99 = computePercentile(latencyBuffer, 99);
  const errRate =
    totalRequestsWindow > 0 ? Number(((errorRequestsWindow / totalRequestsWindow) * 100).toFixed(2)) : 0;

  if (wsClients.size > 0) {
    broadcastWs('telemetry:tick', {
      recorded_at: new Date().toISOString(),
      p50_latency_ms: p50,
      p95_latency_ms: p95,
      p99_latency_ms: p99,
      active_users: Math.max(1, wsClients.size),
      engagement_events: engagementEventsWindow,
      error_rate_pct: errRate,
      concurrent_requests: Math.max(1, activeConcurrentRequests, peakConcurrentRequests),
    });
  }

  // Evaluate automated threshold breach rules against real measured metrics
  const rules = db.prepare('SELECT * FROM alert_rules WHERE enabled = 1').all() as Array<{
    id: number;
    name: string;
    metric_key: string;
    threshold: number;
    webhook_url: string | null;
    last_triggered_at: string | null;
  }>;

  for (const rule of rules) {
    const val =
      rule.metric_key === 'p95_latency_ms'
        ? p95
        : rule.metric_key === 'error_rate_pct'
          ? errRate
          : activeConcurrentRequests;
    if (val > rule.threshold) {
      const recentlyTriggered =
        rule.last_triggered_at && Date.now() - new Date(rule.last_triggered_at).getTime() < 60_000;
      if (!recentlyTriggered) {
        void triggerWebhookForIncident(rule, val, 'critical');
      }
    }
  }

  totalRequestsWindow = 0;
  errorRequestsWindow = 0;
}, 5000);

// =========================================================
// SEO Routes: robots.txt & sitemap.xml
// =========================================================
app.get('/robots.txt', (req, res) => {
  const baseUrl = (process.env.APP_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
  res.type('text/plain').send(`User-agent: *\nAllow: /\nDisallow: /admin\nSitemap: ${baseUrl}/sitemap.xml\n`);
});

app.get('/sitemap.xml', (req, res) => {
  const baseUrl = (process.env.APP_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
  const nowDate = new Date().toISOString().slice(0, 10);
  res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${baseUrl}/</loc>
    <lastmod>${nowDate}</lastmod>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
  </url>
</urlset>`);
});

// =========================================================
// API 404 & JSON Error Middleware (Prevents HTML Fallback on /api/*)
// =========================================================
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found' });
});

app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
  if (req.path.startsWith('/api') || req.originalUrl.startsWith('/api')) {
    const status =
      typeof err === 'object' &&
      err !== null &&
      'status' in err &&
      typeof (err as { status: unknown }).status === 'number'
        ? (err as { status: number }).status
        : 500;
    const message = err instanceof Error ? err.message : 'Unexpected server error';
    if (!res.headersSent) {
      res.status(status).json({ error: message });
    }
    return;
  }
  next(err);
});

// =========================================================
// Vite Dev Middleware / Static Production Mount
// =========================================================
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`ShopKro full-stack server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start ShopKro server:', err);
  process.exit(1);
});
