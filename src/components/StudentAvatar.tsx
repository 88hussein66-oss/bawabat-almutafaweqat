import React, { useEffect, useState } from 'react';
import { User } from 'lucide-react';
import { fetchAuthenticatedBlobUrl } from '../utils/fileHelpers';

interface StudentAvatarProps {
  avatarUrl?: string | null;
  fullName: string;
  token: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<StudentAvatarProps['size']>, string> = {
  sm: 'w-9 h-9 text-xs',
  md: 'w-12 h-12 text-sm',
  lg: 'w-16 h-16 text-lg',
};

export const StudentAvatar: React.FC<StudentAvatarProps> = ({
  avatarUrl,
  fullName,
  token,
  size = 'md',
  className = '',
}) => {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    if (!avatarUrl) {
      setSrc(null);
      return;
    }
    const controller = new AbortController();

    void fetchAuthenticatedBlobUrl(avatarUrl, token, controller.signal).then((url) => {
      if (!controller.signal.aborted) {
        setSrc(url);
      }
    });

    return () => {
      controller.abort();
    };
  }, [avatarUrl, token]);

  const initial = fullName.trim().slice(0, 1);

  if (src) {
    return (
      <img
        src={src}
        alt={`الصورة الشخصية لـ ${fullName}`}
        className={`${SIZE_CLASSES[size]} rounded-full object-cover border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 shrink-0 ${className}`}
      />
    );
  }

  return (
    <div
      aria-label={fullName}
      className={`${SIZE_CLASSES[size]} rounded-full border border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/60 text-[#0F4C81] dark:text-sky-300 font-extrabold flex items-center justify-center shrink-0 select-none ${className}`}
    >
      {initial ? <span>{initial}</span> : <User className="w-1/2 h-1/2" />}
    </div>
  );
};
