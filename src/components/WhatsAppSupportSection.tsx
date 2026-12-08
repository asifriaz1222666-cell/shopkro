import { useState, type FormEvent } from 'react';
import {
  MessageCircle,
  MapPin,
  Send,
  ExternalLink,
  CheckCircle2,
  Calendar,
  Video,
  PhoneCall,
} from 'lucide-react';
import { safeFetchJson } from '../lib/safeFetchJson';
import type { AppointmentRecord, SiteConfig, User } from '../types';

interface WhatsAppSupportSectionProps {
  user: User | null;
  authToken: string | null;
  siteConfig: SiteConfig;
}

export function WhatsAppSupportSection({ user, authToken, siteConfig }: WhatsAppSupportSectionProps) {
  const [activeTab, setActiveTab] = useState<'query' | 'appointment'>('query');

  // WhatsApp Query State
  const [customerName, setCustomerName] = useState(user?.name || '');
  const [customerPhone, setCustomerPhone] = useState('');
  const [orderNumber, setOrderNumber] = useState('');
  const [targetLine, setTargetLine] = useState<'03006316551' | '6166551' | 'both'>('both');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dispatchResult, setDispatchResult] = useState<{
    ticketRef: string;
    targets: string;
    deliveryStatus: string;
    directLinks: Array<{ label: string; url: string }>;
  } | null>(null);

  // Online Appointment State (Zoom, WhatsApp, Call)
  const [aptName, setAptName] = useState(user?.name || '');
  const [aptPhone, setAptPhone] = useState('');
  const [aptEmail, setAptEmail] = useState(user?.email || '');
  const [aptChannel, setAptChannel] = useState<'zoom' | 'whatsapp' | 'call'>('zoom');
  const [aptDate, setAptDate] = useState(() => new Date(Date.now() + 86400_000).toISOString().slice(0, 10));
  const [aptTime, setAptTime] = useState('15:00');
  const [aptTopic, setAptTopic] = useState('');
  const [bookingApt, setBookingApt] = useState(false);
  const [aptError, setAptError] = useState<string | null>(null);
  const [aptResult, setAptResult] = useState<{
    appointment: AppointmentRecord;
    whatsappDirectLinks?: Array<{ label: string; url: string }>;
  } | null>(null);

  const handleSubmitQuery = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSending(true);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;

      const { res, data } = await safeFetchJson<{
        error?: string;
        ticketRef: string;
        targets: string;
        deliveryStatus: string;
        directLinks: Array<{ label: string; url: string }>;
      }>('/api/support/whatsapp', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          customerName,
          customerPhone,
          orderNumber: orderNumber || undefined,
          targetLine,
          message,
        }),
      });
      if (!res.ok) throw new Error(data.error || 'Failed to dispatch support query');
      setDispatchResult(data);
      setMessage('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send support query');
    } finally {
      setSending(false);
    }
  };

  const handleBookAppointment = async (e: FormEvent) => {
    e.preventDefault();
    setAptError(null);
    setBookingApt(true);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;

      const { res, data } = await safeFetchJson<{
        error?: string;
        appointment: AppointmentRecord;
        whatsappDirectLinks?: Array<{ label: string; url: string }>;
      }>('/api/appointments', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          customerName: aptName,
          customerPhone: aptPhone,
          customerEmail: aptEmail || undefined,
          channel: aptChannel,
          preferredDate: aptDate,
          preferredTime: aptTime,
          topic: aptTopic,
        }),
      });
      if (!res.ok) throw new Error(data.error || 'Unable to book online appointment');
      try {
        const raw = window.localStorage.getItem('shopkro_recent_refs');
        const existing = raw ? (JSON.parse(raw) as string[]) : [];
        const nextRefs = [
          data.appointment.appointment_ref,
          ...existing.filter((r) => r !== data.appointment.appointment_ref),
        ].slice(0, 5);
        window.localStorage.setItem('shopkro_recent_refs', JSON.stringify(nextRefs));
      } catch {
        // Ignore storage errors
      }
      setAptResult(data);
      setAptTopic('');
    } catch (err) {
      setAptError(err instanceof Error ? err.message : 'Appointment booking failed');
    } finally {
      setBookingApt(false);
    }
  };

  const mapQuery = encodeURIComponent(
    siteConfig.campusAddress || '3 Marla Scheme 100 Foota Road near Family Park Bahawalpur'
  );

  return (
    <section id="support" className="py-16 sm:py-20 border-t border-zinc-200 dark:border-zinc-800/80">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          {/* Left: Direct WhatsApp Query & Online Appointment Booking (Zoom / WhatsApp / Call) */}
          <div className="lg:col-span-7 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-amber-600 dark:text-amber-400">
                <MessageCircle className="w-4 h-4" />
                {siteConfig.brandName} Support &amp; Appointments
              </div>

              <div className="inline-flex p-1 rounded-lg bg-zinc-100 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => setActiveTab('query')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    activeTab === 'query'
                      ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white'
                      : 'text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  WhatsApp Query
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('appointment')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    activeTab === 'appointment'
                      ? 'bg-zinc-900 dark:bg-amber-500 text-white dark:text-zinc-950'
                      : 'text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  <Calendar className="w-3.5 h-3.5" />
                  Online Appointment
                </button>
              </div>
            </div>

            {activeTab === 'query' ? (
              <>
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
                  Send Query Directly on WhatsApp
                </h2>
                <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
                  Submit your product query, receipt inquiry, or order question and route it directly to WhatsApp support at{' '}
                  <span className="font-mono-tabular font-semibold text-zinc-900 dark:text-zinc-100">
                    {siteConfig.whatsappPriority}
                  </span>{' '}
                  and{' '}
                  <span className="font-mono-tabular font-semibold text-zinc-900 dark:text-zinc-100">
                    {siteConfig.whatsappDesk}
                  </span>
                  .
                </p>

                <form onSubmit={handleSubmitQuery} className="mt-6 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                        Your Name
                      </label>
                      <input
                        required
                        type="text"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder="Muhammad Bilal"
                        className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                        Your WhatsApp / Mobile Number
                      </label>
                      <input
                        required
                        type="tel"
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                        placeholder="0300-XXXXXXX"
                        className="w-full px-3.5 py-2.5 text-sm font-mono-tabular rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                        Support WhatsApp Line
                      </label>
                      <select
                        value={targetLine}
                        onChange={(e) => setTargetLine(e.target.value as '03006316551' | '6166551' | 'both')}
                        className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                      >
                        <option value="both">
                          Both ({siteConfig.whatsappPriority} &amp; {siteConfig.whatsappDesk})
                        </option>
                        <option value="03006316551">{siteConfig.whatsappPriority} (Priority Support)</option>
                        <option value="6166551">{siteConfig.whatsappDesk} (Bahawalpur Support Desk)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                        Order Reference (Optional)
                      </label>
                      <input
                        type="text"
                        value={orderNumber}
                        onChange={(e) => setOrderNumber(e.target.value)}
                        placeholder="SK-1043"
                        className="w-full px-3.5 py-2.5 text-sm font-mono-tabular rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                      Your Query or Order Inquiry
                    </label>
                    <textarea
                      required
                      rows={3}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="Write your query about JazzCash/Easypaisa/NayaPay transfer, order status, or course enrollment..."
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>

                  {error && (
                    <div className="p-3 rounded-lg border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300">
                      {error}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={sending}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Send className="w-4 h-4" />
                    {sending ? 'Sending Query to WhatsApp...' : 'Send Query on WhatsApp'}
                  </button>
                </form>

                {dispatchResult && (
                  <div className="mt-5 p-4 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 space-y-2">
                    <div className="flex items-center gap-2 text-sm font-semibold text-emerald-800 dark:text-emerald-300">
                      <CheckCircle2 className="w-4 h-4" />
                      Query {dispatchResult.ticketRef} sent to {dispatchResult.targets}
                    </div>
                    <div className="flex flex-wrap gap-2 pt-1">
                      {dispatchResult.directLinks.map((lnk) => (
                        <a
                          key={lnk.label}
                          href={lnk.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-xs font-semibold text-zinc-800 dark:text-zinc-200 hover:border-emerald-500"
                        >
                          Open WhatsApp ({lnk.label}) <ExternalLink className="w-3 h-3" />
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </>
            ) : (
              <>
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
                  Book an Online Appointment
                </h2>
                <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
                  Schedule a 1-on-1 consultation with {siteConfig.brandName} over{' '}
                  <strong className="text-zinc-900 dark:text-zinc-100">Zoom</strong>,{' '}
                  <strong className="text-zinc-900 dark:text-zinc-100">WhatsApp</strong>, or{' '}
                  <strong className="text-zinc-900 dark:text-zinc-100">Direct Phone Call</strong>.
                </p>

                <form onSubmit={handleBookAppointment} className="mt-6 space-y-4">
                  {/* Channel Selector */}
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-2">
                      Select Meeting Channel *
                    </label>
                    <div className="grid grid-cols-3 gap-2.5">
                      {[
                        { id: 'zoom', label: 'Zoom Video', icon: Video },
                        { id: 'whatsapp', label: 'WhatsApp', icon: MessageCircle },
                        { id: 'call', label: 'Phone Call', icon: PhoneCall },
                      ].map((ch) => {
                        const Icon = ch.icon;
                        const active = aptChannel === ch.id;
                        return (
                          <button
                            key={ch.id}
                            type="button"
                            onClick={() => setAptChannel(ch.id as 'zoom' | 'whatsapp' | 'call')}
                            className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                              active
                                ? 'border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                : 'border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:border-zinc-300 dark:hover:border-zinc-600'
                            }`}
                          >
                            <Icon className="w-3.5 h-3.5" />
                            {ch.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                        Full Name *
                      </label>
                      <input
                        required
                        type="text"
                        value={aptName}
                        onChange={(e) => setAptName(e.target.value)}
                        placeholder="Your full name"
                        className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                        Mobile / WhatsApp Number *
                      </label>
                      <input
                        required
                        type="tel"
                        value={aptPhone}
                        onChange={(e) => setAptPhone(e.target.value)}
                        placeholder="0326-7622033"
                        className="w-full px-3.5 py-2.5 text-sm font-mono-tabular rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                        Preferred Date *
                      </label>
                      <input
                        required
                        type="date"
                        value={aptDate}
                        onChange={(e) => setAptDate(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm font-mono-tabular rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                        Preferred Time *
                      </label>
                      <input
                        required
                        type="time"
                        value={aptTime}
                        onChange={(e) => setAptTime(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm font-mono-tabular rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                        Email (Optional, for Zoom Invite)
                      </label>
                      <input
                        type="email"
                        value={aptEmail}
                        onChange={(e) => setAptEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                        Consultation Topic *
                      </label>
                      <input
                        required
                        type="text"
                        value={aptTopic}
                        onChange={(e) => setAptTopic(e.target.value)}
                        placeholder="Shopify Store Launch / Amazon FBA / Seller Kit"
                        className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                      />
                    </div>
                  </div>

                  {aptError && (
                    <div className="p-3 rounded-lg border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300">
                      {aptError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={bookingApt}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-zinc-900 dark:bg-amber-500 text-white dark:text-zinc-950 text-sm font-semibold hover:bg-zinc-800 dark:hover:bg-amber-400 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Calendar className="w-4 h-4" />
                    {bookingApt ? 'Confirming Appointment...' : 'Confirm Online Appointment'}
                  </button>
                </form>

                {aptResult && (
                  <div className="mt-5 p-4 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 space-y-2">
                    <div className="flex items-center gap-2 text-sm font-semibold text-emerald-800 dark:text-emerald-300">
                      <CheckCircle2 className="w-4 h-4" />
                      Appointment {aptResult.appointment.appointment_ref} Booked ({aptResult.appointment.channel.toUpperCase()})
                    </div>
                    <p className="text-xs text-zinc-600 dark:text-zinc-300">
                      Scheduled for {aptResult.appointment.preferred_date} at {aptResult.appointment.preferred_time}. Our team has received your booking notification.
                    </p>
                    {aptResult.whatsappDirectLinks && aptResult.whatsappDirectLinks.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {aptResult.whatsappDirectLinks.map((lnk) => (
                          <a
                            key={lnk.label}
                            href={lnk.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-xs font-semibold text-zinc-800 dark:text-zinc-200 hover:border-emerald-500"
                          >
                            Confirm on WhatsApp ({lnk.label}) <ExternalLink className="w-3 h-3" />
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>

          {/* Right: Bahawalpur Physical Office & Direct Lines */}
          <div className="lg:col-span-5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-6 sm:p-8 flex flex-col justify-between">
            <div className="space-y-5">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-amber-600 dark:text-amber-400">
                <MapPin className="w-4 h-4" />
                Bahawalpur Campus &amp; Support Desks
              </div>
              <h3 className="text-xl font-bold text-zinc-900 dark:text-zinc-50">
                {siteConfig.brandName} Bahawalpur Office &amp; Online Desk
              </h3>
              <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                Visit us at <strong className="text-zinc-900 dark:text-zinc-100">{siteConfig.campusAddress}</strong> — or connect online via Zoom, WhatsApp, or Phone Call.
              </p>

              <div className="space-y-3 pt-2 text-sm text-zinc-700 dark:text-zinc-300">
                <div className="flex justify-between py-2 border-b border-zinc-100 dark:border-zinc-800">
                  <span className="text-zinc-500 dark:text-zinc-400">WhatsApp Priority</span>
                  <a
                    href={`https://wa.me/92${siteConfig.whatsappPriority.replace(/\D/g, '').replace(/^0/, '')}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-mono-tabular font-semibold hover:text-amber-600"
                  >
                    {siteConfig.whatsappPriority}
                  </a>
                </div>
                <div className="flex justify-between py-2 border-b border-zinc-100 dark:border-zinc-800">
                  <span className="text-zinc-500 dark:text-zinc-400">Support Desk</span>
                  <a
                    href={`https://wa.me/9261${siteConfig.whatsappDesk.replace(/\D/g, '')}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-mono-tabular font-semibold hover:text-amber-600"
                  >
                    {siteConfig.whatsappDesk}
                  </a>
                </div>
                <div className="flex justify-between py-2 border-b border-zinc-100 dark:border-zinc-800">
                  <span className="text-zinc-500 dark:text-zinc-400">Wallets (Asif Riaz)</span>
                  <span className="font-mono-tabular font-semibold">{siteConfig.jazzcashNumber}</span>
                </div>
                <div className="flex justify-between py-2 border-b border-zinc-100 dark:border-zinc-800">
                  <span className="text-zinc-500 dark:text-zinc-400">Hours</span>
                  <span>{siteConfig.supportHours}</span>
                </div>
              </div>
            </div>

            <div className="mt-6 rounded-xl overflow-hidden border border-zinc-200 dark:border-zinc-800">
              <iframe
                src={`https://maps.google.com/maps?q=${mapQuery}&t=&z=15&ie=UTF8&iwloc=&output=embed`}
                title={`${siteConfig.brandName} Bahawalpur Map — 3 Marla Scheme, 100 Foota Road, near Family Park`}
                width="100%"
                height="210"
                style={{ border: 0 }}
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
