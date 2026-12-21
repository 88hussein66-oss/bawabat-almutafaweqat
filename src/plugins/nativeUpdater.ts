import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { getBakedApiOrigin, resolveApiEndpointUrl } from '../utils/api';
import {
  APP_BUNDLED_RELEASE_CODE,
  type GithubReleaseAssetUrls,
  type GithubReleaseMetadata,
  normalizeGithubRepoSlug,
  parseGithubReleasePayload,
} from '../utils/schoolLogic';

export interface NativeAppInfo {
  versionCode: number;
  versionName: string;
  packageName: string;
  platform: 'android' | 'ios' | 'web';
  canRequestPackageInstalls: boolean;
  cachedApkReady: boolean;
  signingCertSha256?: string;
}

export type NativeDownloadStage =
  | 'connecting'
  | 'downloading'
  | 'verifying'
  | 'needs_permission'
  | 'ready_to_install'
  | 'installed'
  | 'canceled'
  | 'signature_conflict'
  | 'error';

export interface NativeDownloadProgress {
  stage: NativeDownloadStage;
  percent: number;
  bytesRead: number;
  totalBytes: number;
  message?: string;
}

export interface NativeInstallResult {
  status: string;
  fileReady: boolean;
  installedCertSha256?: string;
  incomingCertSha256?: string;
}

export interface BackgroundSyncContextPayload {
  apiOrigin?: string;
  githubRepo: string;
  apiKey?: string;
  projectId?: string;
  firestoreDatabaseId?: string;
  role?: 'student' | 'admin';
  adminId?: string;
  adminSnapshotJson?: string;
  studentId?: string;
  studentUid?: string;
  schoolId?: string;
  gradeLevel?: string;
  section?: string;
  refreshToken?: string;
  snapshotJson?: string;
}

export interface BackgroundSyncStatus {
  platform: 'android' | 'ios' | 'web';
  notificationsEnabled: boolean;
  ignoringBatteryOptimizations: boolean;
  firebaseMessagingConfigured: boolean;
  foregroundServiceRunning: boolean;
  workManagerScheduled?: boolean;
  exactAlarmAllowed: boolean;
  lastBgSyncAt: number;
  lastBgSyncStatus: string;
}

export interface PendingLaunchAction {
  targetTab?: string;
  action?: string;
}

interface NativeUpdaterPluginInterface {
  getAppInfo(): Promise<NativeAppInfo>;
  fetchLatestRelease?(options: { repoSlug: string; apiOrigin?: string }): Promise<{ payloadJson?: string }>;
  downloadAndInstallApk(options: { url: string; fallbackUrl?: string }): Promise<NativeInstallResult>;
  cancelDownload?(): Promise<{ ok?: boolean }>;
  installCachedApk(): Promise<NativeInstallResult>;
  saveApkToDownloadsAndOpenUninstall?(options: {
    url?: string;
    fileName?: string;
  }): Promise<{ saved?: boolean; openedBrowser?: boolean; openedUninstall?: boolean }>;
  installIpaUpdate(options: {
    ipaUrl: string;
    plistUrl?: string;
    preferOtaManifest?: boolean;
  }): Promise<NativeInstallResult>;
  syncBackgroundContext?(options: BackgroundSyncContextPayload): Promise<{ ok: boolean }>;
  clearStudentBackgroundContext?(): Promise<{ ok: boolean }>;
  clearUpdateNotification?(): Promise<{ ok: boolean }>;
  clearDeliveredNotifications?(): Promise<{ ok?: boolean }>;
  consumePendingLaunchAction?(): Promise<PendingLaunchAction>;
  isFirebaseMessagingConfigured?(): Promise<{ configured?: boolean }>;
  getBackgroundSyncStatus?(): Promise<Partial<BackgroundSyncStatus>>;
  requestIgnoreBatteryOptimizations?(): Promise<{ opened?: boolean; alreadyIgnoring?: boolean }>;
  requestExactAlarmPermission?(): Promise<{ opened?: boolean; alreadyAllowed?: boolean }>;
  openAppNotificationSettings?(): Promise<{ opened?: boolean }>;
  openOemAutostartSettings?(): Promise<{ opened?: boolean }>;
  sendTestHeadsUpNotification?(): Promise<{ sent?: boolean }>;
  runBackgroundCheckNow?(): Promise<{
    ok?: boolean;
    lastBgSyncAt?: number;
    lastBgSyncStatus?: string;
  }>;
  showLocalAlerts?(options: {
    alerts: Array<{
      id: string;
      type: string;
      title: string;
      message: string;
      targetTab: string;
    }>;
  }): Promise<{ shown?: number }>;
  addListener(
    eventName: 'downloadProgress',
    listenerFunc: (progress: NativeDownloadProgress) => void
  ): Promise<PluginListenerHandle>;
}

