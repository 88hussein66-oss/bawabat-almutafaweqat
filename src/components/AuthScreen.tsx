import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, KeyRound, ShieldCheck, User } from 'lucide-react';
import {
  UNREGISTERED_EMAIL_ADMIN_MESSAGE,
  UNREGISTERED_EMAIL_STUDENT_MESSAGE,
  signInAdminWithCredentialsFirestore,
  signInStudentWithCredentialsFirestore,
  signInWithAppleForTab,
  signInWithGoogleForTab,
} from '../services/firestoreSchool';
import {
  CANONICAL_SCHOOL_NAME,
  type AdminRoleLevel,
} from '../utils/schoolLogic';
import { CrestBackground } from './CrestBackground';
import { DeveloperContactBar } from './DeveloperContactBar';
import { PWAInstallButton } from './PWAInstallButton';
import {
  APP_BACKGROUND_CREST_SRC,
  SchoolCrest,
  useLiveSchoolCrestSrc,
} from './SchoolCrest';
import { ThemeToggle } from './ThemeToggle';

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
  const raw = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  if (!raw) return fallback;
  const lower = raw.toLowerCase();
  if (
    lower.includes('firebaseapp.com') ||
    lower.includes('total-research') ||
    lower.includes('authinfo') ||
    lower.includes('popup-closed-by-user') ||
    lower.includes('cancelled-popup-request')
  ) {
    if (lower.includes('popup-closed-by-user') || lower.includes('cancelled-popup-request')) {
      return 'تم إلغاء نافذة تسجيل الدخول قبل إتمامها.';
    }
    return fallback;
  }
  return raw;
}

const AppleLogoIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5 shrink-0' }) => (
  <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M17.05 20.28c-.98.95-2.05.8-3.08.35-1.09-.46-2.09-.48-3.24 0-1.44.62-2.2.44-3.06-.35C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.08zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z" />
  </svg>
);

