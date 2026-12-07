import React from 'react';
import { CheckCircle2, DownloadCloud, X } from 'lucide-react';
import { useAppAutoUpdate } from '../hooks/useAppAutoUpdate';

export const AppUpdateBanner: React.FC = () => {
  const {
    updateAvailable,
    installing,
    justUpdated,
    appVersion,
    nextVersion,
    releaseTitle,
    releaseNotes,
    applyUpdateNow,
    dismissPrompt,
  } = useAppAutoUpdate();

  if (justUpdated && !updateAvailable) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="fixed top-4 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-md rounded-2xl bg-emerald-700 text-white px-4 py-3 shadow-xl border border-emerald-400/30 flex items-center gap-2.5 text-xs sm:text-sm"
      >
        <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-200" />
        <p className="font-bold">
          تم التحديث أونلاين بنجاح {appVersion ? `(الإصدار ${appVersion})` : ''} مع حفظ جميع البيانات.
        </p>
      </div>
    );
  }

  if (!updateAvailable) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-4 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-lg rounded-2xl bg-[#0F4C81] text-white px-4 py-3.5 shadow-xl border border-sky-400/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
    >
      <div className="flex items-start gap-2.5 text-xs sm:text-sm">
        <DownloadCloud className="w-5 h-5 shrink-0 mt-0.5 text-sky-200" />
        <div>
          <p className="font-extrabold">
            {releaseTitle || 'يتوفر تحديث جديد للتطبيق'}{' '}
            {nextVersion ? `(الإصدار ${nextVersion})` : ''}
          </p>
          <p className="text-[11px] text-sky-100 mt-0.5 leading-relaxed">
            {releaseNotes ||
              'يتم التحديث أونلاين فوراً دون حذف أي بيانات أو درجات أو حسابات للمستخدمين.'}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
        <button
          type="button"
          disabled={installing}
          onClick={() => void applyUpdateNow()}
          className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-white text-[#0F4C81] text-xs font-extrabold hover:bg-sky-50 disabled:opacity-60 cursor-pointer whitespace-nowrap"
        >
          {installing ? 'جاري التحديث...' : 'تحديث أونلاين الآن'}
        </button>
        <button
          type="button"
          onClick={dismissPrompt}
          aria-label="تأجيل التحديث لاحقاً"
          className="min-w-[34px] min-h-[34px] rounded-xl text-sky-100 hover:bg-white/10 flex items-center justify-center cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
