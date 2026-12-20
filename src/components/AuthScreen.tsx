import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, KeyRound, ShieldCheck, User } from 'lucide-react';
import {
  signInAdminWithCredentialsFirestore,
  signInStudentWithCredentialsFirestore,
  signInWithGoogleForTab,
} from '../services/firestoreSchool';
import {
  CANONICAL_SCHOOL_NAME,
  sanitizeUserFacingErrorMessage,
  type AdminRoleLevel,
} from '../utils/schoolLogic';
import { CrestBackground } from './CrestBackground';
import { DeveloperContactBar } from './DeveloperContactBar';
import { LanguageToggle } from './LanguageToggle';
import { PWAInstallButton } from './PWAInstallButton';
import {
  APP_BACKGROUND_CREST_SRC,
  SchoolCrest,
  useLiveSchoolCrestSrc,
} from './SchoolCrest';
import { ThemeToggle } from './ThemeToggle';
import { useLanguage } from '../hooks/useLanguage';

export interface AuthSession {
  token: string;
  user:
    | {
        role: 'admin';
        id: string;
        schoolId: string;
        fullName: string;
        schoolName: string;
        roleLevel: AdminRoleLevel;
        isPrimary: boolean;
        email?: string;
      }
    | {
        role: 'student';
        id: string;
        schoolId: string | null;
        fullName: string;
        schoolName: string;
        gradeLevel: string;
        section: string;
        email?: string;
      };
}

interface AuthScreenProps {
  initialAuthError?: string | null;
  onClearAuthError?: () => void;
  onAuthenticated: (session: AuthSession) => void;
}

