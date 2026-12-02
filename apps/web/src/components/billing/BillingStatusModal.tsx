import React from 'react';

export interface BillingStatusModalState {
  title: string;
  message: string;
  type: 'success' | 'error' | 'info';
  badgeText?: string;
}

interface BillingStatusModalProps {
  status: BillingStatusModalState | null;
  onClose: () => void;
}

export const BillingStatusModal: React.FC<BillingStatusModalProps> = ({
  status,
  onClose,
}) => {
  if (!status) return null;

  const isSuccess = status.type === 'success';
  const isError = status.type === 'error';

  const haloClass = isSuccess
    ? 'bg-emerald-500/15'
    : isError
      ? 'bg-rose-500/15'
      : 'bg-blue-500/15';
  const circleClass = isSuccess
    ? 'bg-gradient-to-br from-emerald-500 to-teal-600 shadow-emerald-500/35'
    : isError
      ? 'bg-gradient-to-br from-rose-500 to-red-600 shadow-rose-500/35'
      : 'bg-gradient-to-br from-blue-500 to-indigo-600 shadow-blue-500/35';
  const badgeClass = isSuccess
    ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
    : isError
      ? 'bg-rose-500/15 border-rose-500/30 text-rose-300'
      : 'bg-blue-500/15 border-blue-500/30 text-blue-300';
  const dotClass = isSuccess
    ? 'bg-emerald-400'
    : isError
      ? 'bg-rose-400'
      : 'bg-blue-400';
  const ctaClass = isSuccess
    ? 'from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 shadow-emerald-600/30'
    : isError
      ? 'from-rose-500 to-red-600 hover:from-rose-400 hover:to-red-500 shadow-rose-600/30'
      : 'from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 shadow-blue-600/30';

  const iconName = isSuccess
    ? 'verified'
    : isError
      ? 'error'
      : 'info';

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-sm rounded-3xl border border-[#262938] bg-[#13141B] text-[#F5F6FA] p-7 text-center shadow-2xl">
        <div className={`mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-full ${haloClass}`}>
          <div className={`flex h-14 w-14 items-center justify-center rounded-full text-white shadow-lg ${circleClass}`}>
            <span className="material-symbols-outlined text-[28px]">{iconName}</span>
          </div>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[10.5px] font-extrabold uppercase tracking-wider ${badgeClass}`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${dotClass}`} />
          {status.badgeText || (isSuccess ? 'Payment Confirmed' : isError ? 'Action Needed' : 'Notice')}
        </span>

        <h3 className="mt-3 text-xl font-extrabold tracking-tight text-white">
          {status.title}
        </h3>
        <p className="mt-2 text-sm text-[#959CB0] leading-relaxed">
          {status.message}
        </p>

        <button
          type="button"
          onClick={onClose}
          className={`mt-6 inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r px-5 py-3 text-sm font-bold text-white shadow-lg transition-all cursor-pointer ${ctaClass}`}
        >
          <span>{isSuccess ? 'Continue' : 'Got it'}</span>
          <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
        </button>
      </div>
    </div>
  );
};

