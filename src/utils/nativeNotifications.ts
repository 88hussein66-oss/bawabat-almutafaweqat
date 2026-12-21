import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { PushNotifications } from '@capacitor/push-notifications';
import {
  clearNativeDeliveredNotifications,
  isNativeFirebaseMessagingConfigured,
  showAndroidNativeLocalAlerts,
} from '../plugins/nativeUpdater';
import {
  isValidStudentTargetTab,
  type StudentNotificationAlert,
  type StudentTargetTab,
} from './schoolLogic';

export type OsNotificationPermissionState = 'granted' | 'denied' | 'prompt' | 'unsupported';

const DEFAULT_CHANNEL_ID = 'mutafawiqat_alerts_v3';
const UPDATES_CHANNEL_ID = 'mutafawiqat_updates_v3';

let nativeChannelsInitialized = false;
let localNotificationIdSeq = Math.floor(Date.now() % 1000000);

export function isNativeNotificationPlatform(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export async function ensureOsNotificationChannel(): Promise<void> {
  await ensureAndroidChannels();
}

export async function clearOsDeliveredNotifications(): Promise<void> {
  if (typeof window === 'undefined') return;
  if (isNativeNotificationPlatform()) {
    try {
      await clearNativeDeliveredNotifications();
    } catch {
      // ignore
    }
    try {
      await LocalNotifications.removeAllDeliveredNotifications();
    } catch {
      // ignore
    }
  }
}

async function ensureAndroidChannels(): Promise<void> {
  if (nativeChannelsInitialized || !isNativeNotificationPlatform()) return;
  try {
    if (Capacitor.getPlatform() === 'android') {
      await LocalNotifications.createChannel({
        id: DEFAULT_CHANNEL_ID,
        name: 'تنبيهات بوابة المتفوقات',
        description: 'إشعارات الدرجات والامتحانات والتبليغات والملفات والجداول والرسائل',
        importance: 5,
        visibility: 1,
        vibration: true,
        lights: true,
      });
      await LocalNotifications.createChannel({
        id: UPDATES_CHANNEL_ID,
        name: 'تحديثات التطبيق',
        description: 'إشعارات توفر إصدارات أحدث من بوابة المتفوقات',
        importance: 5,
        visibility: 1,
        vibration: true,
        lights: true,
      });
    }
    nativeChannelsInitialized = true;
  } catch {
    // ignore channel setup errors on older Android WebViews
  }
}

export async function getOsNotificationPermissionState(): Promise<OsNotificationPermissionState> {
  if (typeof window === 'undefined') return 'unsupported';

  if (isNativeNotificationPlatform()) {
    try {
      const status = await LocalNotifications.checkPermissions();
      if (status.display === 'granted') return 'granted';
      if (status.display === 'denied') return 'denied';
      return 'prompt';
    } catch {
      return 'unsupported';
    }
  }

  if (!('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') return 'denied';
  return 'prompt';
}

export async function requestOsNotificationPermission(): Promise<OsNotificationPermissionState> {
  if (typeof window === 'undefined') return 'unsupported';

  if (isNativeNotificationPlatform()) {
    try {
      await ensureAndroidChannels();
      const result = await LocalNotifications.requestPermissions();
      if (result.display === 'granted') return 'granted';
      if (result.display === 'denied') return 'denied';
      return 'prompt';
    } catch {
      return 'unsupported';
    }
  }

  if (!('Notification' in window)) return 'unsupported';
  try {
    const result = await Notification.requestPermission();
    if (result === 'granted') return 'granted';
    if (result === 'denied') return 'denied';
    return 'prompt';
  } catch {
    return 'unsupported';
  }
}

async function getReadyServiceWorkerRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  try {
    const timeout = new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 1500));
    const reg = await Promise.race([navigator.serviceWorker.ready, timeout]);
    return reg ?? null;
  } catch {
    return null;
  }
}