const NativeUpdater = registerPlugin<NativeUpdaterPluginInterface>('NativeUpdater');

export function getBakedGithubRepoSlug(): string | null {
  try {
    if (typeof __MTF_GITHUB_REPO__ === 'string' && __MTF_GITHUB_REPO__.trim()) {
      return normalizeGithubRepoSlug(__MTF_GITHUB_REPO__);
    }
  } catch {
    // ignore outside Vite build
  }
  return null;
}

export function getBakedNativeVersionCode(): number {
  try {
    if (typeof __MTF_NATIVE_VERSION_CODE__ === 'number' && __MTF_NATIVE_VERSION_CODE__ >= 1) {
      return Math.floor(__MTF_NATIVE_VERSION_CODE__);
    }
  } catch {
    // ignore
  }
  return APP_BUNDLED_RELEASE_CODE;
}

export function getBakedNativeVersionName(): string {
  try {
    if (typeof __MTF_NATIVE_VERSION_NAME__ === 'string' && __MTF_NATIVE_VERSION_NAME__.trim()) {
      return __MTF_NATIVE_VERSION_NAME__.trim();
    }
  } catch {
    // ignore
  }
  return '1.0.0';
}

export async function getNativeUpdaterInfo(): Promise<NativeAppInfo> {
  const fallbackPlatform = Capacitor.getPlatform();
  const safePlatform: 'android' | 'ios' | 'web' =
    fallbackPlatform === 'android' || fallbackPlatform === 'ios' ? fallbackPlatform : 'web';

  const fallback: NativeAppInfo = {
    versionCode: getBakedNativeVersionCode(),
    versionName: getBakedNativeVersionName(),
    packageName: 'iq.edu.abu_edwad_baneen',
    platform: safePlatform,
    canRequestPackageInstalls: true,
    cachedApkReady: false,
  };

  if (safePlatform === 'web') {
    return fallback;
  }

  try {
    const info = await NativeUpdater.getAppInfo();
    return {
      versionCode:
        typeof info?.versionCode === 'number' && Number.isFinite(info.versionCode) && info.versionCode >= 1
          ? Math.floor(info.versionCode)
          : fallback.versionCode,
      versionName:
        typeof info?.versionName === 'string' && info.versionName.trim()
          ? info.versionName.trim()
          : fallback.versionName,
      packageName: info?.packageName || fallback.packageName,
      platform: safePlatform,
      canRequestPackageInstalls: Boolean(info?.canRequestPackageInstalls ?? true),
      cachedApkReady: Boolean(info?.cachedApkReady),
      signingCertSha256:
        typeof info?.signingCertSha256 === 'string' ? info.signingCertSha256.trim().toLowerCase() : '',
    };
  } catch {
    return fallback;
  }
}

export async function fetchLatestGithubRelease(
  repoUrls: GithubReleaseAssetUrls | null
): Promise<GithubReleaseMetadata | null> {
  const isNative = (() => {
    try {
      return Capacitor.isNativePlatform();
    } catch {
      return false;
    }
  })();

  // 1. On native mobile apps, prefer zero-CORS native HTTP fetcher first (no browser redirect/CORS block!)
  if (isNative && repoUrls?.repoSlug && typeof NativeUpdater.fetchLatestRelease === 'function') {
    try {
      const apiOrigin = getBakedApiOrigin();
      const nativeRes = await NativeUpdater.fetchLatestRelease({
        repoSlug: repoUrls.repoSlug,
        ...(apiOrigin ? { apiOrigin } : {}),
      });
      if (nativeRes?.payloadJson) {
        const parsed = parseGithubReleasePayload(JSON.parse(nativeRes.payloadJson));
        if (parsed) return parsed;
      }
    } catch {
      // Fall through to server proxy
    }
  }

  // 2. Try server-side streaming proxy (supports private GitHub repos via server GITHUB_TOKEN)
  try {
    const querySuffix = repoUrls?.repoSlug
      ? `?repo=${encodeURIComponent(repoUrls.repoSlug)}`
      : '';
    const { targetUrl, isCrossOriginNative } = resolveApiEndpointUrl(
      `/api/app/release/latest${querySuffix}`
    );
    if (!isNative || isCrossOriginNative) {
      const proxyRes = await fetch(targetUrl, {
        cache: 'no-store',
      });
      if (proxyRes.ok) {
        const text = await proxyRes.text();
        const json = JSON.parse(text) as Record<string, unknown> | null;
        if (json && json.available !== false) {
          const parsed = parseGithubReleasePayload(json);
          if (parsed) return parsed;
        }
      }
    }
  } catch {
    // Fall through to direct GitHub Releases REST API
  }

  if (!repoUrls) return null;

  // 3. Fallback to public GitHub Releases REST API (supports browser CORS cleanly)
  try {
    const apiRes = await fetch(repoUrls.apiLatestUrl, {
      cache: 'no-store',
      headers: {
        Accept: 'application/vnd.github+json',
      },
    });
    if (!apiRes.ok) return null;
    const text = await apiRes.text();
    return parseGithubReleasePayload(JSON.parse(text));
  } catch {
    return null;
  }
}

