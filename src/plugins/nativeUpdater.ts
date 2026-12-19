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

interface NativeUpdaterPluginInterface {
  getAppInfo(): Promise<NativeAppInfo>;
  downloadAndInstallApk(options: { url: string }): Promise<NativeInstallResult>;
  installCachedApk(): Promise<NativeInstallResult>;
  installIpaUpdate(options: {
    ipaUrl: string;
    plistUrl?: string;
    preferOtaManifest?: boolean;
  }): Promise<NativeInstallResult>;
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
  // 1. Prefer server-side streaming proxy (supports private GitHub repos via server GITHUB_TOKEN)
  try {
    const querySuffix = repoUrls?.repoSlug
      ? `?repo=${encodeURIComponent(repoUrls.repoSlug)}`
      : '';
    const { targetUrl } = resolveApiEndpointUrl(`/api/app/release/latest${querySuffix}`);
    const proxyRes = await fetch(targetUrl, {
      cache: 'no-store',
    });
    if (proxyRes.ok) {
      const text = await proxyRes.text();
      const parsed = parseGithubReleasePayload(JSON.parse(text));
      if (parsed) return parsed;
    }
  } catch {
    // Fall through to direct public GitHub release URLs
  }

  if (!repoUrls) return null;

  // 2. Try direct app-release.json from public latest release assets
  try {
    const manifestRes = await fetch(repoUrls.releaseJsonUrl, {
      cache: 'no-store',
    });
    if (manifestRes.ok) {
      const text = await manifestRes.text();
      const parsed = parseGithubReleasePayload(JSON.parse(text));
      if (parsed) return parsed;
    }
  } catch {
    // Fall through to GitHub REST API
  }

  // 3. Fallback to public GitHub Releases REST API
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

export { NativeUpdater };
