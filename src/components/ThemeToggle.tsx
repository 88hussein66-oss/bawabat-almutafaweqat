import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../hooks/useTheme';
import { useLanguage } from '../hooks/useLanguage';

interface ThemeToggleProps {
  compact?: boolean;
}

export const ThemeToggle: React.FC<ThemeToggleProps> = ({ compact = false }) => {
  const { theme, toggleTheme } = useTheme();
  const { t } = useLanguage();
  const isDark = theme === 'dark';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? t.switchToLight : t.switchToDark}
      title={isDark ? t.themeLight : t.themeDark}
      className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-700/80 active:scale-[0.98] transition flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
    >
      {isDark ? (
        <>
          <Sun className="w-4 h-4 text-amber-400 shrink-0" />
          {!compact && <span className="hidden sm:inline">{t.themeLight}</span>}
        </>
      ) : (
        <>
          <Moon className="w-4 h-4 text-[#0F4C81] shrink-0" />
          {!compact && <span className="hidden sm:inline">{t.themeDark}</span>}
        </>
      )}
    </button>
  );
};
