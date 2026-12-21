import { useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { CheckCircle2, ShieldAlert } from 'lucide-react';
import { AdminDashboard } from './components/AdminDashboard';
import { AppCreditsFooter } from './components/AppCreditsBar';
import { AppUpdateDialog } from './components/AppUpdateDialog';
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
import { clearOsDeliveredNotifications } from './utils/nativeNotifications';
import {
  CANONICAL_BRAND_NAME,
  CANONICAL_PACKAGE_ID,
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

  useEffect(() => {
    document.documentElement.style.setProperty('--ota-banner-offset', '0px');
  }, []);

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
        autoUpdate.reopenPrompt();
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
    void clearOsDeliveredNotifications();

    const onFocusBannerEvent = () => focusBanner(false);
    const onVisibleCheck = () => {
      if (document.visibilityState === 'visible') {
        void clearOsDeliveredNotifications();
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
      <AppUpdateDialog autoUpdate={autoUpdate} />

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
