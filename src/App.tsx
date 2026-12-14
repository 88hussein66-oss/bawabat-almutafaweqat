import { useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { ShieldAlert } from 'lucide-react';
import { AdminDashboard } from './components/AdminDashboard';
import { AppCreditsFooter } from './components/AppCreditsBar';
import { AuthScreen, type AuthSession } from './components/AuthScreen';
import { CrestBackground } from './components/CrestBackground';
import { OfflineIndicator } from './components/OfflineIndicator';
import { StudentPortal } from './components/StudentPortal';
import { auth } from './firebase';
import {
  resolveAuthenticatedSession,
  signOutAccount,
} from './services/firestoreSchool';
import { useAppAutoUpdate } from './hooks/useAppAutoUpdate';
import { useLanguage } from './hooks/useLanguage';
import { useLanguage } from './hooks/useLanguage';
import {
  CANONICAL_BRAND_NAME,
  CANONICAL_PACKAGE_ID,
  sanitizeUserFacingErrorMessage,
} from './utils/schoolLogic';

interface IntegrityResponse {
  valid: boolean;
  packageId?: string;
  brandName?: string;
  reason?: string;
}

export default function App() {
  // Run silent Service Worker / asset auto-sync in background without popups
  useAppAutoUpdate();
  const { t, dir } = useLanguage();
  const { t, dir } = useLanguage();

  const [session, setSession] = useState<AuthSession | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [integrityLocked, setIntegrityLocked] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    fetch('/api/integrity/status', { cache: 'no-store' })
      .then(async (res) => {
        if (!active || !res.ok) return;
        const data = (await res.json()) as IntegrityResponse;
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
