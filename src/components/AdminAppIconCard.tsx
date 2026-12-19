import React, { useRef, useState } from 'react';
import { Image as ImageIcon, RotateCcw, Upload } from 'lucide-react';
import {
  resetPublicAppIconFirestore,
  savePublicAppIconFirestore,
} from '../services/firestoreSchool';
import { sanitizeUserFacingErrorMessage } from '../utils/schoolLogic';
import {
  getCustomAppIconDataUrl,
  notifyCustomAppIconChanged,
  usePublicAppIcon,
} from '../hooks/usePublicAppIcon';
import { SCHOOL_CREST_SRC } from './SchoolCrest';

async function resizeImageFileToSquareDataUrl(
  file: File
): Promise<{ mimeType: 'image/jpeg' | 'image/png' | 'image/webp'; dataBase64: string; previewUrl: string }> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('تعذر قراءة الصورة المحددة.'));
      el.src = objectUrl;
    });

    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('تعذر تجهيز الصورة للرفع.');

    // Center-crop square
    const side = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
    const sx = ((img.naturalWidth || img.width) - side) / 2;
    const sy = ((img.naturalHeight || img.height) - side) / 2;
    ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);

    const tryFormats: Array<{ mime: 'image/webp' | 'image/png' | 'image/jpeg'; quality?: number }> = [
      { mime: 'image/webp', quality: 0.9 },
      { mime: 'image/jpeg', quality: 0.88 },
      { mime: 'image/jpeg', quality: 0.72 },
    ];

    for (const fmt of tryFormats) {
      const dataUrl = canvas.toDataURL(fmt.mime, fmt.quality);
      const base64 = dataUrl.split(',')[1] || '';
      if (base64.length >= 16 && base64.length <= 480000) {
        return { mimeType: fmt.mime, dataBase64: base64, previewUrl: dataUrl };
      }
    }
    throw new Error('حجم الصورة كبير جداً، يرجى اختيار صورة أصغر.');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export const AdminAppIconCard: React.FC = () => {
  const customIcon = usePublicAppIcon();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [pendingIcon, setPendingIcon] = useState<{
    mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
    dataBase64: string;
    previewUrl: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const displayedSrc =
    pendingIcon?.previewUrl ||
    getCustomAppIconDataUrl(customIcon) ||
    SCHOOL_CREST_SRC;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setStatus(null);
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setStatus({ type: 'err', text: 'يرجى اختيار صورة بصيغة PNG أو JPG أو WEBP.' });
      e.target.value = '';
      return;
    }
    try {
      const prepared = await resizeImageFileToSquareDataUrl(file);
      setPendingIcon(prepared);
    } catch (err) {
      setStatus({
        type: 'err',
        text: sanitizeUserFacingErrorMessage(err, 'تعذر معالجة الصورة المختارة.'),
      });
    } finally {
      e.target.value = '';
    }
  };

  const handleSave = async () => {
    if (!pendingIcon) return;
    setBusy(true);
    setStatus(null);
    try {
      const saved = await savePublicAppIconFirestore({
        mimeType: pendingIcon.mimeType,
        dataBase64: pendingIcon.dataBase64,
      });
      notifyCustomAppIconChanged(saved);
      setPendingIcon(null);
      setStatus({
        type: 'ok',
        text: 'تم تحديث أيقونة التطبيق داخل البرنامج والويب فوراً. (لتغيير أيقونة الشاشة الرئيسية على الهاتف المثبت مسبقاً يلزم إعادة بناء وتثبيت التطبيق مرة واحدة).',
      });
    } catch (err) {
      setStatus({
        type: 'err',
        text: sanitizeUserFacingErrorMessage(err, 'تعذر حفظ أيقونة التطبيق حالياً.'),
      });
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async () => {
    setBusy(true);
    setStatus(null);
    try {
      await resetPublicAppIconFirestore();
      notifyCustomAppIconChanged(null);
      setPendingIcon(null);
      setStatus({
        type: 'ok',
        text: 'تمت استعادة الشعار الرسمي الافتراضي للتطبيق بنجاح.',
      });
    } catch (err) {
      setStatus({
        type: 'err',
        text: sanitizeUserFacingErrorMessage(err, 'تعذر استعادة الشعار الافتراضي حالياً.'),
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/40 space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <img
            src={displayedSrc}
            alt="معاينة أيقونة التطبيق"
            className="w-16 h-16 rounded-2xl object-cover border border-amber-300/70 dark:border-amber-400/50 bg-white shadow-xs shrink-0"
          />
          <div>
            <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <ImageIcon className="w-4 h-4 text-[#0F4C81] dark:text-sky-400" />
              <span>أيقونة وشعار التطبيق</span>
            </h3>
            <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
              تغيير الأيقونة يُطبّق فوراً داخل التطبيق وصفحة الويب لجميع المستخدمين.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => void handleFileChange(e)}
            className="hidden"
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>اختيار صورة</span>
          </button>

          {pendingIcon && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSave()}
              className="min-h-[38px] px-3.5 rounded-lg bg-[#0F4C81] text-white text-xs font-bold hover:bg-[#0c3e6a] disabled:opacity-60 cursor-pointer"
            >
              {busy ? 'جاري الحفظ...' : 'حفظ وتطبيق الأيقونة'}
            </button>
          )}

          {(customIcon || pendingIcon) && (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                if (pendingIcon) {
                  setPendingIcon(null);
                  setStatus(null);
                } else {
                  void handleReset();
                }
              }}
              className="min-h-[38px] px-3 rounded-lg border border-red-200 dark:border-red-900/60 text-xs font-bold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{pendingIcon ? 'إلغاء' : 'استعادة الشعار الافتراضي'}</span>
            </button>
          )}
        </div>
      </div>

      {status && (
        <div
          role="status"
          className={`p-2.5 rounded-lg border text-xs font-medium ${
            status.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-900 dark:text-emerald-200'
              : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-900 dark:text-red-200'
          }`}
        >
          {status.text}
        </div>
      )}
    </div>
  );
};
