import { useCallback, useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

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

function checkIsStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    checkIsNativeCapacitor() ||
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

function checkIsAppleTouchDevice(): boolean {
  if (typeof window === 'undefined' || checkIsNativeCapacitor()) return false;
  const ua = window.navigator.userAgent.toLowerCase();
  const isIPhoneOrIPadUa = /iphone|ipad|ipod/.test(ua);
  const isIPadOsDesktopUa =
    ua.includes('macintosh') &&
    typeof window.navigator.maxTouchPoints === 'number' &&
    window.navigator.maxTouchPoints > 1;
  return isIPhoneOrIPadUa || isIPadOsDesktopUa;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(() => checkIsStandalone());
  const [isIOS, setIsIOS] = useState<boolean>(() => checkIsAppleTouchDevice());

  useEffect(() => {
    setIsInstalled(checkIsStandalone());
    setIsIOS(checkIsAppleTouchDevice());

    if (checkIsNativeCapacitor()) {
      setDeferredPrompt(null);
      return undefined;
    }

    const standaloneQuery = window.matchMedia('(display-mode: standalone)');
    const onDisplayChange = () => {
      setIsInstalled(checkIsStandalone());
    };

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    standaloneQuery.addEventListener?.('change', onDisplayChange);
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      standaloneQuery.removeEventListener?.('change', onDisplayChange);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const install = useCallback(async () => {
    if (!deferredPrompt || checkIsNativeCapacitor()) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  }, [deferredPrompt]);

  const isNative = checkIsNativeCapacitor();

  return {
    isInstallable: !isNative && Boolean(deferredPrompt),
    isInstalled: isNative || isInstalled,
    isIOS: !isNative && isIOS,
    install,
  };
}