export async function syncNativeBackgroundContext(
  payload: BackgroundSyncContextPayload
): Promise<void> {
  try {
    if (!Capacitor.isNativePlatform()) return;
    if (typeof NativeUpdater.syncBackgroundContext === 'function') {
      await NativeUpdater.syncBackgroundContext(payload);
    }
  } catch {
    // ignore outside supported native runtime
  }
}

export async function clearNativeStudentBackgroundContext(): Promise<void> {
  try {
    if (!Capacitor.isNativePlatform()) return;
    if (typeof NativeUpdater.clearStudentBackgroundContext === 'function') {
      await NativeUpdater.clearStudentBackgroundContext();
    }
  } catch {
    // ignore
  }
}

export async function clearNativeUpdateNotification(): Promise<void> {
  try {
    if (!Capacitor.isNativePlatform()) return;
    if (typeof NativeUpdater.clearUpdateNotification === 'function') {
      await NativeUpdater.clearUpdateNotification();
    }
  } catch {
    // ignore
  }
}

export async function consumeNativePendingLaunchAction(): Promise<PendingLaunchAction | null> {
  try {
    if (!Capacitor.isNativePlatform()) return null;
    if (typeof NativeUpdater.consumePendingLaunchAction === 'function') {
      return await NativeUpdater.consumePendingLaunchAction();
    }
  } catch {
    // ignore
  }
  return null;
}

export async function isNativeFirebaseMessagingConfigured(): Promise<boolean> {
  try {
    if (!Capacitor.isNativePlatform()) return false;
    if (Capacitor.getPlatform() !== 'android') return true;
    if (typeof NativeUpdater.isFirebaseMessagingConfigured === 'function') {
      const res = await NativeUpdater.isFirebaseMessagingConfigured();
      return Boolean(res?.configured);
    }
  } catch {
    // ignore
  }
  return false;
}

export async function showAndroidNativeLocalAlerts(
  alerts: Array<{
    id: string;
    type: string;
    title: string;
    message: string;
    targetTab: string;
  }>
): Promise<boolean> {
  try {
    if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') return false;
    if (typeof NativeUpdater.showLocalAlerts === 'function') {
      await NativeUpdater.showLocalAlerts({ alerts });
      return true;
    }
  } catch {
    // fall back cleanly
  }
  return false;
}

export async function getNativeBackgroundSyncStatus(): Promise<BackgroundSyncStatus | null> {
  try {
    if (!Capacitor.isNativePlatform()) return null;
    const rawPlatform = Capacitor.getPlatform();
    const safePlatform: 'android' | 'ios' | 'web' =
      rawPlatform === 'android' || rawPlatform === 'ios' ? rawPlatform : 'web';
    if (typeof NativeUpdater.getBackgroundSyncStatus === 'function') {
      const res = await NativeUpdater.getBackgroundSyncStatus();
      return {
        platform: safePlatform,
        notificationsEnabled: Boolean(res?.notificationsEnabled),
        ignoringBatteryOptimizations: Boolean(res?.ignoringBatteryOptimizations),
        firebaseMessagingConfigured: Boolean(res?.firebaseMessagingConfigured),
        foregroundServiceRunning: Boolean(res?.foregroundServiceRunning),
        workManagerScheduled: Boolean(res?.workManagerScheduled ?? true),
        exactAlarmAllowed: Boolean(res?.exactAlarmAllowed ?? true),
        lastBgSyncAt:
          typeof res?.lastBgSyncAt === 'number' && Number.isFinite(res.lastBgSyncAt)
            ? res.lastBgSyncAt
            : 0,
        lastBgSyncStatus: typeof res?.lastBgSyncStatus === 'string' ? res.lastBgSyncStatus : '',
      };
    }
  } catch {
    // ignore outside supported native runtime
  }
  return null;
}

