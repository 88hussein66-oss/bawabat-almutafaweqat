import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import type { StudentNotificationAlert } from './schoolLogic';

export type OsNotificationPermissionState = 'granted' | 'denied' | 'prompt' | 'unsupported';

const DEFAULT_CHANNEL_ID = 'mutafawiqat_alerts';

let nativeChannelInitialized = false;
let localNotificationIdSeq = Math.floor(Date.now() % 1000000);

function isNativePlatform(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

async function ensureAndroidChannel(): Promise<void> {
  if (nativeChannelInitialized || !isNativePlatform()) return;
  try {
    if (Capacitor.getPlatform() === 'android') {
      await LocalNotifications.createChannel({
        id: DEFAULT_CHANNEL_ID,
        name: 'تنبيهات بوابة المتفوقات',
        description: 'إشعارات التبليغات والدرجات والجداول المدرسية',
        importance: 5,
        visibility: 1,
        vibration: true,
        sound: 'default',
        lights: true,
      });
    }
    nativeChannelInitialized = true;
  } catch {
    // ignore channel setup errors on older Android WebViews
  }
}

export async function getOsNotificationPermissionState(): Promise<OsNotificationPermissionState> {
  if (typeof window === 'undefined') return 'unsupported';

  if (isNativePlatform()) {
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

  if (isNativePlatform()) {
    try {
      await ensureAndroidChannel();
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

export async function showOsLocalNotifications(
  alerts: StudentNotificationAlert[],
  onOpenTab?: (tab: StudentNotificationAlert['targetTab']) => void
): Promise<void> {
  if (!alerts.length || typeof window === 'undefined') return;

  const perm = await getOsNotificationPermissionState();
  if (perm !== 'granted') return;

  if (isNativePlatform()) {
    try {
      await ensureAndroidChannel();
      const items = alerts.slice(0, 5).map((alert) => {
        localNotificationIdSeq = (localNotificationIdSeq + 1) % 2000000000;
        return {
          id: localNotificationIdSeq,
          title: alert.title,
          body: alert.message,
          channelId: DEFAULT_CHANNEL_ID,
          smallIcon: 'ic_launcher',
          sound: 'default',
          extra: { targetTab: alert.targetTab, alertId: alert.id },
          schedule: { at: new Date(Date.now() + 250) },
        };
      });
      await LocalNotifications.schedule({ notifications: items });
    } catch {
      // ignore local notification failures
    }
    return;
  }

  if (!('Notification' in window)) return;
  for (const alert of alerts.slice(0, 3)) {
    try {
      const n = new Notification(alert.title, {
        body: alert.message,
        icon: '/pwa-192x192.png',
        badge: '/pwa-192x192.png',
        tag: alert.id,
        dir: 'rtl',
        lang: 'ar',
      });
      n.onclick = () => {
        try {
          window.focus();
        } catch {
          // ignore
        }
        onOpenTab?.(alert.targetTab);
        n.close();
      };
    } catch {
      // ignore Web Notification API restriction errors (e.g., mobile Chrome requires SW)
    }
  }
}

export async function registerOsNotificationTapListener(
  onOpenTab: (tab: StudentNotificationAlert['targetTab']) => void
): Promise<() => void> {
  if (!isNativePlatform()) return () => {};
  try {
    const handle = await LocalNotifications.addListener('localNotificationActionPerformed', (ev) => {
      const rawTab = (ev.notification?.extra as { targetTab?: string } | undefined)?.targetTab;
      if (rawTab === 'notices' || rawTab === 'grades' || rawTab === 'schedule') {
        onOpenTab(rawTab);
      }
    });
    return () => {
      void handle.remove();
    };
  } catch {
    return () => {};
  }
}