export async function showOsLocalNotifications(
  alerts: StudentNotificationAlert[],
  onOpenTab?: (tab: StudentTargetTab) => void,
  onTriggerUpdate?: () => void,
  options?: { skipIfAppVisible?: boolean }
): Promise<void> {
  if (!alerts.length || typeof window === 'undefined') return;
  if (options?.skipIfAppVisible && typeof document !== 'undefined' && document.visibilityState === 'visible') {
    return;
  }

  const perm = await getOsNotificationPermissionState();
  if (perm !== 'granted') return;

  if (isNativeNotificationPlatform()) {
    try {
      const sliced = alerts.slice(0, 6);
      if (Capacitor.getPlatform() === 'android') {
        const handled = await showAndroidNativeLocalAlerts(
          sliced.map((a) => ({
            id: a.id,
            type: a.type,
            title: a.title,
            message: a.message,
            targetTab: a.targetTab,
          }))
        );
        if (handled) return;
      }

      await ensureAndroidChannels();
      const items = sliced.map((alert) => {
        localNotificationIdSeq = (localNotificationIdSeq + 1) % 2000000000;
        const isUpdate = alert.type === 'update';
        return {
          id: isUpdate ? 94022 : localNotificationIdSeq,
          title: alert.title,
          body: alert.message,
          channelId: isUpdate ? UPDATES_CHANNEL_ID : DEFAULT_CHANNEL_ID,
          autoCancel: true,
          extra: {
            targetTab: alert.targetTab,
            alertId: alert.id,
            alertType: alert.type,
            action: isUpdate ? 'open_update' : '',
          },
        };
      });
      await LocalNotifications.schedule({ notifications: items });
    } catch {
      // ignore local notification failures
    }
    return;
  }

  if (!('Notification' in window)) return;

  const swReg = await getReadyServiceWorkerRegistration();
  for (const alert of alerts.slice(0, 4)) {
    const isUpdate = alert.type === 'update';
    const notifOptions: NotificationOptions = {
      body: alert.message,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      tag: alert.id,
      dir: 'rtl',
      lang: 'ar',
      data: {
        targetTab: alert.targetTab,
        alertType: alert.type,
        url: isUpdate ? '/?action=update' : `/?tab=${encodeURIComponent(alert.targetTab)}`,
      },
    };

    try {
      if (swReg && typeof swReg.showNotification === 'function') {
        await swReg.showNotification(alert.title, {
          ...notifOptions,
          renotify: true,
          vibrate: [200, 100, 200],
        } as NotificationOptions);
        continue;
      }
    } catch {
      // Fall back to direct Notification constructor if SW notification fails
    }

    try {
      const n = new Notification(alert.title, notifOptions);
      n.onclick = () => {
        try {
          window.focus();
        } catch {
          // ignore
        }
        if (isUpdate) {
          onTriggerUpdate?.();
          window.dispatchEvent(new CustomEvent('mutafawiqat:focus-update-banner'));
        } else {
          onOpenTab?.(alert.targetTab);
        }
        n.close();
      };
    } catch {
      // ignore Web Notification API restriction errors
    }
  }
}

export async function registerOsNotificationTapListener(
  onOpenTab: (tab: StudentTargetTab) => void,
  onTriggerUpdate?: () => void
): Promise<() => void> {
  const cleanups: Array<() => void> = [];

  if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
    const onSwMessage = (ev: MessageEvent) => {
      const data = ev.data as {
        type?: string;
        targetTab?: string;
        alertType?: string;
      } | null;
      if (!data || data.type !== 'MUTAFAWIQAT_NOTIFICATION_CLICK') return;
      if (data.alertType === 'update') {
        onTriggerUpdate?.();
        window.dispatchEvent(new CustomEvent('mutafawiqat:focus-update-banner'));
        return;
      }
      if (isValidStudentTargetTab(data.targetTab)) {
        onOpenTab(data.targetTab);
      }
    };
    navigator.serviceWorker.addEventListener('message', onSwMessage);
    cleanups.push(() => {
      navigator.serviceWorker.removeEventListener('message', onSwMessage);
    });
  }

  if (isNativeNotificationPlatform()) {
    try {
      const handle = await LocalNotifications.addListener('localNotificationActionPerformed', (ev) => {
        const extra = ev.notification?.extra as
          | { targetTab?: string; alertType?: string; action?: string }
          | undefined;
        if (extra?.action === 'open_update' || extra?.alertType === 'update') {
          onTriggerUpdate?.();
          window.dispatchEvent(new CustomEvent('mutafawiqat:focus-update-banner'));
          return;
        }
        if (isValidStudentTargetTab(extra?.targetTab)) {
          onOpenTab(extra.targetTab);
        }
      });
      cleanups.push(() => {
        void handle.remove();
      });
    } catch {
      // ignore
    }
  }

  return () => {
    for (const fn of cleanups) {
      try {
        fn();
      } catch {
        // ignore
      }
    }
  };
}

