import React, { useCallback, useEffect, useState } from 'react';
import {
  BatteryCharging,
  Bell,
  BellRing,
  CheckCircle2,
  RefreshCw,
  Settings2,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { saveDevicePushTokenFirestore } from '../services/firestoreSchool';
import {
  type BackgroundSyncStatus,
  fetchLatestGithubRelease,
  getBakedGithubRepoSlug,
  getNativeBackgroundSyncStatus,
  openNativeAppNotificationSettings,
  openNativeOemAutostartSettings,
  requestNativeExactAlarmPermission,
  requestNativeIgnoreBatteryOptimizations,
  runNativeBackgroundCheckNow,
  sendNativeTestHeadsUpNotification,
} from '../plugins/nativeUpdater';
import {
  CANONICAL_GITHUB_REPO,
  buildGithubReleaseAssetUrls,
} from '../utils/schoolLogic';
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
  githubRepo?: string;
}

export const AdminPushNotificationsCard: React.FC<AdminPushNotificationsCardProps> = ({
  adminId,
  githubRepo,
}) => {
  const [permission, setPermission] = useState<OsNotificationPermissionState>('prompt');
  const [bgStatus, setBgStatus] = useState<BackgroundSyncStatus | null>(null);
  const [activating, setActivating] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [testingPopup, setTestingPopup] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const isNative = isNativeNotificationPlatform();
  const nativePlatform = (() => {
    try {
      return Capacitor.getPlatform();
    } catch {
      return 'web';
    }
  })();
  const isAndroidNative = isNative && nativePlatform === 'android';

  const syncStatus = useCallback(async () => {
    const state = await getOsNotificationPermissionState();
    setPermission(state);
    if (isNative) {
      const status = await getNativeBackgroundSyncStatus();
      setBgStatus(status);
    }
    return state;
  }, [isNative]);

  useEffect(() => {
    void syncStatus();
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void syncStatus();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
    };
  }, [syncStatus]);

  useEffect(() => {
    if (permission !== 'granted' || !isNative || !adminId) {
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
  }, [adminId, isNative, permission]);

  const handleActivate = async () => {
    setActivating(true);
    setFeedback(null);
    try {
      await ensureOsNotificationChannel();
      const next = await requestOsNotificationPermission();
      setPermission(next);

      if (next === 'granted') {
        if (isNative && adminId) {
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
        await syncStatus();
        setFeedback({
          type: 'ok',
          text: 'تم تفعيل إذن الإشعارات المنبثقة لهذا الجهاز وربط التنبيهات بنجاح.',
        });
      } else if (next === 'denied') {
        setFeedback({
          type: 'err',
          text: 'الإشعارات محظورة من إعدادات الجهاز. اضغطي على "إعدادات النوافذ المنبثقة" للسماح بها يدوياً.',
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

  const handleRequestBatteryExemption = async () => {
    setFeedback(null);
    const ok = await requestNativeIgnoreBatteryOptimizations();
    if (ok) {
      setFeedback({
        type: 'ok',
        text: 'تم فتح إعداد البطارية. اختاري "بلا قيود / عدم التحسين" لضمان وصول الإشعارات عند إغلاق التطبيق.',
      });
      window.setTimeout(() => void syncStatus(), 1200);
    } else {
      setFeedback({
        type: 'err',
        text: 'تعذر فتح إعداد البطارية تلقائياً. افتحي إعدادات الهاتف > التطبيقات > بوابة المتفوقات > البطارية > بلا قيود.',
      });
    }
  };

  const handleRequestExactAlarmPermission = async () => {
    setFeedback(null);
    const ok = await requestNativeExactAlarmPermission();
    if (ok) {
      setFeedback({
        type: 'ok',
        text: 'تم فتح إعداد المنبه الدقيق. فعّلي السماح لتعمل تنبيهات الخلفية بسرعة ودون أي أيقونة ثابتة.',
      });
      window.setTimeout(() => void syncStatus(), 1200);
    } else {
      setFeedback({
        type: 'err',
        text: 'افتحي إعدادات التطبيق > المنبهات والتذكيرات لتفعيل الفحص الدقيق في أندرويد 12+.',
      });
    }
  };

  const handleOpenAutostartOrNotifSettings = async () => {
    setFeedback(null);
    if (isAndroidNative) {
      const openedAuto = await openNativeOemAutostartSettings();
      if (openedAuto) {
        setFeedback({
          type: 'ok',
          text: 'تم فتح إعداد التشغيل التلقائي. فعّلي التشغيل التلقائي والسماح بالنوافذ المنبثقة لتطبيق بوابة المتفوقات.',
        });
        return;
      }
    }
    const openedNotif = await openNativeAppNotificationSettings();
    if (openedNotif) {
      setFeedback({
        type: 'ok',
        text: 'تم فتح إعدادات إشعارات التطبيق. تأكدي من تفعيل "الإشعارات العائمة / المنبثقة" والصوت.',
      });
    } else {
      setFeedback({
        type: 'err',
        text: 'افتحي إعدادات الجهاز > التطبيقات > بوابة المتفوقات > الإشعارات لتفعيل النوافذ المنبثقة.',
      });
    }
  };

  const handleSendTestPopup = async () => {
    setTestingPopup(true);
    setFeedback(null);
    try {
      const ok = await sendNativeTestHeadsUpNotification();
      if (ok) {
        setFeedback({
          type: 'ok',
          text: 'تم إرسال إشعار منبثق تجريبي. أغلقي التطبيق أو ارجعي للشاشة الرئيسية لمشاهدته أعلى الشاشة.',
        });
      } else {
        setFeedback({
          type: 'err',
          text: 'تأكدي من تفعيل إذن الإشعارات أولاً ثم أعيدي المحاولة.',
        });
      }
    } finally {
      setTestingPopup(false);
    }
  };

  const handleCheckGithubUpdate = async () => {
    setCheckingUpdate(true);
    setFeedback(null);
    try {
      const repoSlug = githubRepo?.trim() || getBakedGithubRepoSlug() || CANONICAL_GITHUB_REPO;
      const urls = buildGithubReleaseAssetUrls(repoSlug);
      const [release] = await Promise.all([
        fetchLatestGithubRelease(urls),
        isNative ? runNativeBackgroundCheckNow() : Promise.resolve(false),
      ]);
      if (release) {
        setFeedback({
          type: 'ok',
          text: `تم الفحص من GitHub بنجاح — أحدث إصدار متاح: ${release.versionName || release.versionCode}. إذا كان أحدث من المثبت فسيظهر زر التنزيل مباشرة داخل التطبيق.`,
        });
      } else {
        setFeedback({
          type: 'err',
          text: 'تعذر العثور على إصدار منشور في المستودع حالياً أو لا يوجد اتصال بالإنترنت.',
        });
      }
      if (isNative) {
        window.setTimeout(() => void syncStatus(), 1000);
      }
    } finally {
      setCheckingUpdate(false);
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

  const formattedLastSync =
    bgStatus && bgStatus.lastBgSyncAt > 0
      ? new Date(bgStatus.lastBgSyncAt).toLocaleTimeString('ar-IQ', {
          hour: '2-digit',
          minute: '2-digit',
        })
      : null;

  return (
    <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/85 dark:bg-slate-800/50 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 flex items-center justify-center shrink-0">
            <BellRing className="w-4.5 h-4.5" />
          </div>
          <div>
            <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-slate-100">
              تفعيل الإشعارات المنبثقة والتحديثات المباشرة (أندرويد وآيفون)
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
              تظهر إشعارات الدرجات والتبليغات والرسائل وتحديثات حزم GitHub أعلى الشاشة بصوت واهتزاز حتى عند إغلاق التطبيق.
            </p>
          </div>
        </div>
        <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold border ${badge.cls}`}>
          {badge.text}
        </span>
      </div>

      {isNative && bgStatus && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
          <div className="px-2.5 py-2 rounded-lg bg-white/80 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between">
            <span className="text-slate-500 dark:text-slate-400">استثناء البطارية</span>
            <span className={bgStatus.ignoringBatteryOptimizations || !isAndroidNative ? 'font-bold text-emerald-700 dark:text-emerald-300' : 'font-bold text-amber-700 dark:text-amber-300'}>
              {!isAndroidNative
                ? 'مدار بالنظام'
                : bgStatus.ignoringBatteryOptimizations
                ? 'مفعّل'
                : 'مقيد'}
            </span>
          </div>
          <div className="px-2.5 py-2 rounded-lg bg-white/80 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between">
            <span className="text-slate-500 dark:text-slate-400">مراقب الخلفية</span>
            <span className={bgStatus.firebaseMessagingConfigured || bgStatus.exactAlarmAllowed || bgStatus.workManagerScheduled ? 'font-bold text-emerald-700 dark:text-emerald-300' : 'font-bold text-amber-700 dark:text-amber-300'}>
              {bgStatus.firebaseMessagingConfigured
                ? 'دفع فوري (FCM/APNs)'
                : bgStatus.exactAlarmAllowed
                ? 'مفعّل (فحص تلقائي بدون أيقونة ثابتة)'
                : 'مجدول بالخلفية'}
            </span>
          </div>
          <div className="px-2.5 py-2 rounded-lg bg-white/80 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between">
            <span className="text-slate-500 dark:text-slate-400">آخر فحص خلفية</span>
            <span className="font-bold text-slate-800 dark:text-slate-200">
              {formattedLastSync || 'قيد الانتظار'}
            </span>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleActivate}
          disabled={activating || permission === 'unsupported'}
          className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3.5 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white text-xs font-extrabold transition-colors cursor-pointer"
        >
          <Bell className="w-3.5 h-3.5" />
          {activating
            ? 'جاري التفعيل...'
            : permission === 'granted'
            ? 'تحديث تسجيل الإشعارات'
            : 'تفعيل الإشعارات'}
        </button>

        {isAndroidNative && (
          <button
            type="button"
            onClick={handleRequestBatteryExemption}
            className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-colors cursor-pointer"
          >
            <BatteryCharging className="w-3.5 h-3.5" />
            <span>استثناء البطارية (شاومي/سامسونج)</span>
          </button>
        )}

        {isAndroidNative && bgStatus && !bgStatus.exactAlarmAllowed && (
          <button
            type="button"
            onClick={handleRequestExactAlarmPermission}
            className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold transition-colors cursor-pointer"
          >
            <BellRing className="w-3.5 h-3.5" />
            <span>تفعيل الفحص الدقيق (أندرويد 12+)</span>
          </button>
        )}

        {isNative && (
          <>
            <button
              type="button"
              onClick={handleOpenAutostartOrNotifSettings}
              className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-bold transition-colors cursor-pointer"
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span>{isAndroidNative ? 'التشغيل التلقائي والنوافذ المنبثقة' : 'إعدادات النوافذ المنبثقة'}</span>
            </button>

            <button
              type="button"
              onClick={handleSendTestPopup}
              disabled={testingPopup}
              className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 text-xs font-bold transition-colors cursor-pointer disabled:opacity-60"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{testingPopup ? 'جاري الإرسال...' : 'إرسال إشعار منبثق تجريبي'}</span>
            </button>
          </>
        )}

        <button
          type="button"
          onClick={handleCheckGithubUpdate}
          disabled={checkingUpdate}
          className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 rounded-xl border border-sky-300 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/40 hover:bg-sky-100 dark:hover:bg-sky-950/60 text-sky-900 dark:text-sky-200 text-xs font-bold transition-colors cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${checkingUpdate ? 'animate-spin' : ''}`} />
          <span>{checkingUpdate ? 'جاري الفحص...' : 'التحقق من تحديث GitHub الآن'}</span>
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
          مهم جداً لوصول الإشعارات المنبثقة بسرعة مثل واتساب وماسنجر:
        </p>
        <p>1. على هواتف شاومي (MIUI) وسامسونج: فعّلي "استثناء البطارية" و"التشغيل التلقائي" أعلاه كي لا يوقف النظام فحص الخلفية بعد إغلاق التطبيق.</p>
        <p>
          2. للتسليم الفوري خلال ثانية واحدة حتى مع إيقاف التطبيق قسرياً: أضيفي <span dir="ltr" className="font-mono font-bold">ANDROID_GOOGLE_SERVICES_JSON</span> و<span dir="ltr" className="font-mono font-bold">IOS_GOOGLE_SERVICE_INFO_PLIST</span> في GitHub Secrets، ويدمجهما البناء التلقائي دون أي تعديل يدوي.
        </p>
        <p>
          3. للتثبيت المباشر لحزمة الآيفون (.ipa) عبر رابط <span dir="ltr" className="font-mono font-bold">itms-services</span> داخل التطبيق: أضيفي <span dir="ltr" className="font-mono font-bold">APPLE_CERT_P12_BASE64</span> و<span dir="ltr" className="font-mono font-bold">APPLE_PROVISIONING_PROFILE_BASE64</span> و<span dir="ltr" className="font-mono font-bold">APPLE_TEAM_ID</span> في GitHub Secrets.
        </p>
      </div>
    </div>
  );
};

