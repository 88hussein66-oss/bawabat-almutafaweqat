import React, { useEffect, useState } from 'react';
import { Image as ImageIcon } from 'lucide-react';
import { fetchAuthenticatedImageUrl } from '../utils/fileHelpers';

interface FilePreviewImageProps {
  fileId: string;
  alt: string;
  token: string;
  className?: string;
  kind?: 'file' | 'schedule-image';
  mimeType?: string;
  onResolvedUrl?: (url: string) => void;
}

export const FilePreviewImage: React.FC<FilePreviewImageProps> = ({
  fileId,
  alt,
  token,
  className = 'w-full h-44 object-cover rounded-xl',
  kind = 'file',
  mimeType = 'image/png',
  onResolvedUrl,
}) => {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let objectUrl: string | null = null;

    void fetchAuthenticatedImageUrl(fileId, token, controller.signal, kind, mimeType).then(
      (url) => {
        if (url && !controller.signal.aborted) {
          objectUrl = url;
          setSrc(url);
          onResolvedUrl?.(url);
        }
      }
    );

    return () => {
      controller.abort();
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [fileId, token, kind, mimeType, onResolvedUrl]);

  if (!src) {
    return (
      <div
        className={`${className} bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 dark:text-slate-500`}
      >
        <ImageIcon className="w-7 h-7" />
      </div>
    );
  }

  return <img src={src} alt={alt} className={className} />;
};
