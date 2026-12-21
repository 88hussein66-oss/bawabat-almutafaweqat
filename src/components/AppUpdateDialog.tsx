import React from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Download,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import type { useAppAutoUpdate } from '../hooks/useAppAutoUpdate';
import { useLanguage } from '../hooks/useLanguage';
import { formatDownloadProgressSummary } from '../utils/schoolLogic';

type AutoUpdateController = ReturnType<typeof useAppAutoUpdate>;

interface AppUpdateDialogProps {
  autoUpdate: AutoUpdateController;
}

/**
 * ReVanced / YouTube Vanced-style in-app update dialog.
 * - Shows Download & Cancel buttons whenever a newer release is available.
 * - Downloads the package internally inside the app with live bytes/percentage progress and a Cancel Download button.
 * - Automatically triggers Android's in-place Update confirmation dialog without uninstalling or wiping user data.
 * - Dismissing only hides the dialog for the current session; it returns next time the app opens until updated.
 */
export const AppUpdateDialog: React.FC<AppUpdateDialogProps> = ({ autoUpdate }) => {
  const { t, dir } = useLanguage();

  if (!autoUpdate.updateAvailable) {
    return null;
  }

  const isNativeBinary = autoUpdate.isNativePlatform && autoUpdate.hasBinaryUpdate;
  const progress = autoUpdate.downloadProgress;
  const progressSummary = progress
    ? formatDownloadProgressSummary({
        bytesRead: progress.bytesRead,
        totalBytes: progress.totalBytes,
        percent: progress.percent,
      })
    : '';

  const stageLabel =
    progress?.stage === 'verifying' || progress?.stage === 'ready_to_install'
      ? t.updatePreparingInstallLabel
      : progress?.stage === 'connecting'
      ? t.updateConnectingLabel
      : t.updateDownloadingLabel;

  const progressWidth = progress
    ? Math.max(6, Math.min(100, progress.percent > 0 ? progress.percent : 16))
    : 12;

  const ArrowIcon = dir === 'rtl' ? ArrowLeft : ArrowRight;

  // Compact reopen chip after user taps "إلغاء" (Cancel) for the current session
  if (autoUpdate.dismissed && !autoUpdate.installing) {
    return (
      <div
        dir={dir}
        className="fixed bottom-4 inset-x-4 sm:inset-x-auto sm:start-4 z-50 flex justify-center sm:justify-start pointer-events-none print:hidden"
      >
        <button
          type="button"
          onClick={autoUpdate.reopenPrompt}
          data-testid="ota-update-reopen-chip"
          className="pointer-events-auto min-h-[40px] px-4 rounded-2xl bg-[#0F4C81] hover:bg-[#0c3f6b] text-white border border-sky-300/35 shadow-lg inline-flex items-center gap-2 text-xs font-extrabold cursor-pointer transition active:scale-[0.98]"
        >
          <Download className="w-4 h-4 text-amber-300 shrink-0" />
          <span>{t.updateReopenChipLabel}</span>
          {autoUpdate.nextVersion && (
            <span dir="ltr" className="font-mono-num text-[11px] bg-white/15 px-1.5 py-0.5 rounded-md">
              v{autoUpdate.nextVersion}
            </span>
          )}
        </button>
      </div>
    );
  }

  return (
    <div
      dir={dir}
      role="dialog"
      aria-modal="true"
      aria-labelledby="ota-update-dialog-title"
      data-testid="ota-update-dialog"
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs print:hidden"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header accent */}
        <div className="bg-[#0F4C81] px-5 py-4 text-white flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
              {autoUpdate.installing ? (
                <RefreshCw className="w-5 h-5 text-amber-300 animate-spin" />
              ) : (
                <Sparkles className="w-5 h-5 text-amber-300" />
              )}
            </div>
            <div className="min-w-0">
              <h2
                id="ota-update-dialog-title"
                className="text-base font-extrabold leading-snug"
              >
                {autoUpdate.releaseTitle || t.updateAvailableTitle}
              </h2>
              <p className="text-[11px] text-sky-100/90 mt-0.5">
                {t.brandName}
              </p>
            </div>
          </div>

          {!autoUpdate.installing && (
            <button
              type="button"
              onClick={autoUpdate.dismissPrompt}
              aria-label={t.cancelUpdateBtn}
              className="w-8 h-8 rounded-lg hover:bg-white/15 text-sky-100 flex items-center justify-center shrink-0 cursor-pointer transition"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {/* Version comparison strip */}
          {autoUpdate.nextVersion && (
            <div className="flex items-center justify-center gap-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/70 px-3 py-2.5 text-xs">
              {autoUpdate.appVersion && (
                <>
                  <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                    <span>{t.updateCurrentVersionLabel}</span>
                    <span dir="ltr" className="font-mono-num font-bold text-slate-700 dark:text-slate-200">
                      v{autoUpdate.appVersion}
                    </span>
                  </div>
                  <ArrowIcon className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                </>
              )}
              <div className="flex items-center gap-1.5">
                <span className="text-slate-500 dark:text-slate-400">{t.updateNextVersionLabel}</span>
                <span
                  dir="ltr"
                  className="font-mono-num font-extrabold text-[#0F4C81] dark:text-sky-300"
                >
                  v{autoUpdate.nextVersion}
                </span>
              </div>
            </div>
          )}

          {/* Release notes */}
          {autoUpdate.releaseNotes && (
            <div className="rounded-xl border border-slate-200/80 dark:border-slate-700/70 bg-slate-50/70 dark:bg-slate-800/40 px-3.5 py-2.5 max-h-32 overflow-y-auto">
              <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-line">
                {autoUpdate.releaseNotes}
              </p>
            </div>
          )}

          {/* Reassurance note */}
          <div className="flex items-start gap-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200/80 dark:border-emerald-800/60 px-3 py-2.5 text-[11px] font-medium text-emerald-900 dark:text-emerald-200 leading-relaxed">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            <span>{t.updateInPlaceNote}</span>
          </div>

          {/* Live in-app download progress */}
          {autoUpdate.installing && (
            <div
              data-testid="ota-update-progress"
              className="rounded-xl bg-sky-50 dark:bg-sky-950/35 border border-sky-200 dark:border-sky-800/60 px-3.5 py-3 space-y-2"
            >
              <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#0F4C81] dark:text-sky-200">
                <span>{stageLabel}</span>
                {progressSummary && (
                  <span dir="ltr" className="font-mono-num text-[11px]">
                    {progressSummary}
                  </span>
                )}
              </div>
              <div className="h-2.5 w-full rounded-full bg-sky-200/70 dark:bg-sky-900/70 overflow-hidden">
                <div
                  className={`h-full rounded-full bg-[#0F4C81] dark:bg-sky-400 transition-all duration-150 ${
                    !progress || (progress.totalBytes <= 0 && progress.percent <= 0)
                      ? 'animate-pulse'
                      : ''
                  }`}
                  style={{ width: `${progressWidth}%` }}
                />
              </div>
            </div>
          )}

          {/* Permission prompt after download completes */}
          {autoUpdate.needsInstallPermission && !autoUpdate.installing && (
            <div className="flex items-start gap-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 px-3 py-2.5 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
              <CheckCircle2 className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <span>{t.updatePermissionPrompt}</span>
            </div>
          )}

          {/* Canceled notice */}
          {autoUpdate.downloadCanceled && !autoUpdate.installing && !autoUpdate.updateError && (
            <div className="rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs text-slate-700 dark:text-slate-200">
              {t.downloadCanceledMsg}
            </div>
          )}

          {/* Signature Conflict notice & one-time reinstall recovery */}
          {autoUpdate.signatureConflict?.detected && !autoUpdate.installing && (
            <div
              role="alert"
              data-testid="ota-signature-conflict-alert"
              className="rounded-xl bg-amber-50 dark:bg-amber-950/45 border border-amber-300/90 dark:border-amber-800 px-3.5 py-3 space-y-1.5 text-xs text-amber-950 dark:text-amber-100 leading-relaxed"
            >
              <div className="flex items-start gap-2 font-extrabold text-amber-900 dark:text-amber-200">
                <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <span>تتعارض هذه الحزمة مع مفتاح توقيع النسخة الحالية على جهازك</span>
              </div>
              <p className="text-[11px] text-amber-900/90 dark:text-amber-200/90">
                يرفض نظام أندرويد التثبيت فوق النسخة السابقة لأن التحديث موقّع بمفتاح مختلف. جميع درجاتك وحسابك محفوظة في السحابة ولن تُفقد. اضغطي أدناه لحفظ النسخة الجديدة في التنزيلات وإزالة القديمة لمرة واحدة، وبعدها ستعمل كل التحديثات القادمة تلقائياً دون تعارض.
              </p>
              {(autoUpdate.signatureConflict.installedShort ||
                autoUpdate.signatureConflict.incomingShort) && (
                <div
                  dir="ltr"
                  className="text-[10px] font-mono-num text-amber-900/75 dark:text-amber-300/80 pt-0.5"
                >
                  {autoUpdate.signatureConflict.installedShort
                    ? `Installed: ${autoUpdate.signatureConflict.installedShort}`
                    : ''}
                  {autoUpdate.signatureConflict.installedShort &&
                  autoUpdate.signatureConflict.incomingShort
                    ? ' · '
                    : ''}
                  {autoUpdate.signatureConflict.incomingShort
                    ? `New: ${autoUpdate.signatureConflict.incomingShort}`
                    : ''}
                </div>
              )}
            </div>
          )}

          {/* Error notice */}
          {autoUpdate.updateError && !autoUpdate.installing && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 px-3 py-2.5 text-xs text-rose-900 dark:text-rose-200 leading-relaxed"
            >
              <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              <span>{autoUpdate.updateError}</span>
            </div>
          )}

          {/* Action buttons: Download / Update + Cancel (ReVanced-style) */}
          <div className="flex items-center gap-2.5 pt-1">
            {autoUpdate.installing ? (
              <button
                type="button"
                onClick={() => void autoUpdate.cancelDownload()}
                data-testid="ota-update-abort-btn"
                className="w-full min-h-[44px] px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer transition active:scale-[0.99]"
              >
                <X className="w-4 h-4 shrink-0" />
                <span>{t.cancelDownloadBtn}</span>
              </button>
            ) : autoUpdate.signatureConflict?.detected ? (
              <>
                <button
                  type="button"
                  disabled={autoUpdate.resolvingConflict}
                  onClick={() => void autoUpdate.resolveSignatureConflict()}
                  data-testid="ota-resolve-conflict-btn"
                  className="flex-1 min-h-[44px] px-4 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer transition active:scale-[0.99]"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>
                    {autoUpdate.resolvingConflict
                      ? 'جاري التحضير...'
                      : 'حفظ بالتنزيلات وإزالة النسخة القديمة'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={autoUpdate.dismissPrompt}
                  data-testid="ota-update-cancel-btn"
                  className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-sm font-bold cursor-pointer transition"
                >
                  {t.cancelUpdateBtn}
                </button>
              </>
            ) : autoUpdate.needsInstallPermission ? (
              <>
                <button
                  type="button"
                  onClick={() => void autoUpdate.resumeCachedInstall()}
                  data-testid="ota-update-install-cached-btn"
                  className="flex-1 min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer transition active:scale-[0.99]"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>{t.installDownloadedBtn}</span>
                </button>
                <button
                  type="button"
                  onClick={autoUpdate.dismissPrompt}
                  data-testid="ota-update-cancel-btn"
                  className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-sm font-bold cursor-pointer transition"
                >
                  {t.cancelUpdateBtn}
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => void autoUpdate.applyUpdateNow()}
                  data-testid="ota-update-apply-btn"
                  className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#0F4C81] hover:bg-[#0c3f6b] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer transition active:scale-[0.99]"
                >
                  {isNativeBinary || autoUpdate.hasBinaryUpdate ? (
                    <Download className="w-4 h-4 shrink-0" />
                  ) : (
                    <RefreshCw className="w-4 h-4 shrink-0" />
                  )}
                  <span>
                    {autoUpdate.updateError
                      ? t.updateRetryBtn
                      : isNativeBinary
                      ? t.updateNativeAutoBtn
                      : t.updateNowBtn}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={autoUpdate.dismissPrompt}
                  data-testid="ota-update-cancel-btn"
                  className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-sm font-bold cursor-pointer transition"
                >
                  {t.cancelUpdateBtn}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