export const AuthScreen: React.FC<AuthScreenProps> = ({
  initialAuthError,
  onClearAuthError,
  onAuthenticated,
}) => {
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
      setError(sanitizeAuthMessage(initialAuthError, UNREGISTERED_EMAIL_STUDENT_MESSAGE));
    }
  }, [initialAuthError]);

  const clearError = () => {
    setError(null);
    onClearAuthError?.();
  };

  const handleStudentCredentialsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearError();
    if (!username.trim() || !accessCode.trim()) {
      setError('يرجى إدخال اسم المستخدم وكلمة المرور التي زودتكِ بها المدرسة.');
      return;
    }
    setLoading(true);
    try {
      const session = await signInStudentWithCredentialsFirestore(username, accessCode);
      onAuthenticated(session);
    } catch (err) {
      setError(
        sanitizeAuthMessage(
          err,
          'اسم المستخدم أو كلمة المرور غير صحيحة، يرجى التحقق والمحاولة مرة أخرى.'
        )
      );
    } finally {
      setLoading(false);
    }
  };

  const handleAdminCredentialsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearError();
    if (!adminUsername.trim() || !adminAccessCode.trim()) {
      setError('يرجى إدخال اسم المستخدم وكلمة المرور الإدارية أو الدخول عبر Google أو Apple.');
      return;
    }
    setLoading(true);
    try {
      const session = await signInAdminWithCredentialsFirestore(adminUsername, adminAccessCode);
      onAuthenticated(session);
    } catch (err) {
      setError(
        sanitizeAuthMessage(
          err,
          'اسم المستخدم أو كلمة المرور الإدارية غير صحيحة، يرجى التحقق والمحاولة مرة أخرى.'
        )
      );
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    clearError();
    setLoading(true);
    try {
      const resolved = await signInWithGoogleForTab(mode);
      if (resolved.status === 'authenticated') {
        onAuthenticated(resolved.session);
      } else if (resolved.status === 'unregistered_email') {
        setError(mode === 'admin' ? UNREGISTERED_EMAIL_ADMIN_MESSAGE : resolved.message);
      } else {
        setError(
          resolved.message ??
            (mode === 'admin' ? UNREGISTERED_EMAIL_ADMIN_MESSAGE : UNREGISTERED_EMAIL_STUDENT_MESSAGE)
        );
      }
    } catch (err) {
      setError(
        sanitizeAuthMessage(
          err,
          mode === 'admin'
            ? 'تعذر إتمام تسجيل الدخول بالبريد الإلكتروني، يمكنكِ الدخول باسم المستخدم وكلمة المرور الإدارية.'
            : 'تعذر إتمام تسجيل الدخول بالبريد الإلكتروني، يمكنكِ الدخول باسم المستخدم وكلمة المرور التي زودتكِ بها المدرسة.'
        )
      );
    } finally {
      setLoading(false);
    }
  };

  const handleAppleSignIn = async () => {
    clearError();
    setLoading(true);
    try {
      const resolved = await signInWithAppleForTab(mode);
      if (resolved.status === 'authenticated') {
        onAuthenticated(resolved.session);
      } else if (resolved.status === 'unregistered_email') {
        setError(mode === 'admin' ? UNREGISTERED_EMAIL_ADMIN_MESSAGE : resolved.message);
      } else {
        setError(
          resolved.message ??
            (mode === 'admin' ? UNREGISTERED_EMAIL_ADMIN_MESSAGE : UNREGISTERED_EMAIL_STUDENT_MESSAGE)
        );
      }
    } catch (err) {
      setError(
        sanitizeAuthMessage(
          err,
          mode === 'admin'
            ? 'تعذر إتمام تسجيل الدخول عبر Apple، يمكنكِ الدخول باسم المستخدم وكلمة المرور الإدارية.'
            : 'تعذر إتمام تسجيل الدخول عبر Apple، يمكنكِ الدخول باسم المستخدم وكلمة المرور التي زودتكِ بها المدرسة.'
        )
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative flex-1 bg-slate-50/70 dark:bg-slate-950/80 grid lg:grid-cols-12 items-stretch overflow-x-hidden">
      <CrestBackground />
      {/* Start Column (Right in RTL): Auth Form */}
      <div className="relative z-10 lg:col-span-6 min-w-0 flex flex-col justify-between px-4 py-4 sm:px-10 sm:py-5 lg:px-14 lg:py-5 bg-white/85 dark:bg-slate-900/86 backdrop-blur-xs border-b lg:border-b-0 lg:border-l border-slate-200 dark:border-slate-800">
        <header className="pt-safe flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <SchoolCrest size="md" />
            <span className="text-base sm:text-xl font-extrabold text-slate-900 dark:text-slate-100 font-display whitespace-nowrap shrink-0">
              بوابة المتفوقات
            </span>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <PWAInstallButton />
            <ThemeToggle />
          </div>
        </header>

        <main className="my-auto py-4 w-full max-w-md mx-auto">
          <div>
            <div className="mb-4">
              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-slate-100 leading-tight [text-wrap:balance]">
                {mode === 'student' ? 'دخول الطالبة' : 'دخول إدارة المدرسة'}
              </h1>
              <p className="mt-1 text-xs sm:text-sm font-bold text-[#0F4C81] dark:text-sky-400">
                {CANONICAL_SCHOOL_NAME}
              </p>
              <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {mode === 'student'
                  ? 'ادخلي باستخدام اسم المستخدم وكلمة المرور من المدرسة، أو اختيارياً عبر Google أو Apple إذا أضافت الإدارة بريدكِ لحسابكِ.'
                  : `دخول الأدمن الرئيسي والمدير والمشرفات الخاص بـ ${CANONICAL_SCHOOL_NAME} باسم المستخدم وكلمة المرور أو عبر Google أو Apple المعتمد.`}
              </p>
            </div>

            {/* Segmented Role Selector */}
            <div
              className="grid grid-cols-2 gap-1.5 p-1.5 bg-slate-100 dark:bg-slate-800 rounded-xl mb-4"
              role="tablist"
              aria-label="نوع الحساب"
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
                <span>دخول الطالب</span>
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
                <span>دخول الإدارة</span>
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
                      اسم المستخدم
                    </label>
                    <input
                      id="student-username"
                      type="text"
                      autoComplete="username"
                      dir="ltr"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="أدخل اسم المستخدم"
                      className="w-full min-h-[46px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2.5 text-left font-mono-num text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-[#0F4C81] focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/20"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="student-password"
                      className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      كلمة المرور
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
                        className="w-full min-h-[46px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 pl-11 py-2.5 text-left font-mono-num text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-[#0F4C81] focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/20"
                      />
                      <button
                        type="button"
                        onClick={() => setShowCode((p) => !p)}
                        aria-label={showCode ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                        className="absolute left-1.5 top-1/2 -translate-y-1/2 min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 cursor-pointer"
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
                    <span>{loading ? 'جاري تسجيل الدخول...' : 'تسجيل الدخول'}</span>
                  </button>
                </form>

                <div className="relative flex items-center py-1">
                  <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
                  <span className="shrink mx-3 text-xs font-semibold text-slate-400 dark:text-slate-500">
                    أو (اختياري)
                  </span>
                  <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
                </div>

                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => void handleGoogleSignIn()}
                    disabled={loading}
                    className="w-full min-h-[46px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/70 text-slate-800 dark:text-slate-100 text-sm font-bold active:scale-[0.99] disabled:opacity-60 transition flex items-center justify-center gap-2.5 cursor-pointer"
                  >
                    <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#EA4335"
                        d="M12 5c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 1.09 14.97 0 12 0 7.31 0 3.25 2.69 1.27 6.61l3.66 2.84C5.8 6.86 8.65 5 12 5z"
                      />
                      <path
                        fill="#4285F4"
                        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58l3.7 2.87c2.16-1.99 3.72-4.93 3.72-8.69z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M4.93 14.45c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.43L1.27 4.59C.46 6.21 0 8.05 0 10c0 1.95.46 3.79 1.27 5.41l3.66-2.96z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.7-2.87c-1.07.72-2.44 1.15-4.23 1.15-3.35 0-6.2-2.26-7.21-5.29L1.13 16.9C3.11 21.1 7.22 24 12 24z"
                      />
                    </svg>
                    <span>الدخول عبر Google (للمسجلات فقط)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleAppleSignIn()}
                    disabled={loading}
                    data-testid="student-apple-signin"
                    className="w-full min-h-[46px] rounded-xl bg-slate-950 hover:bg-slate-900 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-950 text-sm font-bold active:scale-[0.99] disabled:opacity-60 transition flex items-center justify-center gap-2.5 cursor-pointer shadow-xs"
                  >
                    <AppleLogoIcon />
                    <span>الدخول عبر Apple (للمسجلات فقط)</span>
                  </button>
                  <p className="text-[11px] text-center text-slate-500 dark:text-slate-400 leading-relaxed">
                    متاح فقط إذا أضافت الإدارة أو المشرفة بريدكِ الإلكتروني (Google أو Apple) في ملف الطالبة مسبقاً.
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <form onSubmit={handleAdminCredentialsSubmit} className="space-y-4" noValidate>
                  <div>
                    <label
                      htmlFor="admin-username"
                      className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      اسم المستخدم الإداري
                    </label>
                    <input
                      id="admin-username"
                      type="text"
                      autoComplete="username"
                      dir="ltr"
                      value={adminUsername}
                      onChange={(e) => setAdminUsername(e.target.value)}
                      placeholder="أدخل اسم المستخدم الإداري"
                      className="w-full min-h-[46px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2.5 text-left font-mono-num text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-[#0F4C81] focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/20"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="admin-password"
                      className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      كلمة المرور الإدارية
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
                        className="w-full min-h-[46px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 pl-11 py-2.5 text-left font-mono-num text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-[#0F4C81] focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/20"
                      />
                      <button
                        type="button"
                        onClick={() => setShowAdminCode((p) => !p)}
                        aria-label={showAdminCode ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                        className="absolute left-1.5 top-1/2 -translate-y-1/2 min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 cursor-pointer"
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
                    <span>{loading ? 'جاري تسجيل الدخول...' : 'دخول الإدارة'}</span>
                  </button>
                </form>

                <div className="relative flex items-center py-1">
                  <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
                  <span className="shrink mx-3 text-xs font-semibold text-slate-400 dark:text-slate-500">
                    أو (اختياري)
                  </span>
                  <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
                </div>

                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => void handleGoogleSignIn()}
                    disabled={loading}
                    className="w-full min-h-[48px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/70 text-slate-800 dark:text-slate-100 text-sm font-bold active:scale-[0.99] disabled:opacity-60 transition flex items-center justify-center gap-2.5 cursor-pointer"
                  >
                    <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#EA4335"
                        d="M12 5c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 1.09 14.97 0 12 0 7.31 0 3.25 2.69 1.27 6.61l3.66 2.84C5.8 6.86 8.65 5 12 5z"
                      />
                      <path
                        fill="#4285F4"
                        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58l3.7 2.87c2.16-1.99 3.72-4.93 3.72-8.69z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M4.93 14.45c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.43L1.27 4.59C.46 6.21 0 8.05 0 10c0 1.95.46 3.79 1.27 5.41l3.66-2.96z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.7-2.87c-1.07.72-2.44 1.15-4.23 1.15-3.35 0-6.2-2.26-7.21-5.29L1.13 16.9C3.11 21.1 7.22 24 12 24z"
                      />
                    </svg>
                    <span>
                      {loading ? 'جاري تسجيل الدخول...' : 'دخول الإدارة والمشرفين عبر Google'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleAppleSignIn()}
                    disabled={loading}
                    data-testid="admin-apple-signin"
                    className="w-full min-h-[48px] rounded-xl bg-slate-950 hover:bg-slate-900 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-950 text-sm font-bold active:scale-[0.99] disabled:opacity-60 transition flex items-center justify-center gap-2.5 cursor-pointer shadow-xs"
                  >
                    <AppleLogoIcon />
                    <span>
                      {loading ? 'جاري تسجيل الدخول...' : 'دخول الإدارة والمشرفين عبر Apple'}
                    </span>
                  </button>
                  <p className="text-[11px] text-center text-slate-500 dark:text-slate-400 leading-relaxed">
                    متاح للبريد الإداري المعتمد (Google أو Apple) أو المضاف من الأدمن الرئيسي، ويمكن تغييره من لوحة المدرسة.
                  </p>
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

      {/* End Column (Left in RTL): Official School Crest Background Panel */}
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
              alt="أيقونة ثانوية المتفوقات الثانية"
              referrerPolicy="no-referrer"
              className="w-11 h-11 rounded-xl object-cover border border-amber-300/70"
            />
            <div className="text-right">
              <p className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                بوابة المتفوقات
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {CANONICAL_SCHOOL_NAME}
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
                  alt="شعار ثانوية المتفوقات الثانية في تربية ميسان"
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
            مزامنة سحابية فورية تلقائية · سجل الدرجات الفصلية والنهائية · الجداول والتبليغات
          </p>
          <h2 className="text-2xl xl:text-3xl font-extrabold leading-snug [text-wrap:balance]">
            تواصل مدرسي مباشر وآمن بين الإدارة والطالبة
          </h2>
          <p className="mt-2.5 text-sm text-slate-200 max-w-lg leading-relaxed">
            منصة خاصة بـ {CANONICAL_SCHOOL_NAME} لمتابعة الجداول الأسبوعية، الدرجات الفصلية والنهائية، التبليغات، والملفات الدراسية بشكل فوري ومباشر.
          </p>
        </div>
      </div>
    </div>
  );
};