export async function clearNativeDeliveredNotifications(): Promise<void> {
  try {
    if (!Capacitor.isNativePlatform()) return;
    if (typeof NativeUpdater.clearDeliveredNotifications === 'function') {
      await NativeUpdater.clearDeliveredNotifications();
    }
  } catch {
    // ignore
  }
}

export async function requestNativeIgnoreBatteryOptimizations(): Promise<boolean> {
  try {
    if (!Capacitor.isNativePlatform()) return false;
    if (typeof NativeUpdater.requestIgnoreBatteryOptimizations === 'function') {
      const res = await NativeUpdater.requestIgnoreBatteryOptimizations();
      return Boolean(res?.opened || res?.alreadyIgnoring);
    }
  } catch {
    // ignore
  }
  return false;
}

export async function requestNativeExactAlarmPermission(): Promise<boolean> {
  try {
    if (!Capacitor.isNativePlatform()) return false;
    if (typeof NativeUpdater.requestExactAlarmPermission === 'function') {
      const res = await NativeUpdater.requestExactAlarmPermission();
      return Boolean(res?.opened || res?.alreadyAllowed);
    }
  } catch {
    // ignore
  }
  return false;
}

export async function openNativeAppNotificationSettings(): Promise<boolean> {
  try {
    if (!Capacitor.isNativePlatform()) return false;
    if (typeof NativeUpdater.openAppNotificationSettings === 'function') {
      const res = await NativeUpdater.openAppNotificationSettings();
      return Boolean(res?.opened);
    }
  } catch {
    // ignore
  }
  return false;
}

export async function openNativeOemAutostartSettings(): Promise<boolean> {
  try {
    if (!Capacitor.isNativePlatform()) return false;
    if (typeof NativeUpdater.openOemAutostartSettings === 'function') {
      const res = await NativeUpdater.openOemAutostartSettings();
      return Boolean(res?.opened);
    }
  } catch {
    // ignore
  }
  return false;
}

export async function sendNativeTestHeadsUpNotification(): Promise<boolean> {
  try {
    if (!Capacitor.isNativePlatform()) return false;
    if (typeof NativeUpdater.sendTestHeadsUpNotification === 'function') {
      const res = await NativeUpdater.sendTestHeadsUpNotification();
      return Boolean(res?.sent);
    }
  } catch {
    // ignore
  }
  return false;
}

export async function runNativeBackgroundCheckNow(): Promise<boolean> {
  try {
    if (!Capacitor.isNativePlatform()) return false;
    if (typeof NativeUpdater.runBackgroundCheckNow === 'function') {
      const res = await NativeUpdater.runBackgroundCheckNow();
      return Boolean(res?.ok);
    }
  } catch {
    // ignore
  }
  return false;
}

export async function cancelNativeApkDownload(): Promise<boolean> {
  try {
    if (!Capacitor.isNativePlatform()) return false;
    if (typeof NativeUpdater.cancelDownload === 'function') {
      const res = await NativeUpdater.cancelDownload();
      return Boolean(res?.ok);
    }
  } catch {
    // ignore
  }
  return false;
}

export async function saveNativeApkToDownloadsAndOpenUninstall(options: {
  url?: string;
  fileName?: string;
}): Promise<{ saved: boolean; openedBrowser: boolean; openedUninstall: boolean }> {
  try {
    if (
      Capacitor.isNativePlatform() &&
      Capacitor.getPlatform() === 'android' &&
      typeof NativeUpdater.saveApkToDownloadsAndOpenUninstall === 'function'
    ) {
      const res = await NativeUpdater.saveApkToDownloadsAndOpenUninstall(options);
      return {
        saved: Boolean(res?.saved),
        openedBrowser: Boolean(res?.openedBrowser),
        openedUninstall: Boolean(res?.openedUninstall),
      };
    }
  } catch {
    // ignore
  }
  return { saved: false, openedBrowser: false, openedUninstall: false };
}

export { NativeUpdater };

