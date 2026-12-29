import React, { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '@/api/client';
import { useAuth } from '@/auth/AuthContext';

type TicketCategory =
  | 'general'
  | 'domain_dns'
  | 'server_hosting'
  | 'billing'
  | 'bug_report'
  | 'feature_request';

type TicketPriority = 'low' | 'medium' | 'high' | 'urgent';

interface SupportTicketRecord {
  id: string;
  ticketNumber: string;
  userEmail: string;
  subject: string;
  category: TicketCategory;
  priority: TicketPriority;
  message: string;
  status: 'open' | 'in_progress' | 'resolved' | 'closed';
  adminReply?: string | null;
  createdAt: string;
}

const CATEGORIES: Array<{ id: TicketCategory; label: string }> = [
  { id: 'general', label: 'General' },
  { id: 'domain_dns', label: 'Domain / DNS' },
  { id: 'server_hosting', label: 'Server / Hosting' },
  { id: 'billing', label: 'Billing' },
  { id: 'bug_report', label: 'Bug Report' },
  { id: 'feature_request', label: 'Feature Request' },
];

const PRIORITIES: Array<{ id: TicketPriority; label: string }> = [
  { id: 'low', label: 'Low' },
  { id: 'medium', label: 'Medium' },
  { id: 'high', label: 'High' },
  { id: 'urgent', label: 'Urgent' },
];

export const SupportTicketSection: React.FC = () => {
  const { user } = useAuth();
  const [contactEmail, setContactEmail] = useState(user?.email ?? '');
  const [category, setCategory] = useState<TicketCategory>('general');
  const [priority, setPriority] = useState<TicketPriority>('medium');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [tickets, setTickets] = useState<SupportTicketRecord[]>([]);
  const [loadingTickets, setLoadingTickets] = useState(false);

  useEffect(() => {
    if (user?.email && !contactEmail) {
      setContactEmail(user.email);
    }
  }, [user?.email, contactEmail]);

  const loadTickets = useCallback(async () => {
    setLoadingTickets(true);
    try {
      const res = await apiRequest<{ items: SupportTicketRecord[] }>(
        '/support/tickets',
      );
      setTickets(Array.isArray(res?.items) ? res.items : []);
    } catch {
      // Ignore if unauthenticated or temporarily unavailable
    } finally {
      setLoadingTickets(false);
    }
  }, []);

  useEffect(() => {
    void loadTickets();
  }, [loadTickets]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    const cleanEmail = contactEmail.trim();
    const cleanSubject = subject.trim();
    const cleanMessage = message.trim();

    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setFeedback({
        type: 'error',
        text: 'Please enter a valid email address so our support team can reply.',
      });
      return;
    }
    if (cleanSubject.length < 3) {
      setFeedback({
        type: 'error',
        text: 'Subject must be at least 3 characters.',
      });
      return;
    }
    if (cleanMessage.length < 5) {
      setFeedback({
        type: 'error',
        text: 'Message must be at least 5 characters.',
      });
      return;
    }

    setSubmitting(true);
    try {
      const created = await apiRequest<SupportTicketRecord>('/support/tickets', {
        method: 'POST',
        body: {
          contactEmail: cleanEmail,
          category,
          priority,
          subject: cleanSubject,
          message: cleanMessage,
          source: 'web',
        },
      });
      setTickets((prev) => [created, ...prev]);
      setSubject('');
      setMessage('');
      setCategory('general');
      setPriority('medium');
      setFeedback({
        type: 'success',
        text: `Ticket ${created.ticketNumber} submitted! Sent to our Admin Panel and domainexp.info@gmail.com.`,
      });
    } catch (err: any) {
      setFeedback({
        type: 'error',
        text: err?.message || 'Unable to submit support ticket. Please try again.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      aria-labelledby="support-ticket-heading"
      className="rounded-2xl border border-[#43637E]/25 bg-surface-container-lowest p-unit-lg shadow-micro"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-unit-md border-b border-outline-variant/50">
        <div>
          <h2
            id="support-ticket-heading"
            className="font-headline-sm text-headline-sm font-semibold text-on-surface"
          >
            Raise a Support Ticket
          </h2>
          <p className="font-body-sm text-body-sm text-secondary mt-0.5">
            Tickets are delivered directly to our Admin Panel and{' '}
            <a
              href="mailto:domainexp.info@gmail.com"
              className="font-semibold text-[#43637E] underline underline-offset-2 hover:text-[#321E48]"
            >
              domainexp.info@gmail.com
            </a>
            .
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 self-start rounded-full border border-[#65DCD5]/40 bg-[#D9FFF4]/60 px-3 py-1 text-caption-xs font-semibold text-[#321E48]">
          <span className="h-2 w-2 rounded-full bg-[#65DCD5]" />
          domainexp.info@gmail.com
        </span>
      </div>

      <form onSubmit={(e) => void handleSubmit(e)} className="mt-unit-md flex flex-col gap-unit-md">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-unit-md">
          <label className="flex flex-col gap-1 text-label-md font-semibold text-on-surface">
            Your Email ID
            <input
              type="email"
              required
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              placeholder="you@example.com"
              className="h-10 rounded-xl border border-outline-variant bg-surface-container-low px-3 text-body-sm text-on-surface focus:border-[#65DCD5] focus:outline-none"
            />
          </label>

          <label className="flex flex-col gap-1 text-label-md font-semibold text-on-surface">
            Category
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as TicketCategory)}
              className="h-10 rounded-xl border border-outline-variant bg-surface-container-low px-3 text-body-sm text-on-surface focus:border-[#65DCD5] focus:outline-none"
            >
              {CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1 text-label-md font-semibold text-on-surface">
            Priority
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as TicketPriority)}
              className="h-10 rounded-xl border border-outline-variant bg-surface-container-low px-3 text-body-sm text-on-surface focus:border-[#65DCD5] focus:outline-none"
            >
              {PRIORITIES.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="flex flex-col gap-1 text-label-md font-semibold text-on-surface">
          Subject
          <input
            type="text"
            required
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Brief summary of your issue or question"
            className="h-10 rounded-xl border border-outline-variant bg-surface-container-low px-3 text-body-sm text-on-surface focus:border-[#65DCD5] focus:outline-none"
          />
        </label>

        <label className="flex flex-col gap-1 text-label-md font-semibold text-on-surface">
          Message
          <textarea
            required
            rows={4}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Describe what you need help with..."
            className="rounded-xl border border-outline-variant bg-surface-container-low p-3 text-body-sm text-on-surface focus:border-[#65DCD5] focus:outline-none"
          />
        </label>

        {feedback && (
          <div
            role="status"
            className={`rounded-xl border px-3.5 py-2.5 text-body-sm font-medium ${
              feedback.type === 'success'
                ? 'border-[#65DCD5]/50 bg-[#D9FFF4]/60 text-[#321E48]'
                : 'border-error/40 bg-error/10 text-error'
            }`}
          >
            {feedback.text}
          </div>
        )}

        <div className="flex items-center justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="h-10 px-5 rounded-xl bg-[#321E48] text-[#D9FFF4] font-label-md text-label-md font-semibold hover:bg-[#43637E] disabled:opacity-60 transition-colors cursor-pointer"
          >
            {submitting ? 'Submitting...' : 'Submit Support Ticket'}
          </button>
        </div>
      </form>

      {(loadingTickets || tickets.length > 0) && (
        <div className="mt-unit-lg pt-unit-md border-t border-outline-variant/50">
          <h3 className="font-label-md text-label-md font-semibold text-on-surface mb-2">
            My Recent Tickets {loadingTickets ? '(Loading...)' : ''}
          </h3>
          <div className="flex flex-col gap-2">
            {tickets.slice(0, 5).map((t) => (
              <div
                key={t.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-outline-variant/50 bg-surface-container-low px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <p className="text-body-sm font-semibold text-on-surface truncate">
                    {t.ticketNumber} — {t.subject}
                  </p>
                  <p className="text-caption-xs text-secondary truncate">
                    Reply to: {t.userEmail} · {t.category.replace('_', ' ')} · {t.priority}
                  </p>
                  {t.adminReply ? (
                    <p className="mt-1 text-caption-xs text-[#321E48] font-medium">
                      Admin reply: {t.adminReply}
                    </p>
                  ) : null}
                </div>
                <span className="self-start sm:self-center shrink-0 rounded-full border border-[#43637E]/30 bg-white px-2.5 py-0.5 text-[11px] font-semibold uppercase text-[#43637E]">
                  {t.status.replace('_', ' ')}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};

