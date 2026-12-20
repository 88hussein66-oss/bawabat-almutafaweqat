import React, { useEffect } from 'react';
import {
  Award,
  Bell,
  Cake,
  Calendar,
  ClipboardList,
  DownloadCloud,
  FolderOpen,
  MessageSquare,
  X,
} from 'lucide-react';
import type { StudentNotificationAlert, StudentNotificationAlertType } from '../utils/schoolLogic';

interface InAppNotificationBannerProps {
  alerts: StudentNotificationAlert[];
  dir: 'rtl' | 'ltr';
  onOpenAlert: (alert: StudentNotificationAlert) => void;
  onDismissAlert: (alertId: string) => void;
}

const ALERT_AUTO_DISMISS_MS = 8500;

function getAlertVisuals(type: StudentNotificationAlertType): {
  icon: React.FC<{ className?: string }>;
  iconWrap: string;
  accentBar: string;
  borderTint: string;
} {
  switch (type) {
    case 'grade':
      return {
        icon: Award,
        iconWrap:
          'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800',
        accentBar: 'bg-emerald-500',
        borderTint: 'border-emerald-200/90 dark:border-emerald-800/80',
      };
    case 'schedule':
      return {
        icon: Calendar,
        iconWrap:
          'bg-sky-100 text-sky-700 dark:bg-sky-950/80 dark:text-sky-300 border border-sky-200 dark:border-sky-800',
        accentBar: 'bg-sky-500',
        borderTint: 'border-sky-200/90 dark:border-sky-800/80',
      };
    case 'exam':
      return {
        icon: ClipboardList,
        iconWrap:
          'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/80 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800',
        accentBar: 'bg-indigo-500',
        borderTint: 'border-indigo-200/90 dark:border-indigo-800/80',
      };
    case 'file':
      return {
        icon: FolderOpen,
        iconWrap:
          'bg-violet-100 text-violet-700 dark:bg-violet-950/80 dark:text-violet-300 border border-violet-200 dark:border-violet-800',
        accentBar: 'bg-violet-500',
        borderTint: 'border-violet-200/90 dark:border-violet-800/80',
      };
    case 'message':
      return {
        icon: MessageSquare,
        iconWrap:
          'bg-teal-100 text-teal-700 dark:bg-teal-950/80 dark:text-teal-300 border border-teal-200 dark:border-teal-800',
        accentBar: 'bg-teal-500',
        borderTint: 'border-teal-200/90 dark:border-teal-800/80',
      };
    case 'birthday':
      return {
        icon: Cake,
        iconWrap:
          'bg-rose-100 text-rose-700 dark:bg-rose-950/80 dark:text-rose-300 border border-rose-200 dark:border-rose-800',
        accentBar: 'bg-rose-500',
        borderTint: 'border-rose-200/90 dark:border-rose-800/80',
      };
    case 'update':
      return {
        icon: DownloadCloud,
        iconWrap:
          'bg-blue-100 text-blue-700 dark:bg-blue-950/80 dark:text-blue-300 border border-blue-200 dark:border-blue-800',
        accentBar: 'bg-blue-600',
        borderTint: 'border-blue-200/90 dark:border-blue-800/80',
      };
    case 'notice':
    default:
      return {
        icon: Bell,
        iconWrap:
          'bg-amber-100 text-amber-700 dark:bg-amber-950/80 dark:text-amber-300 border border-amber-200 dark:border-amber-800',
        accentBar: 'bg-amber-500',
        borderTint: 'border-amber-200/90 dark:border-amber-800/80',
      };
  }
}

export const InAppNotificationBanner: React.FC<InAppNotificationBannerProps> = ({
  alerts,
  dir,
  onOpenAlert,
  onDismissAlert,
}) => {
  const visibleAlerts = alerts.slice(0, 2);
  const topAlertId = visibleAlerts[0]?.id ?? null;

  useEffect(() => {
    if (!topAlertId) return;
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(120);
      }
    } catch {
      // ignore devices without vibration API
    }
    const timer = window.setTimeout(() => {
      onDismissAlert(topAlertId);
    }, ALERT_AUTO_DISMISS_MS);
    return () => window.clearTimeout(timer);
  }, [topAlertId, onDismissAlert]);

  if (visibleAlerts.length === 0) return null;

  return (
    <div
      dir={dir}
      aria-live="polite"
      aria-atomic="false"
      className="fixed top-[calc(var(--ota-banner-offset,0px)+0.5rem)] inset-x-0 z-[80] pt-safe px-3 sm:px-4 pointer-events-none flex flex-col items-center gap-2"
    >
      {visibleAlerts.map((alert) => {
        const visuals = getAlertVisuals(alert.type);
        const Icon = visuals.icon;
        return (
          <div
            key={alert.id}
            data-testid={`in-app-alert-${alert.type}`}
            className={`pointer-events-auto relative w-full max-w-md overflow-hidden rounded-2xl border bg-white/95 dark:bg-slate-900/95 backdrop-blur-md shadow-xl shadow-slate-900/15 dark:shadow-black/40 transition-all duration-300 ${visuals.borderTint}`}
          >
            <span
              className={`absolute inset-y-0 start-0 w-1 ${visuals.accentBar}`}
              aria-hidden="true"
            />
            <div className="flex items-center gap-3 p-3 ps-3.5">
              <button
                type="button"
                onClick={() => onOpenAlert(alert)}
                className="flex items-center gap-3 flex-1 min-w-0 text-start cursor-pointer focus:outline-none"
              >
                <span
                  className={`w-10 h-10 rounded-xl shrink-0 flex items-center justify-center ${visuals.iconWrap}`}
                >
                  <Icon className="w-5 h-5" />
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-extrabold text-slate-900 dark:text-slate-100 truncate">
                    {alert.title}
                  </span>
                  <span className="block text-xs font-medium text-slate-600 dark:text-slate-300 truncate mt-0.5">
                    {alert.message}
                  </span>
                </span>
              </button>
              <button
                type="button"
                onClick={() => onDismissAlert(alert.id)}
                aria-label="إغلاق الإشعار"
                className="w-8 h-8 rounded-lg shrink-0 flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
};
