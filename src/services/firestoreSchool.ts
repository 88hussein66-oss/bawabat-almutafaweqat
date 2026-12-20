import { Capacitor } from '@capacitor/core';
import { SocialLogin } from '@capgo/capacitor-social-login';
import {
  GoogleAuthProvider,
  OAuthProvider,
  type User,
  signInAnonymously,
  signInWithCredential,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  type DocumentData,
  type QuerySnapshot,
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getDocsFromServer,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import ExcelJS from 'exceljs';
import {
  OperationType,
  appleProvider,
  auth,
  db,
  getLegacyDefaultDbIfDifferent,
  googleProvider,
  handleFirestoreError,
} from '../firebase';
import firebaseConfig from '../../firebase-applet-config.json';
import { saveOrShareDownload } from '../utils/nativeDownload';
import {
  type AccountCredentialIndexEntry,
  type AccountCredentialRole,
  type AdminAccount,
  type AdminRoleLevel,
  type AdminSummary,
  type BirthdayCelebrationItem,
  type BirthdayGreetingItem,
  type BulkStudentImportRow,
  CANONICAL_SCHOOL_NAME,
  type DayOfWeek,
  type DirectMessageItem,
  type ExamScheduleItem,
  type FileTargetScope,
  type GradeRecord,
  type NoticeItem,
  type NoticePriority,
  PUBLIC_APP_ICON_DOC_ID,
  PUBLIC_SCHOOL_CONFIG_DOC_ID,
  type AppIconConfig,
  type PublicSchoolConfig,
  type ScheduleImageItem,
  type SchoolContactAdmin,
  type SchoolFileItem,
  type SchoolGradebookItem,
  type SectionScheduleItem,
  type SocialContactLink,
  type StudentCredentialDirectoryItem,
  type StudentPortalData,
  type StudentProfile,
  type StudentSummary,
  type WeeklyScheduleItem,
  type LoginPortalTab,
  APP_BUNDLED_RELEASE_CODE,
  buildPushTokenDocId,
  buildUsernameConflictAlert,
  calculateGradeSummary,
  checkLoginRoleTabAccess,
  countUnreadDirectMessagesForStudent,
  decodeSpreadsheetTextBuffer,
  filterVisibleStudentDirectMessages,
  findUsernameConflicts,
  generateReadableStudentPassword,
  generateShortRandomStudentUsername,
  getDefaultPublicSchoolConfig,
  getZodiacSignFromDayMonth,
  isStudentImportHeaderName,
  isValidPushTokenValue,
  normalizeImportedGradeLevel,
  normalizeImportedSection,
  parseBirthDateParts,
  parseStudentImportRowsFromText,
  parseVersionCodeFromString,
  sanitizeContactLinks,
  sanitizeHttpsSocialUrl,
  sha256HexSync,
  sortExams,
  sortNotices,
  sortStudentsByGradeSectionName,
  sortWeeklySchedule,
  validateBirthdayGreetingMessage,
  validateDirectMessageAttachment,
  validateStudentCreatePayload,
} from '../utils/schoolLogic';

export const PRIMARY_ADMIN_EMAIL = '88hussein66@gmail.com';
export const CANONICAL_SCHOOL_ID = 'main_school';

export const UNREGISTERED_EMAIL_STUDENT_MESSAGE =
  'هذا البريد الإلكتروني غير مسجل من قبل الإدارة أو المشرف. يرجى استخدام اسم المستخدم وكلمة المرور التي زودتكِ بها المدرسة.';

export const UNREGISTERED_EMAIL_ADMIN_MESSAGE =
  'هذا البريد الإلكتروني غير مسجل في قائمة الإدارة أو المشرفين. يمكنكِ الدخول باسم المستخدم وكلمة المرور الإدارية أو التواصل مع الأدمن الرئيسي لإضافة بريدكِ.';

export type ResolvedSession =
  | {
      status: 'authenticated';
      session: {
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
              email: string;
            }
          | {
              role: 'student';
              id: string;
              schoolId: string | null;
              fullName: string;
              schoolName: string;
              gradeLevel: string;
              section: string;
              email: string;
            };
      };
    }
  | {
      status: 'unregistered_email';
      email: string;
      message: string;
    }
  | {
      status: 'unauthenticated';
      message?: string;
    };

function createSafeId(prefix: string): string {
  const rand =
    typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function'
      ? globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 14)
      : Math.random().toString(36).slice(2, 14);
  const raw = `${prefix}_${Date.now().toString(36)}_${rand}`;
  return raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 96);
}

function tsToIso(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof val === 'string' && val.trim()) {
    return val;
  }
  return new Date().toISOString();
}

function normalizeEmail(email: string | null | undefined): string {
  return (email ?? '').trim().toLowerCase();
}

export function isBootstrappedAdminEmail(email: string | null | undefined): boolean {
  return normalizeEmail(email) === PRIMARY_ADMIN_EMAIL;
}

interface GoogleTokenResponse {
  access_token?: string;
  error?: string;
  error_description?: string;
}

interface GoogleTokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (resp: GoogleTokenResponse) => void;
            error_callback?: (err: { type?: string; message?: string }) => void;
          }) => GoogleTokenClient;
        };
      };
    };
  }
}

let googleGsiLoadPromise: Promise<void> | null = null;

function loadGoogleIdentityServices(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Google Sign-In requires a browser context.'));
  }
  if (window.google?.accounts?.oauth2?.initTokenClient) {
    return Promise.resolve();
  }
  if (googleGsiLoadPromise) {
    return googleGsiLoadPromise;
  }

  googleGsiLoadPromise = new Promise<void>((resolve, reject) => {
    const finishIfReady = () => {
      if (window.google?.accounts?.oauth2?.initTokenClient) {
        resolve();
        return true;
      }
      return false;
    };

    const existing = document.querySelector<HTMLScriptElement>(
      'script[src^="https://accounts.google.com/gsi/client"]'
    );
    const script = existing ?? document.createElement('script');

    const timeout = window.setTimeout(() => {
      googleGsiLoadPromise = null;
      reject(new Error('تعذر تحميل خدمة الدخول عبر Google، يرجى المحاولة مرة أخرى أو استخدام اسم المستخدم وكلمة المرور.'));
    }, 12000);

    const onLoaded = () => {
      window.clearTimeout(timeout);
      if (finishIfReady()) return;
      googleGsiLoadPromise = null;
      reject(new Error('تعذر تهيئة خدمة الدخول عبر Google حالياً.'));
    };

    const onError = () => {
      window.clearTimeout(timeout);
      googleGsiLoadPromise = null;
      reject(new Error('تعذر الاتصال بخدمة الدخول عبر Google، يرجى التحقق من الإنترنت أو الدخول باسم المستخدم وكلمة المرور.'));
    };

    if (existing) {
      if (finishIfReady()) {
        window.clearTimeout(timeout);
        return;
      }
      existing.addEventListener('load', onLoaded, { once: true });
      existing.addEventListener('error', onError, { once: true });
      return;
    }

    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.addEventListener('load', onLoaded, { once: true });
    script.addEventListener('error', onError, { once: true });
    document.head.appendChild(script);
  });

  return googleGsiLoadPromise;
}

function isNativeCapacitorRuntime(): boolean {
  try {
    if (Capacitor.isNativePlatform()) return true;
  } catch {
    // ignore outside Capacitor webview
  }
  return (
    typeof window !== 'undefined' &&
    Boolean(
      (
        window as unknown as {
          Capacitor?: { isNativePlatform?: () => boolean };
        }
      ).Capacitor?.isNativePlatform?.()
    )
  );
}

function getCapacitorPlatformName(): 'android' | 'ios' | 'web' {
  try {
    const platform = Capacitor.getPlatform();
    if (platform === 'android' || platform === 'ios') return platform;
  } catch {
    // ignore
  }
  return 'web';
}

function generateRandomNonce(length = 32): string {
  const charset = '0123456789ABCDEFGHIJKLMNOPQRSTUVXYZabcdefghijklmnopqrstuvwxyz-_';
  let result = '';
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    const bytes = new Uint8Array(length);
    window.crypto.getRandomValues(bytes);
    for (let i = 0; i < bytes.length; i += 1) {
      result += charset[bytes[i] % charset.length];
    }
    return result;
  }
  for (let i = 0; i < length; i += 1) {
    result += charset[Math.floor(Math.random() * charset.length)];
  }
  return result;
}

let nativeGoogleInitPromise: Promise<void> | null = null;
let nativeAppleInitPromise: Promise<void> | null = null;

async function ensureNativeGoogleInitialized(): Promise<void> {
  if (nativeGoogleInitPromise) return nativeGoogleInitPromise;
  const run = (async () => {
    const platform = getCapacitorPlatformName();
    const webClientId =
      (firebaseConfig as { oAuthClientId?: string }).oAuthClientId?.trim() || '';
    const iosClientId =
      ((import.meta as unknown as { env?: Record<string, string | undefined> }).env
        ?.VITE_IOS_GOOGLE_CLIENT_ID ?? '').trim() ||
      (firebaseConfig as { iOSClientId?: string }).iOSClientId?.trim() ||
      '';

    if (platform === 'android') {
      if (!webClientId) {
        throw new Error(
          'تعذر تهيئة خدمة تسجيل الدخول عبر Google في التطبيق، يرجى استخدام اسم المستخدم وكلمة المرور.'
        );
      }
      await SocialLogin.initialize({
        google: {
          webClientId,
          mode: 'online',
        },
      });
      return;
    }

    if (platform === 'ios') {
      if (!iosClientId) {
        throw new Error(
          'يتطلب تسجيل الدخول عبر Google على هذا الجهاز إعداداً إضافياً، يمكنكِ الدخول الآن عبر Apple أو باسم المستخدم وكلمة المرور.'
        );
      }
      await SocialLogin.initialize({
        google: {
          iOSClientId: iosClientId,
          ...(webClientId ? { iOSServerClientId: webClientId } : {}),
          mode: 'online',
        },
      });
    }
  })().catch((err) => {
    nativeGoogleInitPromise = null;
    throw err;
  });
  nativeGoogleInitPromise = run;
  return run;
}

async function ensureNativeAppleInitialized(): Promise<void> {
  if (nativeAppleInitPromise) return nativeAppleInitPromise;
  const run = (async () => {
    const platform = getCapacitorPlatformName();
    if (platform === 'ios') {
      await SocialLogin.initialize({
        apple: {
          redirectUrl: '',
        },
      });
      return;
    }
    const androidAppleClientId =
      ((import.meta as unknown as { env?: Record<string, string | undefined> }).env
        ?.VITE_APPLE_ANDROID_CLIENT_ID ?? '').trim();
    const androidAppleRedirect =
      ((import.meta as unknown as { env?: Record<string, string | undefined> }).env
        ?.VITE_APPLE_ANDROID_REDIRECT_URL ?? '').trim();
    if (!androidAppleClientId || !androidAppleRedirect) {
      throw new Error(
        'تسجيل الدخول عبر Apple مخصّص لأجهزة iPhone وiPad أو المتصفح؛ على أندرويد يمكنكِ الدخول عبر Google أو باسم المستخدم وكلمة المرور.'
      );
    }
    await SocialLogin.initialize({
      apple: {
        clientId: androidAppleClientId,
        redirectUrl: androidAppleRedirect,
      },
    });
  })().catch((err) => {
    nativeAppleInitPromise = null;
    throw err;
  });
  nativeAppleInitPromise = run;
  return run;
}

async function signInWithGoogleViaGisFallback(): Promise<User> {
  await loadGoogleIdentityServices();
  const oauth2 = window.google?.accounts?.oauth2;
  const clientId = (firebaseConfig as { oAuthClientId?: string }).oAuthClientId?.trim() || '';
  if (!oauth2?.initTokenClient || !clientId) {
    throw new Error('تعذر تهيئة خدمة تسجيل الدخول عبر Google، يرجى استخدام اسم المستخدم وكلمة المرور.');
  }

  const accessToken = await new Promise<string>((resolve, reject) => {
    let settled = false;
    const tokenClient = oauth2.initTokenClient({
      client_id: clientId,
      scope: 'openid email profile',
      callback: (resp) => {
        if (settled) return;
        settled = true;
        if (resp.access_token) {
          resolve(resp.access_token);
          return;
        }
        if (resp.error === 'access_denied') {
          reject(new Error('تم إلغاء نافذة تسجيل الدخول عبر Google قبل إتمامها.'));
          return;
        }
        reject(
          new Error('تعذر إتمام تسجيل الدخول عبر Google على هذا المتصفح، يمكنكِ الدخول باسم المستخدم وكلمة المرور.')
        );
      },
      error_callback: (err) => {
        if (settled) return;
        settled = true;
        if (err?.type === 'popup_closed') {
          reject(new Error('تم إلغاء نافذة تسجيل الدخول عبر Google قبل إتمامها.'));
          return;
        }
        if (err?.type === 'popup_failed_to_open') {
          reject(
            new Error(
              'تم حظر نافذة تسجيل الدخول المنبثقة من المتصفح، يرجى السماح بها أو استخدام اسم المستخدم وكلمة المرور.'
            )
          );
          return;
        }
        reject(
          new Error(
            'تعذر فتح تسجيل الدخول عبر Google على هذا النطاق، يرجى الدخول باسم المستخدم وكلمة المرور التي زودتكِ بها المدرسة.'
          )
        );
      },
    });
    tokenClient.requestAccessToken({ prompt: 'select_account' });
  });

  const credential = GoogleAuthProvider.credential(null, accessToken);
  const cred = await signInWithCredential(auth, credential);
  if (!cred.user.email || !cred.user.emailVerified) {
    await signOut(auth).catch(() => {});
    throw new Error('يجب استخدام حساب Google موثّق بالبريد الإلكتروني.');
  }
  return cred.user;
}

function isGisCompatibleBrowserOrigin(): boolean {
  if (typeof window === 'undefined') return false;
  const host = (window.location.hostname || '').toLowerCase();
  return (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host.endsWith('.firebaseapp.com') ||
    host.endsWith('.web.app')
  );
}

const UNREGISTERED_BROWSER_GOOGLE_ORIGIN_MESSAGE =
  'لا يدعم المتصفح تسجيل الدخول عبر Google على هذا الرابط حالياً. يمكنكِ استخدام التطبيق المثبت على الهاتف أو الدخول الآن باسم المستخدم وكلمة المرور.';

export async function signInWithGoogleAccount(): Promise<User> {
  const isNative = isNativeCapacitorRuntime();
  if (isNative) {
    await ensureNativeGoogleInitialized();
    try {
      // Clear any cached Google credential state so Android/iOS always lists every device Gmail account.
      await SocialLogin.logout({ provider: 'google' }).catch(() => {});
      const response = await SocialLogin.login({
        provider: 'google',
        options: {
          style: 'standard',
          filterByAuthorizedAccounts: false,
          forcePrompt: true,
          forceRefreshToken: true,
        },
      });
      if (response.result.responseType !== 'online') {
        throw new Error('تعذر استلام رمز الدخول من حساب Google على الجهاز.');
      }
      const idToken = response.result.idToken || null;
      const accessToken = response.result.accessToken?.token || null;
      if (!idToken && !accessToken) {
        throw new Error('تعذر الحصول على رمز التحقق من حساب Google على الجهاز.');
      }
      const credential = GoogleAuthProvider.credential(idToken, accessToken);
      const cred = await signInWithCredential(auth, credential);
      if (!cred.user.email || !cred.user.emailVerified) {
        await signOut(auth).catch(() => {});
        throw new Error('يجب استخدام حساب Google موثّق بالبريد الإلكتروني.');
      }
      return cred.user;
    } catch (err: unknown) {
      const raw = err instanceof Error ? err.message : String(err ?? '');
      const isConfigOrShaError =
        /NoCredential|no credentials|developer|sha-?1|28444|12500|DEVELOPER_ERROR|reauth failed|not configured|getAuthorizationResult|Failed to authorize|10:|\[16\]/i.test(
          raw
        );
      const isUserCanceled =
        !isConfigOrShaError &&
        (/\bUSER_CANCELED\b|canceled by user|cancelled by user|user canceled|user cancelled|dismissed|activity is cancelled/i.test(
          raw
        ) ||
          raw.trim() === '16');

      if (isConfigOrShaError) {
        throw new Error(
          'تعذر إتمام تسجيل الدخول عبر Google من التطبيق حالياً، يمكنكِ الدخول الآن باسم المستخدم وكلمة المرور التي زودتكِ بها المدرسة.'
        );
      }
      if (isUserCanceled) {
        throw new Error(
          'تم إلغاء نافذة تسجيل الدخول عبر Google قبل إتمامها. يمكنكِ المحاولة مرة أخرى أو الدخول الآن باسم المستخدم وكلمة المرور.'
        );
      }
      if (/يجب استخدام حساب Google|تعذر تهيئة|يتطلب تسجيل الدخول|تعذر استلام|تعذر الحصول/.test(raw)) {
        throw err instanceof Error ? err : new Error(raw);
      }
      throw new Error(
        'تعذر تسجيل الدخول عبر Google حالياً، يمكنكِ الدخول الآن باسم المستخدم وكلمة المرور التي زودتكِ بها المدرسة.'
      );
    }
  }

  // Always create a fresh GoogleAuthProvider on web so multi-account Chrome browsers always open account chooser cleanly.
  if (auth.currentUser?.isAnonymous) {
    await signOut(auth).catch(() => {});
  }
  const webGoogleProvider = new GoogleAuthProvider();
  webGoogleProvider.addScope('email');
  webGoogleProvider.addScope('profile');
  webGoogleProvider.setCustomParameters({ prompt: 'select_account' });
  googleProvider.setCustomParameters({ prompt: 'select_account' });
  try {
    const cred = await signInWithPopup(auth, webGoogleProvider);
    if (!cred.user.email || !cred.user.emailVerified) {
      await signOut(auth).catch(() => {});
      throw new Error('يجب استخدام حساب Google موثّق بالبريد الإلكتروني.');
    }
    return cred.user;
  } catch (err: unknown) {
    const code =
      err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code) : '';
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      throw new Error('تم إلغاء نافذة تسجيل الدخول عبر Google قبل إتمامها.');
    }
    if (code === 'auth/popup-blocked') {
      throw new Error(
        'تم حظر نافذة تسجيل الدخول المنبثقة من المتصفح، يرجى السماح بها والمحاولة مرة أخرى.'
      );
    }
    if (
      code === 'auth/unauthorized-domain' ||
      code === 'auth/operation-not-supported-in-this-environment'
    ) {
      if (isGisCompatibleBrowserOrigin()) {
        return signInWithGoogleViaGisFallback();
      }
      throw new Error(UNREGISTERED_BROWSER_GOOGLE_ORIGIN_MESSAGE);
    }
    if (code === 'auth/operation-not-allowed' || code === 'auth/admin-restricted-operation') {
      if (isGisCompatibleBrowserOrigin()) {
        return signInWithGoogleViaGisFallback();
      }
      throw new Error(UNREGISTERED_BROWSER_GOOGLE_ORIGIN_MESSAGE);
    }
    const rawMsg = err instanceof Error ? err.message : '';
    if (rawMsg && /firebaseapp\.com|total-research/i.test(rawMsg)) {
      if (isGisCompatibleBrowserOrigin()) {
        return signInWithGoogleViaGisFallback();
      }
      throw new Error(UNREGISTERED_BROWSER_GOOGLE_ORIGIN_MESSAGE);
    }
    throw err;
  }
}

export async function signInWithAppleAccount(): Promise<User> {
  const isNative = isNativeCapacitorRuntime();
  if (isNative) {
    await ensureNativeAppleInitialized();
    try {
      const rawNonce = generateRandomNonce(32);
      const hashedNonce = sha256HexSync(rawNonce);
      const response = await SocialLogin.login({
        provider: 'apple',
        options: {
          scopes: ['email', 'name'],
          nonce: hashedNonce,
        },
      });
      const idToken = response.result.idToken;
      if (!idToken) {
        throw new Error('تعذر استلام رمز التحقق من Apple ID على الجهاز.');
      }
      const provider = new OAuthProvider('apple.com');
      const credential = provider.credential({
        idToken,
        rawNonce,
      });
      const cred = await signInWithCredential(auth, credential);
      const resolvedEmail = cred.user.email || response.result.profile?.email || '';
      if (!resolvedEmail) {
        await signOut(auth).catch(() => {});
        throw new Error('يجب السماح بمشاركة البريد الإلكتروني عند تسجيل الدخول عبر Apple.');
      }
      return cred.user;
    } catch (err: unknown) {
      const raw = err instanceof Error ? err.message : String(err ?? '');
      if (/cancel|1001|ASAuthorizationErrorCanceled/i.test(raw)) {
        throw new Error('تم إلغاء نافذة تسجيل الدخول عبر Apple قبل إتمامها.');
      }
      if (/تسجيل الدخول عبر Apple|يجب السماح|تعذر استلام/.test(raw)) {
        throw err instanceof Error ? err : new Error(raw);
      }
      throw new Error(
        'تعذر إتمام تسجيل الدخول عبر Apple داخل تطبيق الهاتف، يمكنكِ الدخول عبر Google أو اسم المستخدم وكلمة المرور.'
      );
    }
  }

  try {
    const cred = await signInWithPopup(auth, appleProvider);
    if (!cred.user.email || !cred.user.emailVerified) {
      await signOut(auth).catch(() => {});
      throw new Error('يجب استخدام حساب Apple موثّق ومشاركة البريد الإلكتروني لإتمام تسجيل الدخول.');
    }
    return cred.user;
  } catch (err: unknown) {
    const code =
      err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code) : '';
    if (code === 'auth/operation-not-allowed' || code === 'auth/admin-restricted-operation') {
      throw new Error(
        'تسجيل الدخول عبر Apple غير متاح على هذا المتصفح حالياً، يمكنكِ الدخول باسم المستخدم وكلمة المرور أو عبر Google.'
      );
    }
    if (code === 'auth/account-exists-with-different-credential') {
      throw new Error(
        'هذا البريد الإلكتروني مرتبط بطريقة دخول أخرى (مثل Google). يرجى الدخول بالطريقة السابقة أو باسم المستخدم وكلمة المرور.'
      );
    }
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      throw new Error('تم إلغاء نافذة تسجيل الدخول عبر Apple قبل إتمامها.');
    }
    if (code === 'auth/popup-blocked') {
      throw new Error('تم حظر نافذة تسجيل الدخول المنبثقة من المتصفح، يرجى السماح بها والمحاولة مرة أخرى.');
    }
    if (
      code === 'auth/unauthorized-domain' ||
      code === 'auth/operation-not-supported-in-this-environment'
    ) {
      throw new Error('تعذر إتمام تسجيل الدخول عبر Apple على هذا النطاق، يمكنكِ الدخول باسم المستخدم وكلمة المرور.');
    }
    const rawMsg = err instanceof Error ? err.message : '';
    if (rawMsg && /firebaseapp\.com|total-research/i.test(rawMsg)) {
      throw new Error('تعذر إتمام تسجيل الدخول عبر Apple، يمكنكِ الدخول باسم المستخدم وكلمة المرور.');
    }
    throw err;
  }
}

let pendingAuthNotice: string | null = null;

export function consumePendingAuthNotice(): string | null {
  const msg = pendingAuthNotice;
  pendingAuthNotice = null;
  return msg;
}

export async function signOutAccount(): Promise<void> {
  pendingAuthNotice = null;
  if (isNativeCapacitorRuntime()) {
    await SocialLogin.logout({ provider: 'google' }).catch(() => {});
  }
  await signOut(auth);
}

let activeCredentialLoginPromise: Promise<unknown> | null = null;
let activeOAuthTabLoginPromise: Promise<ResolvedSession> | null = null;
const inFlightResolveByUid = new Map<string, Promise<ResolvedSession>>();

export async function signInWithGoogleForTab(
  selectedTab: LoginPortalTab
): Promise<ResolvedSession> {
  const run = (async (): Promise<ResolvedSession> => {
    const fbUser = await signInWithGoogleAccount();
    return resolveAuthenticatedSessionInternal(fbUser, selectedTab);
  })();
  activeOAuthTabLoginPromise = run;
  try {
    return await run;
  } finally {
    if (activeOAuthTabLoginPromise === run) {
      activeOAuthTabLoginPromise = null;
    }
  }
}

export async function signInWithAppleForTab(
  selectedTab: LoginPortalTab
): Promise<ResolvedSession> {
  const run = (async (): Promise<ResolvedSession> => {
    const fbUser = await signInWithAppleAccount();
    return resolveAuthenticatedSessionInternal(fbUser, selectedTab);
  })();
  activeOAuthTabLoginPromise = run;
  try {
    return await run;
  } finally {
    if (activeOAuthTabLoginPromise === run) {
      activeOAuthTabLoginPromise = null;
    }
  }
}

export async function resolveAuthenticatedSession(
  firebaseUser: User,
  expectedTab?: LoginPortalTab
): Promise<ResolvedSession> {
  if (firebaseUser.isAnonymous && activeCredentialLoginPromise) {
    try {
      await activeCredentialLoginPromise;
    } catch {
      // credential login failed and signed out
    }
    if (!auth.currentUser || auth.currentUser.uid !== firebaseUser.uid) {
      return { status: 'unauthenticated' };
    }
  }

  if (!expectedTab && activeOAuthTabLoginPromise) {
    try {
      const oauthResolved = await activeOAuthTabLoginPromise;
      if (!auth.currentUser || auth.currentUser.uid !== firebaseUser.uid) {
        return { status: 'unauthenticated' };
      }
      return oauthResolved;
    } catch {
      return { status: 'unauthenticated' };
    }
  }

  if (!expectedTab) {
    const existing = inFlightResolveByUid.get(firebaseUser.uid);
    if (existing) {
      return existing;
    }
  }

  const run = resolveAuthenticatedSessionInternal(firebaseUser, expectedTab).finally(() => {
    if (!expectedTab && inFlightResolveByUid.get(firebaseUser.uid) === run) {
      inFlightResolveByUid.delete(firebaseUser.uid);
    }
  });
  if (!expectedTab) {
    inFlightResolveByUid.set(firebaseUser.uid, run);
  }
  return run;
}

