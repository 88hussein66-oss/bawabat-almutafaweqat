import { useCallback, useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { registerSW } from 'virtual:pwa-register';
import {
  APP_BUNDLED_RELEASE_CODE,
  APP_SEEN_ASSETS_STORAGE_KEY,
  APP_SEEN_BUILD_STORAGE_KEY,
  APP_SEEN_ICON_STORAGE_KEY,
  APP_SEEN_RELEASE_CODE_STORAGE_KEY,
  type AppReleaseConfig,
  buildVersionedAssetUrl,
  enforceImmutableCredits,
  evaluateInstantAutoSync,
  evaluatePublicReleaseUpdate,
} from '../utils/schoolLogic';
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
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [justUpdated, setJustUpdated] = useState(false);
  const [appVersion, setAppVersion] = useState<string | null>(null);
  const [nextVersion, setNextVersion] = useState<string | null>(null);
  const [releaseTitle, setReleaseTitle] = useState<string | null>(null);
  const [releaseNotes, setReleaseNotes] = useState<string | null>(null);
  const [releaseConfig, setReleaseConfig] = useState<AppReleaseConfig | null>(null);
  const [packageDownloadUrl, setPackageDownloadUrl] = useState<string | null>(null);

  const latestBuildIdRef = useRef<string | null>(null);
  const latestAssetsIdRef = useRef<string | null>(null);
  const latestIconHashRef = useRef<string | null>(null);
  const latestReleaseCodeRef = useRef<number>(APP_BUNDLED_RELEASE_CODE);
  const swNeedRefreshRef = useRef(false);
  const swRegistrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const updateSwFnRef = useRef<((reloadPage?: boolean) => Promise<void>) | null>(null);
  const reloadingRef = useRef(false);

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

  // Monitor cloud PublicSchoolConfig OTA updates across Web, PWA, Android & iOS
  useEffect(() => {
    latestReleaseCodeRef.current = publicConfig.releaseVersionCode;
    const seenCode = readNumberStorage(APP_SEEN_RELEASE_CODE_STORAGE_KEY);
    const decision = evaluatePublicReleaseUpdate({
      bundledReleaseCode: APP_BUNDLED_RELEASE_CODE,
      seenReleaseCode: seenCode,
      remoteReleaseCode: publicConfig.releaseVersionCode,
    });

    if (decision.nextBaselineCodeToPersist !== null) {
      writeStorage(APP_SEEN_RELEASE_CODE_STORAGE_KEY, String(decision.nextBaselineCodeToPersist));
    }

    if (decision.hasUpdate) {
      setNextVersion(publicConfig.releaseVersionLabel || null);
      setReleaseTitle(publicConfig.releaseTitle || null);
      setReleaseNotes(publicConfig.releaseNotes || null);
      const platform = getNativeOsPlatform();
      const pkgUrl =
        platform === 'ios'
          ? publicConfig.iosDownloadUrl || publicConfig.apkDownloadUrl || null
          : publicConfig.apkDownloadUrl || null;
      setPackageDownloadUrl(pkgUrl);
      setDismissed(false);
      setUpdateAvailable(true);
    }
  }, [publicConfig]);

  const applyUpdateNow = useCallback(async () => {
    if (installing) return;
    setInstalling(true);
    const isNative = checkIsNativeCapacitor();
    try {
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
    } catch {
      window.dispatchEvent(new CustomEvent('mutafawiqat:online-refresh'));
      setUpdateAvailable(false);
      setJustUpdated(true);
    } finally {
      setInstalling(false);
    }
  }, [installing]);

  const dismissPrompt = useCallback(() => {
    setDismissed(true);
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
        if (!input.fromLocalPublish) {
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
    updateAvailable: updateAvailable && !dismissed,
    installing,
    justUpdated,
    appVersion,
    nextVersion,
    releaseTitle,
    releaseNotes,
    releaseConfig,
    packageDownloadUrl,
    applyUpdateNow,
    dismissPrompt,
  };
}
