import { jsPDF } from 'jspdf';
import type { AnalyticsSummary } from '../types';

function pemToArrayBuffer(pem: string): ArrayBuffer {
  const b64 = pem
    .replace(/-----BEGIN PUBLIC KEY-----/g, '')
    .replace(/-----END PUBLIC KEY-----/g, '')
    .replace(/\s+/g, '');
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export interface PaymentEnvelopeInput {
  method: 'jazzcash' | 'easypaisa' | 'nayapay';
  senderName?: string;
  walletNumber: string;
  transactionId?: string;
}

export async function encryptPaymentPayload(
  publicKeyPem: string,
  payload: PaymentEnvelopeInput
): Promise<{
  encryptedKey: string;
  iv: string;
  ciphertext: string;
  algorithm: string;
}> {
  const spkiBuffer = pemToArrayBuffer(publicKeyPem);
  const rsaKey = await crypto.subtle.importKey(
    'spki',
    spkiBuffer,
    { name: 'RSA-OAEP', hash: 'SHA-256' },
    false,
    ['encrypt']
  );

  const aesKey = await crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt']
  );

  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(
    JSON.stringify({ ...payload, timestamp: new Date().toISOString() })
  );

  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    aesKey,
    encoded
  );

  const rawAesKey = await crypto.subtle.exportKey('raw', aesKey);
  const encryptedKey = await crypto.subtle.encrypt(
    { name: 'RSA-OAEP' },
    rsaKey,
    rawAesKey
  );

  return {
    encryptedKey: arrayBufferToBase64(encryptedKey),
    iv: arrayBufferToBase64(iv.buffer),
    ciphertext: arrayBufferToBase64(ciphertext),
    algorithm: 'RSA-OAEP-256+AES-256-GCM',
  };
}

export function exportAnalyticsPdf(summary: AnalyticsSummary): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const margin = 44;
  let y = 52;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('ShopKro Performance & Latency Report', margin, y);
  y += 20;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Date Range: ${summary.range.from.slice(0, 10)} to ${summary.range.to.slice(0, 10)}   |   Generated: ${new Date().toISOString().slice(0, 19).replace('T', ' ')} UTC`,
    margin,
    y
  );
  y += 26;

  doc.setDrawColor(226, 232, 240);
  doc.line(margin, y, 550, y);
  y += 22;

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Executive Summary Metrics', margin, y);
  y += 18;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  const kpiLines = [
    `Total Revenue: PKR ${summary.kpis.totalRevenuePkr.toLocaleString()}`,
    `Total Orders: ${summary.kpis.totalOrders}`,
    `Live Latency (p50 / p95 / p99): ${summary.kpis.liveP50Ms}ms / ${summary.kpis.liveP95Ms}ms / ${summary.kpis.liveP99Ms}ms`,
    `Average Daily Engagement Events: ${summary.kpis.avgDailyEngagement}`,
    `DB Concurrency Mode: SQLite ${String(summary.kpis.dbJournalMode).toUpperCase()} (Peak Concurrent: ${summary.kpis.peakConcurrentRequests})`,
  ];
  for (const line of kpiLines) {
    doc.text(line, margin, y);
    y += 16;
  }

  y += 14;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Daily Telemetry Breakdown (Recent Sample)', margin, y);
  y += 18;

  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text('Date', margin, y);
  doc.text('Active Users', margin + 105, y);
  doc.text('Engagement', margin + 185, y);
  doc.text('p50 (ms)', margin + 265, y);
  doc.text('p95 (ms)', margin + 335, y);
  doc.text('Error %', margin + 405, y);
  doc.text('Orders', margin + 465, y);
  y += 8;
  doc.line(margin, y, 550, y);
  y += 14;

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(15, 23, 42);

  const recentRows = summary.series.slice(-20);
  for (const row of recentRows) {
    if (y > 760) {
      doc.addPage();
      y = 52;
    }
    doc.text(row.recorded_at.slice(0, 10), margin, y);
    doc.text(String(row.active_users), margin + 105, y);
    doc.text(String(row.engagement_events), margin + 185, y);
    doc.text(String(row.p50_latency_ms), margin + 265, y);
    doc.text(String(row.p95_latency_ms), margin + 335, y);
    doc.text(`${row.error_rate_pct}%`, margin + 405, y);
    doc.text(String(row.orders_count), margin + 465, y);
    y += 16;
  }

  doc.save(`shopkro-report-${summary.range.from.slice(0, 10)}.pdf`);
}