async function resolveAuthenticatedSessionInternal(
  firebaseUser: User,
  expectedTab?: LoginPortalTab
): Promise<ResolvedSession> {
  const uid = firebaseUser.uid;

  // 0. Existing Anonymous (Username + Password) Student or Admin Session
  if (firebaseUser.isAnonymous) {
    try {
      const readDocFresh = async (ref: ReturnType<typeof doc>) => {
        try {
          return await getDocFromServer(ref);
        } catch (err) {
          if (isOfflineNetworkError(err)) {
            return await getDoc(ref);
          }
          throw err;
        }
      };
      const userSnap = await readDocFresh(doc(db, 'users', uid));
      if (userSnap.exists()) {
        const userData = userSnap.data();
        const userClaimId = String(userData.claimId || '');

        if (userData.role === 'admin') {
          const linkedAdminId = String(userData.linkedAdminId || '');
          if (linkedAdminId && userClaimId) {
            const adminSnap = await readDocFresh(doc(db, 'admins', linkedAdminId));
            if (adminSnap.exists()) {
              const adm = adminSnap.data();
              if (adm.active === true && String(adm.claimId || '').trim() === userClaimId.trim()) {
                if (expectedTab) {
                  const access = checkLoginRoleTabAccess('admin', expectedTab);
                  if (!access.allowed) {
                    await signOut(auth).catch(() => {});
                    return { status: 'unauthenticated', message: access.message };
                  }
                }
                const roleLevel: AdminRoleLevel =
                  adm.roleLevel === 'primary' || adm.roleLevel === 'director'
                    ? adm.roleLevel
                    : 'supervisor';
                return {
                  status: 'authenticated',
                  session: {
                    token: uid,
                    user: {
                      role: 'admin',
                      id: linkedAdminId,
                      schoolId: String(adm.schoolId || CANONICAL_SCHOOL_ID),
                      fullName: String(adm.displayName || 'إدارة المدرسة'),
                      schoolName: String(adm.schoolName || CANONICAL_SCHOOL_NAME),
                      roleLevel,
                      isPrimary: Boolean(adm.isPrimary) && roleLevel === 'primary',
                      email: String(adm.email || ''),
                    },
                  },
                };
              }
            }
          }
        }

        const studentId = String(userData.linkedStudentId || '');
        if (userData.role === 'student' && studentId && userClaimId) {
          const studentSnap = await readDocFresh(doc(db, 'students', studentId));
          if (
            studentSnap.exists() &&
            String(studentSnap.data().claimId || '') === userClaimId
          ) {
            if (expectedTab) {
              const access = checkLoginRoleTabAccess('student', expectedTab);
              if (!access.allowed) {
                await signOut(auth).catch(() => {});
                return { status: 'unauthenticated', message: access.message };
              }
            }
            const st = studentSnap.data();
            return {
              status: 'authenticated',
              session: {
                token: uid,
                user: {
                  role: 'student',
                  id: studentId,
                  schoolId: String(st.schoolId || CANONICAL_SCHOOL_ID),
                  fullName: String(st.fullName || ''),
                  schoolName: String(st.schoolName || CANONICAL_SCHOOL_NAME),
                  gradeLevel: String(st.gradeLevel || ''),
                  section: String(st.section || 'شعبة أ'),
                  email: String(st.linkedEmail || ''),
                },
              },
            };
          }
        }
      }
    } catch {
      // Fall through to sign out stale/invalid anonymous session
    }
    await signOut(auth).catch(() => {});
    return { status: 'unauthenticated' };
  }

  const email = normalizeEmail(firebaseUser.email);
  if (!email || !firebaseUser.emailVerified) {
    await signOut(auth).catch(() => {});
    return {
      status: 'unauthenticated',
      message: 'يرجى تسجيل الدخول بحساب موثّق بالبريد الإلكتروني (Google أو Apple).',
    };
  }

  // Read current canonical school doc to know the linked Primary Admin Email (fallback: PRIMARY_ADMIN_EMAIL)
  const schoolRef = doc(db, 'schools', CANONICAL_SCHOOL_ID);
  let schoolExists = false;
  let schoolPrimaryEmail = PRIMARY_ADMIN_EMAIL;
  try {
    const schoolSnap = await getDoc(schoolRef);
    if (schoolSnap.exists()) {
      schoolExists = true;
      const configuredEmail = normalizeEmail(String(schoolSnap.data().primaryAdminEmail || ''));
      if (configuredEmail && configuredEmail.includes('@')) {
        schoolPrimaryEmail = configuredEmail;
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `schools/${CANONICAL_SCHOOL_ID}`);
  }

  // 1. Primary Admin (current primaryAdminEmail on schools/main_school, initially 88hussein66@gmail.com)
  if (email === schoolPrimaryEmail) {
    if (expectedTab === 'student') {
      await signOut(auth).catch(() => {});
      return {
        status: 'unauthenticated',
        message: checkLoginRoleTabAccess('admin', 'student').message,
      };
    }

    const userRef = doc(db, 'users', uid);
    let userDocData: DocumentData | null = null;
    try {
      const userSnap = await getDoc(userRef);
      if (userSnap.exists()) userDocData = userSnap.data();
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `users/${uid}`);
    }

    const existingLinkedAdminId =
      userDocData?.role === 'admin' && typeof userDocData.linkedAdminId === 'string' && userDocData.linkedAdminId
        ? String(userDocData.linkedAdminId)
        : '';
    const canonicalAdminId = existingLinkedAdminId || uid;
    const adminRef = doc(db, 'admins', canonicalAdminId);
    const contactRef = doc(db, 'schoolContacts', canonicalAdminId);

    let adminData: DocumentData | null = null;
    try {
      const adminSnap = await getDoc(adminRef);
      if (adminSnap.exists()) {
        adminData = adminSnap.data();
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `admins/${canonicalAdminId}`);
    }

    const displayName =
      String(adminData?.displayName || '').trim() ||
      (firebaseUser.displayName ?? '').trim().slice(0, 80) ||
      'الأدمن الرئيسي';

    const needsSchoolBootstrap = !schoolExists;
    const needsAdminCreate = !adminData;
    const needsAdminUpgrade =
      Boolean(adminData) &&
      (!adminData!.isPrimary ||
        adminData!.roleLevel !== 'primary' ||
        adminData!.active !== true ||
        normalizeEmail(String(adminData!.email || '')) !== email);
    const needsUserSync =
      !userDocData ||
      userDocData.role !== 'admin' ||
      String(userDocData.linkedAdminId || '') !== canonicalAdminId ||
      normalizeEmail(String(userDocData.email || '')) !== email;

    if (needsSchoolBootstrap || needsAdminCreate || needsAdminUpgrade || needsUserSync) {
      const batch = writeBatch(db);
      if (!schoolExists) {
        batch.set(schoolRef, {
          id: CANONICAL_SCHOOL_ID,
          name: CANONICAL_SCHOOL_NAME,
          primaryAdminEmail: email,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      if (!adminData) {
        batch.set(adminRef, {
          id: canonicalAdminId,
          schoolId: CANONICAL_SCHOOL_ID,
          schoolName: CANONICAL_SCHOOL_NAME,
          email,
          username: '',
          accessCode: '',
          claimId: '',
          displayName,
          roleLevel: 'primary',
          isPrimary: true,
          subjects: [],
          active: true,
          inviteId: 'self',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.set(contactRef, {
          id: canonicalAdminId,
          schoolId: CANONICAL_SCHOOL_ID,
          displayName,
          roleLevel: 'primary',
          isPrimary: true,
          subjects: [],
          active: true,
          updatedAt: serverTimestamp(),
        });
      } else if (needsAdminUpgrade) {
        let contactExists = false;
        try {
          const contactSnap = await getDoc(contactRef);
          contactExists = contactSnap.exists();
        } catch {
          contactExists = false;
        }
        batch.update(adminRef, {
          email,
          roleLevel: 'primary',
          isPrimary: true,
          active: true,
          updatedAt: serverTimestamp(),
        });
        if (contactExists) {
          batch.update(contactRef, {
            roleLevel: 'primary',
            isPrimary: true,
            active: true,
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.set(contactRef, {
            id: canonicalAdminId,
            schoolId: String(adminData?.schoolId || CANONICAL_SCHOOL_ID),
            displayName,
            roleLevel: 'primary',
            isPrimary: true,
            subjects: Array.isArray(adminData?.subjects) ? adminData.subjects.slice(0, 20).map(String) : [],
            active: true,
            updatedAt: serverTimestamp(),
          });
        }
      }
      if (!userDocData) {
        batch.set(userRef, {
          uid,
          email,
          displayName,
          role: 'admin',
          linkedStudentId: '',
          linkedAdminId: canonicalAdminId,
          schoolId: CANONICAL_SCHOOL_ID,
          claimId: 'self',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else if (needsUserSync) {
        batch.update(userRef, {
          email,
          displayName,
          role: 'admin',
          linkedStudentId: '',
          linkedAdminId: canonicalAdminId,
          schoolId: CANONICAL_SCHOOL_ID,
          claimId: 'self',
          updatedAt: serverTimestamp(),
        });
      }
      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `admins/${canonicalAdminId}`);
      }
      adminData = {
        ...(adminData ?? {}),
        id: canonicalAdminId,
        schoolId: CANONICAL_SCHOOL_ID,
        schoolName: CANONICAL_SCHOOL_NAME,
        displayName,
        roleLevel: 'primary',
        isPrimary: true,
      };
    }

    return {
      status: 'authenticated',
      session: {
        token: uid,
        user: {
          role: 'admin',
          id: canonicalAdminId,
          schoolId: String(adminData?.schoolId || CANONICAL_SCHOOL_ID),
          fullName: String(adminData?.displayName || displayName),
          schoolName: String(adminData?.schoolName || CANONICAL_SCHOOL_NAME),
          roleLevel: 'primary',
          isPrimary: true,
          email,
        },
      },
    };
  }

  // 2. Existing Linked or Direct Admin/Director/Supervisor document
  try {
    let resolvedAdminId = uid;
    const userSnap = await getDoc(doc(db, 'users', uid));
    if (userSnap.exists()) {
      const uData = userSnap.data();
      if (uData.role === 'admin' && typeof uData.linkedAdminId === 'string' && uData.linkedAdminId) {
        resolvedAdminId = String(uData.linkedAdminId);
      }
    }

    const adminSnap = await getDoc(doc(db, 'admins', resolvedAdminId));
    if (adminSnap.exists()) {
      const data = adminSnap.data();
      const admEmail = normalizeEmail(String(data.email || ''));
      if (data.active === true && (!admEmail || admEmail === email)) {
        if (expectedTab === 'student') {
          await signOut(auth).catch(() => {});
          return {
            status: 'unauthenticated',
            message: checkLoginRoleTabAccess('admin', 'student').message,
          };
        }
        const roleLevel: AdminRoleLevel =
          data.roleLevel === 'primary' && email === schoolPrimaryEmail
            ? 'primary'
            : data.roleLevel === 'director' || data.roleLevel === 'primary'
            ? 'director'
            : 'supervisor';
        return {
          status: 'authenticated',
          session: {
            token: uid,
            user: {
              role: 'admin',
              id: resolvedAdminId,
              schoolId: String(data.schoolId || CANONICAL_SCHOOL_ID),
              fullName: String(data.displayName || 'مشرفة المدرسة'),
              schoolName: String(data.schoolName || CANONICAL_SCHOOL_NAME),
              roleLevel,
              isPrimary: roleLevel === 'primary',
              email,
            },
          },
        };
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `admins/${uid}`);
  }

  // 3. Pending Admin/Supervisor Invite matching verified Google/Apple email
  const adminInviteId = sha256HexSync(`admin:${email}`);
  try {
    const inviteSnap = await getDoc(doc(db, 'adminInvites', adminInviteId));
    if (inviteSnap.exists()) {
      const inv = inviteSnap.data();
      if (inv.status === 'pending' && normalizeEmail(String(inv.email)) === email) {
        if (expectedTab === 'student') {
          await signOut(auth).catch(() => {});
          return {
            status: 'unauthenticated',
            message: checkLoginRoleTabAccess('admin', 'student').message,
          };
        }
        const targetAdminId = String(inv.targetAdminId || '').trim();
        const roleLevel: AdminRoleLevel =
          inv.roleLevel === 'director' ? 'director' : 'supervisor';
        const displayName = String(inv.displayName || firebaseUser.displayName || 'مشرفة المدرسة').slice(0, 80);
        const subjects = Array.isArray(inv.subjects) ? inv.subjects.slice(0, 20).map(String) : [];

        if (targetAdminId) {
          const targetSnap = await getDoc(doc(db, 'admins', targetAdminId));
          if (targetSnap.exists() && targetSnap.data().active === true) {
            const targetData = targetSnap.data();
            const resolvedRole: AdminRoleLevel =
              targetData.roleLevel === 'director' ? 'director' : 'supervisor';
            const batch = writeBatch(db);
            batch.set(doc(db, 'users', uid), {
              uid,
              email,
              displayName: String(targetData.displayName || displayName).slice(0, 100),
              role: 'admin',
              linkedStudentId: '',
              linkedAdminId: targetAdminId,
              schoolId: String(targetData.schoolId || CANONICAL_SCHOOL_ID),
              claimId: adminInviteId,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            batch.update(doc(db, 'adminInvites', adminInviteId), {
              status: 'claimed',
              claimedByUid: uid,
              updatedAt: serverTimestamp(),
            });
            await batch.commit();
            return {
              status: 'authenticated',
              session: {
                token: uid,
                user: {
                  role: 'admin',
                  id: targetAdminId,
                  schoolId: String(targetData.schoolId || CANONICAL_SCHOOL_ID),
                  fullName: String(targetData.displayName || displayName),
                  schoolName: String(targetData.schoolName || CANONICAL_SCHOOL_NAME),
                  roleLevel: resolvedRole,
                  isPrimary: false,
                  email,
                },
              },
            };
          }
        } else {
          const batch = writeBatch(db);
          batch.set(doc(db, 'admins', uid), {
            id: uid,
            schoolId: String(inv.schoolId || CANONICAL_SCHOOL_ID),
            schoolName: String(inv.schoolName || CANONICAL_SCHOOL_NAME),
            email,
            username: '',
            accessCode: '',
            claimId: '',
            displayName,
            roleLevel,
            isPrimary: false,
            subjects,
            active: true,
            inviteId: adminInviteId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          batch.set(doc(db, 'schoolContacts', uid), {
            id: uid,
            schoolId: String(inv.schoolId || CANONICAL_SCHOOL_ID),
            displayName,
            roleLevel,
            isPrimary: false,
            subjects,
            active: true,
            updatedAt: serverTimestamp(),
          });
          batch.set(doc(db, 'users', uid), {
            uid,
            email,
            displayName,
            role: 'admin',
            linkedStudentId: '',
            linkedAdminId: uid,
            schoolId: String(inv.schoolId || CANONICAL_SCHOOL_ID),
            claimId: adminInviteId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          batch.update(doc(db, 'adminInvites', adminInviteId), {
            status: 'claimed',
            claimedByUid: uid,
            updatedAt: serverTimestamp(),
          });
          await batch.commit();
          return {
            status: 'authenticated',
            session: {
              token: uid,
              user: {
                role: 'admin',
                id: uid,
                schoolId: String(inv.schoolId || CANONICAL_SCHOOL_ID),
                fullName: displayName,
                schoolName: String(inv.schoolName || CANONICAL_SCHOOL_NAME),
                roleLevel,
                isPrimary: false,
                email,
              },
            },
          };
        }
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `adminInvites/${adminInviteId}`);
  }

  // 4. Existing Linked Student User (must still match pre-assigned linkedEmail)
  try {
    const userSnap = await getDoc(doc(db, 'users', uid));
    if (userSnap.exists()) {
      const userData = userSnap.data();
      const studentId = String(userData.linkedStudentId || '');
      if (userData.role === 'student' && studentId) {
        const studentSnap = await getDoc(doc(db, 'students', studentId));
        if (studentSnap.exists()) {
          const st = studentSnap.data();
          const stEmail = normalizeEmail(String(st.linkedEmail || ''));
          if (st.linkedUid === uid && stEmail === email) {
            if (expectedTab === 'admin') {
              await signOut(auth).catch(() => {});
              return {
                status: 'unauthenticated',
                message: checkLoginRoleTabAccess('student', 'admin').message,
              };
            }
            return {
              status: 'authenticated',
              session: {
                token: uid,
                user: {
                  role: 'student',
                  id: studentId,
                  schoolId: String(st.schoolId || CANONICAL_SCHOOL_ID),
                  fullName: String(st.fullName || ''),
                  schoolName: String(st.schoolName || CANONICAL_SCHOOL_NAME),
                  gradeLevel: String(st.gradeLevel || ''),
                  section: String(st.section || 'شعبة أ'),
                  email,
                },
              },
            };
          }
        }
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${uid}`);
  }

  // 5. Auto-claim Student by pre-assigned Google/Apple Email claim (preserves code claimId)
  const emailClaimId = sha256HexSync(`email:${email}`);
  try {
    const claimSnap = await getDoc(doc(db, 'studentClaims', emailClaimId));
    if (claimSnap.exists()) {
      const claim = claimSnap.data();
      if (
        claim.status !== 'revoked' &&
        normalizeEmail(String(claim.expectedEmail || '')) === email
      ) {
        if (expectedTab === 'admin') {
          await signOut(auth).catch(() => {});
          return {
            status: 'unauthenticated',
            message: checkLoginRoleTabAccess('student', 'admin').message,
          };
        }
        if (claim.status === 'pending') {
          const studentId = String(claim.studentId);
          const schoolId = String(claim.schoolId || CANONICAL_SCHOOL_ID);
          const batch = writeBatch(db);
          batch.set(doc(db, 'users', uid), {
            uid,
            email,
            displayName: (firebaseUser.displayName ?? '').trim().slice(0, 100) || 'طالبة المتفوقات',
            role: 'student',
            linkedStudentId: studentId,
            schoolId,
            claimId: emailClaimId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          batch.update(doc(db, 'students', studentId), {
            linkedUid: uid,
            updatedAt: serverTimestamp(),
          });
          batch.update(doc(db, 'studentClaims', emailClaimId), {
            status: 'claimed',
            claimedByUid: uid,
            updatedAt: serverTimestamp(),
          });
          await batch.commit();

          const studentSnap = await getDoc(doc(db, 'students', studentId));
          if (studentSnap.exists()) {
            const st = studentSnap.data();
            return {
              status: 'authenticated',
              session: {
                token: uid,
                user: {
                  role: 'student',
                  id: studentId,
                  schoolId: String(st.schoolId || schoolId),
                  fullName: String(st.fullName || ''),
                  schoolName: String(st.schoolName || CANONICAL_SCHOOL_NAME),
                  gradeLevel: String(st.gradeLevel || ''),
                  section: String(st.section || 'شعبة أ'),
                  email,
                },
              },
            };
          }
        }
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `studentClaims/${emailClaimId}`);
  }

  // 6. Unregistered Google/Apple Email — sign out immediately and instruct per selected tab
  await signOut(auth).catch(() => {});
  return {
    status: 'unregistered_email',
    email,
    message:
      expectedTab === 'admin'
        ? UNREGISTERED_EMAIL_ADMIN_MESSAGE
        : UNREGISTERED_EMAIL_STUDENT_MESSAGE,
  };
}

export async function signInStudentWithCredentialsFirestore(
  username: string,
  accessCode: string
): Promise<Extract<ResolvedSession, { status: 'authenticated' }>['session']> {
  const runSignIn = async (): Promise<
    Extract<ResolvedSession, { status: 'authenticated' }>['session']
  > => {
    const cleanUser = username.trim().toLowerCase();
    const cleanCode = accessCode.trim();
    if (!cleanUser || !cleanCode) {
      throw new Error('يرجى إدخال اسم المستخدم وكلمة المرور التي زودتكِ بها المدرسة.');
    }

    if (auth.currentUser) {
      await signOut(auth).catch(() => {});
    }

    let fbUser: User;
    try {
      const cred = await signInAnonymously(auth);
      fbUser = cred.user;
    } catch (err: unknown) {
      const code =
        err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code) : '';
      if (code === 'auth/operation-not-allowed' || code === 'auth/admin-restricted-operation') {
        throw new Error(
          'تعذر إتمام الدخول باسم المستخدم وكلمة المرور حالياً، يمكنكِ المحاولة مرة أخرى أو الدخول عبر البريد الإلكتروني المعتمد.'
        );
      }
      throw new Error('تعذر الاتصال بخدمة التحقق السحابية، يرجى المحاولة مرة أخرى.');
    }

    const uid = fbUser.uid;
    const claimId = sha256HexSync(`code:${cleanUser}:${cleanCode}`);

    let claimData: DocumentData | null = null;
    try {
      const claimSnap = await getDoc(doc(db, 'studentClaims', claimId));
      if (claimSnap.exists()) {
        claimData = claimSnap.data();
      }
    } catch {
      await signOut(auth).catch(() => {});
      throw new Error('اسم المستخدم أو كلمة المرور غير صحيحة.');
    }

    if (!claimData || claimData.claimType !== 'code' || claimData.status === 'revoked') {
      // Check if credentials belong to an Admin/Director/Supervisor account instead
      try {
        const adminCheckId = sha256HexSync(`admincode:${cleanUser}:${cleanCode}`);
        const adminInvSnap = await getDoc(doc(db, 'adminInvites', adminCheckId));
        if (
          adminInvSnap.exists() &&
          adminInvSnap.data().inviteType === 'code' &&
          adminInvSnap.data().status !== 'revoked'
        ) {
          await signOut(auth).catch(() => {});
          throw new Error(checkLoginRoleTabAccess('admin', 'student').message);
        }
      } catch (roleErr) {
        if (
          roleErr instanceof Error &&
          roleErr.message === checkLoginRoleTabAccess('admin', 'student').message
        ) {
          throw roleErr;
        }
      }
      await signOut(auth).catch(() => {});
      throw new Error('اسم المستخدم أو كلمة المرور غير صحيحة.');
    }

    const studentId = String(claimData.studentId || '');
    const schoolId = String(claimData.schoolId || CANONICAL_SCHOOL_ID);
    if (!studentId) {
      await signOut(auth).catch(() => {});
      throw new Error('اسم المستخدم أو كلمة المرور غير صحيحة.');
    }

    try {
      await setDoc(doc(db, 'users', uid), {
        uid,
        email: '',
        displayName: cleanUser.slice(0, 100),
        role: 'student',
        linkedStudentId: studentId,
        schoolId,
        claimId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch {
      await signOut(auth).catch(() => {});
      throw new Error('اسم المستخدم أو كلمة المرور لم تعد صالحة، يرجى مراجعة إدارة المدرسة.');
    }

    let studentSnapData: DocumentData | null = null;
    try {
      const stSnap = await getDoc(doc(db, 'students', studentId));
      if (stSnap.exists()) studentSnapData = stSnap.data();
    } catch {
      await signOut(auth).catch(() => {});
      throw new Error('تعذر تحميل بيانات الطالبة، يرجى المحاولة مرة أخرى.');
    }

    if (!studentSnapData || String(studentSnapData.claimId || '') !== claimId) {
      await signOut(auth).catch(() => {});
      throw new Error('اسم المستخدم أو كلمة المرور غير صحيحة.');
    }

    return {
      token: uid,
      user: {
        role: 'student',
        id: studentId,
        schoolId: String(studentSnapData.schoolId || schoolId),
        fullName: String(studentSnapData.fullName || ''),
        schoolName: String(studentSnapData.schoolName || CANONICAL_SCHOOL_NAME),
        gradeLevel: String(studentSnapData.gradeLevel || ''),
        section: String(studentSnapData.section || 'شعبة أ'),
        email: String(studentSnapData.linkedEmail || ''),
      },
    };
  };

  const promise = runSignIn();
  activeCredentialLoginPromise = promise;
  try {
    return await promise;
  } finally {
    if (activeCredentialLoginPromise === promise) {
      activeCredentialLoginPromise = null;
    }
  }
}

export async function signInAdminWithCredentialsFirestore(
  username: string,
  accessCode: string
): Promise<Extract<ResolvedSession, { status: 'authenticated' }>['session']> {
  const runSignIn = async (): Promise<
    Extract<ResolvedSession, { status: 'authenticated' }>['session']
  > => {
    const cleanUser = username.trim().toLowerCase();
    const cleanCode = accessCode.trim();
    if (!cleanUser || !cleanCode) {
      throw new Error('يرجى إدخال اسم المستخدم وكلمة المرور الإدارية.');
    }

    if (auth.currentUser) {
      await signOut(auth).catch(() => {});
    }

    let fbUser: User;
    try {
      const cred = await signInAnonymously(auth);
      fbUser = cred.user;
    } catch (err: unknown) {
      const code =
        err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code) : '';
      if (code === 'auth/operation-not-allowed' || code === 'auth/admin-restricted-operation') {
        throw new Error(
          'تعذر إتمام الدخول باسم المستخدم وكلمة المرور الإدارية حالياً، يمكنكِ المحاولة مرة أخرى أو الدخول بالبريد الإلكتروني المعتمد.'
        );
      }
      throw new Error('تعذر الاتصال بخدمة التحقق السحابية، يرجى المحاولة مرة أخرى.');
    }

    const uid = fbUser.uid;
    const claimId = sha256HexSync(`admincode:${cleanUser}:${cleanCode}`);

    let inviteData: DocumentData | null = null;
    try {
      const invRef = doc(db, 'adminInvites', claimId);
      const invSnap = await getDocFromServer(invRef).catch((err) => {
        if (isOfflineNetworkError(err)) return getDoc(invRef);
        throw err;
      });
      if (invSnap.exists()) {
        inviteData = invSnap.data();
      }
    } catch {
      await signOut(auth).catch(() => {});
      throw new Error('اسم المستخدم أو كلمة المرور الإدارية غير صحيحة.');
    }

    if (
      !inviteData ||
      inviteData.inviteType !== 'code' ||
      inviteData.status === 'revoked'
    ) {
      // Check if credentials belong to a Student account instead
      try {
        const studentCheckId = sha256HexSync(`code:${cleanUser}:${cleanCode}`);
        const studentClaimSnap = await getDoc(doc(db, 'studentClaims', studentCheckId));
        if (
          studentClaimSnap.exists() &&
          studentClaimSnap.data().claimType === 'code' &&
          studentClaimSnap.data().status !== 'revoked'
        ) {
          await signOut(auth).catch(() => {});
          throw new Error(checkLoginRoleTabAccess('student', 'admin').message);
        }
      } catch (roleErr) {
        if (
          roleErr instanceof Error &&
          roleErr.message === checkLoginRoleTabAccess('student', 'admin').message
        ) {
          throw roleErr;
        }
      }
      await signOut(auth).catch(() => {});
      throw new Error('اسم المستخدم أو كلمة المرور الإدارية غير صحيحة.');
    }

    const targetAdminId = String(inviteData.targetAdminId || '').trim();
    const schoolId = String(inviteData.schoolId || CANONICAL_SCHOOL_ID).trim();
    if (!targetAdminId) {
      await signOut(auth).catch(() => {});
      throw new Error('اسم المستخدم أو كلمة المرور الإدارية غير صحيحة.');
    }

    const userLinkPayload = {
      uid,
      email: '',
      displayName: String(inviteData.displayName || cleanUser).slice(0, 100),
      role: 'admin',
      linkedStudentId: '',
      linkedAdminId: targetAdminId,
      schoolId,
      claimId: claimId.trim(),
    };
    try {
      try {
        await setDoc(doc(db, 'users', uid), {
          ...userLinkPayload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (firstErr) {
        if (isPermissionDeniedError(firstErr)) {
          const fallbackNow = Timestamp.now();
          await setDoc(doc(db, 'users', uid), {
            ...userLinkPayload,
            createdAt: fallbackNow,
            updatedAt: fallbackNow,
          });
        } else {
          throw firstErr;
        }
      }
    } catch {
      await signOut(auth).catch(() => {});
      throw new Error('بيانات الدخول الإدارية لم تعد صالحة أو تم إيقاف الحساب.');
    }

    let adminData: DocumentData | null = null;
    try {
      const admRef = doc(db, 'admins', targetAdminId);
      const admSnap = await getDocFromServer(admRef).catch((err) => {
        if (isOfflineNetworkError(err)) return getDoc(admRef);
        throw err;
      });
      if (admSnap.exists()) adminData = admSnap.data();
    } catch {
      await signOut(auth).catch(() => {});
      throw new Error('تعذر تحميل بيانات الحساب الإداري، يرجى المحاولة مرة أخرى.');
    }

    if (!adminData || adminData.active !== true || String(adminData.claimId || '').trim() !== claimId.trim()) {
      await signOut(auth).catch(() => {});
      throw new Error('اسم المستخدم أو كلمة المرور الإدارية غير صحيحة أو تم تغييرها.');
    }

    const roleLevel: AdminRoleLevel =
      adminData.roleLevel === 'primary' || adminData.roleLevel === 'director'
        ? adminData.roleLevel
        : 'supervisor';

    return {
      token: uid,
      user: {
        role: 'admin',
        id: targetAdminId,
        schoolId: String(adminData.schoolId || schoolId),
        fullName: String(adminData.displayName || 'إدارة المدرسة'),
        schoolName: String(adminData.schoolName || CANONICAL_SCHOOL_NAME),
        roleLevel,
        isPrimary: Boolean(adminData.isPrimary) && roleLevel === 'primary',
        email: String(adminData.email || ''),
      },
    };
  };

  const promise = runSignIn();
  activeCredentialLoginPromise = promise;
  try {
    return await promise;
  } finally {
    if (activeCredentialLoginPromise === promise) {
      activeCredentialLoginPromise = null;
    }
  }
}

// ---------- Mapping Helpers ----------
function mapStudentDoc(id: string, d: DocumentData): StudentProfile & {
  username: string;
  accessCode: string;
  linkedEmail: string;
  linkedUid: string;
  hasAvatar: boolean;
} {
  const hasAvatar = Boolean(d.hasAvatar);
  return {
    id,
    adminId: d.adminId ? String(d.adminId) : null,
    schoolId: d.schoolId ? String(d.schoolId) : CANONICAL_SCHOOL_ID,
    schoolName: String(d.schoolName || CANONICAL_SCHOOL_NAME),
    fullName: String(d.fullName || ''),
    gradeLevel: String(d.gradeLevel || ''),
    section: String(d.section || 'شعبة أ'),
    parentPhone: String(d.parentPhone || ''),
    notes: String(d.notes || ''),
    avatarUrl: hasAvatar ? `firestore:${id}:${tsToIso(d.updatedAt)}` : null,
    birthDate: typeof d.birthDate === 'string' ? d.birthDate : '',
    birthdayPublic: Boolean(d.birthdayPublic),
    messagingBlocked: Boolean(d.messagingBlocked),
    messagingBlockedReason: String(d.messagingBlockedReason || ''),
    createdAt: tsToIso(d.createdAt),
    updatedAt: tsToIso(d.updatedAt),
    username: String(d.username || ''),
    accessCode: String(d.accessCode || ''),
    linkedEmail: String(d.linkedEmail || ''),
    linkedUid: String(d.linkedUid || ''),
    hasAvatar,
  };
}

function mapGradeDoc(id: string, d: DocumentData): SchoolGradebookItem {
  return {
    id,
    studentId: String(d.studentId || ''),
    studentFullName: String(d.studentFullName || ''),
    gradeLevel: String(d.gradeLevel || ''),
    section: String(d.section || 'شعبة أ'),
    subject: String(d.subject || ''),
    score: Number(d.score ?? 0),
    maxScore: Number(d.maxScore ?? 100),
    term: String(d.term || ''),
    teacherNote: String(d.teacherNote || ''),
    updatedAt: tsToIso(d.updatedAt),
    createdByAdminId: d.createdByAdminId ? String(d.createdByAdminId) : null,
    createdByAdminName: d.createdByAdminName ? String(d.createdByAdminName) : undefined,
    createdByAdminRole:
      d.createdByAdminRole === 'primary' ||
      d.createdByAdminRole === 'director' ||
      d.createdByAdminRole === 'supervisor'
        ? d.createdByAdminRole
        : 'supervisor',
  };
}

function mapSectionScheduleDoc(id: string, d: DocumentData): SectionScheduleItem {
  return {
    id,
    schoolId: String(d.schoolId || CANONICAL_SCHOOL_ID),
    gradeLevel: String(d.gradeLevel || ''),
    section: String(d.section || 'شعبة أ'),
    dayOfWeek: d.dayOfWeek as DayOfWeek,
    periodOrder: Number(d.periodOrder ?? 1),
    startTime: String(d.startTime || '08:00'),
    endTime: String(d.endTime || '08:45'),
    subject: String(d.subject || ''),
    teacherName: String(d.teacherName || ''),
    room: String(d.room || ''),
  };
}

function mapStudentScheduleDoc(id: string, d: DocumentData): WeeklyScheduleItem {
  return {
    id,
    studentId: String(d.studentId || ''),
    dayOfWeek: d.dayOfWeek as DayOfWeek,
    periodOrder: Number(d.periodOrder ?? 1),
    startTime: String(d.startTime || '08:00'),
    endTime: String(d.endTime || '08:45'),
    subject: String(d.subject || ''),
    teacherName: String(d.teacherName || ''),
    room: String(d.room || ''),
  };
}

function mapExamDoc(id: string, d: DocumentData): ExamScheduleItem {
  return {
    id,
    studentId: String(d.studentId || ''),
    subject: String(d.subject || ''),
    examDate: String(d.examDate || ''),
    examTime: String(d.examTime || ''),
    hall: String(d.hall || ''),
    syllabus: String(d.syllabus || ''),
  };
}

function mapNoticeDoc(id: string, d: DocumentData): NoticeItem {
  const pr = d.priority;
  return {
    id,
    studentId: String(d.studentId || ''),
    broadcastId: typeof d.broadcastId === 'string' && d.broadcastId.trim() ? d.broadcastId.trim() : undefined,
    title: String(d.title || ''),
    body: String(d.body || ''),
    priority: pr === 'urgent' || pr === 'important' ? pr : 'normal',
    isRead: Boolean(d.isRead),
    hiddenByStudent: Boolean(d.hiddenByStudent),
    hiddenByAdmin: Boolean(d.hiddenByAdmin),
    createdAt: tsToIso(d.createdAt),
  };
}

function mapSchoolFileDoc(id: string, d: DocumentData): SchoolFileItem {
  return {
    id,
    schoolId: String(d.schoolId || CANONICAL_SCHOOL_ID),
    targetScope: d.targetScope as FileTargetScope,
    targetGrade: String(d.targetGrade || ''),
    targetSection: String(d.targetSection || ''),
    targetStudentId: d.targetStudentId ? String(d.targetStudentId) : null,
    title: String(d.title || ''),
    description: String(d.description || ''),
    originalName: String(d.originalName || ''),
    mimeType: String(d.mimeType || 'application/octet-stream'),
    fileSize: Number(d.fileSize ?? 0),
    createdAt: tsToIso(d.createdAt),
  };
}

function mapScheduleImageDoc(id: string, d: DocumentData): ScheduleImageItem {
  return {
    id,
    schoolId: String(d.schoolId || CANONICAL_SCHOOL_ID),
    targetScope: d.targetScope as FileTargetScope,
    targetGrade: String(d.targetGrade || ''),
    targetSection: String(d.targetSection || ''),
    targetStudentId: d.targetStudentId ? String(d.targetStudentId) : null,
    title: String(d.title || ''),
    originalName: String(d.originalName || ''),
    mimeType: String(d.mimeType || 'image/png'),
    fileSize: Number(d.fileSize ?? 0),
    createdAt: tsToIso(d.createdAt),
  };
}

function mapDirectMessageDoc(id: string, d: DocumentData): DirectMessageItem {
  const hasAttName = typeof d.attachmentName === 'string' && d.attachmentName.trim().length > 0;
  const hasAttB64 = typeof d.attachmentDataBase64 === 'string' && d.attachmentDataBase64.length > 0;
  return {
    id,
    schoolId: String(d.schoolId || CANONICAL_SCHOOL_ID),
    studentId: String(d.studentId || ''),
    studentFullName: String(d.studentFullName || ''),
    studentGradeLevel: String(d.studentGradeLevel || ''),
    studentSection: String(d.studentSection || ''),
    recipientAdminId: String(d.recipientAdminId || ''),
    recipientAdminName: String(d.recipientAdminName || ''),
    recipientAdminRole:
      d.recipientAdminRole === 'primary' || d.recipientAdminRole === 'director'
        ? d.recipientAdminRole
        : 'supervisor',
    senderRole: d.senderRole === 'admin' ? 'admin' : 'student',
    senderAdminId: d.senderAdminId ? String(d.senderAdminId) : null,
    senderDisplayName: String(d.senderDisplayName || ''),
    subject: String(d.subject || ''),
    body: String(d.body || ''),
    ...(hasAttName && hasAttB64
      ? {
          attachmentName: String(d.attachmentName),
          attachmentMimeType: String(d.attachmentMimeType || 'application/octet-stream'),
          attachmentSize: Number(d.attachmentSize ?? 0),
          attachmentDataBase64: String(d.attachmentDataBase64),
        }
      : {}),
    isReadByAdmin: Boolean(d.isReadByAdmin),
    isReadByStudent: Boolean(d.isReadByStudent),
    hiddenByStudent: Boolean(d.hiddenByStudent),
    createdAt: tsToIso(d.createdAt),
  };
}

// ---------- Avatar & File Blob Helpers ----------
const avatarObjectUrlCache = new Map<string, string>();
const fileBlobUrlCache = new Map<string, string>();

export async function fetchFirestoreAvatarUrl(studentId: string, cacheKey?: string): Promise<string | null> {
  const key = `${studentId}:${cacheKey ?? 'v1'}`;
  const existing = avatarObjectUrlCache.get(key);
  if (existing) return existing;
  try {
    const snap = await getDoc(doc(db, 'studentAvatars', studentId));
    if (!snap.exists()) return null;
    const data = snap.data();
    const mime = String(data.mimeType || 'image/jpeg');
    const b64 = String(data.dataBase64 || '');
    if (!b64) return null;
    const dataUrl = `data:${mime};base64,${b64}`;
    avatarObjectUrlCache.set(key, dataUrl);
    return dataUrl;
  } catch {
    return null;
  }
}

function compressLoadedImage(
  img: HTMLImageElement,
  attempts: Array<{ maxDim: number; quality: number }>,
  maxBase64Length: number
): string {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('تعذر معالجة الصورة المحددة.');
  }
  let lastB64 = '';
  for (const attempt of attempts) {
    const scale = Math.min(1, attempt.maxDim / Math.max(img.width || 1, img.height || 1));
    const w = Math.max(1, Math.round((img.width || 1) * scale));
    const h = Math.max(1, Math.round((img.height || 1) * scale));
    canvas.width = w;
    canvas.height = h;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    const dataUrl = canvas.toDataURL('image/jpeg', attempt.quality);
    const commaIdx = dataUrl.indexOf(',');
    lastB64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
    if (lastB64.length > 0 && lastB64.length <= maxBase64Length) {
      return lastB64;
    }
  }
  return lastB64;
}

export async function compressAvatarFileToBase64(
  file: File
): Promise<{ mimeType: 'image/jpeg' | 'image/png' | 'image/webp'; dataBase64: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        try {
          const dataBase64 = compressLoadedImage(
            img,
            [
              { maxDim: 320, quality: 0.82 },
              { maxDim: 260, quality: 0.72 },
              { maxDim: 200, quality: 0.58 },
              { maxDim: 150, quality: 0.45 },
            ],
            450000
          );
          if (!dataBase64 || dataBase64.length < 16) {
            reject(new Error('تعذر ضغط الصورة الشخصية.'));
            return;
          }
          resolve({ mimeType: 'image/jpeg', dataBase64 });
        } catch (err) {
          reject(err instanceof Error ? err : new Error('تعذر معالجة الصورة الشخصية.'));
        }
      };
      img.onerror = () => reject(new Error('تعذر قراءة ملف الصورة.'));
      img.src = String(reader.result || '');
    };
    reader.onerror = () => reject(new Error('فشلت قراءة الصورة المحددة.'));
    reader.readAsDataURL(file);
  });
}

function clearStudentAvatarCache(studentId: string): void {
  const prefix = `${studentId}:`;
  for (const key of Array.from(avatarObjectUrlCache.keys())) {
    if (key.startsWith(prefix)) {
      avatarObjectUrlCache.delete(key);
    }
  }
}

export async function uploadStudentAvatarFirestore(studentId: string, file: File): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('يرجى تسجيل الدخول أولاً.');
  const { mimeType, dataBase64 } = await compressAvatarFileToBase64(file);
  if (dataBase64.length > 480000) {
    throw new Error('حجم الصورة بعد الضغط كبير جداً، يرجى اختيار صورة أصغر.');
  }
  const avatarRef = doc(db, 'studentAvatars', studentId);
  let exists = false;
  try {
    exists = (await getDoc(avatarRef)).exists();
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `studentAvatars/${studentId}`);
  }

  if (exists) {
    try {
      await updateDoc(avatarRef, {
        mimeType,
        dataBase64,
        updatedByUid: uid,
        updatedAt: serverTimestamp(),
      });
    } catch {
      try {
        await deleteDoc(avatarRef).catch(() => undefined);
        await setDoc(avatarRef, {
          studentId,
          schoolId: CANONICAL_SCHOOL_ID,
          mimeType,
          dataBase64,
          updatedByUid: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `studentAvatars/${studentId}`);
      }
    }
  } else {
    try {
      await setDoc(avatarRef, {
        studentId,
        schoolId: CANONICAL_SCHOOL_ID,
        mimeType,
        dataBase64,
        updatedByUid: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `studentAvatars/${studentId}`);
    }
  }

  clearStudentAvatarCache(studentId);
  const revisionKey = `v_${Date.now()}`;
  const dataUrl = `data:${mimeType};base64,${dataBase64}`;
  avatarObjectUrlCache.set(`${studentId}:${revisionKey}`, dataUrl);
  avatarObjectUrlCache.set(`${studentId}:v1`, dataUrl);

  try {
    await updateDoc(doc(db, 'students', studentId), {
      hasAvatar: true,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal: studentAvatars/{studentId} is saved and accessible independently
  }

  return `firestore:${studentId}:${revisionKey}`;
}

export async function removeStudentAvatarFirestore(studentId: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('يرجى تسجيل الدخول أولاً.');
  clearStudentAvatarCache(studentId);
  try {
    await deleteDoc(doc(db, 'studentAvatars', studentId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `studentAvatars/${studentId}`);
  }
  try {
    await updateDoc(doc(db, 'students', studentId), {
      hasAvatar: false,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal: studentAvatars/{studentId} is removed
  }
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binaryStr = atob(base64);
  const len = binaryStr.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binaryStr.charCodeAt(i);
  }
  return bytes;
}

export async function fetchChunkedBinaryBlob(
  kind: 'schoolFiles' | 'scheduleImages',
  docId: string,
  mimeType: string
): Promise<Blob> {
  const cacheKey = `${kind}:${docId}`;
  const cachedDataUrl = fileBlobUrlCache.get(cacheKey);
  if (cachedDataUrl) {
    const res = await fetch(cachedDataUrl);
    return await res.blob();
  }
  const chunksPath = `${kind}/${docId}/chunks`;
  let snap: QuerySnapshot<DocumentData>;
  try {
    snap = await getDocs(query(collection(db, kind, docId, 'chunks'), limit(40)));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, chunksPath);
  }
  const sorted = snap.docs
    .map((d) => d.data())
    .sort((a, b) => Number(a.index ?? 0) - Number(b.index ?? 0));
  const fullBase64 = sorted.map((c) => String(c.data ?? '')).join('');
  if (!fullBase64) {
    throw new Error('محتوى الملف غير متوفر.');
  }
  const bytes = base64ToUint8Array(fullBase64);
  const copyBuffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(copyBuffer).set(bytes);
  return new Blob([copyBuffer], { type: mimeType });
}

export async function fetchChunkedImageObjectUrl(
  kind: 'schoolFiles' | 'scheduleImages',
  docId: string,
  mimeType = 'image/png'
): Promise<string | null> {
  try {
    const blob = await fetchChunkedBinaryBlob(kind, docId, mimeType);
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}

export async function downloadFirestoreBlobFile(
  kind: 'schoolFiles' | 'scheduleImages',
  docId: string,
  originalName: string,
  mimeType: string
): Promise<void> {
  const blob = await fetchChunkedBinaryBlob(kind, docId, mimeType);
  await saveOrShareDownload({
    fileName: originalName || 'file',
    mimeType,
    data: blob,
  });
}

export interface DirectMessageAttachmentPayload {
  name: string;
  mimeType: string;
  size: number;
  dataBase64: string;
}

export async function prepareDirectMessageAttachment(
  file: File
): Promise<DirectMessageAttachmentPayload> {
  const check = validateDirectMessageAttachment(file.name, file.type, file.size);
  if (!check.valid) {
    throw new Error(check.reason ?? 'المرفق غير صالح.');
  }

  if (check.isImage) {
    const dataBase64 = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          try {
            const b64 = compressLoadedImage(
              img,
              [
                { maxDim: 1200, quality: 0.82 },
                { maxDim: 960, quality: 0.72 },
                { maxDim: 720, quality: 0.6 },
                { maxDim: 520, quality: 0.48 },
              ],
              580000
            );
            resolve(b64);
          } catch (err) {
            reject(err instanceof Error ? err : new Error('تعذر ضغط الصورة المرفقة.'));
          }
        };
        img.onerror = () => reject(new Error('تعذر قراءة الصورة المرفقة.'));
        img.src = String(reader.result || '');
      };
      reader.onerror = () => reject(new Error('فشلت قراءة الصورة المرفقة.'));
      reader.readAsDataURL(file);
    });
    if (!dataBase64 || dataBase64.length > 740000) {
      throw new Error('حجم الصورة المرفقة كبير جداً، يرجى اختيار صورة أصغر.');
    }
    const approxBytes = Math.min(524288, Math.max(1, Math.floor((dataBase64.length * 3) / 4)));
    const safeName = file.name.trim().replace(/\.[^.]+$/, '') + '.jpg';
    return {
      name: safeName.slice(0, 200),
      mimeType: 'image/jpeg',
      size: approxBytes,
      dataBase64,
    };
  }

  const dataBase64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error('تعذر قراءة الملف المرفق.'));
        return;
      }
      const commaIdx = reader.result.indexOf(',');
      resolve(commaIdx >= 0 ? reader.result.slice(commaIdx + 1) : reader.result);
    };
    reader.onerror = () => reject(new Error('فشلت قراءة الملف المرفق.'));
    reader.readAsDataURL(file);
  });
  if (!dataBase64 || dataBase64.length > 740000 || file.size > 524288) {
    throw new Error('حجم الملف المرفق يتجاوز الحد المسموح به للرسائل (450 كيلوبايت).');
  }
  return {
    name: file.name.trim().slice(0, 200) || 'attachment',
    mimeType: check.normalizedMime || 'application/octet-stream',
    size: file.size,
    dataBase64,
  };
}

export async function downloadDirectMessageAttachment(msg: DirectMessageItem): Promise<void> {
  if (!msg.attachmentDataBase64) {
    throw new Error('محتوى المرفق غير متوفر.');
  }
  const bytes = base64ToUint8Array(msg.attachmentDataBase64);
  const copy = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(copy).set(bytes);
  const mime = msg.attachmentMimeType || 'application/octet-stream';
  const blob = new Blob([copy], { type: mime });
  await saveOrShareDownload({
    fileName: msg.attachmentName || 'attachment',
    mimeType: mime,
    data: blob,
  });
}

const BASE64_CHUNK_SIZE = 600000;

async function uploadChunkedPayload(input: {
  parentCollection: 'schoolFiles' | 'scheduleImages';
  docId: string;
  metadata: Record<string, unknown>;
  dataBase64: string;
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('يرجى تسجيل الدخول أولاً.');
  const cleanB64 = input.dataBase64.trim();
  const chunks: string[] = [];
  for (let i = 0; i < cleanB64.length; i += BASE64_CHUNK_SIZE) {
    chunks.push(cleanB64.slice(i, i + BASE64_CHUNK_SIZE));
  }
  if (chunks.length === 0 || chunks.length > 32) {
    throw new Error('حجم الملف يتجاوز الحد المسموح به (10 ميجابايت).');
  }

  // Create parent metadata document first so chunk Master Gate get() succeeds
  try {
    await setDoc(doc(db, input.parentCollection, input.docId), {
      ...input.metadata,
      id: input.docId,
      chunkCount: chunks.length,
      createdByUid: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `${input.parentCollection}/${input.docId}`);
  }

  for (let idx = 0; idx < chunks.length; idx += 1) {
    const chunkId = `chunk_${idx}`;
    try {
      await setDoc(doc(db, input.parentCollection, input.docId, 'chunks', chunkId), {
        index: idx,
        data: chunks[idx],
        createdByUid: uid,
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.CREATE,
        `${input.parentCollection}/${input.docId}/chunks/${chunkId}`
      );
    }
  }
}

// ---------- Admin Real-Time Subscriptions ----------
export interface AdminLiveSnapshotState {
  primaryAdminEmail: string;
  schoolName: string;
  students: StudentSummary[];
  rawStudents: Array<ReturnType<typeof mapStudentDoc>>;
  credentials: StudentCredentialDirectoryItem[];
  credentialIndex: AccountCredentialIndexEntry[];
  gradebook: SchoolGradebookItem[];
  sectionSchedules: SectionScheduleItem[];
  scheduleImages: ScheduleImageItem[];
  schoolFiles: SchoolFileItem[];
  messages: DirectMessageItem[];
  admins: AdminSummary[];
  pendingInvites: Array<{
    id: string;
    email: string;
    displayName: string;
    roleLevel: AdminRoleLevel;
    subjects: string[];
    status: string;
  }>;
}

export function subscribeAdminLiveDashboard(
  adminUid: string,
  canManageAdmins: boolean,
  onState: (state: AdminLiveSnapshotState) => void,
  onError?: (err: Error) => void
): () => void {
  const current: {
    primaryAdminEmail: string;
    schoolName: string;
    rawStudents: Array<ReturnType<typeof mapStudentDoc>>;
    grades: SchoolGradebookItem[];
    sectionSchedules: SectionScheduleItem[];
    scheduleImages: ScheduleImageItem[];
    schoolFiles: SchoolFileItem[];
    messages: DirectMessageItem[];
    admins: AdminAccount[];
    adminCredentialEntries: AccountCredentialIndexEntry[];
    pendingInvites: AdminLiveSnapshotState['pendingInvites'];
  } = {
    primaryAdminEmail: PRIMARY_ADMIN_EMAIL,
    schoolName: CANONICAL_SCHOOL_NAME,
    rawStudents: [],
    grades: [],
    sectionSchedules: [],
    scheduleImages: [],
    schoolFiles: [],
    messages: [],
    admins: [],
    adminCredentialEntries: [],
    pendingInvites: [],
  };

  const emit = () => {
    // Recompute student summaries in memory from live grades & sectionSchedules
    const gradesByStudent = new Map<string, GradeRecord[]>();
    for (const g of current.grades) {
      const list = gradesByStudent.get(g.studentId) ?? [];
      list.push(g);
      gradesByStudent.set(g.studentId, list);
    }
    const sectionCountMap = new Map<string, number>();
    for (const s of current.sectionSchedules) {
      const key = `${s.gradeLevel.trim()}::${s.section.trim()}`;
      sectionCountMap.set(key, (sectionCountMap.get(key) ?? 0) + 1);
    }

    const students: StudentSummary[] = sortStudentsByGradeSectionName(
      current.rawStudents.map((st) => {
        const stGrades = gradesByStudent.get(st.id) ?? [];
        const gradeSummary = calculateGradeSummary(stGrades);
        const secKey = `${st.gradeLevel.trim()}::${st.section.trim()}`;
        return {
          ...st,
          gradesCount: stGrades.length,
          scheduleCount: sectionCountMap.get(secKey) ?? 0,
          examsCount: 0,
          unreadNoticesCount: 0,
          averagePercentage: stGrades.length > 0 ? gradeSummary.averagePercentage : null,
        };
      })
    );

    const credentials: StudentCredentialDirectoryItem[] = sortStudentsByGradeSectionName(
      current.rawStudents.map((st) => ({
        studentId: st.id,
        fullName: st.fullName,
        gradeLevel: st.gradeLevel,
        section: st.section,
        username: st.username || null,
        password: st.accessCode || null,
        vaultStatus: st.username && st.accessCode ? 'available' : 'needs_reset',
        messagingBlocked: Boolean(st.messagingBlocked),
        avatarUrl: st.avatarUrl ?? null,
        updatedAt: st.updatedAt,
      }))
    );

    const studentCredentialEntries: AccountCredentialIndexEntry[] = current.rawStudents.map((st) => {
      const rawUser = (st.username || '').trim();
      return {
        id: st.id,
        role: 'student',
        displayName: st.fullName,
        usernameLower: rawUser.toLowerCase(),
        rawUsername: rawUser,
      };
    });

    const credentialIndex: AccountCredentialIndexEntry[] = [
      ...current.adminCredentialEntries,
      ...studentCredentialEntries,
    ];

    const adminsWithCount: AdminSummary[] = current.admins.map((a) => ({
      ...a,
      studentsCount: students.length,
    }));

    onState({
      primaryAdminEmail: current.primaryAdminEmail,
      schoolName: current.schoolName,
      students,
      rawStudents: current.rawStudents,
      credentials,
      credentialIndex,
      gradebook: [...current.grades].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
      sectionSchedules: sortWeeklySchedule(current.sectionSchedules),
      scheduleImages: [...current.scheduleImages].sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt)
      ),
      schoolFiles: [...current.schoolFiles].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      messages: [...current.messages].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      admins: adminsWithCount,
      pendingInvites: current.pendingInvites,
    });
  };

  const reportError = (err: unknown, path: string) => {
    try {
      handleFirestoreError(err, OperationType.LIST, path);
    } catch (wrapped) {
      onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
    }
  };

  const unsubs: Array<() => void> = [];

  unsubs.push(
    onSnapshot(
      doc(db, 'schools', CANONICAL_SCHOOL_ID),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          const cfgEmail = normalizeEmail(String(data.primaryAdminEmail || ''));
          current.primaryAdminEmail = cfgEmail && cfgEmail.includes('@') ? cfgEmail : PRIMARY_ADMIN_EMAIL;
          current.schoolName = String(data.name || CANONICAL_SCHOOL_NAME);
          emit();
        }
      },
      (err) => reportError(err, `schools/${CANONICAL_SCHOOL_ID}`)
    )
  );

  let triggeredLegacyRecovery = false;

  unsubs.push(
    onSnapshot(
      query(collection(db, 'students'), limit(2000)),
      (snap) => {
        current.rawStudents = snap.docs.map((d) => mapStudentDoc(d.id, d.data()));
        emit();
        if (!triggeredLegacyRecovery) {
          triggeredLegacyRecovery = true;
          const existingIds = new Set(snap.docs.map((d) => d.id));
          void recoverLegacyDefaultStudentsIfAny(adminUid, existingIds);
        }
      },
      (err) => reportError(err, 'students')
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'grades'), limit(3000)),
      (snap) => {
        current.grades = snap.docs.map((d) => mapGradeDoc(d.id, d.data()));
        emit();
      },
      (err) => reportError(err, 'grades')
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'sectionSchedules'), limit(1000)),
      (snap) => {
        current.sectionSchedules = snap.docs.map((d) => mapSectionScheduleDoc(d.id, d.data()));
        emit();
      },
      (err) => reportError(err, 'sectionSchedules')
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'scheduleImages'), limit(400)),
      (snap) => {
        current.scheduleImages = snap.docs.map((d) => mapScheduleImageDoc(d.id, d.data()));
        emit();
      },
      (err) => reportError(err, 'scheduleImages')
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'schoolFiles'), limit(500)),
      (snap) => {
        current.schoolFiles = snap.docs.map((d) => mapSchoolFileDoc(d.id, d.data()));
        emit();
      },
      (err) => reportError(err, 'schoolFiles')
    )
  );

  unsubs.push(
    onSnapshot(
      query(
        collection(db, 'directMessages'),
        where('recipientAdminId', '==', adminUid),
        limit(300)
      ),
      (snap) => {
        current.messages = snap.docs.map((d) => mapDirectMessageDoc(d.id, d.data()));
        emit();
      },
      (err) => reportError(err, 'directMessages')
    )
  );

  // Subscribe to admins credential index for ALL admins
  // so every supervisor/director/primary gets live cross-role username conflict & similarity detection.
  unsubs.push(
    onSnapshot(
      query(collection(db, 'admins'), limit(200)),
      (snap) => {
        current.adminCredentialEntries = snap.docs.map((d) => {
          const data = d.data();
          const role: AccountCredentialRole =
            data.roleLevel === 'primary' || data.isPrimary
              ? 'primary'
              : data.roleLevel === 'director'
              ? 'director'
              : 'supervisor';
          const rawUser = String(data.username || '').trim();
          return {
            id: d.id,
            role,
            displayName: String(data.displayName || ''),
            usernameLower: rawUser.toLowerCase(),
            rawUsername: rawUser,
          };
        });

        if (canManageAdmins) {
          current.admins = snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              schoolId: String(data.schoolId || CANONICAL_SCHOOL_ID),
              displayName: String(data.displayName || ''),
              schoolName: String(data.schoolName || CANONICAL_SCHOOL_NAME),
              roleLevel:
                data.roleLevel === 'primary' || data.roleLevel === 'director'
                  ? data.roleLevel
                  : 'supervisor',
              isPrimary: Boolean(data.isPrimary),
              email: String(data.email || ''),
              username: String(data.username || ''),
              accessCode: String(data.accessCode || ''),
              subjects: Array.isArray(data.subjects) ? data.subjects.map(String) : [],
              active: data.active !== false,
              createdAt: tsToIso(data.createdAt),
            };
          });
        }
        emit();
      },
      (err) => reportError(err, 'admins')
    )
  );

  if (canManageAdmins) {
    unsubs.push(
      onSnapshot(
        query(collection(db, 'adminInvites'), limit(200)),
        (snap) => {
          current.pendingInvites = snap.docs
            .map((d) => {
              const data = d.data();
              return {
                id: d.id,
                email: String(data.email || ''),
                displayName: String(data.displayName || ''),
                roleLevel: (data.roleLevel === 'director' ? 'director' : 'supervisor') as AdminRoleLevel,
                subjects: Array.isArray(data.subjects) ? data.subjects.map(String) : [],
                status: String(data.status || 'pending'),
                inviteType: String(data.inviteType || 'email'),
                targetAdminId: String(data.targetAdminId || ''),
              };
            })
            .filter((it) => it.status === 'pending' && it.inviteType === 'email' && !it.targetAdminId)
            .map(({ id, email, displayName, roleLevel, subjects, status }) => ({
              id,
              email,
              displayName,
              roleLevel,
              subjects,
              status,
            }));
          emit();
        },
        (err) => reportError(err, 'adminInvites')
      )
    );
  }

  return () => {
    for (const unsub of unsubs) unsub();
  };
}

// ---------- Admin Selected Student Editor Live Subscription ----------
export function subscribeSelectedStudentPortal(
  student: StudentProfile,
  onPortal: (portal: StudentPortalData) => void
): () => void {
  const schoolId = CANONICAL_SCHOOL_ID;
  const state = {
    profile: student,
    grades: [] as GradeRecord[],
    individualSchedule: [] as WeeklyScheduleItem[],
    sectionSchedule: [] as SectionScheduleItem[],
    exams: [] as ExamScheduleItem[],
    notices: [] as NoticeItem[],
    files: [] as SchoolFileItem[],
    scheduleImages: [] as ScheduleImageItem[],
  };

  const emit = () => {
    const mergedSchedule: WeeklyScheduleItem[] = [
      ...state.sectionSchedule.map((s) => ({
        id: s.id,
        studentId: student.id,
        dayOfWeek: s.dayOfWeek,
        periodOrder: s.periodOrder,
        startTime: s.startTime,
        endTime: s.endTime,
        subject: s.subject,
        teacherName: s.teacherName,
        room: s.room,
      })),
      ...state.individualSchedule,
    ];
    const matchingFiles = state.files.filter((f) => {
      if (f.targetScope === 'school') return true;
      if (f.targetScope === 'grade') return f.targetGrade === state.profile.gradeLevel;
      if (f.targetScope === 'section') {
        return (
          f.targetGrade === state.profile.gradeLevel &&
          f.targetSection === state.profile.section
        );
      }
      return f.targetStudentId === student.id;
    });
    const matchingImgs = state.scheduleImages.filter((im) => {
      if (im.targetScope === 'school') return true;
      if (im.targetScope === 'grade') return im.targetGrade === state.profile.gradeLevel;
      if (im.targetScope === 'section') {
        return (
          im.targetGrade === state.profile.gradeLevel &&
          im.targetSection === state.profile.section
        );
      }
      return im.targetStudentId === student.id;
    });

    onPortal({
      student: state.profile,
      grades: [...state.grades].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
      weeklySchedule: sortWeeklySchedule(mergedSchedule),
      scheduleImages: [...matchingImgs].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      examSchedule: sortExams(state.exams),
      notices: sortNotices(state.notices),
      files: [...matchingFiles].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    });
  };

  const unsubs: Array<() => void> = [
    onSnapshot(doc(db, 'students', student.id), (snap) => {
      if (snap.exists()) {
        state.profile = mapStudentDoc(snap.id, snap.data());
        emit();
      }
    }),
    onSnapshot(
      query(collection(db, 'grades'), where('studentId', '==', student.id), limit(300)),
      (snap) => {
        state.grades = snap.docs.map((d) => mapGradeDoc(d.id, d.data()));
        emit();
      }
    ),
    onSnapshot(
      query(collection(db, 'studentSchedules'), where('studentId', '==', student.id), limit(150)),
      (snap) => {
        state.individualSchedule = snap.docs.map((d) => mapStudentScheduleDoc(d.id, d.data()));
        emit();
      }
    ),
    onSnapshot(
      query(
        collection(db, 'sectionSchedules'),
        where('schoolId', '==', schoolId),
        where('gradeLevel', '==', student.gradeLevel),
        where('section', '==', student.section),
        limit(150)
      ),
      (snap) => {
        state.sectionSchedule = snap.docs.map((d) => mapSectionScheduleDoc(d.id, d.data()));
        emit();
      }
    ),
    onSnapshot(
      query(collection(db, 'exams'), where('studentId', '==', student.id), limit(150)),
      (snap) => {
        state.exams = snap.docs.map((d) => mapExamDoc(d.id, d.data()));
        emit();
      }
    ),
    onSnapshot(
      query(collection(db, 'notices'), where('studentId', '==', student.id), limit(200)),
      (snap) => {
        state.notices = snap.docs.map((d) => mapNoticeDoc(d.id, d.data()));
        emit();
      }
    ),
    onSnapshot(
      query(collection(db, 'schoolFiles'), limit(400)),
      (snap) => {
        state.files = snap.docs.map((d) => mapSchoolFileDoc(d.id, d.data()));
        emit();
      }
    ),
    onSnapshot(
      query(collection(db, 'scheduleImages'), limit(300)),
      (snap) => {
        state.scheduleImages = snap.docs.map((d) => mapScheduleImageDoc(d.id, d.data()));
        emit();
      }
    ),
  ];

  emit();
  return () => {
    for (const u of unsubs) u();
  };
}

// ---------- Student Portal Real-Time Subscription ----------
export function subscribeStudentLivePortal(
  studentId: string,
  initialGradeLevel: string,
  initialSection: string,
  onPortal: (portal: StudentPortalData) => void,
  onError?: (err: Error) => void
): () => void {
  const schoolId = CANONICAL_SCHOOL_ID;
  const state = {
    profile: null as StudentProfile | null,
    grades: [] as GradeRecord[],
    individualSchedule: [] as WeeklyScheduleItem[],
    sectionSchedule: [] as SectionScheduleItem[],
    exams: [] as ExamScheduleItem[],
    notices: [] as NoticeItem[],
    filesSchool: [] as SchoolFileItem[],
    filesGrade: [] as SchoolFileItem[],
    filesSection: [] as SchoolFileItem[],
    filesStudent: [] as SchoolFileItem[],
    imgsSchool: [] as ScheduleImageItem[],
    imgsGrade: [] as ScheduleImageItem[],
    imgsSection: [] as ScheduleImageItem[],
    imgsStudent: [] as ScheduleImageItem[],
    contacts: [] as SchoolContactAdmin[],
    messages: [] as DirectMessageItem[],
  };

  let activeGrade = initialGradeLevel;
  let activeSection = initialSection;

  const hydratedKeys = new Set<string>();
  const REQUIRED_HYDRATION_KEYS = [
    'profile',
    'grades',
    'sectionSchedule',
    'individualSchedule',
    'notices',
    'imgsSchool',
    'imgsGrade',
    'imgsSection',
    'imgsStudent',
  ];

  const emit = () => {
    if (!state.profile) return;
    const mergedSchedule: WeeklyScheduleItem[] = [
      ...state.sectionSchedule.map((s) => ({
        id: s.id,
        studentId,
        dayOfWeek: s.dayOfWeek,
        periodOrder: s.periodOrder,
        startTime: s.startTime,
        endTime: s.endTime,
        subject: s.subject,
        teacherName: s.teacherName,
        room: s.room,
      })),
      ...state.individualSchedule,
    ];

    const filesMap = new Map<string, SchoolFileItem>();
    for (const f of [
      ...state.filesSchool,
      ...state.filesGrade,
      ...state.filesSection,
      ...state.filesStudent,
    ]) {
      filesMap.set(f.id, f);
    }

    const imgsMap = new Map<string, ScheduleImageItem>();
    for (const im of [
      ...state.imgsSchool,
      ...state.imgsGrade,
      ...state.imgsSection,
      ...state.imgsStudent,
    ]) {
      imgsMap.set(im.id, im);
    }

    const visibleMessages = filterVisibleStudentDirectMessages(state.messages).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
    const unreadDirectMessagesCount = countUnreadDirectMessagesForStudent(visibleMessages);
    const hydrated = REQUIRED_HYDRATION_KEYS.every((k) => hydratedKeys.has(k));

    onPortal({
      student: state.profile,
      grades: [...state.grades].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
      weeklySchedule: sortWeeklySchedule(mergedSchedule),
      scheduleImages: Array.from(imgsMap.values()).sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt)
      ),
      examSchedule: sortExams(state.exams),
      notices: sortNotices(state.notices),
      files: Array.from(filesMap.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      adminContacts: state.contacts,
      directMessages: visibleMessages,
      unreadDirectMessagesCount,
      hydrated,
    });
  };

  const reportError = (err: unknown, path: string) => {
    try {
      handleFirestoreError(err, OperationType.LIST, path);
    } catch (wrapped) {
      onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
    }
  };

  let scopedUnsubs: Array<() => void> = [];
  const attachClassScopedListeners = (gradeLevel: string, section: string) => {
    for (const u of scopedUnsubs) u();
    scopedUnsubs = [
      onSnapshot(
        query(
          collection(db, 'sectionSchedules'),
          where('schoolId', '==', schoolId),
          where('gradeLevel', '==', gradeLevel),
          where('section', '==', section),
          limit(150)
        ),
        (snap) => {
          state.sectionSchedule = snap.docs.map((d) => mapSectionScheduleDoc(d.id, d.data()));
          hydratedKeys.add('sectionSchedule');
          emit();
        },
        (err) => reportError(err, 'sectionSchedules')
      ),
      onSnapshot(
        query(
          collection(db, 'schoolFiles'),
          where('schoolId', '==', schoolId),
          where('targetScope', '==', 'grade'),
          where('targetGrade', '==', gradeLevel),
          limit(100)
        ),
        (snap) => {
          state.filesGrade = snap.docs.map((d) => mapSchoolFileDoc(d.id, d.data()));
          emit();
        },
        (err) => reportError(err, 'schoolFiles')
      ),
      onSnapshot(
        query(
          collection(db, 'schoolFiles'),
          where('schoolId', '==', schoolId),
          where('targetScope', '==', 'section'),
          where('targetGrade', '==', gradeLevel),
          where('targetSection', '==', section),
          limit(100)
        ),
        (snap) => {
          state.filesSection = snap.docs.map((d) => mapSchoolFileDoc(d.id, d.data()));
          emit();
        },
        (err) => reportError(err, 'schoolFiles')
      ),
      onSnapshot(
        query(
          collection(db, 'scheduleImages'),
          where('schoolId', '==', schoolId),
          where('targetScope', '==', 'grade'),
          where('targetGrade', '==', gradeLevel),
          limit(60)
        ),
        (snap) => {
          state.imgsGrade = snap.docs.map((d) => mapScheduleImageDoc(d.id, d.data()));
          hydratedKeys.add('imgsGrade');
          emit();
        },
        (err) => reportError(err, 'scheduleImages')
      ),
      onSnapshot(
        query(
          collection(db, 'scheduleImages'),
          where('schoolId', '==', schoolId),
          where('targetScope', '==', 'section'),
          where('targetGrade', '==', gradeLevel),
          where('targetSection', '==', section),
          limit(60)
        ),
        (snap) => {
          state.imgsSection = snap.docs.map((d) => mapScheduleImageDoc(d.id, d.data()));
          hydratedKeys.add('imgsSection');
          emit();
        },
        (err) => reportError(err, 'scheduleImages')
      ),
    ];
  };

  attachClassScopedListeners(activeGrade, activeSection);

  let checkedMissingAvatarFlag = false;
  let restoredAvatarRef: string | null = null;

  const staticUnsubs: Array<() => void> = [
    onSnapshot(
      doc(db, 'students', studentId),
      (snap) => {
        if (!snap.exists()) return;
        const mapped = mapStudentDoc(snap.id, snap.data());
        if (!mapped.avatarUrl && restoredAvatarRef) {
          mapped.avatarUrl = restoredAvatarRef;
        }
        state.profile = mapped;
        hydratedKeys.add('profile');
        if (!mapped.hasAvatar && !checkedMissingAvatarFlag) {
          checkedMissingAvatarFlag = true;
          void getDoc(doc(db, 'studentAvatars', studentId))
            .then((avSnap) => {
              if (avSnap.exists()) {
                restoredAvatarRef = `firestore:${studentId}:restored`;
                if (state.profile && !state.profile.avatarUrl) {
                  state.profile = { ...state.profile, avatarUrl: restoredAvatarRef };
                  emit();
                }
              }
            })
            .catch(() => {});
        }
        if (mapped.gradeLevel !== activeGrade || mapped.section !== activeSection) {
          activeGrade = mapped.gradeLevel;
          activeSection = mapped.section;
          attachClassScopedListeners(activeGrade, activeSection);
        }
        emit();
      },
      (err) => reportError(err, `students/${studentId}`)
    ),
    onSnapshot(
      query(collection(db, 'grades'), where('studentId', '==', studentId), limit(300)),
      (snap) => {
        state.grades = snap.docs.map((d) => mapGradeDoc(d.id, d.data()));
        hydratedKeys.add('grades');
        emit();
      },
      (err) => reportError(err, 'grades')
    ),
    onSnapshot(
      query(collection(db, 'studentSchedules'), where('studentId', '==', studentId), limit(150)),
      (snap) => {
        state.individualSchedule = snap.docs.map((d) => mapStudentScheduleDoc(d.id, d.data()));
        hydratedKeys.add('individualSchedule');
        emit();
      },
      (err) => reportError(err, 'studentSchedules')
    ),
    onSnapshot(
      query(collection(db, 'exams'), where('studentId', '==', studentId), limit(150)),
      (snap) => {
        state.exams = snap.docs.map((d) => mapExamDoc(d.id, d.data()));
        emit();
      },
      (err) => reportError(err, 'exams')
    ),
    onSnapshot(
      query(collection(db, 'notices'), where('studentId', '==', studentId), limit(200)),
      (snap) => {
        state.notices = snap.docs.map((d) => mapNoticeDoc(d.id, d.data()));
        hydratedKeys.add('notices');
        emit();
      },
      (err) => reportError(err, 'notices')
    ),
    onSnapshot(
      query(
        collection(db, 'schoolFiles'),
        where('schoolId', '==', schoolId),
        where('targetScope', '==', 'school'),
        limit(100)
      ),
      (snap) => {
        state.filesSchool = snap.docs.map((d) => mapSchoolFileDoc(d.id, d.data()));
        emit();
      },
      (err) => reportError(err, 'schoolFiles')
    ),
    onSnapshot(
      query(
        collection(db, 'schoolFiles'),
        where('schoolId', '==', schoolId),
        where('targetScope', '==', 'student'),
        where('targetStudentId', '==', studentId),
        limit(100)
      ),
      (snap) => {
        state.filesStudent = snap.docs.map((d) => mapSchoolFileDoc(d.id, d.data()));
        emit();
      },
      (err) => reportError(err, 'schoolFiles')
    ),
    onSnapshot(
      query(
        collection(db, 'scheduleImages'),
        where('schoolId', '==', schoolId),
        where('targetScope', '==', 'school'),
        limit(60)
      ),
      (snap) => {
        state.imgsSchool = snap.docs.map((d) => mapScheduleImageDoc(d.id, d.data()));
        hydratedKeys.add('imgsSchool');
        emit();
      },
      (err) => reportError(err, 'scheduleImages')
    ),
    onSnapshot(
      query(
        collection(db, 'scheduleImages'),
        where('schoolId', '==', schoolId),
        where('targetScope', '==', 'student'),
        where('targetStudentId', '==', studentId),
        limit(60)
      ),
      (snap) => {
        state.imgsStudent = snap.docs.map((d) => mapScheduleImageDoc(d.id, d.data()));
        hydratedKeys.add('imgsStudent');
        emit();
      },
      (err) => reportError(err, 'scheduleImages')
    ),
    onSnapshot(
      query(
        collection(db, 'schoolContacts'),
        where('schoolId', '==', schoolId),
        where('active', '==', true),
        limit(100)
      ),
      (snap) => {
        state.contacts = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            displayName: String(data.displayName || ''),
            roleLevel:
              data.roleLevel === 'primary' || data.roleLevel === 'director'
                ? data.roleLevel
                : 'supervisor',
            isPrimary: Boolean(data.isPrimary),
            subjects: Array.isArray(data.subjects) ? data.subjects.map(String) : [],
          };
        });
        emit();
      },
      (err) => reportError(err, 'schoolContacts')
    ),
    onSnapshot(
      query(collection(db, 'directMessages'), where('studentId', '==', studentId), limit(200)),
      (snap) => {
        state.messages = snap.docs.map((d) => mapDirectMessageDoc(d.id, d.data()));
        emit();
      },
      (err) => reportError(err, 'directMessages')
    ),
  ];

  return () => {
    for (const u of scopedUnsubs) u();
    for (const u of staticUnsubs) u();
  };
}

const legacyRecoveryCompletedUids = new Set<string>();
let legacyRecoveryInFlight = false;

async function recoverLegacyDefaultStudentsIfAny(
  adminUid: string,
  existingStudentIds: Set<string>
): Promise<void> {
  if (!adminUid || legacyRecoveryInFlight || legacyRecoveryCompletedUids.has(adminUid)) return;
  const legacyDb = getLegacyDefaultDbIfDifferent();
  if (!legacyDb) {
    legacyRecoveryCompletedUids.add(adminUid);
    return;
  }

  legacyRecoveryInFlight = true;
  try {
    const legacySnap = await getDocs(query(collection(legacyDb, 'students'), limit(1000)));
    const recoveredStudentIds = new Set<string>(existingStudentIds);

    if (!legacySnap.empty) {
      const missingStudents = legacySnap.docs.filter(
        (d) => !existingStudentIds.has(d.id) && /^[a-zA-Z0-9_-]{1,128}$/.test(d.id)
      );

      for (const d of missingStudents) {
        const data = d.data();
        const studentId = d.id;
        const fullName = String(data.fullName || '').trim().slice(0, 80);
        if (fullName.length < 2) continue;

        const rawUser = String(data.username || '')
          .trim()
          .replace(/[^a-zA-Z0-9._-]/g, '');
        const fallbackSlug = studentId.replace(/[^a-zA-Z0-9._-]/g, '').slice(-8) || 'student';
        const username = (rawUser.length >= 3 ? rawUser : `st_${fallbackSlug}`).slice(0, 32);
        const rawPass = String(data.accessCode || '').trim();
        const accessCode = rawPass.length >= 4 ? rawPass.slice(0, 64) : generateReadableStudentPassword(8);
        const rawClaimId =
          typeof data.claimId === 'string' && /^[a-zA-Z0-9_-]{8,128}$/.test(data.claimId.trim())
            ? data.claimId.trim()
            : '';
        const claimId = rawClaimId || sha256HexSync(`code:${username.toLowerCase()}:${accessCode}`);

        let claimExists = false;
        try {
          const claimSnap = await getDoc(doc(db, 'studentClaims', claimId));
          claimExists = claimSnap.exists();
        } catch {
          claimExists = true;
        }

        const studentPayload = {
          id: studentId,
          schoolId: CANONICAL_SCHOOL_ID,
          schoolName: String(data.schoolName || CANONICAL_SCHOOL_NAME).trim().slice(0, 120) || CANONICAL_SCHOOL_NAME,
          adminId: adminUid,
          fullName,
          gradeLevel: normalizeImportedGradeLevel(String(data.gradeLevel || ''), 'الثاني المتوسط').slice(0, 60),
          section: normalizeImportedSection(String(data.section || ''), 'شعبة أ').slice(0, 30),
          parentPhone: String(data.parentPhone || '').slice(0, 32),
          notes: String(data.notes || '').slice(0, 1000),
          username,
          accessCode,
          linkedEmail: String(data.linkedEmail || '').slice(0, 160),
          linkedUid: String(data.linkedUid || '').slice(0, 128),
          claimId,
          hasAvatar: false,
          messagingBlocked: Boolean(data.messagingBlocked),
          messagingBlockedReason: String(data.messagingBlockedReason || '').slice(0, 300),
          createdByUid: adminUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };

        try {
          const batch = writeBatch(db);
          batch.set(doc(db, 'students', studentId), studentPayload);
          if (!claimExists) {
            batch.set(doc(db, 'studentClaims', claimId), {
              id: claimId,
              studentId,
              schoolId: CANONICAL_SCHOOL_ID,
              claimType: 'code',
              expectedEmail: '',
              status: 'pending',
              claimedByUid: '',
              createdByUid: adminUid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
          await batch.commit();
          recoveredStudentIds.add(studentId);
        } catch {
          // Try recovering the student document alone if claim collision occurred
          try {
            await setDoc(doc(db, 'students', studentId), studentPayload);
            recoveredStudentIds.add(studentId);
          } catch {
            // Skip malformed legacy student record without blocking others
          }
        }
      }
    }

    // Also recover missing legacy grades and sectionSchedules if present
    try {
      const [existingGradesSnap, legacyGradesSnap] = await Promise.all([
        getDocs(query(collection(db, 'grades'), limit(3000))),
        getDocs(query(collection(legacyDb, 'grades'), limit(2000))),
      ]);
      const existingGradeIds = new Set(existingGradesSnap.docs.map((g) => g.id));
      for (const gDoc of legacyGradesSnap.docs) {
        if (existingGradeIds.has(gDoc.id) || !/^[a-zA-Z0-9_-]{1,128}$/.test(gDoc.id)) continue;
        const g = gDoc.data();
        const studentId = String(g.studentId || '').trim();
        if (!studentId || !recoveredStudentIds.has(studentId)) continue;
        const subject = String(g.subject || '').trim().slice(0, 80);
        const studentFullName = String(g.studentFullName || '').trim().slice(0, 80);
        const gradeLevel = normalizeImportedGradeLevel(String(g.gradeLevel || ''), 'الثاني المتوسط').slice(0, 60);
        const section = normalizeImportedSection(String(g.section || ''), 'شعبة أ').slice(0, 30);
        const term = String(g.term || 'الفصل الأول').trim().slice(0, 60);
        const score = Number(g.score ?? 0);
        const maxScore = Number(g.maxScore ?? 100);
        if (
          subject.length < 2 ||
          studentFullName.length < 2 ||
          term.length < 2 ||
          !Number.isFinite(score) ||
          !Number.isFinite(maxScore) ||
          score < 0 ||
          maxScore <= 0 ||
          maxScore > 1000 ||
          score > maxScore
        ) {
          continue;
        }
        try {
          await setDoc(doc(db, 'grades', gDoc.id), {
            id: gDoc.id,
            schoolId: CANONICAL_SCHOOL_ID,
            studentId,
            studentFullName,
            gradeLevel,
            section,
            subject,
            score,
            maxScore,
            term,
            teacherNote: String(g.teacherNote || '').slice(0, 400),
            createdByAdminId: adminUid,
            createdByAdminName: String(g.createdByAdminName || 'إدارة المدرسة').slice(0, 80) || 'إدارة المدرسة',
            createdByAdminRole:
              g.createdByAdminRole === 'primary' || g.createdByAdminRole === 'director'
                ? g.createdByAdminRole
                : 'supervisor',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch {
          // Skip invalid grade record cleanly
        }
      }
    } catch {
      // Ignore if legacy grades collection does not exist
    }

    legacyRecoveryCompletedUids.add(adminUid);
  } catch {
    // Silent no-op if legacy (default) database does not exist or rules disallow read
  } finally {
    legacyRecoveryInFlight = false;
  }
}

// ---------- Authoritative Cross-Role Credential Index Fetch ----------
function isOfflineNetworkError(err: unknown): boolean {
  const code =
    err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code) : '';
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return (
    code === 'unavailable' ||
    code === 'failed-precondition' ||
    /client is offline|network|failed to fetch|unavailable/i.test(msg)
  );
}

function isPermissionDeniedError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return /permission[-_\s]?denied|insufficient\s+permissions/i.test(msg);
}

async function runWithTokenRefreshRetry<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (err) {
    if (isPermissionDeniedError(err) && auth.currentUser) {
      await auth.currentUser.getIdToken(true).catch(() => {});
      return await operation();
    }
    throw err;
  }
}

async function verifyActiveAdminSessionFromServer(): Promise<{
  authUid: string;
  adminId: string;
}> {
  const currentUser = auth.currentUser;
  const uid = currentUser?.uid;
  if (!uid) {
    throw new Error('يرجى تسجيل الدخول أولاً.');
  }

  await currentUser.getIdToken(false).catch(() => {});

  const invalidSessionMessage =
    'انتهت صلاحية جلسة الإدارة أو تم تغيير بيانات الدخول. يرجى تسجيل الخروج والدخول مرة أخرى بحساب الإدارة.';

  const signOutWithNotice = async () => {
    pendingAuthNotice = invalidSessionMessage;
    await signOut(auth).catch(() => {});
  };

  if (!currentUser.isAnonymous) {
    if (!currentUser.emailVerified) {
      await signOutWithNotice();
      throw new Error(invalidSessionMessage);
    }
    const tokenResult = await currentUser.getIdTokenResult(false).catch(() => null);
    if (tokenResult && tokenResult.claims?.email_verified !== true) {
      const refreshed = await currentUser.getIdTokenResult(true).catch(() => null);
      if (refreshed && refreshed.claims?.email_verified !== true) {
        await signOutWithNotice();
        throw new Error(invalidSessionMessage);
      }
    }

    const userEmail = normalizeEmail(currentUser.email);
    try {
      const schoolSnap = await runWithTokenRefreshRetry(() =>
        getDocFromServer(doc(db, 'schools', CANONICAL_SCHOOL_ID))
      );
      const schoolPrimary = schoolSnap.exists()
        ? normalizeEmail(String(schoolSnap.data().primaryAdminEmail || '')) || PRIMARY_ADMIN_EMAIL
        : PRIMARY_ADMIN_EMAIL;
      const isPrimaryEmail = Boolean(userEmail && userEmail === schoolPrimary);

      const userSnap = await runWithTokenRefreshRetry(() => getDocFromServer(doc(db, 'users', uid)));
      let resolvedAdminId = uid;
      if (userSnap.exists()) {
        const u = userSnap.data();
        const linked = String(u.linkedAdminId || '').trim();
        const validIdRegex = /^[a-zA-Z0-9_-]{1,128}$/;
        if (u.role === 'admin' && validIdRegex.test(linked)) {
          resolvedAdminId = linked;
        } else if (!isPrimaryEmail) {
          await signOutWithNotice();
          throw new Error(invalidSessionMessage);
        }
      }

      if (isPrimaryEmail) {
        return { authUid: uid, adminId: resolvedAdminId };
      }

      const admSnap = await runWithTokenRefreshRetry(() =>
        getDocFromServer(doc(db, 'admins', resolvedAdminId))
      );
      if (!admSnap.exists() || admSnap.data().active !== true) {
        await signOutWithNotice();
        throw new Error(invalidSessionMessage);
      }
      return { authUid: uid, adminId: resolvedAdminId };
    } catch (err) {
      if (err instanceof Error && err.message === invalidSessionMessage) {
        throw err;
      }
      if (isOfflineNetworkError(err)) {
        throw new Error('لا يوجد اتصال بالإنترنت حالياً، يرجى التحقق من الاتصال والمحاولة مرة أخرى.');
      }
      if (isPermissionDeniedError(err)) {
        await signOutWithNotice();
        throw new Error(invalidSessionMessage);
      }
      throw err;
    }
  }

  let userSnap;
  try {
    userSnap = await runWithTokenRefreshRetry(() => getDocFromServer(doc(db, 'users', uid)));
  } catch (err) {
    if (isOfflineNetworkError(err)) {
      throw new Error('لا يوجد اتصال بالإنترنت حالياً، يرجى التحقق من الاتصال والمحاولة مرة أخرى.');
    }
    if (isPermissionDeniedError(err)) {
      await signOutWithNotice();
      throw new Error(invalidSessionMessage);
    }
    throw err;
  }

  if (!userSnap.exists()) {
    await signOutWithNotice();
    throw new Error(invalidSessionMessage);
  }

  const userData = userSnap.data();
  const linkedAdminId = String(userData.linkedAdminId || '').trim();
  const userClaimId = String(userData.claimId || '').trim();
  const validIdRegex = /^[a-zA-Z0-9_-]{1,128}$/;
  if (
    userData.role !== 'admin' ||
    !validIdRegex.test(linkedAdminId) ||
    !validIdRegex.test(userClaimId)
  ) {
    await signOutWithNotice();
    throw new Error(invalidSessionMessage);
  }

  let adminSnap;
  try {
    adminSnap = await runWithTokenRefreshRetry(() =>
      getDocFromServer(doc(db, 'admins', linkedAdminId))
    );
  } catch (err) {
    if (isOfflineNetworkError(err)) {
      throw new Error('لا يوجد اتصال بالإنترنت حالياً، يرجى التحقق من الاتصال والمحاولة مرة أخرى.');
    }
    if (isPermissionDeniedError(err)) {
      await signOutWithNotice();
      throw new Error(invalidSessionMessage);
    }
    throw err;
  }

  if (
    !adminSnap.exists() ||
    adminSnap.data().active !== true ||
    String(adminSnap.data().claimId || '').trim() !== userClaimId
  ) {
    await signOutWithNotice();
    throw new Error(invalidSessionMessage);
  }

  return { authUid: uid, adminId: linkedAdminId };
}

async function handleAdminWriteError(
  err: unknown,
  op: OperationType,
  path: string,
  diagMeta?: Record<string, unknown>
): Promise<never> {
  if (isOfflineNetworkError(err)) {
    throw new Error('لا يوجد اتصال بالإنترنت حالياً، يرجى التحقق من الاتصال والمحاولة مرة أخرى.');
  }
  if (isPermissionDeniedError(err)) {
    const code =
      err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code) : 'permission-denied';
    console.error('[admin-write-denied]', {
      op,
      path,
      code,
      isAnonymous: Boolean(auth.currentUser?.isAnonymous),
      emailVerified: Boolean(auth.currentUser?.emailVerified),
      ...(diagMeta ? { meta: diagMeta } : {}),
    });
    if (auth.currentUser) {
      await auth.currentUser.getIdToken(true).catch(() => {});
    }
    const tokenResult = auth.currentUser
      ? await auth.currentUser.getIdTokenResult(true).catch(() => null)
      : null;
    // Re-verify active admin session against server so revoked/stale sessions sign out cleanly
    // instead of leaving the admin stuck seeing repeated permission errors.
    await verifyActiveAdminSessionFromServer();

    const isAnonSession = Boolean(auth.currentUser?.isAnonymous);
    const signInProvider = String(tokenResult?.signInProvider || '');
    const claimVerified = Boolean(tokenResult?.claims?.email_verified);
    let diagTag = '';

    if (
      (op === OperationType.CREATE && path.startsWith('students/')) ||
      path === `publicConfig/${PUBLIC_SCHOOL_CONFIG_DOC_ID}`
    ) {
      let liveListOk = false;
      let liveListErr = '';
      try {
        await getDocsFromServer(query(collection(db, 'students'), limit(1)));
        liveListOk = true;
      } catch (e) {
        liveListOk = false;
        liveListErr = e instanceof Error ? e.message.slice(0, 120) : String(e ?? '');
      }
      let selfWriteTag = '';
      let selfWriteServerOk = false;
      let selfWriteClientOk = false;
      let selfWriteServerErr = '';
      let selfWriteClientErr = '';
      let roleTag = '';
      let userDocInfo: Record<string, unknown> = {};
      let adminDocInfo: Record<string, unknown> = {};
      let adminWriteOk = false;
      let adminWriteErr = '';
      let configWriteOk = false;
      let configWriteErr = '';
      let adminWriteTag = '';
      let configWriteTag = '';
      let linkedAdminIdForProbe = '';
      const activeUid = auth.currentUser?.uid;
      if (activeUid) {
        try {
          const uSnap = await getDocFromServer(doc(db, 'users', activeUid));
          const u = uSnap.exists() ? uSnap.data() : null;
          const linkedId = u ? String(u.linkedAdminId || '').trim() : '';
          linkedAdminIdForProbe = linkedId;
          const uClaimId = u ? String(u.claimId || '').trim() : '';
          userDocInfo = {
            exists: uSnap.exists(),
            role: u ? String(u.role || '') : '',
            hasLinkedAdminId: Boolean(linkedId),
            linkedAdminIdValid: /^[a-zA-Z0-9_-]{1,128}$/.test(linkedId),
            hasClaimId: Boolean(uClaimId),
            claimIdValid: /^[a-zA-Z0-9_-]{1,128}$/.test(uClaimId),
            keys: u ? Object.keys(u).sort() : [],
          };
          if (linkedId) {
            const aSnap = await getDocFromServer(doc(db, 'admins', linkedId));
            const a = aSnap.exists() ? aSnap.data() : null;
            const aClaimId = a ? String(a.claimId || '').trim() : '';
            adminDocInfo = {
              exists: aSnap.exists(),
              active: a ? a.active === true : false,
              roleLevel: a ? String(a.roleLevel || '') : '',
              isPrimary: a ? a.isPrimary === true : false,
              claimIdValid: /^[a-zA-Z0-9_-]{1,128}$/.test(aClaimId),
              claimIdMatches: Boolean(uClaimId && aClaimId && uClaimId === aClaimId),
              keys: a ? Object.keys(a).sort() : [],
            };
            if (a) {
              const rl = String(a.roleLevel || '');
              roleTag = rl === 'primary' || a.isPrimary === true ? '-ر' : rl === 'director' ? '-م' : '-ش';
            }
          }
        } catch (e) {
          roleTag = '-ت';
          adminDocInfo = { readErr: e instanceof Error ? e.message.slice(0, 120) : String(e ?? '') };
        }
        try {
          await updateDoc(doc(db, 'users', activeUid), { updatedAt: serverTimestamp() });
          selfWriteServerOk = true;
          selfWriteTag = '-و2';
        } catch (e) {
          selfWriteServerErr = e instanceof Error ? e.message.slice(0, 140) : String(e ?? '');
          try {
            await updateDoc(doc(db, 'users', activeUid), { updatedAt: Timestamp.now() });
            selfWriteClientOk = true;
            selfWriteTag = '-و1';
          } catch (e2) {
            selfWriteClientErr = e2 instanceof Error ? e2.message.slice(0, 140) : String(e2 ?? '');
            selfWriteTag = '-و0';
          }
        }
        if (linkedAdminIdForProbe) {
          try {
            await updateDoc(doc(db, 'admins', linkedAdminIdForProbe), { updatedAt: serverTimestamp() });
            adminWriteOk = true;
            adminWriteTag = '-ع1';
          } catch (e) {
            adminWriteErr = e instanceof Error ? e.message.slice(0, 140) : String(e ?? '');
            adminWriteTag = '-ع0';
          }
        }
        try {
          await updateDoc(doc(db, 'publicConfig', PUBLIC_SCHOOL_CONFIG_DOC_ID), { updatedAt: serverTimestamp() });
          configWriteOk = true;
          configWriteTag = '-ص1';
        } catch (e) {
          configWriteErr = e instanceof Error ? e.message.slice(0, 140) : String(e ?? '');
          configWriteTag = '-ص0';
        }
      }
      let metaTag = '';
      if (diagMeta && typeof diagMeta === 'object') {
        const metaOk =
          diagMeta.idMatches === true &&
          diagMeta.usernameOk === true &&
          diagMeta.adminIdValid === true &&
          diagMeta.createdByUidMatchesAuth !== false &&
          Number(diagMeta.accessCodeLen ?? 0) >= 4 &&
          Number(diagMeta.fullNameLen ?? 0) >= 2;
        metaTag = metaOk ? '-د1' : '-د0';
      }
      let probeStudentTag = '';
      let probeClaimTag = '';
      let existsTag = '';
      const probeErrors: Record<string, string> = {};
      if (activeUid && op === OperationType.CREATE && path.startsWith('students/')) {
        const targetId = path.slice('students/'.length);
        try {
          const exSnap = await getDocFromServer(doc(db, 'students', targetId));
          existsTag = exSnap.exists() ? '-م1' : '-م0';
        } catch (e) {
          existsTag = '-مغ';
          probeErrors.existsErr = e instanceof Error ? e.message.slice(0, 120) : String(e ?? '');
        }
        const probeId = `st_diag_${Date.now().toString(36)}`;
        const probeRef = doc(db, 'students', probeId);
        const minPayload = {
          id: probeId,
          schoolId: CANONICAL_SCHOOL_ID,
          schoolName: CANONICAL_SCHOOL_NAME,
          fullName: 'طالبة فحص مؤقتة',
          gradeLevel: 'الثاني المتوسط',
          section: 'شعبة أ',
          username: 'tp_999',
          accessCode: 'AbCd1234',
          claimId: 'a'.repeat(64),
          createdByUid: activeUid,
        };
        const fullPayload = {
          ...minPayload,
          adminId: linkedAdminIdForProbe || activeUid,
          parentPhone: '',
          notes: '',
          linkedEmail: '',
          linkedUid: '',
          hasAvatar: false,
          messagingBlocked: false,
          messagingBlockedReason: '',
        };
        let minServerOk = false;
        let minClientOk = false;
        let fullServerOk = false;
        try {
          await setDoc(probeRef, { ...minPayload, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
          minServerOk = true;
          await deleteDoc(probeRef).catch(() => {});
        } catch (e) {
          probeErrors.minServer = e instanceof Error ? e.message.slice(0, 140) : String(e ?? '');
        }
        if (!minServerOk) {
          try {
            const nowTs = Timestamp.now();
            await setDoc(probeRef, { ...minPayload, createdAt: nowTs, updatedAt: nowTs });
            minClientOk = true;
            await deleteDoc(probeRef).catch(() => {});
          } catch (e) {
            probeErrors.minClient = e instanceof Error ? e.message.slice(0, 140) : String(e ?? '');
          }
        }
        try {
          await setDoc(probeRef, { ...fullPayload, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
          fullServerOk = true;
          await deleteDoc(probeRef).catch(() => {});
        } catch (e) {
          probeErrors.fullServer = e instanceof Error ? e.message.slice(0, 140) : String(e ?? '');
        }
        if (fullServerOk) probeStudentTag = '-ف3';
        else if (minServerOk) probeStudentTag = '-ف1';
        else if (minClientOk) probeStudentTag = '-ف2';
        else probeStudentTag = '-ف0';

        const probeClaimId = `cl_diag_${Date.now().toString(36)}`;
        const probeClaimRef = doc(db, 'studentClaims', probeClaimId);
        try {
          await setDoc(probeClaimRef, {
            id: probeClaimId,
            studentId: probeId,
            schoolId: CANONICAL_SCHOOL_ID,
            claimType: 'code',
            expectedEmail: '',
            status: 'pending',
            claimedByUid: '',
            createdByUid: activeUid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          probeClaimTag = '-ك1';
          await deleteDoc(probeClaimRef).catch(() => {});
        } catch (e) {
          probeClaimTag = '-ك0';
          probeErrors.claim = e instanceof Error ? e.message.slice(0, 140) : String(e ?? '');
        }
      }
      console.error('[admin-write-diag]', {
        op,
        path,
        isAnonSession,
        signInProvider,
        claimVerified,
        liveListOk,
        liveListErr,
        selfWriteServerOk,
        selfWriteServerErr,
        selfWriteClientOk,
        selfWriteClientErr,
        adminWriteOk,
        adminWriteErr,
        configWriteOk,
        configWriteErr,
        userDocInfo,
        adminDocInfo,
        diagMeta,
        probeStudentTag,
        probeClaimTag,
        existsTag,
        probeErrors,
      });
      if (!isAnonSession && !claimVerified) {
        diagTag = ' (رمز الفحص: ب-غ)';
      } else if (isAnonSession && signInProvider && signInProvider !== 'anonymous') {
        diagTag = ' (رمز الفحص: أ-غ)';
      } else if (isAnonSession) {
        diagTag = liveListOk
          ? ` (رمز الفحص: أ-ط1${selfWriteTag}${roleTag}${adminWriteTag}${configWriteTag}${metaTag}${existsTag}${probeStudentTag}${probeClaimTag})`
          : ` (رمز الفحص: أ-ق1${selfWriteTag}${roleTag}${adminWriteTag}${configWriteTag}${metaTag}${existsTag}${probeStudentTag}${probeClaimTag})`;
      } else {
        diagTag = liveListOk
          ? ` (رمز الفحص: ب-ط1${selfWriteTag}${roleTag}${adminWriteTag}${configWriteTag}${metaTag}${existsTag}${probeStudentTag}${probeClaimTag})`
          : ` (رمز الفحص: ب-ق1${selfWriteTag}${roleTag}${adminWriteTag}${configWriteTag}${metaTag}${existsTag}${probeStudentTag}${probeClaimTag})`;
      }
    }

    if (op === OperationType.LIST && path === 'students') {
      throw new Error(
        'تعذر قراءة سجل الطالبات الحالي للتحقق من عدم تكرار الأسماء. يرجى تسجيل الخروج والدخول مرة أخرى بحساب الإدارة المعتمد.'
      );
    }
    if (op === OperationType.LIST && path === 'admins') {
      throw new Error(
        'تعذر قراءة قائمة حسابات الإدارة للتحقق من عدم تكرار أسماء المستخدمين. يرجى تسجيل الخروج والدخول مرة أخرى بحساب الإدارة المعتمد.'
      );
    }
    if (op === OperationType.CREATE && path.startsWith('students/')) {
      throw new Error(
        `تعذر إنشاء سجل الطالبة الجديد بسبب صلاحيات الجلسة الحالية. يرجى تسجيل الخروج والدخول مرة أخرى بحساب الإدارة المعتمد.${diagTag}`
      );
    }
    if (op === OperationType.CREATE && path.startsWith('studentClaims/')) {
      throw new Error(
        'تعذر حفظ رمز الدخول الجديد للطالبة بسبب صلاحيات الجلسة الحالية. يرجى تسجيل الخروج والدخول مرة أخرى بحساب الإدارة المعتمد.'
      );
    }
    if (path === `publicConfig/${PUBLIC_SCHOOL_CONFIG_DOC_ID}`) {
      throw new Error(
        `تعذر حفظ بيانات المدرسة أو روابط التواصل بسبب صلاحيات الجلسة الحالية. يرجى تسجيل الخروج والدخول مرة أخرى بحساب الإدارة المعتمد.${diagTag}`
      );
    }
    if (path === `publicConfig/${PUBLIC_APP_ICON_DOC_ID}`) {
      throw new Error(
        'تعذر تحديث أيقونة التطبيق بسبب صلاحيات الجلسة الحالية. يرجى تسجيل الخروج والدخول مرة أخرى بحساب الإدارة المعتمد.'
      );
    }
    if (op === OperationType.DELETE && path.startsWith('notices/')) {
      throw new Error(
        'تعذر حذف التبليغ من الجميع بسبب صلاحيات الجلسة الحالية. يرجى تسجيل الخروج والدخول مرة أخرى بحساب الإدارة المعتمد.'
      );
    }
    throw new Error(
      'تعذر إتمام الحفظ بسبب صلاحيات الجلسة الحالية. يرجى تسجيل الخروج والدخول مرة أخرى بحساب الإدارة المعتمد.'
    );
  }
  handleFirestoreError(err, op, path);
}

async function fetchSchoolCredentialIndexFirestore(): Promise<AccountCredentialIndexEntry[]> {
  let studentsSnap: QuerySnapshot<DocumentData>;
  try {
    studentsSnap = await runWithTokenRefreshRetry(async () => {
      const q = query(collection(db, 'students'), limit(2000));
      try {
        return await getDocsFromServer(q);
      } catch (err) {
        if (isOfflineNetworkError(err)) return await getDocs(q);
        throw err;
      }
    });
  } catch (err) {
    return await handleAdminWriteError(err, OperationType.LIST, 'students');
  }

  let adminsSnap: QuerySnapshot<DocumentData>;
  try {
    adminsSnap = await runWithTokenRefreshRetry(async () => {
      const q = query(collection(db, 'admins'), limit(200));
      try {
        return await getDocsFromServer(q);
      } catch (err) {
        if (isOfflineNetworkError(err)) return await getDocs(q);
        throw err;
      }
    });
  } catch (err) {
    return await handleAdminWriteError(err, OperationType.LIST, 'admins');
  }

  const entries: AccountCredentialIndexEntry[] = [];
  for (const d of adminsSnap.docs) {
    const data = d.data();
    const role: AccountCredentialRole =
      data.roleLevel === 'primary' || data.isPrimary
        ? 'primary'
        : data.roleLevel === 'director'
        ? 'director'
        : 'supervisor';
    const rawUser = String(data.username || '').trim();
    entries.push({
      id: d.id,
      role,
      displayName: String(data.displayName || ''),
      usernameLower: rawUser.toLowerCase(),
      rawUsername: rawUser,
    });
  }
  for (const d of studentsSnap.docs) {
    const data = d.data();
    const rawUser = String(data.username || '').trim();
    entries.push({
      id: d.id,
      role: 'student',
      displayName: String(data.fullName || ''),
      usernameLower: rawUser.toLowerCase(),
      rawUsername: rawUser,
    });
  }
  return entries;
}

// ---------- Admin CRUD Mutations (All Live, Instant, Zero Publish Needed) ----------
export async function createStudentsBulkFirestore(input: {
  rows: BulkStudentImportRow[];
  existingUsernames: Iterable<string>;
  onProgress?: (done: number, total: number) => void;
}): Promise<StudentCredentialDirectoryItem[]> {
  if (input.rows.length === 0) return [];
  const { authUid: uid, adminId } = await verifyActiveAdminSessionFromServer();

  const credentialIndex = await fetchSchoolCredentialIndexFirestore();
  const taken = new Set<string>(
    Array.from(input.existingUsernames, (u) => u.trim().toLowerCase()).filter(Boolean)
  );
  for (const entry of credentialIndex) {
    if (entry.usernameLower) taken.add(entry.usernameLower);
  }

  const prepared: Array<{
    studentId: string;
    claimId: string;
    fullName: string;
    gradeLevel: string;
    section: string;
    username: string;
    accessCode: string;
  }> = [];

  for (const row of input.rows) {
    const fullName = row.fullName.trim().slice(0, 80);
    const gradeLevel = normalizeImportedGradeLevel(row.gradeLevel, 'الثاني المتوسط');
    const section = normalizeImportedSection(row.section, 'شعبة أ');
    if (fullName.length < 2) continue;

    let username = generateShortRandomStudentUsername(taken);
    if (!/^[a-zA-Z0-9._-]{3,32}$/.test(username)) {
      username = generateShortRandomStudentUsername(taken);
    }
    taken.add(username.toLowerCase());
    const accessCode = generateReadableStudentPassword(8);
    const studentId = createSafeId('st');
    const claimId = sha256HexSync(`code:${username.toLowerCase()}:${accessCode}`);

    prepared.push({
      studentId,
      claimId,
      fullName,
      gradeLevel,
      section,
      username,
      accessCode,
    });
  }

  const createdItems: StudentCredentialDirectoryItem[] = [];

  // Write students and studentClaims sequentially (1 document per request) so Android/iOS
  // WebViews and linked/anonymous admin sessions stay well under Firestore rule lookup limits
  // and recover cleanly if a resumed session token needs refreshing.
  for (let i = 0; i < prepared.length; i += 1) {
    const entry = prepared[i];
    const studentRef = doc(db, 'students', entry.studentId);
    const claimRef = doc(db, 'studentClaims', entry.claimId);

    const studentPayload = {
      id: entry.studentId,
      schoolId: CANONICAL_SCHOOL_ID,
      schoolName: CANONICAL_SCHOOL_NAME,
      adminId,
      fullName: entry.fullName,
      gradeLevel: entry.gradeLevel,
      section: entry.section,
      parentPhone: '',
      notes: '',
      username: entry.username,
      accessCode: entry.accessCode,
      linkedEmail: '',
      linkedUid: '',
      claimId: entry.claimId,
      hasAvatar: false,
      messagingBlocked: false,
      messagingBlockedReason: '',
      createdByUid: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    const payloadError = validateStudentCreatePayload(studentPayload, entry.studentId, uid);
    if (payloadError) {
      throw new Error(payloadError);
    }

    const studentDiagMeta = {
      keys: Object.keys(studentPayload).sort(),
      schoolNameLen: studentPayload.schoolName.length,
      fullNameLen: studentPayload.fullName.length,
      gradeLevelLen: studentPayload.gradeLevel.length,
      sectionLen: studentPayload.section.length,
      usernameLen: studentPayload.username.length,
      usernameOk: /^[a-zA-Z0-9._-]{3,32}$/.test(studentPayload.username),
      accessCodeLen: studentPayload.accessCode.length,
      claimIdLen: studentPayload.claimId.length,
      idMatches: studentPayload.id === entry.studentId,
      createdByUidLen: studentPayload.createdByUid.length,
      createdByUidMatchesAuth: studentPayload.createdByUid === auth.currentUser?.uid,
      adminIdLen: studentPayload.adminId.length,
      adminIdValid: /^[a-zA-Z0-9_-]{1,128}$/.test(studentPayload.adminId),
    };
    try {
      await runWithTokenRefreshRetry(() => setDoc(studentRef, studentPayload));
    } catch (err) {
      if (isPermissionDeniedError(err)) {
        try {
          const fallbackNow = Timestamp.now();
          await runWithTokenRefreshRetry(() =>
            setDoc(studentRef, {
              ...studentPayload,
              createdAt: fallbackNow,
              updatedAt: fallbackNow,
            })
          );
        } catch (retryErr) {
          await handleAdminWriteError(retryErr, OperationType.CREATE, `students/${entry.studentId}`, studentDiagMeta);
        }
      } else {
        await handleAdminWriteError(err, OperationType.CREATE, `students/${entry.studentId}`, studentDiagMeta);
      }
    }

    const claimPayload = {
      id: entry.claimId,
      studentId: entry.studentId,
      schoolId: CANONICAL_SCHOOL_ID,
      claimType: 'code',
      expectedEmail: '',
      status: 'pending',
      claimedByUid: '',
      createdByUid: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    try {
      await runWithTokenRefreshRetry(() => setDoc(claimRef, claimPayload));
    } catch (err) {
      if (isPermissionDeniedError(err)) {
        try {
          const fallbackNow = Timestamp.now();
          await runWithTokenRefreshRetry(() =>
            setDoc(claimRef, {
              ...claimPayload,
              createdAt: fallbackNow,
              updatedAt: fallbackNow,
            })
          );
        } catch (retryErr) {
          await deleteDoc(studentRef).catch(() => {});
          await handleAdminWriteError(retryErr, OperationType.CREATE, `studentClaims/${entry.claimId}`);
        }
      } else {
        // Roll back the student doc so no unreachable orphan record remains
        await deleteDoc(studentRef).catch(() => {});
        await handleAdminWriteError(err, OperationType.CREATE, `studentClaims/${entry.claimId}`);
      }
    }

    createdItems.push({
      studentId: entry.studentId,
      fullName: entry.fullName,
      gradeLevel: entry.gradeLevel,
      section: entry.section,
      username: entry.username,
      password: entry.accessCode,
      vaultStatus: 'available',
      messagingBlocked: false,
      avatarUrl: null,
      updatedAt: new Date().toISOString(),
    });

    input.onProgress?.(i + 1, prepared.length);
  }

  return createdItems;
}

function extractSpreadsheetCellString(val: unknown): string {
  if (val === null || val === undefined) return '';
  if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') {
    return String(val).trim();
  }
  if (val instanceof Date) {
    return val.toISOString().slice(0, 10);
  }
  if (typeof val === 'object') {
    if ('richText' in val && Array.isArray((val as { richText?: unknown }).richText)) {
      return (val as { richText: Array<{ text?: unknown }> }).richText
        .map((p) => (p && typeof p.text === 'string' ? p.text : ''))
        .join('')
        .trim();
    }
    if ('result' in val && (val as { result?: unknown }).result !== undefined && (val as { result?: unknown }).result !== null) {
      return extractSpreadsheetCellString((val as { result: unknown }).result);
    }
    if ('text' in val && typeof (val as { text?: unknown }).text === 'string') {
      return ((val as { text: string }).text).trim();
    }
    if ('hyperlink' in val && typeof (val as { hyperlink?: unknown }).hyperlink === 'string') {
      return ((val as { hyperlink: string }).hyperlink).trim();
    }
  }
  return String(val).trim();
}

export async function parseXlsxFileToRows(
  file: File,
  defaultGrade: string,
  defaultSection: string
): Promise<BulkStudentImportRow[]> {
  const lower = (file.name || '').toLowerCase();
  const buf =
    typeof file.arrayBuffer === 'function'
      ? await file.arrayBuffer()
      : await new Promise<ArrayBuffer>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => {
            if (reader.result instanceof ArrayBuffer) {
              resolve(reader.result);
            } else {
              reject(new Error('تعذر قراءة محتوى الملف.'));
            }
          };
          reader.onerror = () => reject(new Error('تعذر قراءة الملف المحدد.'));
          reader.readAsArrayBuffer(file);
        });
  const bytes = new Uint8Array(buf);
  const isLegacyXlsMagic =
    bytes.length >= 4 &&
    bytes[0] === 0xd0 &&
    bytes[1] === 0xcf &&
    bytes[2] === 0x11 &&
    bytes[3] === 0xe0;
  if (isLegacyXlsMagic || (lower.endsWith('.xls') && !(bytes.length >= 2 && bytes[0] === 0x50 && bytes[1] === 0x4b))) {
    throw new Error('يرجى حفظ ملف الإكسل بصيغة .xlsx الحديثة أو .csv بدلاً من صيغة .xls القديمة.');
  }

  const isZipXlsxMagic = bytes.length >= 2 && bytes[0] === 0x50 && bytes[1] === 0x4b;
  if (!isZipXlsxMagic || lower.endsWith('.csv') || lower.endsWith('.txt')) {
    const decodedText = decodeSpreadsheetTextBuffer(bytes);
    return parseStudentImportRowsFromText(decodedText, defaultGrade, defaultSection);
  }

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buf);
  const sheet = workbook.worksheets[0];
  if (!sheet) return [];

  const rawMatrix: string[][] = [];
  sheet.eachRow({ includeEmpty: false }, (row) => {
    const maxCol = Math.min(8, Math.max(3, row.cellCount));
    const cells: string[] = [];
    for (let c = 1; c <= maxCol; c += 1) {
      cells.push(extractSpreadsheetCellString(row.getCell(c).value));
    }
    if (cells.some((c) => c.length > 0)) {
      rawMatrix.push(cells);
    }
  });

  if (rawMatrix.length === 0) return [];

  const firstRow = rawMatrix[0].map((c) => c.toLowerCase());
  const looksLikeHeader = firstRow.some(
    (c) =>
      isStudentImportHeaderName(c) ||
      c.includes('الاسم') ||
      c.includes('اسم') ||
      c.includes('طالبة') ||
      c.includes('طالب') ||
      c.includes('name') ||
      c.includes('الصف') ||
      c.includes('grade') ||
      c.includes('الشعبة') ||
      c.includes('section')
  );

  let nameCol = 0;
  let gradeCol = 1;
  let sectionCol = 2;
  let startRowIdx = 0;

  if (looksLikeHeader) {
    startRowIdx = 1;
    const foundName = firstRow.findIndex(
      (c) => c.includes('الاسم') || c.includes('اسم') || c.includes('طالبة') || c.includes('طالب') || c.includes('name')
    );
    const foundGrade = firstRow.findIndex((c) => c.includes('الصف') || c.includes('صف') || c.includes('grade'));
    const foundSection = firstRow.findIndex((c) => c.includes('الشعبة') || c.includes('شعبة') || c.includes('section'));
    if (foundName >= 0) nameCol = foundName;
    if (foundGrade >= 0) gradeCol = foundGrade;
    if (foundSection >= 0) sectionCol = foundSection;
  }

  const rows: BulkStudentImportRow[] = [];
  for (let i = startRowIdx; i < rawMatrix.length; i += 1) {
    const row = rawMatrix[i];
    const fullName = (row[nameCol] ?? '').trim();
    if (!fullName || fullName.length < 2) continue;

    const rawGrade = gradeCol !== nameCol ? (row[gradeCol] ?? '') : '';
    const rawSection = sectionCol !== nameCol && sectionCol !== gradeCol ? (row[sectionCol] ?? '') : '';
    rows.push({
      fullName: fullName.slice(0, 80),
      gradeLevel: normalizeImportedGradeLevel(rawGrade, defaultGrade),
      section: normalizeImportedSection(rawSection, defaultSection),
    });
  }

  return rows;
}

export async function createSingleStudentFirestore(input: {
  fullName: string;
  gradeLevel: string;
  section: string;
  parentPhone?: string;
  username?: string;
  accessCode?: string;
  linkedEmail?: string;
  existingUsernames: Iterable<string>;
}): Promise<{
  student: StudentProfile;
  username: string;
  password: string;
}> {
  const { authUid: uid, adminId } = await verifyActiveAdminSessionFromServer();
  const credentialIndex = await fetchSchoolCredentialIndexFirestore();
  const taken = new Set<string>(
    Array.from(input.existingUsernames, (u) => u.trim().toLowerCase()).filter(Boolean)
  );
  for (const entry of credentialIndex) {
    if (entry.usernameLower) taken.add(entry.usernameLower);
  }

  const fullName = input.fullName.trim().slice(0, 80);
  if (fullName.length < 2) {
    throw new Error('يرجى إدخال اسم الطالبة الكامل (حرفان على الأقل).');
  }
  const gradeLevel = normalizeImportedGradeLevel(input.gradeLevel, 'الثاني المتوسط');
  const section = normalizeImportedSection(input.section, 'شعبة أ');
  const parentPhone = (input.parentPhone ?? '').trim().slice(0, 32);
  const linkedEmail = normalizeEmail(input.linkedEmail);

  const explicitUsername = (input.username ?? '').trim();
  let username = explicitUsername;
  if (explicitUsername) {
    if (
      explicitUsername.length < 3 ||
      explicitUsername.length > 32 ||
      !/^[a-zA-Z0-9._-]+$/.test(explicitUsername)
    ) {
      throw new Error('اسم المستخدم يجب أن يكون بالإنكليزية (3 أحرف فأكثر: أحرف/أرقام/._-).');
    }
    const userConflict = findUsernameConflicts(explicitUsername, credentialIndex);
    if (userConflict.exactMatch || taken.has(explicitUsername.toLowerCase())) {
      const alert = buildUsernameConflictAlert(userConflict);
      throw new Error(alert?.text || 'اسم المستخدم مستخدم مسبقاً.');
    }
  } else {
    username = generateShortRandomStudentUsername(taken);
  }

  const explicitCode = (input.accessCode ?? '').trim();
  const accessCode = explicitCode || generateReadableStudentPassword(8);
  if (accessCode.length < 4 || accessCode.length > 64) {
    throw new Error('كلمة المرور يجب أن تكون بين 4 و64 حرفاً.');
  }
  const studentId = createSafeId('st');
  const codeClaimId = sha256HexSync(`code:${username.toLowerCase()}:${accessCode}`);

  const studentRef = doc(db, 'students', studentId);
  const codeClaimRef = doc(db, 'studentClaims', codeClaimId);

  const studentPayload = {
    id: studentId,
    schoolId: CANONICAL_SCHOOL_ID,
    schoolName: CANONICAL_SCHOOL_NAME,
    adminId,
    fullName,
    gradeLevel,
    section,
    parentPhone,
    notes: '',
    username,
    accessCode,
    linkedEmail,
    linkedUid: '',
    claimId: codeClaimId,
    hasAvatar: false,
    messagingBlocked: false,
    messagingBlockedReason: '',
    createdByUid: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  const payloadError = validateStudentCreatePayload(studentPayload, studentId, uid);
  if (payloadError) {
    throw new Error(payloadError);
  }

  const studentDiagMeta = {
    keys: Object.keys(studentPayload).sort(),
    schoolNameLen: studentPayload.schoolName.length,
    fullNameLen: studentPayload.fullName.length,
    gradeLevelLen: studentPayload.gradeLevel.length,
    sectionLen: studentPayload.section.length,
    usernameLen: studentPayload.username.length,
    usernameOk: /^[a-zA-Z0-9._-]{3,32}$/.test(studentPayload.username),
    accessCodeLen: studentPayload.accessCode.length,
    claimIdLen: studentPayload.claimId.length,
    idMatches: studentPayload.id === studentId,
    createdByUidLen: studentPayload.createdByUid.length,
    createdByUidMatchesAuth: studentPayload.createdByUid === auth.currentUser?.uid,
    adminIdLen: studentPayload.adminId.length,
    adminIdValid: /^[a-zA-Z0-9_-]{1,128}$/.test(studentPayload.adminId),
  };

  // Write sequentially (1 document per request) so Android/iOS WebViews and linked/anonymous
  // admin sessions stay well under Firestore rule lookup limits and recover cleanly on refresh.
  try {
    await runWithTokenRefreshRetry(() => setDoc(studentRef, studentPayload));
  } catch (err) {
    if (isPermissionDeniedError(err)) {
      try {
        const fallbackNow = Timestamp.now();
        await runWithTokenRefreshRetry(() =>
          setDoc(studentRef, {
            ...studentPayload,
            createdAt: fallbackNow,
            updatedAt: fallbackNow,
          })
        );
      } catch (retryErr) {
        await handleAdminWriteError(retryErr, OperationType.CREATE, `students/${studentId}`, studentDiagMeta);
      }
    } else {
      await handleAdminWriteError(err, OperationType.CREATE, `students/${studentId}`, studentDiagMeta);
    }
  }

  const codeClaimPayload = {
    id: codeClaimId,
    studentId,
    schoolId: CANONICAL_SCHOOL_ID,
    claimType: 'code',
    expectedEmail: '',
    status: 'pending',
    claimedByUid: '',
    createdByUid: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await runWithTokenRefreshRetry(() => setDoc(codeClaimRef, codeClaimPayload));
  } catch (err) {
    if (isPermissionDeniedError(err)) {
      try {
        const fallbackNow = Timestamp.now();
        await runWithTokenRefreshRetry(() =>
          setDoc(codeClaimRef, {
            ...codeClaimPayload,
            createdAt: fallbackNow,
            updatedAt: fallbackNow,
          })
        );
      } catch (retryErr) {
        await deleteDoc(studentRef).catch(() => {});
        await handleAdminWriteError(retryErr, OperationType.CREATE, `studentClaims/${codeClaimId}`);
      }
    } else {
      await deleteDoc(studentRef).catch(() => {});
      await handleAdminWriteError(err, OperationType.CREATE, `studentClaims/${codeClaimId}`);
    }
  }

  if (linkedEmail && linkedEmail.includes('@')) {
    const emailClaimId = sha256HexSync(`email:${linkedEmail}`);
    const emailClaimRef = doc(db, 'studentClaims', emailClaimId);
    const emailClaimPayload = {
      id: emailClaimId,
      studentId,
      schoolId: CANONICAL_SCHOOL_ID,
      claimType: 'email',
      expectedEmail: linkedEmail,
      status: 'pending',
      claimedByUid: '',
      createdByUid: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    try {
      await runWithTokenRefreshRetry(() => setDoc(emailClaimRef, emailClaimPayload));
    } catch (err) {
      if (isPermissionDeniedError(err)) {
        try {
          const fallbackNow = Timestamp.now();
          await runWithTokenRefreshRetry(() =>
            setDoc(emailClaimRef, {
              ...emailClaimPayload,
              createdAt: fallbackNow,
              updatedAt: fallbackNow,
            })
          );
        } catch (retryErr) {
          await deleteDoc(codeClaimRef).catch(() => {});
          await deleteDoc(studentRef).catch(() => {});
          await handleAdminWriteError(retryErr, OperationType.CREATE, `studentClaims/${emailClaimId}`);
        }
      } else {
        await deleteDoc(codeClaimRef).catch(() => {});
        await deleteDoc(studentRef).catch(() => {});
        await handleAdminWriteError(err, OperationType.CREATE, `studentClaims/${emailClaimId}`);
      }
    }
  }

  const nowIso = new Date().toISOString();
  return {
    student: {
      id: studentId,
      adminId,
      schoolId: CANONICAL_SCHOOL_ID,
      schoolName: CANONICAL_SCHOOL_NAME,
      fullName,
      gradeLevel,
      section,
      parentPhone,
      notes: '',
      avatarUrl: null,
      messagingBlocked: false,
      messagingBlockedReason: '',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    username,
    password: accessCode,
  };
}

export async function regenerateStudentCredentialsFirestore(
  studentId: string,
  newAccessCode?: string
): Promise<StudentCredentialDirectoryItem> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('يرجى تسجيل الدخول أولاً.');

  let snapData: DocumentData | null = null;
  try {
    const snap = await getDoc(doc(db, 'students', studentId));
    if (snap.exists()) snapData = snap.data();
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `students/${studentId}`);
  }
  if (!snapData) throw new Error('تعذر العثور على سجل الطالبة.');

  let username = String(snapData.username || '').trim();
  if (!username) {
    const credentialIndex = await fetchSchoolCredentialIndexFirestore();
    const taken = new Set(credentialIndex.map((entry) => entry.usernameLower).filter(Boolean));
    username = generateShortRandomStudentUsername(taken);
  }
  const explicitCode = (newAccessCode ?? '').trim();
  const accessCode = explicitCode || generateReadableStudentPassword(8);
  const newClaimId = sha256HexSync(`code:${username.toLowerCase()}:${accessCode}`);
  const oldClaimId = String(snapData.claimId || '');
  const oldUid = String(snapData.linkedUid || '');
  const linkedEmail = normalizeEmail(String(snapData.linkedEmail || ''));

  const batch = writeBatch(db);
  batch.update(doc(db, 'students', studentId), {
    username,
    accessCode,
    linkedUid: '',
    claimId: newClaimId,
    updatedAt: serverTimestamp(),
  });
  if (oldClaimId && oldClaimId !== newClaimId) {
    batch.delete(doc(db, 'studentClaims', oldClaimId));
  }
  batch.set(doc(db, 'studentClaims', newClaimId), {
    id: newClaimId,
    studentId,
    schoolId: CANONICAL_SCHOOL_ID,
    claimType: 'code',
    expectedEmail: '',
    status: 'pending',
    claimedByUid: '',
    createdByUid: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  if (linkedEmail && linkedEmail.includes('@')) {
    const emailClaimId = sha256HexSync(`email:${linkedEmail}`);
    batch.set(doc(db, 'studentClaims', emailClaimId), {
      id: emailClaimId,
      studentId,
      schoolId: CANONICAL_SCHOOL_ID,
      claimType: 'email',
      expectedEmail: linkedEmail,
      status: 'pending',
      claimedByUid: '',
      createdByUid: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  if (oldUid) {
    batch.delete(doc(db, 'users', oldUid));
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `students/${studentId}`);
  }

  return {
    studentId,
    fullName: String(snapData.fullName || ''),
    gradeLevel: String(snapData.gradeLevel || ''),
    section: String(snapData.section || 'شعبة أ'),
    username,
    password: accessCode,
    vaultStatus: 'available',
    messagingBlocked: Boolean(snapData.messagingBlocked),
    avatarUrl: snapData.hasAvatar ? `firestore:${studentId}:${Date.now()}` : null,
    updatedAt: new Date().toISOString(),
  };
}

export async function updateStudentProfileFirestore(
  studentId: string,
  updates: {
    fullName?: string;
    gradeLevel?: string;
    section?: string;
    parentPhone?: string;
    notes?: string;
    username?: string;
    accessCode?: string;
    linkedEmail?: string;
    messagingBlocked?: boolean;
    messagingBlockedReason?: string;
  }
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('يرجى تسجيل الدخول أولاً.');
  let cur: DocumentData | null = null;
  try {
    const snap = await getDoc(doc(db, 'students', studentId));
    if (snap.exists()) cur = snap.data();
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `students/${studentId}`);
  }
  if (!cur) throw new Error('تعذر العثور على الطالبة.');

  const nextUsername = (updates.username ?? String(cur.username)).trim();
  const nextAccessCode = (updates.accessCode ?? String(cur.accessCode)).trim();
  const prevEmail = normalizeEmail(String(cur.linkedEmail || ''));
  const nextEmail =
    updates.linkedEmail !== undefined ? normalizeEmail(updates.linkedEmail) : prevEmail;
  const emailChanged = updates.linkedEmail !== undefined && nextEmail !== prevEmail;
  const usernameChanged = nextUsername.toLowerCase() !== String(cur.username || '').trim().toLowerCase();
  const credChanged =
    nextUsername !== String(cur.username) || nextAccessCode !== String(cur.accessCode);

  if (nextUsername) {
    const credentialIndex = await fetchSchoolCredentialIndexFirestore();
    const userConflict = findUsernameConflicts(nextUsername, credentialIndex, studentId);
    if (userConflict.exactMatch) {
      const alert = buildUsernameConflictAlert(userConflict);
      throw new Error(alert?.text || 'اسم المستخدم مستخدم مسبقاً.');
    }
  }

  const oldClaimId = String(cur.claimId || '');
  const nextClaimId = credChanged
    ? sha256HexSync(`code:${nextUsername.toLowerCase()}:${nextAccessCode}`)
    : oldClaimId;

  const batch = writeBatch(db);
  batch.update(doc(db, 'students', studentId), {
    fullName: (updates.fullName ?? String(cur.fullName)).trim().slice(0, 80),
    gradeLevel: (updates.gradeLevel ?? String(cur.gradeLevel)).trim().slice(0, 60),
    section: (updates.section ?? String(cur.section)).trim().slice(0, 30),
    parentPhone: (updates.parentPhone ?? String(cur.parentPhone || '')).trim().slice(0, 32),
    notes: (updates.notes ?? String(cur.notes || '')).trim().slice(0, 1000),
    username: nextUsername,
    accessCode: nextAccessCode,
    linkedEmail: nextEmail,
    linkedUid: emailChanged ? '' : String(cur.linkedUid || ''),
    claimId: nextClaimId,
    messagingBlocked:
      updates.messagingBlocked !== undefined
        ? Boolean(updates.messagingBlocked)
        : Boolean(cur.messagingBlocked),
    messagingBlockedReason:
      updates.messagingBlockedReason !== undefined
        ? updates.messagingBlockedReason.trim().slice(0, 300)
        : String(cur.messagingBlockedReason || ''),
    updatedAt: serverTimestamp(),
  });

  if (credChanged && nextClaimId) {
    if (oldClaimId && oldClaimId !== nextClaimId) {
      batch.delete(doc(db, 'studentClaims', oldClaimId));
    }
    batch.set(doc(db, 'studentClaims', nextClaimId), {
      id: nextClaimId,
      studentId,
      schoolId: CANONICAL_SCHOOL_ID,
      claimType: 'code',
      expectedEmail: '',
      status: 'pending',
      claimedByUid: '',
      createdByUid: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  if (emailChanged) {
    if (prevEmail && prevEmail.includes('@')) {
      batch.delete(doc(db, 'studentClaims', sha256HexSync(`email:${prevEmail}`)));
    }
    if (nextEmail && nextEmail.includes('@')) {
      const emailClaimId = sha256HexSync(`email:${nextEmail}`);
      batch.set(doc(db, 'studentClaims', emailClaimId), {
        id: emailClaimId,
        studentId,
        schoolId: CANONICAL_SCHOOL_ID,
        claimType: 'email',
        expectedEmail: nextEmail,
        status: 'pending',
        claimedByUid: '',
        createdByUid: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    const prevUid = String(cur.linkedUid || '');
    if (prevUid) {
      batch.delete(doc(db, 'users', prevUid));
    }
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `students/${studentId}`);
  }
}

export async function deleteStudentFirestore(studentId: string): Promise<void> {
  try {
    const stSnap = await getDoc(doc(db, 'students', studentId));
    const stData = stSnap.exists() ? stSnap.data() : null;
    const linkedUid = stData ? String(stData.linkedUid || '') : '';
    const claimId = stData ? String(stData.claimId || '') : '';
    const linkedEmail = stData ? normalizeEmail(String(stData.linkedEmail || '')) : '';
    const [gradesSnap, schedSnap, examsSnap, noticesSnap, bdayGreetingsSnap] = await Promise.all([
      getDocs(query(collection(db, 'grades'), where('studentId', '==', studentId), limit(300))),
      getDocs(query(collection(db, 'studentSchedules'), where('studentId', '==', studentId), limit(150))),
      getDocs(query(collection(db, 'exams'), where('studentId', '==', studentId), limit(150))),
      getDocs(query(collection(db, 'notices'), where('studentId', '==', studentId), limit(200))),
      getDocs(
        query(collection(db, 'birthdayCelebrations', studentId, 'greetings'), limit(300))
      ).catch(() => null),
    ]);

    const refs = [
      doc(db, 'students', studentId),
      doc(db, 'birthdayCelebrations', studentId),
      ...(bdayGreetingsSnap ? bdayGreetingsSnap.docs.map((d) => d.ref) : []),
      ...gradesSnap.docs.map((d) => d.ref),
      ...schedSnap.docs.map((d) => d.ref),
      ...examsSnap.docs.map((d) => d.ref),
      ...noticesSnap.docs.map((d) => d.ref),
    ];
    if (linkedUid) {
      refs.push(doc(db, 'users', linkedUid));
    }
    if (claimId) {
      refs.push(doc(db, 'studentClaims', claimId));
    }
    if (linkedEmail && linkedEmail.includes('@')) {
      refs.push(doc(db, 'studentClaims', sha256HexSync(`email:${linkedEmail}`)));
    }

    for (let i = 0; i < refs.length; i += 350) {
      const batch = writeBatch(db);
      for (const r of refs.slice(i, i + 350)) batch.delete(r);
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `students/${studentId}`);
  }
}

// ---------- Grades CRUD ----------
export async function addGradeFirestore(input: {
  student: StudentProfile;
  subject: string;
  score: number;
  maxScore: number;
  term: string;
  teacherNote: string;
  adminId: string;
  adminName: string;
  adminRole: AdminRoleLevel;
}): Promise<void> {
  const gradeId = createSafeId('grd');
  try {
    await setDoc(doc(db, 'grades', gradeId), {
      id: gradeId,
      schoolId: input.student.schoolId || CANONICAL_SCHOOL_ID,
      studentId: input.student.id,
      studentFullName: input.student.fullName.slice(0, 80),
      gradeLevel: input.student.gradeLevel.slice(0, 60),
      section: (input.student.section || 'شعبة أ').slice(0, 30),
      subject: input.subject.trim().slice(0, 80),
      score: input.score,
      maxScore: input.maxScore,
      term: input.term.trim().slice(0, 60),
      teacherNote: input.teacherNote.trim().slice(0, 400),
      createdByAdminId: input.adminId,
      createdByAdminName: input.adminName.slice(0, 80),
      createdByAdminRole: input.adminRole,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `grades/${gradeId}`);
  }
}

export async function updateGradeFirestore(
  gradeId: string,
  updates: { subject: string; score: number; maxScore: number; term: string; teacherNote: string }
): Promise<void> {
  try {
    await updateDoc(doc(db, 'grades', gradeId), {
      subject: updates.subject.trim().slice(0, 80),
      score: updates.score,
      maxScore: updates.maxScore,
      term: updates.term.trim().slice(0, 60),
      teacherNote: updates.teacherNote.trim().slice(0, 400),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `grades/${gradeId}`);
  }
}

export async function deleteGradeFirestore(gradeId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'grades', gradeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `grades/${gradeId}`);
  }
}

// ---------- Section & Student Schedules CRUD ----------
export async function addSectionScheduleFirestore(input: {
  gradeLevel: string;
  section: string;
  generalizeToAllSections: boolean;
  knownSections: string[];
  dayOfWeek: DayOfWeek;
  periodOrder: number;
  startTime: string;
  endTime: string;
  subject: string;
  teacherName: string;
  room: string;
}): Promise<number> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('يرجى تسجيل الدخول أولاً.');
  const targetSections = input.generalizeToAllSections
    ? Array.from(new Set(input.knownSections.map((s) => s.trim()).filter(Boolean)))
    : [input.section.trim() || 'شعبة أ'];
  if (targetSections.length === 0) targetSections.push('شعبة أ');

  const batch = writeBatch(db);
  for (const sec of targetSections) {
    const id = createSafeId('sec');
    batch.set(doc(db, 'sectionSchedules', id), {
      id,
      schoolId: CANONICAL_SCHOOL_ID,
      gradeLevel: input.gradeLevel.trim().slice(0, 60),
      section: sec.slice(0, 30),
      dayOfWeek: input.dayOfWeek,
      periodOrder: Math.max(1, Math.min(20, input.periodOrder)),
      startTime: input.startTime.trim().slice(0, 16),
      endTime: input.endTime.trim().slice(0, 16),
      subject: input.subject.trim().slice(0, 80),
      teacherName: input.teacherName.trim().slice(0, 80),
      room: input.room.trim().slice(0, 40),
      createdByUid: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'sectionSchedules');
  }
  return targetSections.length;
}

export async function deleteSectionScheduleFirestore(
  item: SectionScheduleItem,
  allSectionSchedules: SectionScheduleItem[],
  deleteAllSectionsInGrade: boolean
): Promise<void> {
  try {
    if (!deleteAllSectionsInGrade) {
      await deleteDoc(doc(db, 'sectionSchedules', item.id));
      return;
    }
    const matching = allSectionSchedules.filter(
      (s) =>
        s.gradeLevel === item.gradeLevel &&
        s.dayOfWeek === item.dayOfWeek &&
        s.periodOrder === item.periodOrder &&
        s.subject === item.subject
    );
    const batch = writeBatch(db);
    for (const m of matching) {
      batch.delete(doc(db, 'sectionSchedules', m.id));
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `sectionSchedules/${item.id}`);
  }
}

export async function addStudentScheduleFirestore(input: {
  student: StudentProfile;
  scope: 'student' | 'section' | 'grade';
  knownSectionsInGrade: string[];
  dayOfWeek: DayOfWeek;
  periodOrder: number;
  startTime: string;
  endTime: string;
  subject: string;
  teacherName: string;
  room: string;
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('يرجى تسجيل الدخول أولاً.');
  if (input.scope === 'student') {
    const id = createSafeId('stsch');
    try {
      await setDoc(doc(db, 'studentSchedules', id), {
        id,
        schoolId: CANONICAL_SCHOOL_ID,
        studentId: input.student.id,
        dayOfWeek: input.dayOfWeek,
        periodOrder: Math.max(1, Math.min(20, input.periodOrder)),
        startTime: input.startTime.trim().slice(0, 16),
        endTime: input.endTime.trim().slice(0, 16),
        subject: input.subject.trim().slice(0, 80),
        teacherName: input.teacherName.trim().slice(0, 80),
        room: input.room.trim().slice(0, 40),
        createdByUid: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `studentSchedules/${id}`);
    }
    return;
  }

  await addSectionScheduleFirestore({
    gradeLevel: input.student.gradeLevel,
    section: input.student.section || 'شعبة أ',
    generalizeToAllSections: input.scope === 'grade',
    knownSections: input.knownSectionsInGrade,
    dayOfWeek: input.dayOfWeek,
    periodOrder: input.periodOrder,
    startTime: input.startTime,
    endTime: input.endTime,
    subject: input.subject,
    teacherName: input.teacherName,
    room: input.room,
  });
}

export async function deleteIndividualOrSectionScheduleFirestore(itemId: string): Promise<void> {
  try {
    const stRef = doc(db, 'studentSchedules', itemId);
    const stSnap = await getDoc(stRef);
    if (stSnap.exists()) {
      await deleteDoc(stRef);
      return;
    }
    await deleteDoc(doc(db, 'sectionSchedules', itemId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `studentSchedules/${itemId}`);
  }
}

// ---------- Exams CRUD ----------
export async function addExamFirestore(input: {
  studentId: string;
  subject: string;
  examDate: string;
  examTime: string;
  hall: string;
  syllabus: string;
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('يرجى تسجيل الدخول أولاً.');
  const id = createSafeId('exm');
  try {
    await setDoc(doc(db, 'exams', id), {
      id,
      schoolId: CANONICAL_SCHOOL_ID,
      studentId: input.studentId,
      subject: input.subject.trim().slice(0, 80),
      examDate: input.examDate.trim().slice(0, 20),
      examTime: input.examTime.trim().slice(0, 20),
      hall: input.hall.trim().slice(0, 60),
      syllabus: input.syllabus.trim().slice(0, 600),
      createdByUid: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `exams/${id}`);
  }
}

export async function deleteExamFirestore(examId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'exams', examId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `exams/${examId}`);
  }
}

// ---------- Notices CRUD & Broadcast ----------
export async function addNoticeFirestore(input: {
  studentId: string;
  title: string;
  body: string;
  priority: NoticePriority;
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('يرجى تسجيل الدخول أولاً.');
  const id = createSafeId('ntc');
  try {
    await setDoc(doc(db, 'notices', id), {
      id,
      schoolId: CANONICAL_SCHOOL_ID,
      studentId: input.studentId,
      title: input.title.trim().slice(0, 140),
      body: input.body.trim().slice(0, 2000),
      priority: input.priority,
      isRead: false,
      createdByUid: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `notices/${id}`);
  }
}

export async function broadcastNoticeFirestore(input: {
  targetStudentIds: string[];
  title: string;
  body: string;
  priority: NoticePriority;
}): Promise<number> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('يرجى تسجيل الدخول أولاً.');
  const ids = Array.from(new Set(input.targetStudentIds.filter(Boolean)));
  const broadcastId = ids.length > 1 ? createSafeId('brd') : '';
  for (let i = 0; i < ids.length; i += 350) {
    const batch = writeBatch(db);
    for (const studentId of ids.slice(i, i + 350)) {
      const id = createSafeId('ntc');
      batch.set(doc(db, 'notices', id), {
        id,
        schoolId: CANONICAL_SCHOOL_ID,
        studentId,
        ...(broadcastId ? { broadcastId } : {}),
        title: input.title.trim().slice(0, 140),
        body: input.body.trim().slice(0, 2000),
        priority: input.priority,
        isRead: false,
        hiddenByStudent: false,
        hiddenByAdmin: false,
        createdByUid: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'notices');
    }
  }
  return ids.length;
}

export async function markNoticeReadFirestore(noticeId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notices', noticeId), {
      isRead: true,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `notices/${noticeId}`);
  }
}

export async function hideNoticeForStudentFirestore(noticeId: string): Promise<void> {
  try {
    await runWithTokenRefreshRetry(() =>
      updateDoc(doc(db, 'notices', noticeId), {
        hiddenByStudent: true,
        updatedAt: serverTimestamp(),
      })
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `notices/${noticeId}`);
  }
}

export async function hideNoticeForAdminFirestore(noticeId: string): Promise<void> {
  try {
    await runWithTokenRefreshRetry(() =>
      updateDoc(doc(db, 'notices', noticeId), {
        hiddenByAdmin: true,
        updatedAt: serverTimestamp(),
      })
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `notices/${noticeId}`);
  }
}

export async function deleteNoticeFirestore(noticeId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'notices', noticeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `notices/${noticeId}`);
  }
}

export async function deleteNoticeForEveryoneFirestore(
  noticeId: string,
  broadcastId?: string
): Promise<number> {
  try {
    if (broadcastId && /^[a-zA-Z0-9_-]{1,128}$/.test(broadcastId)) {
      const snap = await runWithTokenRefreshRetry(() =>
        getDocs(query(collection(db, 'notices'), where('broadcastId', '==', broadcastId), limit(500)))
      );
      if (!snap.empty) {
        for (let i = 0; i < snap.docs.length; i += 350) {
          const batch = writeBatch(db);
          for (const d of snap.docs.slice(i, i + 350)) {
            batch.delete(d.ref);
          }
          await runWithTokenRefreshRetry(() => batch.commit());
        }
        return snap.size;
      }
    }
    await runWithTokenRefreshRetry(() => deleteDoc(doc(db, 'notices', noticeId)));
    return 1;
  } catch (err) {
    return await handleAdminWriteError(err, OperationType.DELETE, `notices/${noticeId}`);
  }
}

// ---------- School Files & Schedule Images CRUD ----------
export async function uploadSchoolFileFirestore(input: {
  targetScope: FileTargetScope;
  targetGrade: string;
  targetSection: string;
  targetStudentId: string | null;
  title: string;
  description: string;
  originalName: string;
  mimeType: string;
  fileSize: number;
  dataBase64: string;
}): Promise<void> {
  const docId = createSafeId('fil');
  await uploadChunkedPayload({
    parentCollection: 'schoolFiles',
    docId,
    dataBase64: input.dataBase64,
    metadata: {
      schoolId: CANONICAL_SCHOOL_ID,
      targetScope: input.targetScope,
      targetGrade: input.targetGrade.trim().slice(0, 60),
      targetSection: input.targetSection.trim().slice(0, 30),
      targetStudentId: (input.targetStudentId ?? '').slice(0, 128),
      title: input.title.trim().slice(0, 160),
      description: input.description.trim().slice(0, 600),
      originalName: input.originalName.trim().slice(0, 200),
      mimeType: input.mimeType.trim().slice(0, 120),
      fileSize: input.fileSize,
    },
  });
}

export async function deleteSchoolFileFirestore(fileId: string): Promise<void> {
  try {
    const chunksSnap = await getDocs(query(collection(db, 'schoolFiles', fileId, 'chunks'), limit(40)));
    const batch = writeBatch(db);
    for (const c of chunksSnap.docs) batch.delete(c.ref);
    batch.delete(doc(db, 'schoolFiles', fileId));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `schoolFiles/${fileId}`);
  }
}

export async function uploadScheduleImageFirestore(input: {
  targetScope: FileTargetScope;
  targetGrade: string;
  targetSection: string;
  targetStudentId: string | null;
  title: string;
  originalName: string;
  mimeType: string;
  fileSize: number;
  dataBase64: string;
}): Promise<void> {
  const docId = createSafeId('schimg');
  await uploadChunkedPayload({
    parentCollection: 'scheduleImages',
    docId,
    dataBase64: input.dataBase64,
    metadata: {
      schoolId: CANONICAL_SCHOOL_ID,
      targetScope: input.targetScope,
      targetGrade: input.targetGrade.trim().slice(0, 60),
      targetSection: input.targetSection.trim().slice(0, 30),
      targetStudentId: (input.targetStudentId ?? '').slice(0, 128),
      title: input.title.trim().slice(0, 160),
      originalName: input.originalName.trim().slice(0, 200),
      mimeType: input.mimeType.trim().slice(0, 60),
      fileSize: input.fileSize,
    },
  });
}

export async function deleteScheduleImageFirestore(imageId: string): Promise<void> {
  try {
    const chunksSnap = await getDocs(
      query(collection(db, 'scheduleImages', imageId, 'chunks'), limit(40))
    );
    const batch = writeBatch(db);
    for (const c of chunksSnap.docs) batch.delete(c.ref);
    batch.delete(doc(db, 'scheduleImages', imageId));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `scheduleImages/${imageId}`);
  }
}

// ---------- Direct Messaging ----------
export async function sendStudentDirectMessageFirestore(input: {
  student: StudentProfile;
  recipient: SchoolContactAdmin;
  subject: string;
  body: string;
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('يرجى تسجيل الدخول أولاً.');
  const id = createSafeId('msg');
  try {
    await setDoc(doc(db, 'directMessages', id), {
      id,
      schoolId: CANONICAL_SCHOOL_ID,
      studentId: input.student.id,
      studentFullName: input.student.fullName.slice(0, 80),
      studentGradeLevel: input.student.gradeLevel.slice(0, 60),
      studentSection: (input.student.section || 'شعبة أ').slice(0, 30),
      recipientAdminId: input.recipient.id,
      recipientAdminName: input.recipient.displayName.slice(0, 80),
      recipientAdminRole: input.recipient.roleLevel,
      senderRole: 'student',
      senderAdminId: '',
      senderDisplayName: input.student.fullName.slice(0, 80),
      subject: input.subject.trim().slice(0, 80),
      body: input.body.trim().slice(0, 2000),
      isReadByAdmin: false,
      isReadByStudent: true,
      createdByUid: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `directMessages/${id}`);
  }
}

export async function replyAdminDirectMessageFirestore(input: {
  adminId: string;
  adminDisplayName: string;
  adminRoleLevel: AdminRoleLevel;
  student: Pick<StudentProfile, 'id' | 'fullName' | 'gradeLevel' | 'section'>;
  subject: string;
  body: string;
  attachment?: DirectMessageAttachmentPayload | null;
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('يرجى تسجيل الدخول أولاً.');
  const id = createSafeId('msg');
  const trimmedBody = input.body.trim().slice(0, 2000);
  const effectiveBody =
    trimmedBody.length >= 2
      ? trimmedBody
      : input.attachment
      ? 'مرفق من الإدارة'
      : trimmedBody;
  try {
    await setDoc(doc(db, 'directMessages', id), {
      id,
      schoolId: CANONICAL_SCHOOL_ID,
      studentId: input.student.id,
      studentFullName: input.student.fullName.slice(0, 80),
      studentGradeLevel: input.student.gradeLevel.slice(0, 60),
      studentSection: (input.student.section || 'شعبة أ').slice(0, 30),
      recipientAdminId: input.adminId,
      recipientAdminName: input.adminDisplayName.slice(0, 80),
      recipientAdminRole: input.adminRoleLevel,
      senderRole: 'admin',
      senderAdminId: uid,
      senderDisplayName: input.adminDisplayName.slice(0, 80),
      subject: input.subject.trim().slice(0, 80),
      body: effectiveBody,
      ...(input.attachment
        ? {
            attachmentName: input.attachment.name.slice(0, 200),
            attachmentMimeType: input.attachment.mimeType.slice(0, 120),
            attachmentSize: input.attachment.size,
            attachmentDataBase64: input.attachment.dataBase64,
          }
        : {}),
      isReadByAdmin: true,
      isReadByStudent: false,
      createdByUid: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `directMessages/${id}`);
  }
}

export async function markStudentMessagesReadFirestore(messages: DirectMessageItem[]): Promise<void> {
  const unread = messages.filter((m) => !m.isReadByStudent && !m.hiddenByStudent);
  if (unread.length === 0) return;
  // Per-document update prevents a single legacy/edge record from rolling back the entire batch and blinking badges.
  await Promise.allSettled(
    unread.slice(0, 200).map((m) =>
      updateDoc(doc(db, 'directMessages', m.id), {
        isReadByStudent: true,
        updatedAt: serverTimestamp(),
      })
    )
  );
}

export async function markAdminMessagesReadFirestore(
  messages: DirectMessageItem[],
  studentId?: string
): Promise<void> {
  const unread = messages.filter(
    (m) => !m.isReadByAdmin && (!studentId || m.studentId === studentId)
  );
  if (unread.length === 0) return;
  await Promise.allSettled(
    unread.slice(0, 200).map((m) =>
      updateDoc(doc(db, 'directMessages', m.id), {
        isReadByAdmin: true,
        updatedAt: serverTimestamp(),
      })
    )
  );
}

export async function deleteDirectMessageForeverFirestore(
  messageId: string,
  options?: { isStudentUnsend?: boolean }
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'directMessages', messageId));
  } catch (err) {
    const raw = err instanceof Error ? err.message : String(err ?? '');
    if (options?.isStudentUnsend && /permission|PERMISSION_DENIED/i.test(raw)) {
      throw new Error(
        'قام المشرف أو الإدارة بقراءة هذه الرسالة للتو، لذلك لا يمكن إلغاء إرسالها للطرفين؛ يمكنكِ استخدام «حذف لدي فقط» لإزالتها من سجلّكِ.'
      );
    }
    handleFirestoreError(err, OperationType.DELETE, `directMessages/${messageId}`);
  }
}

export async function hideDirectMessageForStudentFirestore(messageId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'directMessages', messageId), {
      hiddenByStudent: true,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `directMessages/${messageId}`);
  }
}

// ---------- Admin / Supervisor / School Management ----------
export async function updateOwnAdminDisplayNameFirestore(
  adminId: string,
  displayName: string
): Promise<void> {
  const cleanName = displayName.trim().slice(0, 80);
  if (cleanName.length < 2) throw new Error('يرجى إدخال اسم المشرف (حرفان على الأقل).');
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'admins', adminId), {
      displayName: cleanName,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'schoolContacts', adminId), {
      displayName: cleanName,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `admins/${adminId}`);
  }
}

export async function inviteSchoolAdminFirestore(input: {
  email?: string;
  username?: string;
  accessCode?: string;
  displayName: string;
  roleLevel: 'director' | 'supervisor';
  subjects?: string[];
}): Promise<{ adminId: string; username?: string; accessCode?: string; email?: string }> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('يرجى تسجيل الدخول أولاً.');
  const email = normalizeEmail(input.email);
  const cleanUser = (input.username ?? '').trim();
  const cleanCode = (input.accessCode ?? '').trim();

  if (email && !email.includes('@')) {
    throw new Error('يرجى إدخال بريد إلكتروني صحيح أو ترك الحقل فارغاً.');
  }
  if ((cleanUser && !cleanCode) || (!cleanUser && cleanCode)) {
    throw new Error('للدخول باسم المستخدم وكلمة المرور يجب ملء الحقلين معاً.');
  }
  if (cleanUser) {
    if (cleanUser.length < 3 || cleanUser.length > 32 || !/^[a-zA-Z0-9._-]+$/.test(cleanUser)) {
      throw new Error('اسم المستخدم الإداري يجب أن يكون بالإنكليزية (3 أحرف فأكثر: أحرف/أرقام/._-).');
    }
    if (cleanCode.length < 4 || cleanCode.length > 64) {
      throw new Error('كلمة المرور الإدارية يجب أن تكون 4 أحرف على الأقل.');
    }
  }
  if (!email && !cleanUser) {
    throw new Error('يرجى إدخال اسم المستخدم وكلمة المرور أو البريد الإلكتروني (أو كليهما).');
  }

  const displayName = input.displayName.trim().slice(0, 80);
  if (displayName.length < 2) {
    throw new Error('يرجى إدخال اسم المشرف أو المدير.');
  }

  if (cleanUser) {
    const credentialIndex = await fetchSchoolCredentialIndexFirestore();
    const userConflict = findUsernameConflicts(cleanUser, credentialIndex);
    if (userConflict.exactMatch) {
      const alert = buildUsernameConflictAlert(userConflict);
      throw new Error(alert?.text || 'اسم المستخدم الإداري مستخدم مسبقاً.');
    }
  }

  const subjects = (input.subjects ?? []).map((s) => s.trim().slice(0, 80)).filter(Boolean).slice(0, 20);
  const adminId = createSafeId('adm');
  const codeInviteId = cleanUser && cleanCode ? sha256HexSync(`admincode:${cleanUser.toLowerCase()}:${cleanCode}`) : '';
  const emailInviteId = email ? sha256HexSync(`admin:${email}`) : '';
  const primaryInviteRefId = emailInviteId || codeInviteId || 'direct';

  const batch = writeBatch(db);
  batch.set(doc(db, 'admins', adminId), {
    id: adminId,
    schoolId: CANONICAL_SCHOOL_ID,
    schoolName: CANONICAL_SCHOOL_NAME,
    email,
    username: cleanUser.slice(0, 32),
    accessCode: cleanCode.slice(0, 64),
    claimId: codeInviteId,
    displayName,
    roleLevel: input.roleLevel,
    isPrimary: false,
    subjects,
    active: true,
    inviteId: primaryInviteRefId,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'schoolContacts', adminId), {
    id: adminId,
    schoolId: CANONICAL_SCHOOL_ID,
    displayName,
    roleLevel: input.roleLevel,
    isPrimary: false,
    subjects,
    active: true,
    updatedAt: serverTimestamp(),
  });

  if (codeInviteId) {
    batch.set(doc(db, 'adminInvites', codeInviteId), {
      id: codeInviteId,
      schoolId: CANONICAL_SCHOOL_ID,
      schoolName: CANONICAL_SCHOOL_NAME,
      email: '',
      displayName,
      roleLevel: input.roleLevel,
      subjects,
      inviteType: 'code',
      targetAdminId: adminId,
      status: 'pending',
      claimedByUid: '',
      createdByUid: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  if (emailInviteId) {
    batch.set(doc(db, 'adminInvites', emailInviteId), {
      id: emailInviteId,
      schoolId: CANONICAL_SCHOOL_ID,
      schoolName: CANONICAL_SCHOOL_NAME,
      email,
      displayName,
      roleLevel: input.roleLevel,
      subjects,
      inviteType: 'email',
      targetAdminId: adminId,
      status: 'pending',
      claimedByUid: '',
      createdByUid: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `admins/${adminId}`);
  }

  return {
    adminId,
    username: cleanUser || undefined,
    accessCode: cleanCode || undefined,
    email: email || undefined,
  };
}

export async function updateAdminCredentialsFirestore(input: {
  targetAdminId: string;
  displayName?: string;
  email?: string;
  username?: string;
  accessCode?: string;
  roleLevel?: 'director' | 'supervisor';
  subjects?: string[];
  active?: boolean;
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('يرجى تسجيل الدخول أولاً.');

  let snapData: DocumentData | null = null;
  try {
    const snap = await getDoc(doc(db, 'admins', input.targetAdminId));
    if (snap.exists()) snapData = snap.data();
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `admins/${input.targetAdminId}`);
  }
  if (!snapData) throw new Error('تعذر العثور على الحساب الإداري.');

  const isPrimaryTarget = Boolean(snapData.isPrimary) && snapData.roleLevel === 'primary';
  const nextDisplayName = (input.displayName ?? String(snapData.displayName || '')).trim().slice(0, 80);
  if (nextDisplayName.length < 2) {
    throw new Error('يرجى إدخال الاسم الإداري (حرفان على الأقل).');
  }

  const nextSubjects =
    input.subjects !== undefined
      ? input.subjects.map((s) => s.trim().slice(0, 80)).filter(Boolean).slice(0, 20)
      : Array.isArray(snapData.subjects)
      ? snapData.subjects.map(String)
      : [];

  const nextRoleLevel: AdminRoleLevel = isPrimaryTarget
    ? 'primary'
    : input.roleLevel ?? (snapData.roleLevel === 'director' ? 'director' : 'supervisor');
  const nextActive = isPrimaryTarget ? true : input.active ?? (snapData.active !== false);

  const oldEmail = normalizeEmail(String(snapData.email || ''));
  const nextEmail =
    input.email !== undefined && !isPrimaryTarget ? normalizeEmail(input.email) : oldEmail;
  if (nextEmail && !nextEmail.includes('@')) {
    throw new Error('يرجى إدخال بريد إلكتروني صحيح أو ترك الحقل فارغاً.');
  }

  const oldClaimId = String(snapData.claimId || '');
  const nextUsername =
    input.username !== undefined ? input.username.trim() : String(snapData.username || '').trim();
  const nextAccessCode =
    input.accessCode !== undefined ? input.accessCode.trim() : String(snapData.accessCode || '').trim();

  if ((nextUsername && !nextAccessCode) || (!nextUsername && nextAccessCode)) {
    throw new Error('يجب إدخال اسم المستخدم وكلمة المرور معاً.');
  }
  if (nextUsername) {
    if (nextUsername.length < 3 || nextUsername.length > 32 || !/^[a-zA-Z0-9._-]+$/.test(nextUsername)) {
      throw new Error('اسم المستخدم يجب أن يكون بالإنكليزية (3 أحرف فأكثر: أحرف/أرقام/._-).');
    }
    if (nextAccessCode.length < 4 || nextAccessCode.length > 64) {
      throw new Error('كلمة المرور يجب أن تكون 4 أحرف على الأقل.');
    }
  }
  if (!isPrimaryTarget && !nextEmail && !nextUsername) {
    throw new Error('يجب توفير وسيلة دخول واحدة على الأقل (اسم مستخدم وكلمة مرور أو البريد الإلكتروني).');
  }

  if (nextUsername) {
    const credentialIndex = await fetchSchoolCredentialIndexFirestore();
    const userConflict = findUsernameConflicts(nextUsername, credentialIndex, input.targetAdminId);
    if (userConflict.exactMatch) {
      const alert = buildUsernameConflictAlert(userConflict);
      throw new Error(alert?.text || 'اسم المستخدم الإداري مستخدم مسبقاً.');
    }
  }

  const nextClaimId =
    nextUsername && nextAccessCode
      ? sha256HexSync(`admincode:${nextUsername.toLowerCase()}:${nextAccessCode}`)
      : '';

  const batch = writeBatch(db);
  batch.update(doc(db, 'admins', input.targetAdminId), {
    displayName: nextDisplayName,
    email: nextEmail,
    username: nextUsername.slice(0, 32),
    accessCode: nextAccessCode.slice(0, 64),
    claimId: nextClaimId,
    roleLevel: nextRoleLevel,
    subjects: nextSubjects,
    active: nextActive,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'schoolContacts', input.targetAdminId), {
    displayName: nextDisplayName,
    roleLevel: nextRoleLevel,
    subjects: nextSubjects,
    active: nextActive,
    updatedAt: serverTimestamp(),
  });

  if (oldClaimId && oldClaimId !== nextClaimId) {
    batch.delete(doc(db, 'adminInvites', oldClaimId));
  }
  if (nextClaimId) {
    batch.set(doc(db, 'adminInvites', nextClaimId), {
      id: nextClaimId,
      schoolId: CANONICAL_SCHOOL_ID,
      schoolName: CANONICAL_SCHOOL_NAME,
      email: '',
      displayName: nextDisplayName,
      roleLevel: nextRoleLevel,
      subjects: nextSubjects,
      inviteType: 'code',
      targetAdminId: input.targetAdminId,
      status: 'pending',
      claimedByUid: '',
      createdByUid: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  if (!isPrimaryTarget && oldEmail !== nextEmail) {
    if (oldEmail) {
      batch.delete(doc(db, 'adminInvites', sha256HexSync(`admin:${oldEmail}`)));
    }
    if (nextEmail) {
      const emailInviteId = sha256HexSync(`admin:${nextEmail}`);
      batch.set(doc(db, 'adminInvites', emailInviteId), {
        id: emailInviteId,
        schoolId: CANONICAL_SCHOOL_ID,
        schoolName: CANONICAL_SCHOOL_NAME,
        email: nextEmail,
        displayName: nextDisplayName,
        roleLevel: nextRoleLevel,
        subjects: nextSubjects,
        inviteType: 'email',
        targetAdminId: input.targetAdminId,
        status: 'pending',
        claimedByUid: '',
        createdByUid: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `admins/${input.targetAdminId}`);
  }
}

export async function transferPrimaryAdminEmailFirestore(input: {
  newEmail: string;
  currentAdminId: string;
  revokePreviousAccess: boolean;
}): Promise<{ newEmail: string }> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('يرجى تسجيل الدخول أولاً.');

  const cleanNewEmail = normalizeEmail(input.newEmail);
  if (!cleanNewEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanNewEmail)) {
    throw new Error('يرجى إدخال بريد إلكتروني صحيح (Google أو Apple) للتحويل إليه.');
  }

  const schoolRef = doc(db, 'schools', CANONICAL_SCHOOL_ID);
  let currentConfiguredEmail = PRIMARY_ADMIN_EMAIL;
  let schoolExists = false;
  try {
    const snap = await getDoc(schoolRef);
    if (snap.exists()) {
      schoolExists = true;
      const cfg = normalizeEmail(String(snap.data().primaryAdminEmail || ''));
      if (cfg) currentConfiguredEmail = cfg;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `schools/${CANONICAL_SCHOOL_ID}`);
  }

  if (cleanNewEmail === currentConfiguredEmail) {
    throw new Error('البريد المدخل هو نفسه البريد الرئيسي المرتبط حالياً.');
  }

  let currentAdminData: DocumentData | null = null;
  try {
    const admSnap = await getDoc(doc(db, 'admins', input.currentAdminId));
    if (admSnap.exists()) currentAdminData = admSnap.data();
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `admins/${input.currentAdminId}`);
  }

  const batch = writeBatch(db);
  if (schoolExists) {
    batch.update(schoolRef, {
      primaryAdminEmail: cleanNewEmail,
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.set(schoolRef, {
      id: CANONICAL_SCHOOL_ID,
      name: CANONICAL_SCHOOL_NAME,
      primaryAdminEmail: cleanNewEmail,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  if (currentAdminData) {
    const oldClaimId = String(currentAdminData.claimId || '');
    if (input.revokePreviousAccess) {
      batch.update(doc(db, 'admins', input.currentAdminId), {
        isPrimary: false,
        roleLevel: 'director',
        active: false,
        claimId: '',
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'schoolContacts', input.currentAdminId), {
        isPrimary: false,
        roleLevel: 'director',
        active: false,
        updatedAt: serverTimestamp(),
      });
      if (oldClaimId) {
        batch.delete(doc(db, 'adminInvites', oldClaimId));
      }
    } else {
      batch.update(doc(db, 'admins', input.currentAdminId), {
        isPrimary: false,
        roleLevel: 'director',
        active: true,
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'schoolContacts', input.currentAdminId), {
        isPrimary: false,
        roleLevel: 'director',
        active: true,
        updatedAt: serverTimestamp(),
      });
    }
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `schools/${CANONICAL_SCHOOL_ID}`);
  }

  return { newEmail: cleanNewEmail };
}

export async function deleteAdminInviteFirestore(inviteId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'adminInvites', inviteId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `adminInvites/${inviteId}`);
  }
}

export async function deleteAdminAccountFirestore(adminId: string): Promise<void> {
  let snapData: DocumentData | null = null;
  try {
    const snap = await getDoc(doc(db, 'admins', adminId));
    if (snap.exists()) snapData = snap.data();
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `admins/${adminId}`);
  }

  const batch = writeBatch(db);
  batch.delete(doc(db, 'admins', adminId));
  batch.delete(doc(db, 'schoolContacts', adminId));
  batch.delete(doc(db, 'users', adminId));
  if (snapData) {
    const claimId = String(snapData.claimId || '');
    const email = normalizeEmail(String(snapData.email || ''));
    if (claimId) batch.delete(doc(db, 'adminInvites', claimId));
    if (email) batch.delete(doc(db, 'adminInvites', sha256HexSync(`admin:${email}`)));
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `admins/${adminId}`);
  }
}

// ---------- Student Birthday Profile & Public Birthday Wishes ----------
function mapBirthdayCelebrationDoc(id: string, d: DocumentData): BirthdayCelebrationItem {
  return {
    id,
    studentId: String(d.studentId || id),
    schoolId: String(d.schoolId || CANONICAL_SCHOOL_ID),
    fullName: String(d.fullName || ''),
    gradeLevel: String(d.gradeLevel || ''),
    section: String(d.section || ''),
    birthMonth: Number(d.birthMonth ?? 1),
    birthDay: Number(d.birthDay ?? 1),
    zodiacSign: String(d.zodiacSign || ''),
    isPublic: Boolean(d.isPublic),
    updatedAt: tsToIso(d.updatedAt),
  };
}

function mapBirthdayGreetingDoc(id: string, d: DocumentData): BirthdayGreetingItem {
  const parentGreetingId =
    typeof d.parentGreetingId === 'string' && d.parentGreetingId.trim()
      ? d.parentGreetingId.trim()
      : undefined;
  const replyToSenderName =
    typeof d.replyToSenderName === 'string' && d.replyToSenderName.trim()
      ? d.replyToSenderName.trim()
      : undefined;
  const replyToMessage =
    typeof d.replyToMessage === 'string' && d.replyToMessage.trim()
      ? d.replyToMessage.trim()
      : undefined;
  return {
    id,
    schoolId: String(d.schoolId || CANONICAL_SCHOOL_ID),
    targetStudentId: String(d.targetStudentId || ''),
    parentGreetingId,
    replyToSenderName,
    replyToMessage,
    senderUid: String(d.senderUid || ''),
    senderRole: d.senderRole === 'admin' ? 'admin' : 'student',
    senderName: String(d.senderName || ''),
    senderGradeInfo: String(d.senderGradeInfo || ''),
    message: String(d.message || ''),
    celebrationYear: Number(d.celebrationYear ?? new Date().getFullYear()),
    createdAt: tsToIso(d.createdAt),
  };
}

export async function updateOwnStudentBirthdayProfileFirestore(input: {
  studentId: string;
  schoolId?: string | null;
  fullName: string;
  gradeLevel: string;
  section: string;
  birthDate: string;
  birthdayPublic: boolean;
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('يرجى تسجيل الدخول أولاً.');

  const cleanBirthDate = input.birthDate.trim();
  let parsedParts: { year: number; month: number; day: number } | null = null;
  if (cleanBirthDate.length > 0) {
    parsedParts = parseBirthDateParts(cleanBirthDate);
    if (!parsedParts) {
      throw new Error('تاريخ الميلاد المحدد غير صحيح. يرجى اختيار اليوم والشهر والسنة بدقة.');
    }
  }

  const nextPublic = Boolean(parsedParts && input.birthdayPublic);
  const rawSchoolId = (input.schoolId || CANONICAL_SCHOOL_ID).trim().slice(0, 64);
  const safeSchoolId = /^[a-zA-Z0-9_-]{1,128}$/.test(rawSchoolId)
    ? rawSchoolId
    : CANONICAL_SCHOOL_ID;
  const trimmedName = input.fullName.trim().slice(0, 80);
  const safeFullName = trimmedName.length >= 2 ? trimmedName : 'طالبة المتفوقات';
  const safeGradeLevel = input.gradeLevel.trim().slice(0, 60) || 'غير محدد';
  const safeSection = input.section.trim().slice(0, 30) || 'شعبة أ';

  try {
    await updateDoc(doc(db, 'students', input.studentId), {
      birthDate: cleanBirthDate,
      birthdayPublic: nextPublic,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `students/${input.studentId}`);
  }

  const celebrationRef = doc(db, 'birthdayCelebrations', input.studentId);
  if (parsedParts && nextPublic) {
    const zodiac = getZodiacSignFromDayMonth(parsedParts.month, parsedParts.day);
    let targetSchoolId = safeSchoolId;
    try {
      const existingSnap = await getDoc(celebrationRef).catch(() => null);
      if (existingSnap && existingSnap.exists()) {
        const existingSchoolId = String(existingSnap.data().schoolId || '').trim();
        if (existingSchoolId && /^[a-zA-Z0-9_-]{1,128}$/.test(existingSchoolId)) {
          targetSchoolId = existingSchoolId;
        }
        await updateDoc(celebrationRef, {
          fullName: safeFullName,
          gradeLevel: safeGradeLevel,
          section: safeSection,
          birthMonth: parsedParts.month,
          birthDay: parsedParts.day,
          zodiacSign: zodiac ? zodiac.arabicName.slice(0, 40) : '',
          isPublic: true,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(celebrationRef, {
          id: input.studentId,
          studentId: input.studentId,
          schoolId: targetSchoolId,
          fullName: safeFullName,
          gradeLevel: safeGradeLevel,
          section: safeSection,
          birthMonth: parsedParts.month,
          birthDay: parsedParts.day,
          zodiacSign: zodiac ? zodiac.arabicName.slice(0, 40) : '',
          isPublic: true,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `birthdayCelebrations/${input.studentId}`);
    }
  } else {
    try {
      const existingSnap = await getDoc(celebrationRef).catch(() => null);
      if (existingSnap && existingSnap.exists()) {
        await deleteDoc(celebrationRef);
      }
    } catch {
      // Non-fatal if already removed or inaccessible
    }
  }
}

export function subscribePublicBirthdayCelebrationsFirestore(
  onUpdate: (items: BirthdayCelebrationItem[]) => void,
  onError?: (err: Error) => void
): () => void {
  return onSnapshot(
    query(collection(db, 'birthdayCelebrations'), where('isPublic', '==', true), limit(300)),
    (snap) => {
      onUpdate(snap.docs.map((d) => mapBirthdayCelebrationDoc(d.id, d.data())));
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, 'birthdayCelebrations');
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeBirthdayGreetingsFirestore(
  targetStudentId: string,
  onUpdate: (items: BirthdayGreetingItem[]) => void,
  onError?: (err: Error) => void
): () => void {
  if (!targetStudentId) {
    onUpdate([]);
    return () => {};
  }
  return onSnapshot(
    query(collection(db, 'birthdayCelebrations', targetStudentId, 'greetings'), limit(200)),
    (snap) => {
      const mapped = snap.docs
        .map((d) => mapBirthdayGreetingDoc(d.id, d.data()))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onUpdate(mapped);
    },
    (err) => {
      try {
        handleFirestoreError(
          err,
          OperationType.LIST,
          `birthdayCelebrations/${targetStudentId}/greetings`
        );
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function sendBirthdayGreetingFirestore(input: {
  targetStudentId: string;
  schoolId?: string | null;
  senderRole: 'student' | 'admin';
  senderName: string;
  senderGradeInfo: string;
  message: string;
  celebrationYear?: number;
  parentGreetingId?: string;
  replyToSenderName?: string;
  replyToMessage?: string;
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('يرجى تسجيل الدخول أولاً.');
  const msgErr = validateBirthdayGreetingMessage(input.message);
  if (msgErr) throw new Error(msgErr);

  const greetingId = createSafeId('bday');
  const year =
    input.celebrationYear && Number.isInteger(input.celebrationYear)
      ? Math.min(2100, Math.max(2020, input.celebrationYear))
      : new Date().getFullYear();

  const parentGreetingId = (input.parentGreetingId ?? '').trim().slice(0, 128);
  const replyPayload: Record<string, unknown> = parentGreetingId
    ? {
        parentGreetingId,
        replyToSenderName: (input.replyToSenderName ?? '').trim().slice(0, 80),
        replyToMessage: (input.replyToMessage ?? '').trim().slice(0, 140),
      }
    : {};

  try {
    await setDoc(
      doc(db, 'birthdayCelebrations', input.targetStudentId, 'greetings', greetingId),
      {
        id: greetingId,
        schoolId: (input.schoolId || CANONICAL_SCHOOL_ID).slice(0, 64),
        targetStudentId: input.targetStudentId,
        ...replyPayload,
        senderUid: uid,
        senderRole: input.senderRole,
        senderName: input.senderName.trim().slice(0, 80) || 'مستخدم البوابة',
        senderGradeInfo: input.senderGradeInfo.trim().slice(0, 80),
        message: input.message.trim().slice(0, 300),
        celebrationYear: year,
        createdAt: serverTimestamp(),
      }
    );
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.CREATE,
      `birthdayCelebrations/${input.targetStudentId}/greetings/${greetingId}`
    );
  }
}

export async function deleteBirthdayGreetingFirestore(
  targetStudentId: string,
  greetingId: string
): Promise<void> {
  try {
    await deleteDoc(
      doc(db, 'birthdayCelebrations', targetStudentId, 'greetings', greetingId)
    );
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.DELETE,
      `birthdayCelebrations/${targetStudentId}/greetings/${greetingId}`
    );
  }
}

// ---------- Public School Branding, Social Contact Links & OTA Release Config ----------
function mapPublicSchoolConfigDoc(data: DocumentData | undefined): PublicSchoolConfig {
  const fallback = getDefaultPublicSchoolConfig();
  if (!data) return fallback;

  const supervisorCredit =
    typeof data.supervisorCredit === 'string' && data.supervisorCredit.trim().length > 0
      ? data.supervisorCredit.trim().slice(0, 160)
      : fallback.supervisorCredit;
  const preparerCredit =
    typeof data.preparerCredit === 'string' && data.preparerCredit.trim().length > 0
      ? data.preparerCredit.trim().slice(0, 160)
      : fallback.preparerCredit;

  const hasContactLinksField = Array.isArray(data.contactLinks);
  const contactLinks = hasContactLinksField
    ? sanitizeContactLinks(data.contactLinks as Partial<SocialContactLink>[])
    : fallback.contactLinks;

  const rawCode = Number(data.releaseVersionCode);
  const releaseVersionCode =
    Number.isFinite(rawCode) && rawCode >= 1
      ? Math.min(1000000, Math.floor(rawCode))
      : APP_BUNDLED_RELEASE_CODE;

  const releaseVersionLabel =
    typeof data.releaseVersionLabel === 'string' && data.releaseVersionLabel.trim().length > 0
      ? data.releaseVersionLabel.trim().slice(0, 32)
      : fallback.releaseVersionLabel;

  const apkUrl =
    typeof data.apkDownloadUrl === 'string' ? sanitizeHttpsSocialUrl(data.apkDownloadUrl) ?? '' : '';
  const iosUrl =
    typeof data.iosDownloadUrl === 'string' ? sanitizeHttpsSocialUrl(data.iosDownloadUrl) ?? '' : '';

  return {
    id: PUBLIC_SCHOOL_CONFIG_DOC_ID,
    supervisorCredit,
    preparerCredit,
    contactLinks,
    releaseVersionCode,
    releaseVersionLabel,
    releaseTitle: typeof data.releaseTitle === 'string' ? data.releaseTitle.trim().slice(0, 120) : '',
    releaseNotes: typeof data.releaseNotes === 'string' ? data.releaseNotes.trim().slice(0, 600) : '',
    apkDownloadUrl: apkUrl,
    iosDownloadUrl: iosUrl,
    updatedAt: tsToIso(data.updatedAt),
  };
}

export async function fetchPublicSchoolConfigFirestore(): Promise<PublicSchoolConfig> {
  try {
    const snap = await getDoc(doc(db, 'publicConfig', PUBLIC_SCHOOL_CONFIG_DOC_ID));
    if (!snap.exists()) return getDefaultPublicSchoolConfig();
    return mapPublicSchoolConfigDoc(snap.data());
  } catch {
    return getDefaultPublicSchoolConfig();
  }
}

export function subscribePublicSchoolConfigFirestore(
  onUpdate: (config: PublicSchoolConfig) => void
): () => void {
  return onSnapshot(
    doc(db, 'publicConfig', PUBLIC_SCHOOL_CONFIG_DOC_ID),
    (snap) => {
      onUpdate(snap.exists() ? mapPublicSchoolConfigDoc(snap.data()) : getDefaultPublicSchoolConfig());
    },
    () => {
      onUpdate(getDefaultPublicSchoolConfig());
    }
  );
}

export async function savePublicSchoolBrandingFirestore(input: {
  supervisorCredit: string;
  preparerCredit: string;
  contactLinks: SocialContactLink[];
}): Promise<PublicSchoolConfig> {
  await verifyActiveAdminSessionFromServer();

  const supervisorCredit = input.supervisorCredit.trim().slice(0, 160);
  const preparerCredit = input.preparerCredit.trim().slice(0, 160);
  if (!supervisorCredit || !preparerCredit) {
    throw new Error('يرجى كتابة نص المشرف ونص الطالب قبل الحفظ.');
  }

  const sanitizedLinks = sanitizeContactLinks(input.contactLinks);
  const docRef = doc(db, 'publicConfig', PUBLIC_SCHOOL_CONFIG_DOC_ID);
  let existingSnap;
  try {
    existingSnap = await getDocFromServer(docRef);
  } catch (err) {
    if (isOfflineNetworkError(err)) {
      throw new Error('لا يوجد اتصال بالإنترنت حالياً، يرجى التحقق من الاتصال والمحاولة مرة أخرى.');
    }
    existingSnap = await getDoc(docRef).catch(() => null);
  }
  const current = existingSnap?.exists()
    ? mapPublicSchoolConfigDoc(existingSnap.data())
    : getDefaultPublicSchoolConfig();

  const payload = {
    supervisorCredit,
    preparerCredit,
    contactLinks: sanitizedLinks,
    releaseVersionCode: Math.min(1000000, Math.max(1, Math.floor(Number(current.releaseVersionCode) || 1))),
    releaseVersionLabel: String(current.releaseVersionLabel || '1.0.0').trim().slice(0, 32) || '1.0.0',
    releaseTitle: String(current.releaseTitle || '').trim().slice(0, 120),
    releaseNotes: String(current.releaseNotes || '').trim().slice(0, 600),
    apkDownloadUrl: current.apkDownloadUrl ? sanitizeHttpsSocialUrl(current.apkDownloadUrl) ?? '' : '',
    iosDownloadUrl: current.iosDownloadUrl ? sanitizeHttpsSocialUrl(current.iosDownloadUrl) ?? '' : '',
    updatedAt: serverTimestamp(),
  };

  const writeConfig = async (useFallbackTimestamp: boolean) => {
    const writePayload = {
      ...payload,
      updatedAt: useFallbackTimestamp ? Timestamp.now() : serverTimestamp(),
    };
    if (existingSnap?.exists()) {
      await updateDoc(docRef, writePayload);
    } else {
      await setDoc(docRef, {
        id: PUBLIC_SCHOOL_CONFIG_DOC_ID,
        ...writePayload,
      });
    }
  };

  try {
    try {
      await runWithTokenRefreshRetry(() => writeConfig(false));
    } catch (firstErr) {
      if (isPermissionDeniedError(firstErr)) {
        await runWithTokenRefreshRetry(() => writeConfig(true));
      } else {
        throw firstErr;
      }
    }
    return {
      ...current,
      supervisorCredit,
      preparerCredit,
      contactLinks: sanitizedLinks,
      updatedAt: new Date().toISOString(),
    };
  } catch (err) {
    return await handleAdminWriteError(
      err,
      OperationType.WRITE,
      `publicConfig/${PUBLIC_SCHOOL_CONFIG_DOC_ID}`
    );
  }
}

export async function publishPublicAppReleaseFirestore(input: {
  releaseVersionLabel: string;
  releaseTitle: string;
  releaseNotes: string;
  apkDownloadUrl?: string;
  iosDownloadUrl?: string;
}): Promise<PublicSchoolConfig> {
  await verifyActiveAdminSessionFromServer();

  const releaseVersionLabel = input.releaseVersionLabel.trim().slice(0, 32) || '1.0.1';
  const releaseTitle = input.releaseTitle.trim().slice(0, 120) || 'تحديث جديد متاح للبوابة';
  const releaseNotes = input.releaseNotes.trim().slice(0, 600);
  const rawApk = (input.apkDownloadUrl ?? '').trim();
  const rawIos = (input.iosDownloadUrl ?? '').trim();

  const apkDownloadUrl = rawApk ? sanitizeHttpsSocialUrl(rawApk) : '';
  if (rawApk && !apkDownloadUrl) {
    throw new Error('يرجى إدخال رابط تحميل أندرويد صحيح يبدأ بـ https://');
  }
  const iosDownloadUrl = rawIos ? sanitizeHttpsSocialUrl(rawIos) : '';
  if (rawIos && !iosDownloadUrl) {
    throw new Error('يرجى إدخال رابط تحميل آيفون صحيح يبدأ بـ https://');
  }

  const docRef = doc(db, 'publicConfig', PUBLIC_SCHOOL_CONFIG_DOC_ID);
  let existingSnap;
  try {
    existingSnap = await getDocFromServer(docRef);
  } catch (err) {
    if (isOfflineNetworkError(err)) {
      throw new Error('لا يوجد اتصال بالإنترنت حالياً، يرجى التحقق من الاتصال والمحاولة مرة أخرى.');
    }
    existingSnap = await getDoc(docRef).catch(() => null);
  }
  const current = existingSnap?.exists()
    ? mapPublicSchoolConfigDoc(existingSnap.data())
    : getDefaultPublicSchoolConfig();

  const parsedLabelCode = parseVersionCodeFromString(releaseVersionLabel);
  const nextVersionCode = Math.min(
    1000000,
    parsedLabelCode && parsedLabelCode >= 1
      ? Math.max(parsedLabelCode, current.releaseVersionCode)
      : Math.max(APP_BUNDLED_RELEASE_CODE + 1, current.releaseVersionCode + 1)
  );

  const payload = {
    supervisorCredit: current.supervisorCredit,
    preparerCredit: current.preparerCredit,
    contactLinks: sanitizeContactLinks(current.contactLinks),
    releaseVersionCode: nextVersionCode,
    releaseVersionLabel,
    releaseTitle,
    releaseNotes,
    apkDownloadUrl: apkDownloadUrl ?? '',
    iosDownloadUrl: iosDownloadUrl ?? '',
    updatedAt: serverTimestamp(),
  };

  const writeRelease = async (useFallbackTimestamp: boolean) => {
    const writePayload = {
      ...payload,
      updatedAt: useFallbackTimestamp ? Timestamp.now() : serverTimestamp(),
    };
    if (existingSnap?.exists()) {
      await updateDoc(docRef, writePayload);
    } else {
      await setDoc(docRef, {
        id: PUBLIC_SCHOOL_CONFIG_DOC_ID,
        ...writePayload,
      });
    }
  };

  try {
    try {
      await runWithTokenRefreshRetry(() => writeRelease(false));
    } catch (firstErr) {
      if (isPermissionDeniedError(firstErr)) {
        await runWithTokenRefreshRetry(() => writeRelease(true));
      } else {
        throw firstErr;
      }
    }
    return {
      ...current,
      ...payload,
      updatedAt: new Date().toISOString(),
    };
  } catch (err) {
    return await handleAdminWriteError(
      err,
      OperationType.WRITE,
      `publicConfig/${PUBLIC_SCHOOL_CONFIG_DOC_ID}`
    );
  }
}

// ---------- Admin-Uploaded Dynamic App Icon / Emblem ----------
function mapAppIconDoc(data: DocumentData | undefined): AppIconConfig | null {
  if (!data) return null;
  const mimeType = String(data.mimeType || '');
  const dataBase64 = String(data.dataBase64 || '');
  const iconHash = String(data.iconHash || '').trim();
  if (
    !['image/jpeg', 'image/png', 'image/webp'].includes(mimeType) ||
    dataBase64.length < 16 ||
    !iconHash
  ) {
    return null;
  }
  return {
    id: 'app_icon',
    mimeType: mimeType as AppIconConfig['mimeType'],
    dataBase64,
    iconHash,
    updatedByUid: typeof data.updatedByUid === 'string' ? data.updatedByUid : undefined,
    updatedAt: tsToIso(data.updatedAt),
  };
}

export async function fetchPublicAppIconFirestore(): Promise<AppIconConfig | null> {
  try {
    const snap = await getDoc(doc(db, 'publicConfig', PUBLIC_APP_ICON_DOC_ID));
    if (!snap.exists()) return null;
    return mapAppIconDoc(snap.data());
  } catch {
    return null;
  }
}

export function subscribePublicAppIconFirestore(
  onUpdate: (icon: AppIconConfig | null) => void
): () => void {
  return onSnapshot(
    doc(db, 'publicConfig', PUBLIC_APP_ICON_DOC_ID),
    (snap) => {
      onUpdate(snap.exists() ? mapAppIconDoc(snap.data()) : null);
    },
    () => {
      onUpdate(null);
    }
  );
}

export async function savePublicAppIconFirestore(input: {
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  dataBase64: string;
}): Promise<AppIconConfig> {
  const { authUid } = await verifyActiveAdminSessionFromServer();
  const cleanBase64 = input.dataBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '').trim();
  if (cleanBase64.length < 16 || cleanBase64.length > 500000) {
    throw new Error('حجم الصورة غير مناسب، يرجى اختيار صورة أصغر (أقل من 350 كيلوبايت).');
  }
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(input.mimeType)) {
    throw new Error('صيغة الصورة غير مدعومة، يرجى اختيار PNG أو JPG أو WEBP.');
  }
  const iconHash = sha256HexSync(`${input.mimeType}:${cleanBase64.slice(0, 128)}:${Date.now()}`).slice(0, 20);
  const docRef = doc(db, 'publicConfig', PUBLIC_APP_ICON_DOC_ID);
  try {
    await runWithTokenRefreshRetry(() =>
      setDoc(docRef, {
        id: PUBLIC_APP_ICON_DOC_ID,
        mimeType: input.mimeType,
        dataBase64: cleanBase64,
        iconHash,
        updatedByUid: authUid,
        updatedAt: serverTimestamp(),
      })
    );
    return {
      id: 'app_icon',
      mimeType: input.mimeType,
      dataBase64: cleanBase64,
      iconHash,
      updatedByUid: authUid,
      updatedAt: new Date().toISOString(),
    };
  } catch (err) {
    return await handleAdminWriteError(
      err,
      OperationType.WRITE,
      `publicConfig/${PUBLIC_APP_ICON_DOC_ID}`
    );
  }
}

export async function resetPublicAppIconFirestore(): Promise<void> {
  await verifyActiveAdminSessionFromServer();
  try {
    await runWithTokenRefreshRetry(() =>
      deleteDoc(doc(db, 'publicConfig', PUBLIC_APP_ICON_DOC_ID))
    );
  } catch (err) {
    await handleAdminWriteError(
      err,
      OperationType.DELETE,
      `publicConfig/${PUBLIC_APP_ICON_DOC_ID}`
    );
  }
}

export async function saveDevicePushTokenFirestore(input: {
  token: string;
  platform: 'android' | 'ios' | 'web';
  role: 'student' | 'admin';
  studentId?: string;
  adminId?: string;
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid || !isValidPushTokenValue(input.token)) return;
  const cleanToken = input.token.trim();
  const tokenId = buildPushTokenDocId(cleanToken);
  const studentId = input.role === 'student' ? String(input.studentId || '').trim().slice(0, 128) : '';
  const adminId = input.role === 'admin' ? String(input.adminId || '').trim().slice(0, 128) : '';
  if (input.role === 'student' && !studentId) return;

  const ref = doc(db, 'pushTokens', tokenId);
  try {
    const snap = await getDoc(ref);
    if (snap.exists() && snap.data().ownerUid === uid) {
      await updateDoc(ref, {
        role: input.role,
        studentId,
        adminId,
        platform: input.platform,
        token: cleanToken,
        updatedAt: serverTimestamp(),
      });
    } else if (!snap.exists()) {
      await setDoc(ref, {
        id: tokenId,
        ownerUid: uid,
        schoolId: CANONICAL_SCHOOL_ID,
        role: input.role,
        studentId,
        adminId,
        platform: input.platform,
        token: cleanToken,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // Silent non-blocking fallback so notification token sync never blocks portal usage
  }
}

export async function deleteDevicePushTokenFirestore(rawToken: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid || !isValidPushTokenValue(rawToken)) return;
  const tokenId = buildPushTokenDocId(rawToken.trim());
  try {
    await deleteDoc(doc(db, 'pushTokens', tokenId));
  } catch {
    // Ignore cleanup errors on sign-out
  }
}



