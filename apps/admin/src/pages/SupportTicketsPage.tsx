import React, { useCallback, useEffect, useState } from 'react';
import type { SupportTicketDto, SupportTicketStatus } from '@domainpulse/contracts';
import { adminClient } from '../api/admin.client';
import { IconTicket } from '../components/Icons';

const STATUS_BADGE: Record<SupportTicketStatus, string> = {
  open: 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border-rose-300 dark:border-rose-500/30',
  in_progress: 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border-amber-300 dark:border-amber-500/30',
  resolved: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-300 dark:border-emerald-500/30',
  closed: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 border-slate-300 dark:border-slate-700',
};

const PRIORITY_BADGE: Record<string, string> = {
  urgent: 'bg-rose-600 text-white',
  high: 'bg-amber-500 text-white',
  medium: 'bg-blue-600 text-white',
  low: 'bg-slate-500 text-white',
};

export const SupportTicketsPage: React.FC = () => {
  const [tickets, setTickets] = useState<SupportTicketDto[]>([]);
  const [counts, setCounts] = useState({ total: 0, open: 0, inProgress: 0, resolved: 0, closed: 0 });
  const [filter, setFilter] = useState<SupportTicketStatus | 'all'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedTicket, setSelectedTicket] = useState<SupportTicketDto | null>(null);
  const [replyText, setReplyText] = useState('');
  const [editStatus, setEditStatus] = useState<SupportTicketStatus>('open');
  const [saving, setSaving] = useState(false);

  const loadTickets = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminClient.getSupportTickets(filter);
      setTickets(res.items);
      setCounts(res.counts);
    } catch (err: any) {
      setError(err?.message || 'Failed to load support tickets.');
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    void loadTickets();
  }, [loadTickets]);

  const openDetailModal = (ticket: SupportTicketDto) => {
    setSelectedTicket(ticket);
    setEditStatus(ticket.status);
    setReplyText(ticket.adminReply || '');
  };

  const handleSaveTicketUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket) return;
    setSaving(true);
    try {
      const updated = await adminClient.updateSupportTicket(selectedTicket.id, {
        status: editStatus,
        adminReply: replyText.trim() || null,
      });
      setTickets((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      setSelectedTicket(null);
      void loadTickets();
    } catch (err: any) {
      setError(err?.message || 'Failed to update ticket.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2.5">
            <IconTicket size={24} className="text-blue-600 dark:text-cyan-400" />
            Support Tickets
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Tickets raised from the mobile app and forwarded to <span className="font-semibold text-slate-700 dark:text-slate-200">domainexp.info@gmail.com</span>.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadTickets()}
          className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold shadow-sm transition-all cursor-pointer"
        >
          Refresh Tickets
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { label: 'Total Tickets', value: counts.total, color: 'text-slate-900 dark:text-white' },
          { label: 'Open', value: counts.open, color: 'text-rose-600 dark:text-rose-400' },
          { label: 'In Progress', value: counts.inProgress, color: 'text-amber-600 dark:text-amber-400' },
          { label: 'Resolved', value: counts.resolved + counts.closed, color: 'text-emerald-600 dark:text-emerald-400' },
        ].map((card) => (
          <div
            key={card.label}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"
          >
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">{card.label}</div>
            <div className={`text-2xl font-black mt-1 ${card.color}`}>{card.value}</div>
          </div>
        ))}
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { key: 'all', label: 'All' },
            { key: 'open', label: 'Open' },
            { key: 'in_progress', label: 'In Progress' },
            { key: 'resolved', label: 'Resolved' },
            { key: 'closed', label: 'Closed' },
          ] as Array<{ key: SupportTicketStatus | 'all'; label: string }>
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setFilter(tab.key)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
              filter === tab.key
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {error ? (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 text-sm">
          {error}
        </div>
      ) : null}

      {/* Tickets List */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
            Loading support tickets...
          </div>
        ) : tickets.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
            No support tickets found for this filter.
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {tickets.map((t) => (
              <div
                key={t.id}
                onClick={() => openDetailModal(t)}
                className="p-4 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-black text-blue-600 dark:text-cyan-400">{t.ticketNumber}</span>
                    <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${PRIORITY_BADGE[t.priority] || PRIORITY_BADGE.medium}`}>
                      {t.priority}
                    </span>
                    <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${STATUS_BADGE[t.status]}`}>
                      {t.status.replace('_', ' ')}
                    </span>
                    <span className="text-[11px] font-medium text-slate-400">
                      {t.category.replace('_', ' ')}
                    </span>
                    {t.emailSent ? (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                        Email Sent
                      </span>
                    ) : (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500">
                        Email Pending/Not Configured
                      </span>
                    )}
                  </div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">{t.subject}</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">{t.message}</p>
                  <div className="text-[11px] text-slate-400">
                    Raised by <span className="font-semibold text-slate-600 dark:text-slate-300">{t.userName}</span> ({t.userEmail}) • {new Date(t.createdAt).toLocaleString()}
                  </div>
                </div>
                <button
                  type="button"
                  className="self-start sm:self-center px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                >
                  Manage
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Ticket Detail & Reply Modal */}
      {selectedTicket ? (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 w-full max-w-lg shadow-2xl space-y-4">
            <div className="flex items-start justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <div className="text-xs font-black text-blue-600 dark:text-cyan-400">{selectedTicket.ticketNumber}</div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">{selectedTicket.subject}</h2>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {selectedTicket.userName} ({selectedTicket.userEmail})
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTicket(null)}
                className="text-slate-400 hover:text-slate-900 dark:hover:text-white"
              >
                ✕
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap max-h-44 overflow-y-auto">
              {selectedTicket.message}
            </div>

            <form onSubmit={handleSaveTicketUpdate} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Ticket Status
                </label>
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as SupportTicketStatus)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                >
                  <option value="open">Open</option>
                  <option value="in_progress">In Progress</option>
                  <option value="resolved">Resolved</option>
                  <option value="closed">Closed</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Admin Reply (visible to user in app)
                </label>
                <textarea
                  rows={4}
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Write a response for the user..."
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedTicket(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save Update'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
};

