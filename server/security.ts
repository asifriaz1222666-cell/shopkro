import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';

const RECEIPTS_DIR = path.resolve(process.cwd(), 'data', 'receipts');
if (!fs.existsSync(RECEIPTS_DIR)) {
  fs.mkdirSync(RECEIPTS_DIR, { recursive: true });
}

// Ephemeral RSA-2048 keypair for client-to-server payment envelope encryption
const { publicKey: rsaPublicKey, privateKey: rsaPrivateKey } = crypto.generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});

// Server-side at-rest encryption key and webhook HMAC secret (in-memory fallback if env not set)
const AT_REST_KEY = crypto
  .createHash('sha256')
  .update(process.env.PAYMENT_MASTER_KEY || crypto.randomBytes(32))
  .digest();

const WEBHOOK_SIGNING_SECRET =
  process.env.WEBHOOK_SIGNING_SECRET || crypto.randomBytes(32).toString('hex');

export function getPublicKeyPem(): string {
  return rsaPublicKey;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function generateSessionToken(): { raw: string; hash: string } {
  const raw = crypto.randomBytes(32).toString('hex');
  return { raw, hash: hashToken(raw) };
}

export interface EncryptedPaymentEnvelope {
  encryptedKey: string; // base64 RSA-OAEP(SHA-256) encrypted 32-byte AES key
  iv: string;           // base64 12-byte GCM IV
  ciphertext: string;   // base64 AES-256-GCM ciphertext (includes 16-byte auth tag at end)
  algorithm?: string;
}

export interface DecryptedPaymentPayload {
  method: 'jazzcash' | 'easypaisa' | 'nayapay';
  senderName?: string;
  walletNumber: string;
  transactionId?: string;
  timestamp: string;
}

export function decryptPaymentEnvelope(envelope: EncryptedPaymentEnvelope): DecryptedPaymentPayload {
  if (!envelope?.encryptedKey || !envelope?.iv || !envelope?.ciphertext) {
    throw new Error('Missing encrypted payment envelope fields');
  }

  const aesKey = crypto.privateDecrypt(
    {
      key: rsaPrivateKey,
      padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
      oaepHash: 'sha256',
    },
    Buffer.from(envelope.encryptedKey, 'base64')
  );

  if (aesKey.length !== 32) {
    throw new Error('Invalid AES session key length');
  }

  const iv = Buffer.from(envelope.iv, 'base64');
  const combined = Buffer.from(envelope.ciphertext, 'base64');
  if (combined.length < 17) {
    throw new Error('Malformed encrypted payment payload');
  }

  // WebCrypto AES-GCM appends the 16-byte authentication tag to the ciphertext
  const authTag = combined.subarray(combined.length - 16);
  const encryptedData = combined.subarray(0, combined.length - 16);

  const decipher = crypto.createDecipheriv('aes-256-gcm', aesKey, iv);
  decipher.setAuthTag(authTag);

  const decrypted = Buffer.concat([decipher.update(encryptedData), decipher.final()]).toString('utf8');
  return JSON.parse(decrypted) as DecryptedPaymentPayload;
}

export function sealPaymentDigestAtRest(sanitizedRecord: Record<string, unknown>): {
  encryptedBlob: string;
  digest: string;
} {
  const json = JSON.stringify(sanitizedRecord);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', AT_REST_KEY, iv);
  const enc = Buffer.concat([cipher.update(json, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  const encryptedBlob = JSON.stringify({
    v: 1,
    alg: 'AES-256-GCM',
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    data: enc.toString('base64'),
  });
  const digest = crypto.createHash('sha256').update(json).digest('hex');
  return { encryptedBlob, digest };
}

// =========================================================
// RFC 6238 TOTP Multi-Factor Authentication (Pure Node Crypto)
// =========================================================
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function generateTotpSecret(bytes = 20): string {
  const buf = crypto.randomBytes(bytes);
  let bits = 0;
  let value = 0;
  let output = '';
  for (let i = 0; i < buf.length; i++) {
    value = (value << 8) | buf[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

function decodeBase32(input: string): Buffer {
  const cleaned = input.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (let i = 0; i < cleaned.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(cleaned[i]);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export function generateTotpCode(secret: string, timeStepOffset = 0): string {
  const key = decodeBase32(secret);
  const counter = Math.floor(Date.now() / 1000 / 30) + timeStepOffset;
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeBigUInt64BE(BigInt(counter));
  const hmac = crypto.createHmac('sha1', key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(binary % 1_000_000).padStart(6, '0');
}

export function verifyTotpCode(secret: string, code: string): boolean {
  const normalized = code.replace(/\s+/g, '');
  if (!/^\d{6}$/.test(normalized)) return false;
  for (let offset = -1; offset <= 1; offset++) {
    const candidate = generateTotpCode(secret, offset);
    if (crypto.timingSafeEqual(Buffer.from(candidate), Buffer.from(normalized))) {
      return true;
    }
  }
  return false;
}

export function buildOtpAuthUri(email: string, secret: string): string {
  const label = encodeURIComponent(`ShopKro:${email}`);
  const issuer = encodeURIComponent('ShopKro');
  return `otpauth://totp/${label}?secret=${secret}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`;
}

export function generateBackupCodes(count = 6): { plain: string[]; hashes: string[] } {
  const plain: string[] = [];
  const hashes: string[] = [];
  for (let i = 0; i < count; i++) {
    const code = crypto.randomBytes(4).toString('hex').toUpperCase();
    const formatted = `${code.slice(0, 4)}-${code.slice(4)}`;
    plain.push(formatted);
    hashes.push(hashToken(formatted));
  }
  return { plain, hashes };
}

// =========================================================
// SSRF-Safe Outbound Webhook Validation & HMAC Signing
// =========================================================
function isPrivateOrBlockedIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a >= 224) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (lower === '::1' || lower === '::' || lower.startsWith('fe80:') || lower.startsWith('fc') || lower.startsWith('fd')) {
      return true;
    }
    if (lower.startsWith('::ffff:')) {
      return isPrivateOrBlockedIp(lower.replace('::ffff:', ''));
    }
  }
  return false;
}

export async function validateWebhookUrl(rawUrl: string): Promise<{ valid: boolean; reason?: string; parsed?: URL }> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { valid: false, reason: 'Invalid URL format' };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { valid: false, reason: 'Only http and https webhook URLs are permitted' };
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal'
  ) {
    return { valid: false, reason: 'Private or internal hostnames are blocked' };
  }

  if (net.isIP(host)) {
    if (isPrivateOrBlockedIp(host)) {
      return { valid: false, reason: 'Loopback and private IP addresses are blocked' };
    }
    return { valid: true, parsed };
  }

  try {
    const records = await dns.lookup(host, { all: true });
    if (!records.length) {
      return { valid: false, reason: 'Webhook hostname could not be resolved' };
    }
    for (const rec of records) {
      if (isPrivateOrBlockedIp(rec.address)) {
        return { valid: false, reason: 'Webhook resolves to a private or loopback network' };
      }
    }
    return { valid: true, parsed };
  } catch {
    return { valid: false, reason: 'DNS resolution failed for webhook hostname' };
  }
}

export function signWebhookPayload(payloadJson: string, timestamp: string): string {
  return crypto
    .createHmac('sha256', WEBHOOK_SIGNING_SECRET)
    .update(`${timestamp}.${payloadJson}`)
    .digest('hex');
}

// =========================================================
// Payment Receipt Proof Validation (Magic-Byte & Confined Storage)
// =========================================================
const MAX_RECEIPT_BYTES = 5 * 1024 * 1024; // 5 MB

function detectReceiptMagic(buf: Buffer): { ext: string; mime: string } | null {
  if (buf.length < 12) return null;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { ext: 'png', mime: 'image/png' };
  }
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }
  // WEBP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: 'webp', mime: 'image/webp' };
  }
  // PDF: %PDF-
  if (buf.subarray(0, 5).toString('ascii') === '%PDF-') {
    return { ext: 'pdf', mime: 'application/pdf' };
  }
  return null;
}

export function validateAndSaveReceipt(dataUrlOrBase64: string): {
  filename: string;
  mime: string;
  sha256: string;
  sizeBytes: number;
} {
  if (!dataUrlOrBase64 || typeof dataUrlOrBase64 !== 'string') {
    throw new Error('Payment receipt proof is required');
  }
  const base64Part = dataUrlOrBase64.includes(',')
    ? dataUrlOrBase64.slice(dataUrlOrBase64.indexOf(',') + 1)
    : dataUrlOrBase64;
  const cleaned = base64Part.replace(/\s+/g, '');
  if (cleaned.length > Math.ceil((MAX_RECEIPT_BYTES * 4) / 3) + 64) {
    throw new Error('Receipt file exceeds maximum allowed size of 5 MB');
  }

  const buffer = Buffer.from(cleaned, 'base64');
  if (buffer.length === 0 || buffer.length > MAX_RECEIPT_BYTES) {
    throw new Error('Receipt must be between 1 byte and 5 MB');
  }

  const detected = detectReceiptMagic(buffer);
  if (!detected) {
    throw new Error('Unsupported receipt format. Upload a valid PNG, JPG, WEBP, or PDF receipt.');
  }

  const filename = `receipt_${crypto.randomUUID()}.${detected.ext}`;
  const targetPath = path.resolve(RECEIPTS_DIR, filename);
  if (!targetPath.startsWith(RECEIPTS_DIR + path.sep)) {
    throw new Error('Invalid receipt storage path');
  }

  fs.writeFileSync(targetPath, buffer);
  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');

  return {
    filename,
    mime: detected.mime,
    sha256,
    sizeBytes: buffer.length,
  };
}

export function resolveConfinedReceiptPath(filename: string): string | null {
  if (!filename || !/^[a-zA-Z0-9._-]+$/.test(filename)) return null;
  const resolved = path.resolve(RECEIPTS_DIR, filename);
  if (!resolved.startsWith(RECEIPTS_DIR + path.sep)) return null;
  if (!fs.existsSync(resolved)) return null;
  return resolved;
}
