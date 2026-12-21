import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { registerSW } from 'virtual:pwa-register';
import {
  APP_BUNDLED_RELEASE_CODE,
  APP_SEEN_ASSETS_STORAGE_KEY,
  APP_SEEN_BUILD_STORAGE_KEY,
  APP_SEEN_ICON_STORAGE_KEY,
  APP_SEEN_RELEASE_CODE_STORAGE_KEY,
  CANONICAL_GITHUB_REPO,
  type AppReleaseConfig,
  type ApkSignatureConflictInfo,
  type GithubReleaseMetadata,
  buildGithubReleaseAssetUrls,
  buildPendingAppUpdateNotification,
  buildVersionedAssetUrl,
  detectApkSignatureConflict,
  enforceImmutableCredits,
  evaluateInstantAutoSync,
  extractGithubRepoFromUrls,
  formatShortCertFingerprint,
  resolveEffectiveReleaseUpdate,
  sanitizeUserFacingErrorMessage,
} from '../utils/schoolLogic';
import {
  NativeUpdater,
  cancelNativeApkDownload,
  clearNativeUpdateNotification,
  fetchLatestGithubRelease,
  getBakedGithubRepoSlug,
  getBakedNativeVersionCode,
  getNativeUpdaterInfo,
  runNativeBackgroundCheckNow,
  saveNativeApkToDownloadsAndOpenUninstall,
  syncNativeBackgroundContext,
  type NativeAppInfo,
  type NativeDownloadProgress,
} from '../plugins/nativeUpdater';
import { getBakedApiOrigin } from '../utils/api';
import { showOsLocalNotifications } from '../utils/nativeNotifications';
import { usePublicSchoolConfig } from './usePublicSchoolConfig';

interface AppVersionPayload {
  version: string;
  buildId: string;
  assetsBuildId?: string;
  iconHash?: string;
  packageName?: string;
  releaseConfig?: AppReleaseConfig;
}

export interface ReleaseBroadcastPayload {
  version: string;
  buildId: string;
  assetsBuildId?: string;
  iconHash?: string;
  versionCode: number;
  releaseTitle: string;
  releaseNotes: string;
  supervisorCredit: string;
  preparerCredit: string;
  updatedAt: string;
}

export const APP_UPDATES_CHANNEL = 'mutafawiqat_app_updates';
const AUTO_RELOAD_THROTTLE_KEY = 'abu_edwad_baneen_last_auto_reload';
const GITHUB_CHECK_MIN_INTERVAL_MS = 15_000;

function checkIsNativeCapacitor(): boolean {
  try {
    if (Capacitor.isNativePlatform()) return true;
  } catch {
    // ignore outside Capacitor webview
  }
  if (typeof window === 'undefined') return false;
  const winCap = (window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  if (typeof winCap?.isNativePlatform === 'function' && winCap.isNativePlatform()) {
    return true;
  }
  const origin = window.location?.origin ?? '';
  return origin.startsWith('capacitor://') || origin.startsWith('ionic://');
}

function getNativeOsPlatform(): 'android' | 'ios' | 'web' {
  try {
    const p = Capacitor.getPlatform();
    if (p === 'android' || p === 'ios') return p;
  } catch {
    // ignore
  }
  return 'web';
}

function readStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function readNumberStorage(key: string): number | null {
  const raw = readStorage(key);
  if (!raw) return null;
  const num = Number(raw);
  return Number.isFinite(num) && num >= 1 ? Math.floor(num) : null;
}

function writeStorage(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // ignore storage quota/privacy mode errors
  }
}

function canAutoReloadNow(): boolean {
  try {
    const raw = window.sessionStorage.getItem(AUTO_RELOAD_THROTTLE_KEY);
    const last = raw ? Number(raw) : 0;
    const now = Date.now();
    if (Number.isFinite(last) && now - last < 8000) {
      return false;
    }
    window.sessionStorage.setItem(AUTO_RELOAD_THROTTLE_KEY, String(now));
    return true;
  } catch {
    return true;
  }
}

function updateHeadIconLinks(iconHash: string): void {
  if (typeof document === 'undefined' || !iconHash) return;
  const selectors = ['link[rel="icon"]', 'link[rel="apple-touch-icon"]'];
  for (const selector of selectors) {
    document.querySelectorAll<HTMLLinkElement>(selector).forEach((linkEl) => {
      const href = linkEl.getAttribute('href');
      if (!href || !href.startsWith('/')) return;
      const nextHref = buildVersionedAssetUrl(href, iconHash);
      if (href !== nextHref) {
        linkEl.setAttribute('href', nextHref);
      }
    });
  }
  window.dispatchEvent(new CustomEvent('mutafawiqat:icon-updated', { detail: iconHash }));
}

