import React from 'react';
import { Languages } from 'lucide-react';
import { useLanguage } from '../hooks/useLanguage';
import { type AppLanguage, LANGUAGE_META } from '../utils/i18n';

interface LanguageToggleProps {
  compact?: boolean;
}

const LANGUAGE_ORDER: readonly AppLanguage[] = ['ar', 'en', 'ku'];

export const LanguageToggle: React.FC<LanguageToggleProps> = ({ compact = false }) => {
  const { language, setLanguage, t } = useLanguage();

  return (
    <div
      role="group"
      aria-label={t.languageLabel}
      data-testid="language-switcher"
      className="inline-flex items-center p-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 gap-0.5 shrink-0"
    >
      {!compact && (
        <span className="hidden sm:inline-flex items-center px-1.5 text-slate-500 dark:text-slate-400">
          <Languages className="w-3.5 h-3.5" aria-hidden="true" />
        </span>
      )}
      {LANGUAGE_ORDER.map((code) => {
        const meta = LANGUAGE_META[code];
        const active = language === code;
        return (
          <button
            key={code}
            type="button"
            data-testid={`lang-btn-${code}`}
            aria-pressed={active}
            title={meta.nativeLabel}
            onClick={() => setLanguage(code)}
            className={`min-h-[30px] px-2 sm:px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-bold transition whitespace-nowrap cursor-pointer ${
              active
                ? 'bg-[#0F4C81] text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700/70'
            }`}
          >
            {compact ? meta.shortLabel : meta.nativeLabel}
          </button>
        );
      })}
    </div>
  );
};
