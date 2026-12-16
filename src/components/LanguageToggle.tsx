import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Languages } from 'lucide-react';
import { useLanguage } from '../hooks/useLanguage';
import { type AppLanguage, LANGUAGE_META } from '../utils/i18n';

interface LanguageToggleProps {
  compact?: boolean;
}

const LANGUAGE_ORDER: readonly AppLanguage[] = ['ar', 'en', 'ku'];

export const LanguageToggle: React.FC<LanguageToggleProps> = ({ compact = false }) => {
  const { language, setLanguage, t } = useLanguage();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!mobileMenuOpen) return undefined;
    const handleOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setMobileMenuOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [mobileMenuOpen]);

  const currentMeta = LANGUAGE_META[language];

  return (
    <div ref={containerRef} className="relative shrink-0">
      {compact && (
        <div className="sm:hidden">
          <button
            type="button"
            data-testid="language-switcher-mobile"
            aria-label={t.languageLabel}
            aria-expanded={mobileMenuOpen}
            aria-haspopup="menu"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="min-h-[38px] px-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
          >
            <Languages className="w-3.5 h-3.5 text-[#0F4C81] dark:text-sky-400 shrink-0" aria-hidden="true" />
            <span>{currentMeta.shortLabel}</span>
            <ChevronDown className="w-3 h-3 opacity-70 shrink-0" aria-hidden="true" />
          </button>

          {mobileMenuOpen && (
            <div
              role="menu"
              aria-label={t.languageLabel}
              className="absolute end-0 top-full mt-1.5 z-50 min-w-[138px] p-1.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl space-y-1"
            >
              {LANGUAGE_ORDER.map((code) => {
                const meta = LANGUAGE_META[code];
                const active = language === code;
                return (
                  <button
                    key={code}
                    type="button"
                    role="menuitemradio"
                    aria-checked={active}
                    data-testid={`mobile-lang-btn-${code}`}
                    onClick={() => {
                      setLanguage(code);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-bold flex items-center justify-between gap-2 cursor-pointer transition ${
                      active
                        ? 'bg-[#0F4C81] text-white'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span>{meta.nativeLabel}</span>
                    <span className="text-[10px] opacity-80">{meta.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      <div
        role="group"
        aria-label={t.languageLabel}
        data-testid="language-switcher"
        className={`${compact ? 'hidden sm:inline-flex' : 'inline-flex'} items-center p-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 gap-0.5 shrink-0`}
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
    </div>
  );
};