function sanitizeAuthMessage(err: unknown, fallback: string): string {
  return sanitizeUserFacingErrorMessage(err, fallback);
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  initialAuthError,
  onClearAuthError,
  onAuthenticated,
}) => {
  const { t, dir } = useLanguage();
  const [mode, setMode] = useState<'student' | 'admin'>('student');
  const [username, setUsername] = useState('');
  const [accessCode, setAccessCode] = useState('');
  const [showCode, setShowCode] = useState(false);
  const [adminUsername, setAdminUsername] = useState('');
  const [adminAccessCode, setAdminAccessCode] = useState('');
  const [showAdminCode, setShowAdminCode] = useState(false);
  const [error, setError] = useState<string | null>(initialAuthError ?? null);
  const [loading, setLoading] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const crestSrc = useLiveSchoolCrestSrc();

  useEffect(() => {
    if (initialAuthError) {
      setError(
        sanitizeAuthMessage(
          initialAuthError,
          t.authInvalidCredsFallback
        )
      );
    }
  }, [initialAuthError, t.authInvalidCredsFallback]);

  const clearError = () => {
    setError(null);
    onClearAuthError?.();
  };

  const handleStudentCredentialsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearError();
    if (!username.trim() || !accessCode.trim()) {
      setError(t.authMissingStudentCreds);
      return;
    }
    setLoading(true);
    try {
      const session = await signInStudentWithCredentialsFirestore(username, accessCode);
      onAuthenticated(session);
    } catch (err) {
      setError(sanitizeAuthMessage(err, t.authInvalidCredsFallback));
    } finally {
      setLoading(false);
    }
  };

  const handleAdminCredentialsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearError();
    if (!adminUsername.trim() || !adminAccessCode.trim()) {
      setError(t.authMissingAdminCreds);
      return;
    }
    setLoading(true);
    try {
      const session = await signInAdminWithCredentialsFirestore(adminUsername, adminAccessCode);
      onAuthenticated(session);
    } catch (err) {
      setError(sanitizeAuthMessage(err, t.authInvalidAdminCredsFallback));
    } finally {
      setLoading(false);
    }
  };

  const handleAdminGoogleRecovery = async () => {
    clearError();
    setLoading(true);
    try {
      const resolved = await signInWithGoogleForTab('admin');
      if (resolved.status === 'authenticated') {
        onAuthenticated(resolved.session);
      } else {
        setError(
          sanitizeAuthMessage(resolved.message, t.authInvalidAdminCredsFallback)
        );
      }
    } catch (err) {
      setError(sanitizeAuthMessage(err, t.authInvalidAdminCredsFallback));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div dir={dir} className="relative flex-1 bg-slate-50/70 dark:bg-slate-950/80 grid lg:grid-cols-12 items-stretch overflow-x-hidden">
      <CrestBackground />
      {/* Start Column (Right in RTL, Left in LTR): Auth Form */}
      <div className="relative z-10 lg:col-span-6 min-w-0 flex flex-col justify-between px-4 py-4 sm:px-10 sm:py-5 lg:px-14 lg:py-5 bg-white/85 dark:bg-slate-900/86 backdrop-blur-xs border-b lg:border-b-0 lg:border-e border-slate-200 dark:border-slate-800">
        <header className="pt-safe flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <SchoolCrest size="md" />
            <span className="text-base sm:text-xl font-extrabold text-slate-900 dark:text-slate-100 font-display truncate">
              {t.brandName}
            </span>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <LanguageToggle compact />
            <PWAInstallButton />
            <ThemeToggle compact />
          </div>
        </header>

        <main className="my-auto py-4 w-full max-w-md mx-auto">
          <div>
            <div className="mb-4">
              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-slate-100 leading-tight [text-wrap:balance]">
                {mode === 'student' ? t.authStudentHeading : t.authAdminHeading}
              </h1>
              <p className="mt-1 text-xs sm:text-sm font-bold text-[#0F4C81] dark:text-sky-400">
                {t.schoolName || CANONICAL_SCHOOL_NAME}
              </p>
              <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {mode === 'student' ? t.authStudentSubtitle : t.authAdminSubtitle}
              </p>
            </div>

            {/* Segmented Role Selector */}
            <div
              className="grid grid-cols-2 gap-1.5 p-1.5 bg-slate-100 dark:bg-slate-800 rounded-xl mb-4"
              role="tablist"
              aria-label={t.authStudentTab}
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'student'}
                onClick={() => {
                  setMode('student');
                  clearError();
                }}
                className={`min-h-[44px] px-4 py-2 rounded-lg text-sm font-bold flex items-center justify-center gap-2 transition whitespace-nowrap cursor-pointer ${
                  mode === 'student'
                    ? 'bg-white dark:bg-slate-900 text-[#0F4C81] dark:text-sky-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <User className="w-4 h-4 shrink-0" />
                <span>{t.authStudentTab}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'admin'}
                onClick={() => {
                  setMode('admin');
                  clearError();
                }}
                className={`min-h-[44px] px-4 py-2 rounded-lg text-sm font-bold flex items-center justify-center gap-2 transition whitespace-nowrap cursor-pointer ${
                  mode === 'admin'
                    ? 'bg-white dark:bg-slate-900 text-[#0F4C81] dark:text-sky-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>{t.authAdminTab}</span>
              </button>
            </div>

            {error && (
              <div
                role="alert"
                className="mb-4 rounded-xl border border-red-200 dark:border-red-900/70 bg-red-50 dark:bg-red-950/50 px-4 py-3 text-sm font-medium text-red-800 dark:text-red-200 leading-relaxed"
              >
                {error}
              </div>
            )}

            {mode === 'student' ? (
              <div className="space-y-4">
                <form onSubmit={handleStudentCredentialsSubmit} className="space-y-4" noValidate>
                  <div>
                    <label
                      htmlFor="student-username"
                      className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      {t.authUsernameLabel}
                    </label>
                    <input
                      id="student-username"
                      type="text"
                      autoComplete="username"
                      dir="ltr"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder={t.authUsernamePlaceholder}
                      className="w-full min-h-[46px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2.5 text-left font-mono-num text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-[#0F4C81] focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/20"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="student-password"
                      className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      {t.authPasswordLabel}
                    </label>
                    <div className="relative">
                      <input
                        id="student-password"
                        type={showCode ? 'text' : 'password'}
                        autoComplete="current-password"
                        dir="ltr"
                        value={accessCode}
                        onChange={(e) => setAccessCode(e.target.value)}
                        placeholder="••••••••"
                        className="w-full min-h-[46px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 pr-11 py-2.5 text-left font-mono-num text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-[#0F4C81] focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/20"
                      />
                      <button
                        type="button"
                        onClick={() => setShowCode((p) => !p)}
                        aria-label={showCode ? t.authHidePassword : t.authShowPassword}
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 cursor-pointer"
                      >
                        {showCode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full min-h-[48px] rounded-xl bg-[#0F4C81] hover:bg-[#0c3e6a] text-white text-sm font-bold active:scale-[0.99] disabled:opacity-60 transition flex items-center justify-center gap-2 cursor-pointer shadow-sm"
                  >
                    <KeyRound className="w-4 h-4 shrink-0" />
                    <span>{loading ? t.authSigningIn : t.authSignIn}</span>
                  </button>
                </form>
              </div>
            ) : (
              <div className="space-y-4">
                <form onSubmit={handleAdminCredentialsSubmit} className="space-y-4" noValidate>
                  <div>
                    <label
                      htmlFor="admin-username"
                      className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      {t.authAdminUsernameLabel}
                    </label>
                    <input
                      id="admin-username"
                      type="text"
                      autoComplete="username"
                      dir="ltr"
                      value={adminUsername}
                      onChange={(e) => setAdminUsername(e.target.value)}
                      placeholder={t.authAdminUsernamePlaceholder}
                      className="w-full min-h-[46px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2.5 text-left font-mono-num text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-[#0F4C81] focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/20"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="admin-password"
                      className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      {t.authAdminPasswordLabel}
                    </label>
                    <div className="relative">
                      <input
                        id="admin-password"
                        type={showAdminCode ? 'text' : 'password'}
                        autoComplete="current-password"
                        dir="ltr"
                        value={adminAccessCode}
                        onChange={(e) => setAdminAccessCode(e.target.value)}
                        placeholder="••••••••"
                        className="w-full min-h-[46px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 pr-11 py-2.5 text-left font-mono-num text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-[#0F4C81] focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/20"
                      />
                      <button
                        type="button"
                        onClick={() => setShowAdminCode((p) => !p)}
                        aria-label={showAdminCode ? t.authHidePassword : t.authShowPassword}
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 cursor-pointer"
                      >
                        {showAdminCode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full min-h-[48px] rounded-xl bg-[#0F4C81] hover:bg-[#0c3e6a] text-white text-sm font-bold active:scale-[0.99] disabled:opacity-60 transition flex items-center justify-center gap-2 cursor-pointer shadow-sm"
                  >
                    <KeyRound className="w-4 h-4 shrink-0" />
                    <span>{loading ? t.authSigningIn : t.authAdminSignIn}</span>
                  </button>
                </form>

                <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={handleAdminGoogleRecovery}
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-semibold active:scale-[0.99] disabled:opacity-60 transition flex items-center justify-center gap-2 px-3 cursor-pointer"
                  >
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                      />
                    </svg>
                    <span>{t.authAdminGoogleRecovery}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </main>

        <footer className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex items-center justify-center sm:justify-start">
            <DeveloperContactBar />
          </div>
        </footer>
      </div>

      {/* End Column (Left in RTL, Right in LTR): Official School Crest Background Panel */}
      <div className="hidden lg:flex lg:col-span-6 relative z-10 overflow-hidden bg-gradient-to-br from-[#06135E]/95 via-[#0B2A9E]/92 to-[#083D77]/95 flex-col justify-between p-7 text-white">
        <div aria-hidden="true" className="absolute inset-0 pointer-events-none">
          {!imgFailed && (
            <img
              src={APP_BACKGROUND_CREST_SRC}
              alt=""
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover opacity-[0.12] scale-105"
            />
          )}
          <div className="absolute -top-28 -right-24 w-[460px] h-[460px] rounded-full border-[26px] border-white/[0.06]" />
          <div className="absolute -bottom-32 -left-24 w-[520px] h-[520px] rounded-full border-[32px] border-[#2B84E8]/15" />
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-80 h-80 rounded-full bg-amber-300/20 blur-3xl" />
          <div className="absolute bottom-24 right-16 w-64 h-64 rounded-full bg-emerald-500/15 blur-3xl" />
        </div>

        <div className="relative z-10 flex items-center justify-between">
          <div className="flex items-center gap-3 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md px-4 py-2.5 rounded-2xl shadow-lg border border-white/40 dark:border-slate-700">
            <img
              src={crestSrc}
              alt={t.brandName}
              referrerPolicy="no-referrer"
              className="w-11 h-11 rounded-xl object-cover border border-amber-300/70"
            />
            <div className="text-start">
              <p className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                {t.brandName}
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {t.schoolName || CANONICAL_SCHOOL_NAME}
              </p>
            </div>
          </div>
        </div>

        <div className="relative z-10 my-auto flex flex-col items-center justify-center py-6">
          <div className="relative flex items-center justify-center">
            <div className="absolute inset-0 scale-125 rounded-[2.75rem] border border-white/20" />
            <div className="absolute inset-0 scale-110 rounded-[2.4rem] border-2 border-amber-300/40" />
            <div className="w-48 h-48 xl:w-56 xl:h-56 rounded-[2.15rem] p-1.5 bg-white/95 shadow-2xl ring-4 ring-amber-300/40">
              {!imgFailed ? (
                <img
                  src={crestSrc}
                  alt={t.schoolName || CANONICAL_SCHOOL_NAME}
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className="w-full h-full rounded-[1.85rem] object-cover"
                />
              ) : (
                <div className="w-full h-full rounded-[1.85rem] bg-gradient-to-br from-[#081B8A] to-[#0B7A43]" />
              )}
            </div>
          </div>
        </div>

        <div className="relative z-10">
          <p className="text-xs font-medium text-sky-200 mb-2">
            {t.authPanelKicker}
          </p>
          <h2 className="text-2xl xl:text-3xl font-extrabold leading-snug [text-wrap:balance]">
            {t.authPanelTitle}
          </h2>
          <p className="mt-2.5 text-sm text-slate-200 max-w-lg leading-relaxed">
            {t.authPanelDesc}
          </p>
        </div>
      </div>
    </div>
  );
};
