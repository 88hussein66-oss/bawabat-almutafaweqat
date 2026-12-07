import {
  downloadFirestoreBlobFile,
  fetchChunkedImageObjectUrl,
  fetchFirestoreAvatarUrl,
} from '../services/firestoreSchool';

export function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error('تعذر قراءة الملف.'));
        return;
      }
      const commaIdx = reader.result.indexOf(',');
      resolve(commaIdx >= 0 ? reader.result.slice(commaIdx + 1) : reader.result);
    };
    reader.onerror = () => reject(new Error('فشلت قراءة الملف المحدد.'));
    reader.readAsDataURL(file);
  });
}

export async function downloadAuthenticatedFile(
  fileId: string,
  originalName: string,
  _token: string,
  mimeType = 'application/octet-stream'
): Promise<void> {
  await downloadFirestoreBlobFile('schoolFiles', fileId, originalName, mimeType);
}

export async function downloadAuthenticatedScheduleImage(
  imageId: string,
  originalName: string,
  _token: string,
  mimeType = 'image/png'
): Promise<void> {
  await downloadFirestoreBlobFile('scheduleImages', imageId, originalName, mimeType);
}

export async function fetchAuthenticatedImageUrl(
  fileId: string,
  _token: string,
  signal?: AbortSignal,
  kind: 'file' | 'schedule-image' = 'file',
  mimeType = 'image/png'
): Promise<string | null> {
  if (signal?.aborted) return null;
  const collectionKind = kind === 'schedule-image' ? 'scheduleImages' : 'schoolFiles';
  return fetchChunkedImageObjectUrl(collectionKind, fileId, mimeType);
}

export async function fetchAuthenticatedBlobUrl(
  avatarRefOrUrl: string,
  _token: string,
  signal?: AbortSignal
): Promise<string | null> {
  if (signal?.aborted || !avatarRefOrUrl) return null;
  if (avatarRefOrUrl.startsWith('firestore:')) {
    const [, studentId, ...rest] = avatarRefOrUrl.split(':');
    if (!studentId) return null;
    return fetchFirestoreAvatarUrl(studentId, rest.join(':'));
  }
  return null;
}
