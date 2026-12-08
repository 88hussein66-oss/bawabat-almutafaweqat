import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

function sanitizeDownloadFileName(rawName: string): string {
  const cleaned = rawName
    .trim()
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_')
    .replace(/\s+/g, '_');
  return cleaned || `download_${Date.now()}`;
}

export async function blobToBase64String(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error('تعذر تحويل الملف للتحميل.'));
        return;
      }
      const commaIdx = reader.result.indexOf(',');
      resolve(commaIdx >= 0 ? reader.result.slice(commaIdx + 1) : reader.result);
    };
    reader.onerror = () => reject(new Error('تعذر قراءة بيانات الملف قبل التنزيل.'));
    reader.readAsDataURL(blob);
  });
}

function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function triggerBrowserDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = fileName;
    anchor.rel = 'noopener';
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
}

export async function saveOrShareDownload(input: {
  fileName: string;
  mimeType: string;
  data: Blob | Uint8Array | string;
}): Promise<{ method: 'native-share' | 'native-documents' | 'web-blob'; savedPath?: string }> {
  const safeName = sanitizeDownloadFileName(input.fileName);

  let blob: Blob;
  let base64Payload: string | null = null;

  if (input.data instanceof Blob) {
    blob = input.data;
  } else if (input.data instanceof Uint8Array) {
    const copy = new Uint8Array(input.data.byteLength);
    copy.set(input.data);
    blob = new Blob([copy.buffer], { type: input.mimeType });
    base64Payload = uint8ArrayToBase64(copy);
  } else {
    blob = new Blob([input.data], { type: input.mimeType });
  }

  if (!Capacitor.isNativePlatform()) {
    triggerBrowserDownload(blob, safeName);
    return { method: 'web-blob' };
  }

  const base64Data = base64Payload ?? (await blobToBase64String(blob));
  const uniqueCachePath = `downloads/${Date.now()}_${safeName}`;

  try {
    await Filesystem.writeFile({
      path: uniqueCachePath,
      data: base64Data,
      directory: Directory.Cache,
      recursive: true,
    });
    const { uri } = await Filesystem.getUri({
      path: uniqueCachePath,
      directory: Directory.Cache,
    });
    const shareCheck = await Share.canShare().catch(() => ({ value: true }));
    if (shareCheck.value !== false) {
      await Share.share({
        title: safeName,
        url: uri,
        dialogTitle: 'حفظ أو مشاركة الملف',
      });
      return { method: 'native-share', savedPath: uri };
    }
  } catch (err) {
    const message = err instanceof Error ? err.message.toLowerCase() : '';
    if (message.includes('cancel') || message.includes('abort')) {
      return { method: 'native-share' };
    }
  }

  await Filesystem.writeFile({
    path: `Mutafawiqat/${safeName}`,
    data: base64Data,
    directory: Directory.Documents,
    recursive: true,
  });
  return { method: 'native-documents', savedPath: `Mutafawiqat/${safeName}` };
}