export async function registerDevicePushNotifications(options: {
  onToken: (token: string, platform: 'android' | 'ios') => void | Promise<void>;
  onOpenTab?: (tab: StudentTargetTab) => void;
  onTriggerUpdate?: () => void;
}): Promise<() => void> {
  if (!isNativeNotificationPlatform()) return () => {};
  const rawPlatform = Capacitor.getPlatform();
  if (rawPlatform !== 'android' && rawPlatform !== 'ios') return () => {};

  const removers: Array<() => void> = [];
  try {
    if (rawPlatform === 'android') {
      const fcmReady = await isNativeFirebaseMessagingConfigured();
      if (!fcmReady) {
        return () => {};
      }
    }
    await ensureAndroidChannels();
    const perm = await PushNotifications.checkPermissions();
    let granted = perm.receive === 'granted';
    if (!granted && perm.receive === 'prompt') {
      const requested = await PushNotifications.requestPermissions();
      granted = requested.receive === 'granted';
    }
    if (!granted) return () => {};

    const regHandle = await PushNotifications.addListener('registration', (token) => {
      const val = typeof token?.value === 'string' ? token.value.trim() : '';
      if (val) {
        void Promise.resolve(options.onToken(val, rawPlatform)).catch(() => {});
      }
    });
    removers.push(() => {
      void regHandle.remove();
    });

    const errHandle = await PushNotifications.addListener('registrationError', () => {
      // Gracefully ignore when google-services.json / APNs entitlement is not yet configured
    });
    removers.push(() => {
      void errHandle.remove();
    });

    const recvHandle = await PushNotifications.addListener('pushNotificationReceived', (notification) => {
      const data = notification.data as { targetTab?: string; alertType?: string } | undefined;
      const alertType =
        data?.alertType === 'grade' ||
        data?.alertType === 'schedule' ||
        data?.alertType === 'exam' ||
        data?.alertType === 'file' ||
        data?.alertType === 'message' ||
        data?.alertType === 'birthday' ||
        data?.alertType === 'update'
          ? data.alertType
          : 'notice';
      const targetTab: StudentTargetTab = isValidStudentTargetTab(data?.targetTab)
        ? data.targetTab
        : alertType === 'grade'
        ? 'grades'
        : alertType === 'schedule'
        ? 'schedule'
        : alertType === 'exam'
        ? 'exams'
        : alertType === 'file'
        ? 'files'
        : alertType === 'message'
        ? 'messages'
        : alertType === 'birthday'
        ? 'profile'
        : 'notices';

      const title = notification.title?.trim() || 'إشعار جديد';
      const message = notification.body?.trim() || '';
      if (title || message) {
        void showOsLocalNotifications(
          [
            {
              id: `push:${Date.now()}`,
              type: alertType,
              title,
              message,
              createdAt: new Date().toISOString(),
              targetTab,
            },
          ],
          options.onOpenTab,
          options.onTriggerUpdate
        );
      }
    });
    removers.push(() => {
      void recvHandle.remove();
    });

    const actionHandle = await PushNotifications.addListener('pushNotificationActionPerformed', (ev) => {
      const data = ev.notification?.data as { targetTab?: string; alertType?: string } | undefined;
      if (data?.alertType === 'update') {
        options.onTriggerUpdate?.();
        window.dispatchEvent(new CustomEvent('mutafawiqat:focus-update-banner'));
        return;
      }
      if (isValidStudentTargetTab(data?.targetTab)) {
        options.onOpenTab?.(data.targetTab);
      }
    });
    removers.push(() => {
      void actionHandle.remove();
    });

    await PushNotifications.register();
  } catch {
    // Gracefully stay on local + background notifications if native FCM isn't configured yet
  }

  return () => {
    for (const remove of removers) {
      try {
        remove();
      } catch {
        // ignore
      }
    }
  };
}


