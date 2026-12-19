import { useEffect, useState } from 'react';
import type { AppIconConfig } from '../utils/schoolLogic';
import { subscribePublicAppIconFirestore } from '../services/firestoreSchool';

const CUSTOM_ICON_EVENT = 'mutafawiqat:custom-icon-updated';

let latestCustomIcon: AppIconConfig | null = null;
let hasSubscribed = false;
const listeners = new Set<(icon: AppIconConfig | null) => void>();
let unsubscribeFirestore: (() => void) | null = null;

function applyHeadFavicons(icon: AppIconConfig | null): void {
  if (typeof document === 'undefined') return;
  const href = icon
    ? `data:${icon.mimeType};base64,${icon.dataBase64}`
    : '/pwa-192x192.png';
  document.querySelectorAll<HTMLLinkElement>('link[rel="icon"]').forEach((el) => {
    if (icon) {
      el.setAttribute('href', href);
      el.setAttribute('type', icon.mimeType);
    } else if (el.getAttribute('sizes') === '512x512') {
      el.setAttribute('href', '/pwa-512x512.png');
      el.setAttribute('type', 'image/png');
    } else if (el.getAttribute('type') === 'image/x-icon' || el.getAttribute('href')?.startsWith('/favicon')) {
      el.setAttribute('href', '/favicon.ico');
      el.setAttribute('type', 'image/x-icon');
    } else {
      el.setAttribute('href', '/pwa-192x192.png');
      el.setAttribute('type', 'image/png');
    }
  });
  document.querySelectorAll<HTMLLinkElement>('link[rel="apple-touch-icon"]').forEach((el) => {
    el.setAttribute('href', icon ? href : '/apple-touch-icon.png');
  });
}

function broadcastCustomIcon(icon: AppIconConfig | null): void {
  latestCustomIcon = icon;
  applyHeadFavicons(icon);
  listeners.forEach((cb) => cb(icon));
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(CUSTOM_ICON_EVENT, { detail: icon }));
  }
}

export function notifyCustomAppIconChanged(icon: AppIconConfig | null): void {
  broadcastCustomIcon(icon);
}

export function usePublicAppIcon(): AppIconConfig | null {
  const [icon, setIcon] = useState<AppIconConfig | null>(latestCustomIcon);

  useEffect(() => {
    const onUpdate = (next: AppIconConfig | null) => setIcon(next);
    listeners.add(onUpdate);

    if (!hasSubscribed) {
      hasSubscribed = true;
      unsubscribeFirestore = subscribePublicAppIconFirestore((next) => {
        broadcastCustomIcon(next);
      });
    } else {
      setIcon(latestCustomIcon);
    }

    return () => {
      listeners.delete(onUpdate);
      if (listeners.size === 0 && unsubscribeFirestore) {
        unsubscribeFirestore();
        unsubscribeFirestore = null;
        hasSubscribed = false;
      }
    };
  }, []);

  return icon;
}

export function getCustomAppIconDataUrl(icon: AppIconConfig | null): string | null {
  if (!icon || !icon.dataBase64 || !icon.mimeType) return null;
  return `data:${icon.mimeType};base64,${icon.dataBase64}`;
}