async function clearStaticAssetCaches(): Promise<void> {
  if (typeof window === 'undefined' || !('caches' in window)) return;
  const keys = await window.caches.keys();
  await Promise.all(
    keys
      .filter(
        (k) =>
          k.includes('workbox') ||
          k.includes('precache') ||
          k.includes('app-identity-assets')
      )
      .map((k) => window.caches.delete(k))
  );
}

export function useAppAutoUpdate() {
  const publicConfig = usePublicSchoolConfig();
  const isNativePlatform = checkIsNativeCapacitor();
  const nativePlatform = getNativeOsPlatform();

  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [hasBinaryUpdate, setHasBinaryUpdate] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [justUpdated, setJustUpdated] = useState(false);
  const [needsInstallPermission, setNeedsInstallPermission] = useState(false);
  const [downloadCanceled, setDownloadCanceled] = useState(false);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const [signatureConflict, setSignatureConflict] = useState<
    (ApkSignatureConflictInfo & { detected: boolean }) | null
  >(null);
  const [resolvingConflict, setResolvingConflict] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState<NativeDownloadProgress | null>(null);
  const [appVersion, setAppVersion] = useState<string | null>(null);
  const [nextVersion, setNextVersion] = useState<string | null>(null);
  const [releaseTitle, setReleaseTitle] = useState<string | null>(null);
  const [releaseNotes, setReleaseNotes] = useState<string | null>(null);
  const [releaseConfig, setReleaseConfig] = useState<AppReleaseConfig | null>(null);
  const [packageDownloadUrl, setPackageDownloadUrl] = useState<string | null>(null);

  const [nativeAppInfo, setNativeAppInfo] = useState<NativeAppInfo | null>(() =>
    isNativePlatform
      ? {
          versionCode: getBakedNativeVersionCode(),
          versionName: '1.0.0',
          packageName: 'iq.edu.abu_edwad_baneen',
          platform: nativePlatform,
          canRequestPackageInstalls: true,
          cachedApkReady: false,
        }
      : null
  );
  const [nativeInfoLoaded, setNativeInfoLoaded] = useState(!isNativePlatform);
  const [githubRelease, setGithubRelease] = useState<GithubReleaseMetadata | null>(null);
  const [checkingRelease, setCheckingRelease] = useState(false);
  const [lastReleaseCheckedAt, setLastReleaseCheckedAt] = useState<number | null>(null);

  const latestBuildIdRef = useRef<string | null>(null);
  const latestAssetsIdRef = useRef<string | null>(null);
  const latestIconHashRef = useRef<string | null>(null);
  const latestReleaseCodeRef = useRef<number>(APP_BUNDLED_RELEASE_CODE);
  const swNeedRefreshRef = useRef(false);
  const swRegistrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const updateSwFnRef = useRef<((reloadPage?: boolean) => Promise<void>) | null>(null);
  const reloadingRef = useRef(false);
  const lastGithubCheckAtRef = useRef<number>(0);
  const waitingInstallPermissionRef = useRef(false);
  const lastOsNotifiedReleaseKeyRef = useRef<string | null>(null);
  const lastPromptedVersionKeyRef = useRef<string | null>(null);
  const applyUpdateNowRef = useRef<(() => Promise<void>) | null>(null);

  const resolvedRepoSlug = useMemo(() => {
    return (
      getBakedGithubRepoSlug() ||
      extractGithubRepoFromUrls(publicConfig.apkDownloadUrl, publicConfig.iosDownloadUrl) ||
      CANONICAL_GITHUB_REPO
    );
  }, [publicConfig.apkDownloadUrl, publicConfig.iosDownloadUrl]);

  const repoUrls = useMemo(
    () => buildGithubReleaseAssetUrls(resolvedRepoSlug),
    [resolvedRepoSlug]
  );

  const effectiveResolution = useMemo(
    () =>
      resolveEffectiveReleaseUpdate({
        platform: nativePlatform,
        installedNativeVersionCode: nativeAppInfo?.versionCode ?? getBakedNativeVersionCode(),
        nativeInfoReady: nativeInfoLoaded,
        bundledReleaseCode: APP_BUNDLED_RELEASE_CODE,
        seenReleaseCode: readNumberStorage(APP_SEEN_RELEASE_CODE_STORAGE_KEY),
        publicConfig,
        githubRelease,
        repoUrls,
      }),
    [
      nativePlatform,
      nativeAppInfo?.versionCode,
      nativeInfoLoaded,
      publicConfig,
      githubRelease,
      repoUrls,
    ]
  );

  const fallbackApkUrl = useMemo(() => {
    const primary = effectiveResolution.apkUrl ?? '';
    // Only supply a fallback when the server/manifest explicitly returned one;
    // guessing a private GitHub URL causes misleading 404 errors when primary fails.
    const rawFallback = githubRelease?.fallbackApkUrl || '';
    if (!rawFallback || rawFallback === primary) return undefined;
    return rawFallback;
  }, [effectiveResolution.apkUrl, githubRelease?.fallbackApkUrl]);

  const performSilentReload = useCallback(async () => {
    if (reloadingRef.current || checkIsNativeCapacitor()) return;
    if (!canAutoReloadNow()) {
      setUpdateAvailable(true);
      return;
    }
    reloadingRef.current = true;
    try {
      await clearStaticAssetCaches();
      if (swNeedRefreshRef.current && updateSwFnRef.current) {
        await updateSwFnRef.current(true);
      }
    } catch {
      // fallback to standard reload
    }
    window.location.reload();
  }, []);

  // Load native installed package version + listen to in-app APK/IPA download progress
  useEffect(() => {
    if (!isNativePlatform) return;
    let active = true;

    const refreshNativeInfoAndResume = async () => {
      const info = await getNativeUpdaterInfo();
      if (!active) return;
      setNativeAppInfo(info);
      setAppVersion(info.versionName);
      setNativeInfoLoaded(true);

      if (
        waitingInstallPermissionRef.current &&
        info.platform === 'android' &&
        info.canRequestPackageInstalls &&
        info.cachedApkReady
      ) {
        waitingInstallPermissionRef.current = false;
        setNeedsInstallPermission(false);
        try {
          await NativeUpdater.installCachedApk();
        } catch {
          // user can retry via install button
        }
      }
    };

    void refreshNativeInfoAndResume();

    let progressHandle: { remove: () => Promise<void> } | null = null;
    void NativeUpdater.addListener('downloadProgress', (progress) => {
      if (!active) return;
      if (progress.stage === 'canceled') {
        setInstalling(false);
        setDownloadProgress(null);
        setDownloadCanceled(true);
        return;
      }
      if (progress.stage === 'signature_conflict') {
        setInstalling(false);
        setDownloadProgress(null);
        setUpdateError(null);
        setSignatureConflict((prev) => ({
          detected: true,
          hasConflict: true,
          installedShort:
            prev?.installedShort || formatShortCertFingerprint(nativeAppInfo?.signingCertSha256),
          incomingShort:
            prev?.incomingShort || formatShortCertFingerprint(effectiveResolution.apkSigningSha256),
        }));
        return;
      }
      if (progress.stage === 'error' && progress.message) {
        setInstalling(false);
        setDownloadProgress(null);
        setUpdateError(
          sanitizeUserFacingErrorMessage(
            progress.message,
            'تعذر إتمام التحديث المباشر، يرجى المحاولة مرة أخرى.'
          )
        );
        return;
      }
      if (progress.stage === 'installed') {
        setInstalling(false);
        setDownloadProgress(null);
        setUpdateAvailable(false);
        setSignatureConflict(null);
        setJustUpdated(true);
        void refreshNativeInfoAndResume();
        return;
      }
      setDownloadCanceled(false);
      setDownloadProgress(progress);
      if (progress.stage === 'needs_permission') {
        setNeedsInstallPermission(true);
        waitingInstallPermissionRef.current = true;
      }
    })
      .then((handle) => {
        if (!active) {
          void handle.remove();
        } else {
          progressHandle = handle;
        }
      })
      .catch(() => {
        // ignore if plugin event bridge unavailable
      });

    const onResumeCheck = () => {
      if (document.visibilityState === 'visible') {
        void refreshNativeInfoAndResume();
      }
    };
    const onFocusCheck = () => {
      void refreshNativeInfoAndResume();
    };

    document.addEventListener('visibilitychange', onResumeCheck);
    window.addEventListener('focus', onFocusCheck);

    return () => {
      active = false;
      void progressHandle?.remove();
      document.removeEventListener('visibilitychange', onResumeCheck);
      window.removeEventListener('focus', onFocusCheck);
    };
  }, [isNativePlatform]);

  // Sync repository slug to native background updater service even before login
  useEffect(() => {
    if (!isNativePlatform || !resolvedRepoSlug) return;
    const apiOrigin = getBakedApiOrigin();
    void syncNativeBackgroundContext({
      githubRepo: resolvedRepoSlug,
      ...(apiOrigin ? { apiOrigin } : {}),
    });
  }, [isNativePlatform, resolvedRepoSlug]);

  // Periodically check server release proxy / GitHub Releases for newer APK / IPA builds
  useEffect(() => {
    let active = true;

    const checkGithubRelease = async (force = false) => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      const now = Date.now();
      if (!force && now - lastGithubCheckAtRef.current < GITHUB_CHECK_MIN_INTERVAL_MS) {
        return;
      }
      lastGithubCheckAtRef.current = now;
      const fetched = await fetchLatestGithubRelease(repoUrls);
      if (active && fetched) {
        setGithubRelease(fetched);
      }
    };

    void checkGithubRelease(true);

    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void checkGithubRelease(false);
      }
    }, 120_000);

    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void checkGithubRelease(false);
      }
    };
    const onFocus = () => {
      void checkGithubRelease(false);
    };
    const onOnline = () => {
      void checkGithubRelease(true);
    };

    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onFocus);
    window.addEventListener('online', onOnline);

    return () => {
      active = false;
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('online', onOnline);
    };
  }, [repoUrls, publicConfig.releaseVersionCode]);

  const checkForUpdatesNow = useCallback(async (): Promise<boolean> => {
    setCheckingRelease(true);
    try {
      lastGithubCheckAtRef.current = Date.now();
      const [fetched] = await Promise.all([
        fetchLatestGithubRelease(repoUrls),
        isNativePlatform ? runNativeBackgroundCheckNow() : Promise.resolve(false),
      ]);
      setLastReleaseCheckedAt(Date.now());
      if (fetched) {
        setGithubRelease(fetched);
        return true;
      }
      return false;
    } finally {
      setCheckingRelease(false);
    }
  }, [isNativePlatform, repoUrls]);

  // Combine cloud PublicSchoolConfig + GitHub Release metadata into update prompt state
  useEffect(() => {
    latestReleaseCodeRef.current = publicConfig.releaseVersionCode;

    if (effectiveResolution.nextBaselineCodeToPersist !== null) {
      writeStorage(
        APP_SEEN_RELEASE_CODE_STORAGE_KEY,
        String(effectiveResolution.nextBaselineCodeToPersist)
      );
    }

    setHasBinaryUpdate(effectiveResolution.hasBinaryUpdate);

    if (effectiveResolution.hasDataUpdate) {
      window.dispatchEvent(new CustomEvent('mutafawiqat:online-refresh'));
    }

    if (effectiveResolution.hasUpdate) {
      const promptVersionKey = String(
        effectiveResolution.targetNativeVersionCode ??
          effectiveResolution.nextVersionLabel ??
          publicConfig.releaseVersionCode
      );
      setNextVersion(effectiveResolution.nextVersionLabel);
      setReleaseTitle(effectiveResolution.releaseTitle);
      setReleaseNotes(effectiveResolution.releaseNotes);
      const pkgUrl =
        nativePlatform === 'ios'
          ? effectiveResolution.ipaUrl || effectiveResolution.apkUrl
          : effectiveResolution.apkUrl;
      setPackageDownloadUrl(pkgUrl);
      const conflictInfo =
        nativePlatform === 'android'
          ? detectApkSignatureConflict({
              installedCertSha256: nativeAppInfo?.signingCertSha256,
              incomingCertSha256: effectiveResolution.apkSigningSha256,
            })
          : { hasConflict: false, installedShort: '', incomingShort: '' };

      if (lastPromptedVersionKeyRef.current !== promptVersionKey) {
        lastPromptedVersionKeyRef.current = promptVersionKey;
        setDismissed(false);
        setUpdateError(null);
        setDownloadCanceled(false);
        setSignatureConflict(conflictInfo.hasConflict ? { ...conflictInfo, detected: true } : null);
      } else if (conflictInfo.hasConflict) {
        setSignatureConflict({ ...conflictInfo, detected: true });
      }
      setUpdateAvailable(true);

      const notifEval = buildPendingAppUpdateNotification({
        hasUpdate: true,
        targetVersionCode:
          effectiveResolution.targetNativeVersionCode ??
          (publicConfig.releaseVersionCode > 1 ? publicConfig.releaseVersionCode : null),
        nextVersionLabel: effectiveResolution.nextVersionLabel,
        releaseTitle: effectiveResolution.releaseTitle,
        releaseNotes: effectiveResolution.releaseNotes,
        lastNotifiedKey: lastOsNotifiedReleaseKeyRef.current,
      });
      if (notifEval.shouldNotify && notifEval.alert) {
        lastOsNotifiedReleaseKeyRef.current = notifEval.versionKey;
        void showOsLocalNotifications([notifEval.alert], undefined, () => {
          void applyUpdateNowRef.current?.();
        });
      }
    } else if (!swNeedRefreshRef.current) {
      lastOsNotifiedReleaseKeyRef.current = null;
      lastPromptedVersionKeyRef.current = null;
      setUpdateAvailable(false);
      setHasBinaryUpdate(false);
      setDismissed(false);
      setUpdateError(null);
      setSignatureConflict(null);
      setDownloadCanceled(false);
      setPackageDownloadUrl(null);
      setDownloadProgress(null);
      setNeedsInstallPermission(false);
      setNextVersion(null);
      void clearNativeUpdateNotification();
    }
  }, [
    effectiveResolution,
    nativeAppInfo?.signingCertSha256,
    nativePlatform,
    publicConfig.releaseVersionCode,
  ]);

  const resumeCachedInstall = useCallback(async () => {
    if (!isNativePlatform || nativePlatform !== 'android') return;
    setUpdateError(null);
    setInstalling(true);
    try {
      const result = await NativeUpdater.installCachedApk();
      if (result.status === 'needs_install_permission') {
        setNeedsInstallPermission(true);
        waitingInstallPermissionRef.current = true;
      } else if (result.status === 'installer_launched') {
        setNeedsInstallPermission(false);
        waitingInstallPermissionRef.current = false;
      } else if (result.status === 'missing_cached_file' && effectiveResolution.apkUrl) {
        const dlRes = await NativeUpdater.downloadAndInstallApk({
          url: effectiveResolution.apkUrl,
          ...(fallbackApkUrl ? { fallbackUrl: fallbackApkUrl } : {}),
        });
        if (dlRes.status === 'needs_install_permission') {
          setNeedsInstallPermission(true);
          waitingInstallPermissionRef.current = true;
        }
      }
    } catch (err) {
      setUpdateError(
        sanitizeUserFacingErrorMessage(
          err,
          'تعذر تشغيل مثبت التحديث حالياً، يرجى المحاولة مرة أخرى.'
        )
      );
    } finally {
      setInstalling(false);
    }
  }, [effectiveResolution.apkUrl, fallbackApkUrl, isNativePlatform, nativePlatform]);

  const applyUpdateNow = useCallback(async () => {
    if (installing) return;
    setUpdateError(null);
    setDownloadCanceled(false);
    setInstalling(true);
    const isNative = checkIsNativeCapacitor();

    try {
      if (isNative && effectiveResolution.hasBinaryUpdate) {
        if (nativePlatform === 'android' && effectiveResolution.apkUrl) {
          setDownloadProgress({
            stage: 'connecting',
            percent: 0,
            bytesRead: 0,
            totalBytes: -1,
          });
          const res = await NativeUpdater.downloadAndInstallApk({
            url: effectiveResolution.apkUrl,
            ...(fallbackApkUrl ? { fallbackUrl: fallbackApkUrl } : {}),
          });
          if (res.status === 'canceled') {
            setDownloadProgress(null);
            setDownloadCanceled(true);
          } else if (res.status === 'signature_conflict') {
            setDownloadProgress(null);
            setUpdateError(null);
            setSignatureConflict({
              detected: true,
              hasConflict: true,
              installedShort: formatShortCertFingerprint(
                res.installedCertSha256 || nativeAppInfo?.signingCertSha256
              ),
              incomingShort: formatShortCertFingerprint(
                res.incomingCertSha256 || effectiveResolution.apkSigningSha256
              ),
            });
          } else if (res.status === 'already_installed') {
            setDownloadProgress(null);
            setNeedsInstallPermission(false);
            setUpdateAvailable(false);
            setHasBinaryUpdate(false);
            setUpdateError(null);
            setSignatureConflict(null);
            setJustUpdated(true);
            void clearNativeUpdateNotification();
          } else if (res.status === 'needs_install_permission') {
            setNeedsInstallPermission(true);
            waitingInstallPermissionRef.current = true;
          } else if (res.status === 'installer_launched') {
            setNeedsInstallPermission(false);
            waitingInstallPermissionRef.current = false;
            window.dispatchEvent(new CustomEvent('mutafawiqat:online-refresh'));
          }
          return;
        }

        if (
          nativePlatform === 'ios' &&
          (effectiveResolution.iosPlistUrl || effectiveResolution.ipaUrl)
        ) {
          setDownloadProgress({
            stage: 'connecting',
            percent: 0,
            bytesRead: 0,
            totalBytes: -1,
          });
          const res = await NativeUpdater.installIpaUpdate({
            ipaUrl: effectiveResolution.ipaUrl ?? '',
            plistUrl: effectiveResolution.iosPlistUrl ?? '',
            preferOtaManifest: effectiveResolution.iosSigned,
          });
          if (res.status === 'ota_manifest_launched' || res.status === 'ipa_share_opened') {
            window.dispatchEvent(new CustomEvent('mutafawiqat:online-refresh'));
          }
          return;
        }
      }

      if (latestReleaseCodeRef.current > 0) {
        writeStorage(APP_SEEN_RELEASE_CODE_STORAGE_KEY, String(latestReleaseCodeRef.current));
      }
      if (latestBuildIdRef.current) {
        writeStorage(APP_SEEN_BUILD_STORAGE_KEY, latestBuildIdRef.current);
      }
      if (latestAssetsIdRef.current) {
        writeStorage(APP_SEEN_ASSETS_STORAGE_KEY, latestAssetsIdRef.current);
      }
      if (latestIconHashRef.current) {
        writeStorage(APP_SEEN_ICON_STORAGE_KEY, latestIconHashRef.current);
        updateHeadIconLinks(latestIconHashRef.current);
      }

      await clearStaticAssetCaches();

      if (!isNative && swNeedRefreshRef.current && updateSwFnRef.current) {
        await updateSwFnRef.current(true);
        window.location.reload();
        return;
      }

      if (!isNative) {
        const res = await fetch('/api/app/version', { cache: 'no-store' });
        if (res.ok) {
          const text = await res.text();
          const data = JSON.parse(text) as AppVersionPayload;
          if (data?.buildId) {
            latestBuildIdRef.current = data.buildId;
            writeStorage(APP_SEEN_BUILD_STORAGE_KEY, data.buildId);
          }
          if (data?.assetsBuildId) {
            latestAssetsIdRef.current = data.assetsBuildId;
            writeStorage(APP_SEEN_ASSETS_STORAGE_KEY, data.assetsBuildId);
          }
          if (data?.iconHash) {
            latestIconHashRef.current = data.iconHash;
            writeStorage(APP_SEEN_ICON_STORAGE_KEY, data.iconHash);
            updateHeadIconLinks(data.iconHash);
          }
          if (data?.version) setAppVersion(data.version);
          if (data?.releaseConfig) {
            const credits = enforceImmutableCredits();
            const safeCfg: AppReleaseConfig = {
              ...data.releaseConfig,
              supervisorCredit: credits.supervisorCredit,
              preparerCredit: credits.preparerCredit,
            };
            setReleaseConfig(safeCfg);
            window.dispatchEvent(new CustomEvent('mutafawiqat:app-info', { detail: safeCfg }));
          }
        }
      }

      window.dispatchEvent(new CustomEvent('mutafawiqat:online-refresh'));
      setUpdateAvailable(false);
      setDismissed(false);
      setJustUpdated(true);
      if (!isNative && swNeedRefreshRef.current) {
        window.location.reload();
      }
    } catch (err) {
      if (isNative && effectiveResolution.hasBinaryUpdate) {
        setDownloadProgress(null);
        setUpdateError(
          sanitizeUserFacingErrorMessage(
            err,
            'تعذر تنزيل التحديث حالياً، يرجى التحقق من اتصال الإنترنت والمحاولة مرة أخرى.'
          )
        );
      } else {
        window.dispatchEvent(new CustomEvent('mutafawiqat:online-refresh'));
        setUpdateAvailable(false);
        setJustUpdated(true);
      }
    } finally {
      setInstalling(false);
    }
  }, [effectiveResolution, fallbackApkUrl, installing, nativePlatform]);

  useEffect(() => {
    applyUpdateNowRef.current = applyUpdateNow;
  }, [applyUpdateNow]);

  const cancelDownload = useCallback(async () => {
    try {
      await cancelNativeApkDownload();
    } catch {
      // ignore cancel errors
    }
    setInstalling(false);
    setDownloadProgress(null);
    setDownloadCanceled(true);
    setUpdateError(null);
  }, []);

  const resolveSignatureConflict = useCallback(async () => {
    if (resolvingConflict || nativePlatform !== 'android') return;
    setResolvingConflict(true);
    setUpdateError(null);
    try {
      const targetUrl = packageDownloadUrl || effectiveResolution.apkUrl || undefined;
      const safeVer = (nextVersion || 'latest').replace(/[^A-Za-z0-9._-]/g, '_');
      const res = await saveNativeApkToDownloadsAndOpenUninstall({
        url: targetUrl,
        fileName: `BawabatAlMutafaweqat-${safeVer}.apk`,
      });
      if (!res.saved && !res.openedBrowser && !res.openedUninstall) {
        setUpdateError(
          'يرجى تنزيل الحزمة الجديدة في التنزيلات ثم إزالة النسخة الحالية وتثبيت الجديدة.'
        );
      }
    } finally {
      setResolvingConflict(false);
    }
  }, [
    effectiveResolution.apkUrl,
    nativePlatform,
    nextVersion,
    packageDownloadUrl,
    resolvingConflict,
  ]);

  const dismissPrompt = useCallback(() => {
    setDismissed(true);
  }, []);

  const reopenPrompt = useCallback(() => {
    setDismissed(false);
  }, []);

  useEffect(() => {
    if (!justUpdated) return;
    const timer = window.setTimeout(() => setJustUpdated(false), 4500);
    return () => window.clearTimeout(timer);
  }, [justUpdated]);

  useEffect(() => {
    if (checkIsNativeCapacitor()) return;

    let active = true;

    const handleIncomingVersion = (input: {
      buildId: string;
      assetsBuildId?: string;
      iconHash?: string;
      version?: string;
      cfg?: AppReleaseConfig;
      fromLocalPublish?: boolean;
    }) => {
      if (!active || !input.buildId) return;
      latestBuildIdRef.current = input.buildId;
      if (input.assetsBuildId) latestAssetsIdRef.current = input.assetsBuildId;
      if (input.iconHash) latestIconHashRef.current = input.iconHash;
      if (input.version) setAppVersion(input.version);

      if (input.cfg) {
        const credits = enforceImmutableCredits();
        const safeCfg: AppReleaseConfig = {
          ...input.cfg,
          supervisorCredit: credits.supervisorCredit,
          preparerCredit: credits.preparerCredit,
        };
        setReleaseConfig(safeCfg);
        setReleaseTitle((prev) => safeCfg.releaseTitle || prev);
        setReleaseNotes((prev) => safeCfg.releaseNotes || prev);
        window.dispatchEvent(new CustomEvent('mutafawiqat:app-info', { detail: safeCfg }));
      }

      const decision = evaluateInstantAutoSync({
        seenAssetsBuildId: readStorage(APP_SEEN_ASSETS_STORAGE_KEY),
        serverAssetsBuildId: input.assetsBuildId,
        seenIconHash: readStorage(APP_SEEN_ICON_STORAGE_KEY),
        serverIconHash: input.iconHash,
        seenReleaseBuildId: readStorage(APP_SEEN_BUILD_STORAGE_KEY),
        serverReleaseBuildId: input.buildId,
      });

      if (decision.nextIconHashToPersist) {
        writeStorage(APP_SEEN_ICON_STORAGE_KEY, decision.nextIconHashToPersist);
        updateHeadIconLinks(decision.nextIconHashToPersist);
      } else if (input.iconHash) {
        updateHeadIconLinks(input.iconHash);
      }

      if (decision.nextAssetsBuildIdToPersist) {
        writeStorage(APP_SEEN_ASSETS_STORAGE_KEY, decision.nextAssetsBuildIdToPersist);
      }

      if (decision.nextReleaseBuildIdToPersist) {
        writeStorage(APP_SEEN_BUILD_STORAGE_KEY, decision.nextReleaseBuildIdToPersist);
      }

      if (decision.shouldReloadForAssets) {
        if (input.version) setNextVersion(input.version);
        void swRegistrationRef.current?.update().catch(() => {});
        void performSilentReload();
        return;
      }

      if (decision.shouldSyncRelease) {
        if (input.version) setNextVersion(input.version);
        window.dispatchEvent(new CustomEvent('mutafawiqat:online-refresh'));
        if (!input.fromLocalPublish && swNeedRefreshRef.current) {
          setDismissed(false);
          setUpdateAvailable(true);
        }
      }
    };

    const hadControllerAtBoot =
      typeof navigator !== 'undefined' &&
      'serviceWorker' in navigator &&
      Boolean(navigator.serviceWorker.controller);

    const onControllerChange = () => {
      if (!active || !hadControllerAtBoot) return;
      void performSilentReload();
    };

    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
    }

    let swCleanup: (() => void) | undefined;
    try {
      const updateSW = registerSW({
        immediate: true,
        onNeedRefresh() {
          swNeedRefreshRef.current = true;
          setDismissed(false);
          setUpdateAvailable(true);
          const swEval = buildPendingAppUpdateNotification({
            hasUpdate: true,
            targetVersionCode: null,
            nextVersionLabel: null,
            releaseTitle: null,
            releaseNotes: null,
            lastNotifiedKey: lastOsNotifiedReleaseKeyRef.current,
          });
          if (swEval.shouldNotify && swEval.alert) {
            lastOsNotifiedReleaseKeyRef.current = swEval.versionKey;
            void showOsLocalNotifications([swEval.alert], undefined, () => {
              void applyUpdateNowRef.current?.();
            });
          }
        },
        onRegisteredSW(_swUrl, registration) {
          if (!registration) return;
          swRegistrationRef.current = registration;
          const checkSw = () => {
            if (navigator.onLine) {
              void registration.update().catch(() => {});
            }
          };
          checkSw();
          const timer = window.setInterval(checkSw, 30000);
          window.addEventListener('online', checkSw);
          window.addEventListener('focus', checkSw);
          swCleanup = () => {
            window.clearInterval(timer);
            window.removeEventListener('online', checkSw);
            window.removeEventListener('focus', checkSw);
          };
        },
      });
      updateSwFnRef.current = updateSW;
    } catch {
      // ignore SW registration failure in restricted environments
    }

    const checkServerVersion = async () => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      try {
        const res = await fetch('/api/app/version', { cache: 'no-store' });
        if (!res.ok) return;
        const text = await res.text();
        const data = JSON.parse(text) as AppVersionPayload;
        if (!active || !data?.buildId) return;
        handleIncomingVersion({
          buildId: data.buildId,
          assetsBuildId: data.assetsBuildId,
          iconHash: data.iconHash,
          version: data.version,
          cfg: data.releaseConfig,
        });
      } catch {
        // ignore offline/transient fetch errors
      }
    };

    void checkServerVersion();

    const applyBroadcastPayload = (
      payload: ReleaseBroadcastPayload,
      fromLocalPublish = false
    ) => {
      if (!active || !payload?.buildId) return;
      const credits = enforceImmutableCredits();
      const cfg: AppReleaseConfig = {
        versionCode: payload.versionCode,
        versionLabel: payload.version,
        releaseTitle: payload.releaseTitle,
        releaseNotes: payload.releaseNotes,
        supervisorCredit: credits.supervisorCredit,
        preparerCredit: credits.preparerCredit,
        updatedAt: payload.updatedAt,
      };
      handleIncomingVersion({
        buildId: payload.buildId,
        assetsBuildId: payload.assetsBuildId,
        iconHash: payload.iconHash,
        version: payload.version,
        cfg,
        fromLocalPublish,
      });
    };

    let appEvents: EventSource | null = null;
    if (typeof EventSource !== 'undefined') {
      try {
        appEvents = new EventSource('/api/app/events');
        appEvents.addEventListener('connected', (ev) => {
          if (!active) return;
          try {
            const payload = JSON.parse((ev as MessageEvent<string>).data) as {
              buildId?: string;
              assetsBuildId?: string;
              iconHash?: string;
            };
            if (
              (payload.buildId && payload.buildId !== readStorage(APP_SEEN_BUILD_STORAGE_KEY)) ||
              (payload.assetsBuildId &&
                payload.assetsBuildId !== readStorage(APP_SEEN_ASSETS_STORAGE_KEY)) ||
              (payload.iconHash && payload.iconHash !== readStorage(APP_SEEN_ICON_STORAGE_KEY))
            ) {
              void checkServerVersion();
            }
          } catch {
            // ignore
          }
        });
        appEvents.addEventListener('app_update', (ev) => {
          if (!active) return;
          try {
            const payload = JSON.parse(
              (ev as MessageEvent<string>).data
            ) as ReleaseBroadcastPayload;
            applyBroadcastPayload(payload, false);
          } catch {
            // ignore malformed event payload
          }
        });
      } catch {
        // ignore EventSource errors
      }
    }

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        channel = new BroadcastChannel(APP_UPDATES_CHANNEL);
        channel.addEventListener('message', (ev: MessageEvent<ReleaseBroadcastPayload>) => {
          applyBroadcastPayload(ev.data, false);
        });
      } catch {
        // ignore restricted environments
      }
    }

    const onLocalReleasePublished = (ev: Event) => {
      const payload = (ev as CustomEvent<ReleaseBroadcastPayload>).detail;
      applyBroadcastPayload(payload, true);
    };
    window.addEventListener('mutafawiqat:release-published', onLocalReleasePublished);

    const pollInterval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void checkServerVersion();
      }
    }, 20000);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void checkServerVersion();
        if (navigator.onLine) {
          void swRegistrationRef.current?.update().catch(() => {});
        }
      }
    };
    const handleOnline = () => {
      void checkServerVersion();
    };
    const handleFocus = () => {
      void checkServerVersion();
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('online', handleOnline);
    window.addEventListener('focus', handleFocus);

    return () => {
      active = false;
      if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
      }
      swCleanup?.();
      appEvents?.close();
      channel?.close();
      window.removeEventListener('mutafawiqat:release-published', onLocalReleasePublished);
      window.clearInterval(pollInterval);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('focus', handleFocus);
    };
  }, [performSilentReload]);

  return {
    updateAvailable,
    dismissed,
    isNativePlatform,
    hasBinaryUpdate,
    installing,
    downloadProgress,
    downloadCanceled,
    needsInstallPermission,
    updateError,
    signatureConflict,
    resolvingConflict,
    justUpdated,
    appVersion,
    installedVersionCode: nativeAppInfo?.versionCode ?? getBakedNativeVersionCode(),
    nextVersion,
    releaseTitle,
    releaseNotes,
    releaseConfig,
    packageDownloadUrl,
    applyUpdateNow,
    cancelDownload,
    resolveSignatureConflict,
    resumeCachedInstall,
    checkForUpdatesNow,
    checkingRelease,
    lastReleaseCheckedAt,
    dismissPrompt,
    reopenPrompt,
  };
}
