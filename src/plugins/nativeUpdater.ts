import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { resolveApiEndpointUrl } from '../utils/api';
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
}

export type NativeDownloadStage =
  | 'connecting'
  | 'downloading'
  | 'verifying'
  | 'needs_permission'
  | 'ready_to_install'
  | 'error';

export interface NativeDownloadProgress {
  stage: NativeDownloadStage;
  percent: number;
  bytesRead: number;
  totalBytes: number;
}

export interface NativeInstallResult {
  status: string;
  fileReady: boolean;
}

export interface BackgroundSyncContextPayload {
  githubRepo: string;
  apiKey?: string;
  projectId?: string;
  firestoreDatabaseId?: string;
  studentId?: string;
  studentUid?: string;
  schoolId?: string;
  gradeLevel?: string;
  section?: string;
  refreshToken?: string;
  snapshotJson?: string;
}

export interface PendingLaunchAction {
  targetTab?: string;
  action?: string;
}

interface NativeUpdaterPluginInterface {
  getAppInfo(): Promise<NativeAppInfo>;
  fetchLatestRelease?(options: { repoSlug: string }): Promise<{ payloadJson?: string }>;
  downloadAndInstallApk(options: { url: string; fallbackUrl?: string }): Promise<NativeInstallResult>;
  installCachedApk(): Promise<NativeInstallResult>;
  installIpaUpdate(options: {
    ipaUrl: string;
    plistUrl?: string;
    preferOtaManifest?: boolean;
  }): Promise<NativeInstallResult>;
  syncBackgroundContext?(options: BackgroundSyncContextPayload): Promise<{ ok: boolean }>;
  clearStudentBackgroundContext?(): Promise<{ ok: boolean }>;
  clearUpdateNotification?(): Promise<{ ok: boolean }>;
  consumePendingLaunchAction?(): Promise<PendingLaunchAction>;
  isFirebaseMessagingConfigured?(): Promise<{ configured?: boolean }>;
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
      const nativeRes = await NativeUpdater.fetchLatestRelease({ repoSlug: repoUrls.repoSlug });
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
        if (json && json.available === false) {
          return null;
        }
        const parsed = parseGithubReleasePayload(json);
        if (parsed) return parsed;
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

export { NativeUpdater };

