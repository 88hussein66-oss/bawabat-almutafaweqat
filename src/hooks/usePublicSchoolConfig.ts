import { useEffect, useState } from 'react';
import { subscribePublicSchoolConfigFirestore } from '../services/firestoreSchool';
import { getDefaultPublicSchoolConfig, type PublicSchoolConfig } from '../utils/schoolLogic';

let cachedConfig: PublicSchoolConfig = getDefaultPublicSchoolConfig();
const listeners = new Set<(cfg: PublicSchoolConfig) => void>();
let activeUnsubscribe: (() => void) | null = null;
let subscriberCount = 0;

function ensureSharedSubscription(): void {
  if (activeUnsubscribe) return;
  activeUnsubscribe = subscribePublicSchoolConfigFirestore((nextCfg) => {
    cachedConfig = nextCfg;
    for (const listener of listeners) {
      listener(nextCfg);
    }
  });
}

export function usePublicSchoolConfig(): PublicSchoolConfig {
  const [config, setConfig] = useState<PublicSchoolConfig>(cachedConfig);

  useEffect(() => {
    subscriberCount += 1;
    listeners.add(setConfig);
    setConfig(cachedConfig);
    ensureSharedSubscription();

    return () => {
      listeners.delete(setConfig);
      subscriberCount = Math.max(0, subscriberCount - 1);
      if (subscriberCount === 0 && activeUnsubscribe) {
        activeUnsubscribe();
        activeUnsubscribe = null;
      }
    };
  }, []);

  return config;
}
