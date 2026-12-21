import { useEffect, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { CheckCircle2, Download, RefreshCw, ShieldAlert, Sparkles } from 'lucide-react';
import { AdminDashboard } from './components/AdminDashboard';
import { AppCreditsFooter } from './components/AppCreditsBar';
import { AuthScreen, type AuthSession } from './components/AuthScreen';
import { CrestBackground } from './components/CrestBackground';
import { OfflineIndicator } from './components/OfflineIndicator';
import { StudentPortal } from './components/StudentPortal';
import { auth } from './firebase';
import {
  consumePendingAuthNotice,
  resolveAuthenticatedSession,
  signOutAccount,
} from './services/firestoreSchool';
import { useAppAutoUpdate } from './hooks/useAppAutoUpdate';
import { useLanguage } from './hooks/useLanguage';
import { consumeNativePendingLaunchAction } from './plugins/nativeUpdater';
import {
  CANONICAL_BRAND_NAME,
  CANONICAL_PACKAGE_ID,
  formatDownloadProgressSummary,
  isValidStudentTargetTab,
  sanitizeUserFacingErrorMessage,
} from './utils/schoolLogic';

interface IntegrityResponse {
  valid: boolean;
  packageId?: string;
  brandName?: string;
  reason?: string;
}

export default function App() {
  const autoUpdate = useAppAutoUpdate();
  const { t, dir } = useLanguage();

  const [session, setSession] = useState<AuthSession | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [integrityLocked, setIntegrityLocked] = useState<string | null>(null);
  const updateBannerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (!autoUpdate.updateAvailable) {
      root.style.setProperty('--ota-banner-offset', '0px');
      return;
    }
    const el = updateBannerRef.current;
    const syncOffset = () => {
      const h = el ? Math.ceil(el.getBoundingClientRect().height) : 0;
      root.style.setProperty('--ota-banner-offset', `${h}px`);
    };
    syncOffset();
    if (el && typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(syncOffset);
      ro.observe(el);
      return () => {
        ro.disconnect();
        root.style.setProperty('--ota-banner-offset', '0px');
      };
    }
    return () => {
      root.style.setProperty('--ota-banner-offset', '0px');
    };
  }, [
    autoUpdate.updateAvailable,
    autoUpdate.installing,
    autoUpdate.needsInstallPermission,
    autoUpdate.updateError,
  ]);

  useEffect(() => {
    let active = true;

    fetch('/api/integrity/status', { cache: 'no-store' })
      .then(async (res) => {
        if (!active || !res.ok) return;
        const text = await res.text();
        const data = JSON.parse(text) as IntegrityResponse;
        if (!active) return;
        if (
          data.valid === false ||
          (data.packageId && data.packageId !== CANONICAL_PACKAGE_ID) ||
          (data.brandName && data.brandName !== CANONICAL_BRAND_NAME)
        ) {
          setIntegrityLocked(
            sanitizeUserFacingErrorMessage(
              data.reason,
              'تم إيقاف البوابة مؤقتاً لأسباب أمنية.'
            )
          );
        }
      })
      .catch(() => {
        // Offline / native standalone fallback
      });

    const unsubscribeAuth = onAuthStateChanged(auth, (firebaseUser) => {
      if (!active) return;
      if (!firebaseUser) {
        setSession(null);
        const pendingMsg = consumePendingAuthNotice();
        if (pendingMsg) {
          setAuthNotice(
            sanitizeUserFacingErrorMessage(
              pendingMsg,
              'انتهت صلاحية الجلسة، يرجى تسجيل الدخول مرة أخرى.'
            )
          );
        }
        setAuthReady(true);
        return;
      }

      void resolveAuthenticatedSession(firebaseUser)
        .then((resolved) => {
          if (!active) return;
          if (resolved.status === 'authenticated') {
            setSession(resolved.session);
            setAuthNotice(null);
          } else {
            setSession(null);
            if (resolved.message) {
              setAuthNotice(
                sanitizeUserFacingErrorMessage(
                  resolved.message,
                  'تعذر إتمام تسجيل الدخول حالياً، يرجى المحاولة مرة أخرى.'
                )
              );
            }
          }
          setAuthReady(true);
        })
        .catch(() => {
          if (!active) return;
          setSession(null);
          setAuthReady(true);
        });
    });

    return () => {
      active = false;
      unsubscribeAuth();
    };
  }, []);

  const handleLogout = async () => {
    setSession(null);
    setAuthNotice(null);
    try {
      await signOutAccount();
    } catch {
      // ignore sign-out cleanup errors
    }
  };

  useEffect(() => {
    const dispatchTargetTab = (tab: string) => {
      if (!isValidStudentTargetTab(tab)) return;
      try {
        window.sessionStorage.setItem('mutafawiqat_pending_tab', tab);
      } catch {
        // ignore
      }
      window.dispatchEvent(new CustomEvent('mutafawiqat:open-tab', { detail: tab }));
    };

    const focusBanner = (triggerDownload: boolean) => {
      window.setTimeout(() => {
        updateBannerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        if (
          triggerDownload &&
          autoUpdate.updateAvailable &&
          !autoUpdate.installing &&
          !autoUpdate.needsInstallPermission
        ) {
          void autoUpdate.applyUpdateNow();
        }
      }, 120);
    };

    try {
      const params = new URLSearchParams(window.location.search);
      const tabParam = params.get('tab');
      const actionParam = params.get('action');
      if (tabParam && isValidStudentTargetTab(tabParam)) {
        dispatchTargetTab(tabParam);
      }
      if (actionParam === 'update') {
        focusBanner(false);
      }
      if (tabParam || actionParam) {
        const cleanUrl = `${window.location.pathname}${window.location.hash}`;
        window.history.replaceState({}, '', cleanUrl);
      }
    } catch {
      // ignore malformed URL params
    }

    const checkPendingNativeAction = () => {
      void consumeNativePendingLaunchAction().then((pending) => {
        if (!pending) return;
        if (pending.action === 'open_update') {
          focusBanner(true);
        } else if (pending.targetTab) {
          dispatchTargetTab(pending.targetTab);
        }
      });
    };

    checkPendingNativeAction();

    const onFocusBannerEvent = () => focusBanner(false);
    const onVisibleCheck = () => {
      if (document.visibilityState === 'visible') {
        checkPendingNativeAction();
      }
    };

    window.addEventListener('mutafawiqat:focus-update-banner', onFocusBannerEvent);
    document.addEventListener('visibilitychange', onVisibleCheck);
    return () => {
      window.removeEventListener('mutafawiqat:focus-update-banner', onFocusBannerEvent);
      document.removeEventListener('visibilitychange', onVisibleCheck);
    };
  }, [autoUpdate.updateAvailable, autoUpdate.installing, autoUpdate.needsInstallPermission, autoUpdate.applyUpdateNow]);

  if (integrityLocked) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-red-800/60 bg-slate-900 p-7 text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-red-950/80 border border-red-700/50 text-red-400 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-7 h-7" />
          </div>
          <h1 className="text-xl font-extrabold">تم إيقاف البرنامج أمنياً</h1>
          <p className="text-sm text-slate-300 leading-relaxed">{integrityLocked}</p>
        </div>
      </div>
    );
  }

  if (!authReady) {
    return (
      <div dir={dir} className="min-h-screen flex flex-col bg-slate-50/75 dark:bg-slate-950/80">
        <div className="relative flex-1 flex items-center justify-center p-6">
          <CrestBackground />
          <p className="relative z-10 text-sm font-semibold text-slate-600 dark:text-slate-300">
            {t.loadingCloud}
          </p>
        </div>
        <AppCreditsFooter />
      </div>
    );
  }

  return (
    <div dir={dir} className="min-h-screen w-full max-w-full overflow-x-clip flex flex-col print:block print:min-h-0 print:overflow-visible">
      {autoUpdate.updateAvailable && (
        <div
          ref={updateBannerRef}
          role="region"
          aria-live="polite"
          data-testid="ota-update-banner"
          className="sticky top-0 z-50 bg-[#0F4C81] text-white px-3 py-2 border-b border-sky-400/30 shadow-md print:hidden"
        >
          <div className="max-w-5xl mx-auto flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
                <div className="min-w-0 flex flex-col gap-0.5">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <p className="text-xs sm:text-sm font-extrabold leading-snug">
                      {autoUpdate.releaseTitle || t.updateAvailableTitle}
                    </p>
                    {autoUpdate.nextVersion && (
                      <span className="text-[11px] font-mono-num font-bold bg-white/15 px-2 py-0.5 rounded-md">
                        {t.updateVersionPrefix} {autoUpdate.nextVersion}
                      </span>
                    )}
                  </div>
                  {autoUpdate.releaseNotes && (
                    <p className="text-[11px] text-sky-100/95 truncate max-w-2xl">
                      {autoUpdate.releaseNotes}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {autoUpdate.needsInstallPermission ? (
                  <button
                    type="button"
                    disabled={autoUpdate.installing}
                    onClick={() => void autoUpdate.resumeCachedInstall()}
                    data-testid="ota-update-install-cached-btn"
                    className="min-h-[34px] px-3.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 transition"
                  >
                    <Download className="w-3.5 h-3.5 shrink-0" />
                    <span>{t.installDownloadedBtn}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={autoUpdate.installing}
                    onClick={() => void autoUpdate.applyUpdateNow()}
                    data-testid="ota-update-apply-btn"
                    className="min-h-[34px] px-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 transition"
                  >
                    {autoUpdate.installing ? (
                      <RefreshCw className="w-3.5 h-3.5 shrink-0 animate-spin" />
                    ) : autoUpdate.isNativePlatform || autoUpdate.hasBinaryUpdate ? (
                      <Download className="w-4 h-4 shrink-0" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>
                      {autoUpdate.installing
                        ? t.updatingNowLabel
                        : autoUpdate.isNativePlatform && autoUpdate.hasBinaryUpdate
                        ? t.updateNativeAutoBtn
                        : t.updateNowBtn}
                    </span>
                  </button>
                )}
              </div>
            </div>

            {autoUpdate.installing && autoUpdate.downloadProgress && (
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-[11px] text-sky-100">
                  <span>
                    {autoUpdate.downloadProgress.stage === 'verifying' ||
                    autoUpdate.downloadProgress.stage === 'ready_to_install'
                      ? t.updatePreparingInstallLabel
                      : t.updateDownloadingLabel}
                  </span>
                  {(() => {
                    const summary = formatDownloadProgressSummary({
                      bytesRead: autoUpdate.downloadProgress.bytesRead,
                      totalBytes: autoUpdate.downloadProgress.totalBytes,
                      percent: autoUpdate.downloadProgress.percent,
                    });
                    return summary ? (
                      <span dir="ltr" className="font-mono-num font-bold">
                        {summary}
                      </span>
                    ) : null;
                  })()}
                </div>
                <div className="h-1.5 w-full rounded-full bg-white/20 overflow-hidden">
                  <div
                    className={`h-full bg-amber-300 transition-all duration-150 ${
                      autoUpdate.downloadProgress.totalBytes <= 0 &&
                      autoUpdate.downloadProgress.percent <= 0
                        ? 'animate-pulse'
                        : ''
                    }`}
                    style={{
                      width: `${Math.max(8, Math.min(100, autoUpdate.downloadProgress.percent || 18))}%`,
                    }}
                  />
                </div>
              </div>
            )}

            {autoUpdate.needsInstallPermission && (
              <p className="text-[11px] text-amber-100 bg-white/10 rounded-lg px-2.5 py-1.5 leading-relaxed">
                {t.updatePermissionPrompt}
              </p>
            )}

            {autoUpdate.updateError && (
              <p className="text-[11px] text-rose-100 bg-rose-900/50 border border-rose-400/40 rounded-lg px-2.5 py-1.5 leading-relaxed">
                {autoUpdate.updateError}
              </p>
            )}
          </div>
        </div>
      )}

      {autoUpdate.justUpdated && !autoUpdate.updateAvailable && (
        <div
          role="status"
          className="relative z-50 bg-emerald-700 text-white px-3 py-2 text-xs sm:text-sm font-bold flex items-center justify-center gap-2 print:hidden"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{t.updatedBannerToast}</span>
        </div>
      )}

      <div className="flex-1 min-w-0 w-full flex flex-col print:block print:min-h-0">
        {!session ? (
          <AuthScreen
            initialAuthError={authNotice}
            onClearAuthError={() => setAuthNotice(null)}
            onAuthenticated={(nextSession) => {
              setSession(nextSession);
              setAuthNotice(null);
            }}
          />
        ) : session.user.role === 'admin' ? (
          <AdminDashboard
            token={session.token}
            adminId={session.user.id}
            schoolId={session.user.schoolId}
            adminDisplayName={session.user.fullName}
            adminEmail={session.user.email}
            schoolName={session.user.schoolName}
            roleLevel={session.user.roleLevel}
            isPrimary={session.user.isPrimary}
            onUpdateAdminContext={(next) =>
              setSession((prev) => {
                if (!prev || prev.user.role !== 'admin') return prev;
                return {
                  ...prev,
                  user: {
                    ...prev.user,
                    schoolName: next.schoolName,
                    fullName: next.fullName,
                    ...(next.roleLevel ? { roleLevel: next.roleLevel } : {}),
                    ...(next.isPrimary !== undefined ? { isPrimary: next.isPrimary } : {}),
                    ...(next.email !== undefined ? { email: next.email } : {}),
                  },
                };
              })
            }
            onLogout={() => void handleLogout()}
          />
        ) : (
          <StudentPortal
            studentId={session.user.id}
            initialGradeLevel={session.user.gradeLevel}
            initialSection={session.user.section}
            onLogout={() => void handleLogout()}
          />
        )}
      </div>
      <AppCreditsFooter
        bottomNavBreakpoint={
          !session ? 'none' : session.user.role === 'student' ? 'lg' : 'md'
        }
      />
      <OfflineIndicator />
    </div>
  );
}
