import React, { useEffect, useState } from 'react';
import { GraduationCap } from 'lucide-react';
import { buildVersionedAssetUrl } from '../utils/schoolLogic';
import { getCustomAppIconDataUrl, usePublicAppIcon } from '../hooks/usePublicAppIcon';

interface SchoolCrestProps {
  size?: 'sm' | 'md' | 'lg';
}

export const APP_BACKGROUND_CREST_SRC =
  '/assets/aistudio/FB_IMG_1796283008681_8d8ba69f.jpg';

export const SCHOOL_CREST_SRC =
  '/assets/aistudio/image_9ad1f249_1ea90514.jpg';

export function useLiveSchoolCrestSrc(): string {
  const customIcon = usePublicAppIcon();
  const [iconHash, setIconHash] = useState<string | null>(null);

  useEffect(() => {
    const onIconUpdated = (ev: Event) => {
      const nextHash = (ev as CustomEvent<string>).detail;
      if (typeof nextHash === 'string' && nextHash) {
        setIconHash(nextHash);
      }
    };
    window.addEventListener('mutafawiqat:icon-updated', onIconUpdated);
    return () => {
      window.removeEventListener('mutafawiqat:icon-updated', onIconUpdated);
    };
  }, []);

  const customDataUrl = getCustomAppIconDataUrl(customIcon);
  if (customDataUrl) return customDataUrl;
  return buildVersionedAssetUrl(SCHOOL_CREST_SRC, iconHash);
}

export const SchoolCrest: React.FC<SchoolCrestProps> = ({ size = 'md' }) => {
  const [failed, setFailed] = useState(false);
  const crestSrc = useLiveSchoolCrestSrc();

  useEffect(() => {
    setFailed(false);
  }, [crestSrc]);

  const dims =
    size === 'sm'
      ? 'w-9 h-9'
      : size === 'lg'
      ? 'w-14 h-14'
      : 'w-11 h-11';

  if (failed) {
    return (
      <div
        className={`${dims} rounded-xl bg-[#0F4C81] text-white flex items-center justify-center shrink-0 border border-slate-200 dark:border-slate-700`}
      >
        <GraduationCap className={size === 'lg' ? 'w-7 h-7' : 'w-5 h-5'} />
      </div>
    );
  }

  return (
    <img
      src={crestSrc}
      alt="أيقونة وشعار ثانوية المتفوقات الثانية"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${dims} rounded-xl object-cover border border-amber-300/60 dark:border-amber-400/40 bg-white shrink-0 shadow-xs`}
    />
  );
};
