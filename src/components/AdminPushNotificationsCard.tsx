import React, { useCallback, useEffect, useState } from 'react';
import { Bell, BellRing, CheckCircle2, ShieldAlert } from 'lucide-react';
import { saveDevicePushTokenFirestore } from '../services/firestoreSchool';
import {
  type OsNotificationPermissionState,
  ensureOsNotificationChannel,
  getOsNotificationPermissionState,
  isNativeNotificationPlatform,
  registerDevicePushNotifications,
  requestOsNotificationPermission,
} from '../utils/nativeNotifications';

interface AdminPushNotificationsCardProps {
  adminId: string;
}

export const AdminPushNotificationsCard: React.FC<AdminPushNotificationsCardProps> = ({
  adminId,
}) => {
  const [permission, setPermission] = useState<OsNotificationPermissionState>('prompt');
  const [activating, setActivating] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const syncPermission = useCallback(async () => {
    const state = await getOsNotificationPermissionState();
    setPermission(state);
    return state;
  }, []);

  useEffect(() => {
    void syncPermission();
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void syncPermission();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [syncPermission]);

  useEffect(() => {
    if (permission !== 'granted' || !isNativeNotificationPlatform() || !adminId) {
      return;
    }
    let cleanup: (() => void) | undefined;
    void registerDevicePushNotifications({
      onToken: async (token, platform) => {
        await saveDevicePushTokenFirestore({
          token,
          platform,
          role: 'admin',
          adminId,
        });
      },
    }).then((fn) => {
      cleanup = fn;
    });
    return () => {
      cleanup?.();
    };
  }, [adminId, permission]);

  const handleActivate = async () => {
    setActivating(true);
    setFeedback(null);
    try {
      await ensureOsNotificationChannel();
      const next = await requestOsNotificationPermission();
      setPermission(next);

      if (next === 'granted') {
        if (isNativeNotificationPlatform() && adminId) {
          await registerDevicePushNotifications({
            onToken: async (token, platform) => {
              await saveDevicePushTokenFirestore({
                token,
                platform,
                role: 'admin',
                adminId,
              });
            },
          });
        }
        setFeedback({
          type: 'ok',
          text: 'تم تفعيل إذن الإشعارات لهذا الجهاز وربط تسجيل التنبيهات الفورية بنجاح.',
        });
      } else if (next === 'denied') {
        setFeedback({
          type: 'err',
          text: 'تم حظر الإشعارات من إعدادات الجهاز. يرجى السماح بها يدوياً من إعدادات التطبيق في الهاتف أو المتصفح.',
        });
      } else if (next === 'unsupported') {
        setFeedback({
          type: 'err',
          text: 'هذا المتصفح لا يدعم الإشعارات المباشرة حالياً. يُفضّل استخدام التطبيق المثبت على أندرويد أو آيفون.',
        });
      }
    } catch {
      setFeedback({
        type: 'err',
        text: 'تعذر تفعيل الإشعارات حالياً، يرجى المحاولة مرة أخرى.',
      });
    } finally {
      setActivating(false);
    }
  };

  const badge = (() => {
    switch (permission) {
      case 'granted':
        return {
          text: 'مفعّلة',
          cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
        };
      case 'denied':
        return {
          text: 'محظورة من الإعدادات',
          cls: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 border-rose-200 dark:border-rose-800',
        };
      case 'unsupported':
        return {
          text: 'غير مدعومة هنا',
          cls: 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-600',
        };
      default:
        return {
          text: 'غير مفعّلة بعد',
          cls: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200 dark:border-amber-800',
        };
    }
  })();

  return (
    <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/85 dark:bg-slate-800/50 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 flex items-center justify-center shrink-0">
            <BellRing className="w-4.5 h-4.5" />
          </div>
          <div>
            <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-slate-100">
              تفعيل الإشعارات الفورية وشهادة Firebase
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
              تفعيل إذن التنبيهات على هذا الجهاز وتهيئة استقبال إشعارات الدرجات والتبليغات والجداول.
            </p>
          </div>
        </div>
        <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold border ${badge.cls}`}>
          {badge.text}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleActivate}
          disabled={activating || permission === 'unsupported'}
          className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white text-xs font-extrabold transition-colors cursor-pointer"
        >
          <Bell className="w-4 h-4" />
          {activating
            ? 'جاري التفعيل...'
            : permission === 'granted'
            ? 'تحديث تسجيل الإشعارات'
            : 'تفعيل الإشعارات على هذا الجهاز'}
        </button>
      </div>

      {feedback && (
        <div
          className={`flex items-start gap-2 p-2.5 rounded-lg text-[11px] font-semibold border ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-200'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="p-3 rounded-xl bg-white/80 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-700/80 space-y-1.5 text-[11px] text-slate-700 dark:text-slate-300 leading-relaxed">
        <p className="font-extrabold text-slate-900 dark:text-slate-100">
          متطلبات وصول الإشعارات والتطبيق مغلق تماماً (تُضاف من حساب مالك التطبيق):
        </p>
        <p>1. لأجهزة أندرويد: إضافة ملف <span dir="ltr" className="font-mono font-bold">google-services.json</span> من لوحة Firebase إلى مجلد تطبيق أندرويد ثم إعادة البناء.</p>
        <p>2. لأجهزة آيفون: رفع مفتاح/شهادة <span dir="ltr" className="font-mono font-bold">APNs (.p8)</span> في Firebase Cloud Messaging وتفعيل خاصية Push Notifications في Xcode.</p>
        <p>3. لتسليم التنبيهات أثناء إغلاق التطبيق: ربط خدمة الإرسال السحابية على مشروع Firebase مملوك لكم لإرسال الرسائل إلى رموز الأجهزة المحفوظة تلقائياً.</p>
      </div>
    </div>
  );
};
