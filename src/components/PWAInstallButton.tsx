import React, { useState } from 'react';
import { Download, PlusSquare, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useLanguage } from '../hooks/useLanguage';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const { t } = useLanguage();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  // Never render once running as an installed standalone app
  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        data-testid="pwa-install-btn"
        className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#0F4C81] hover:bg-[#0c3e6a] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition whitespace-nowrap cursor-pointer"
      >
        <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>{t.installApp}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          data-testid="pwa-ios-install-btn"
          className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#0F4C81]/30 bg-sky-50/90 hover:bg-sky-100 dark:border-sky-700/60 dark:bg-sky-950/60 dark:hover:bg-sky-900/60 text-[#0F4C81] dark:text-sky-200 text-xs font-bold inline-flex items-center gap-1.5 transition whitespace-nowrap cursor-pointer"
        >
          <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{t.installApp}</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
          >
            <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-2xl space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3
                  id="ios-install-title"
                  className="text-base font-extrabold text-slate-900 dark:text-slate-100"
                >
                  {t.installIosTitle}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label={t.closeLabel}
                  className="min-w-[34px] min-h-[34px] rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="space-y-2.5 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                <li className="flex items-start gap-2.5">
                  <span className="w-6 h-6 rounded-full bg-sky-100 dark:bg-sky-900/60 text-[#0F4C81] dark:text-sky-300 text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                    1
                  </span>
                  <span>
                    افتحي البوابة في متصفح <strong>Safari</strong> ثم اضغطي على زر{' '}
                    <Share className="w-4 h-4 inline-block text-[#0F4C81] dark:text-sky-400 mx-0.5" />{' '}
                    <strong>المشاركة</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-6 h-6 rounded-full bg-sky-100 dark:bg-sky-900/60 text-[#0F4C81] dark:text-sky-300 text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                    2
                  </span>
                  <span>
                    اختاري{' '}
                    <PlusSquare className="w-4 h-4 inline-block text-[#0F4C81] dark:text-sky-400 mx-0.5" />{' '}
                    <strong>إضافة إلى الشاشة الرئيسية</strong> ليفتح التطبيق بشكل مستقل بالكامل دون شريط المتصفح.
                  </span>
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full min-h-[42px] rounded-xl bg-[#0F4C81] hover:bg-[#0c3e6a] text-white text-sm font-bold cursor-pointer transition"
              >
                {t.okLabel}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
