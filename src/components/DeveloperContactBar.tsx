import React from 'react';
import { ExternalLink, Globe, MessageCircle, Send, Share2 } from 'lucide-react';
import { useLanguage } from '../hooks/useLanguage';
import { usePublicSchoolConfig } from '../hooks/usePublicSchoolConfig';
import { sanitizeContactLinks, type SocialContactPlatform } from '../utils/schoolLogic';

interface DeveloperContactBarProps {
  compact?: boolean;
}

function getPlatformStyles(platform: SocialContactPlatform): {
  classes: string;
  Icon: React.ComponentType<{ className?: string }>;
} {
  switch (platform) {
    case 'whatsapp':
      return {
        classes:
          'border-emerald-200 dark:border-emerald-900/70 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50',
        Icon: MessageCircle,
      };
    case 'telegram':
      return {
        classes:
          'border-sky-200 dark:border-sky-900/70 bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-900/50',
        Icon: Send,
      };
    case 'facebook':
      return {
        classes:
          'border-blue-200 dark:border-blue-900/70 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/50',
        Icon: Share2,
      };
    case 'instagram':
      return {
        classes:
          'border-rose-200 dark:border-rose-900/70 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/50',
        Icon: Share2,
      };
    case 'website':
      return {
        classes:
          'border-indigo-200 dark:border-indigo-900/70 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/50',
        Icon: Globe,
      };
    default:
      return {
        classes:
          'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700',
        Icon: ExternalLink,
      };
  }
}

export const DeveloperContactBar: React.FC<DeveloperContactBarProps> = ({ compact = false }) => {
  const { t } = useLanguage();
  const publicConfig = usePublicSchoolConfig();
  const links = sanitizeContactLinks(publicConfig.contactLinks);

  if (links.length === 0) {
    return null;
  }

  return (
    <div
      data-testid="social-contact-bar"
      className={`flex flex-wrap items-center ${
        compact ? 'justify-between gap-2' : 'justify-center sm:justify-start gap-2.5'
      }`}
    >
      <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap">
        {t.contactDeveloper}
      </span>
      <div className="flex flex-wrap items-center gap-2">
        {links.map((link) => {
          const { classes, Icon } = getPlatformStyles(link.platform);
          const displayLabel =
            link.platform === 'whatsapp' && (link.label === 'واتساب' || link.label === 'WhatsApp')
              ? t.whatsapp
              : link.platform === 'telegram' && (link.label === 'تيليغرام' || link.label === 'Telegram')
              ? t.telegramLabel
              : link.platform === 'facebook' && (link.label === 'فيسبوك' || link.label === 'Facebook')
              ? t.facebookLabel
              : link.platform === 'instagram' && (link.label === 'إنستغرام' || link.label === 'Instagram')
              ? t.instagramLabel
              : link.platform === 'website' && (link.label === 'الموقع الإلكتروني' || link.label === 'Website')
              ? t.websiteLabel
              : link.label;

          return (
            <a
              key={link.id}
              href={link.url}
              target="_blank"
              rel="noopener noreferrer"
              referrerPolicy="no-referrer"
              aria-label={displayLabel}
              title={displayLabel}
              className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-xs font-bold inline-flex items-center gap-1.5 transition ${classes}`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{displayLabel}</span>
            </a>
          );
        })}
      </div>
    </div>
  );
};
