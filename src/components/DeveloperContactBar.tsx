import React from 'react';
import { Mail, MessageCircle } from 'lucide-react';
import { useLanguage } from '../hooks/useLanguage';

const WHATSAPP_URL =
  'https://api.whatsapp.com/send/?text&username=8hah6&type=username&app_absent=0';

interface DeveloperContactBarProps {
  compact?: boolean;
}

export const DeveloperContactBar: React.FC<DeveloperContactBarProps> = ({ compact = false }) => {
  const { t } = useLanguage();

  return (
    <div
      className={`flex items-center ${compact ? 'justify-between gap-2' : 'justify-center sm:justify-start gap-2.5'}`}
    >
      <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap">
        {t.contactDeveloper}
      </span>
      <div className="flex items-center gap-2">
        <a
          href={WHATSAPP_URL}
          target="_blank"
          rel="noopener noreferrer"
          referrerPolicy="no-referrer"
          aria-label={t.whatsapp}
          title={t.whatsapp}
          className="min-h-[34px] px-2.5 py-1 rounded-lg border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-xs font-bold inline-flex items-center gap-1.5 transition"
        >
          <MessageCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{t.whatsapp}</span>
        </a>
        <a
          href="/api/contact/gmail"
          target="_blank"
          rel="noopener noreferrer"
          aria-label={t.emailLabel}
          title={t.emailLabel}
          className="min-w-[34px] min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 inline-flex items-center justify-center transition"
        >
          <Mail className="w-4 h-4 shrink-0" />
        </a>
      </div>
    </div>
  );
};
