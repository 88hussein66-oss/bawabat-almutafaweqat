import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Bell,
  BookOpen,
  Cake,
  Calendar,
  Camera,
  CheckCircle2,
  ClipboardList,
  Download,
  FileText,
  FolderOpen,
  Globe,
  HeartHandshake,
  Image as ImageIcon,
  LayoutGrid,
  Lock,
  LogOut,
  Maximize2,
  MessageSquare,
  MessageSquareOff,
  RefreshCw,
  Reply,
  Send,
  Sparkles,
  Trash2,
  User,
  UserCheck,
  X,
} from 'lucide-react';
import {
  deleteBirthdayGreetingFirestore,
  deleteDirectMessageForeverFirestore,
  downloadDirectMessageAttachment,
  hideDirectMessageForStudentFirestore,
  hideNoticeForStudentFirestore,
  markNoticeReadFirestore,
  markStudentMessagesReadFirestore,
  removeStudentAvatarFirestore,
  saveDevicePushTokenFirestore,
  sendBirthdayGreetingFirestore,
  sendStudentDirectMessageFirestore,
  subscribeBirthdayGreetingsFirestore,
  subscribeStudentLivePortal,
  updateOwnStudentBirthdayProfileFirestore,
  uploadStudentAvatarFirestore,
} from '../services/firestoreSchool';
import {
  clearOsDeliveredNotifications,
  ensureOsNotificationChannel,
  getOsNotificationPermissionState,
  isNativeNotificationPlatform,
  registerDevicePushNotifications,
  registerOsNotificationTapListener,
  requestOsNotificationPermission,
  showOsLocalNotifications,
  type OsNotificationPermissionState,
} from '../utils/nativeNotifications';
import {
  downloadAuthenticatedFile,
  downloadAuthenticatedScheduleImage,
  fetchAuthenticatedImageUrl,
} from '../utils/fileHelpers';
import {
  DAYS_ORDER,
  calculateAgeDetails,
  calculateGradeSummary,
  classifyGradeTermCategory,
  countUnreadDirectMessagesForStudent,
  countUnreadNotices,
  detectNewStudentNotifications,
  extractGithubRepoFromUrls,
  filterVisibleStudentNotices,
  formatBirthDateIso,
  formatFileSize,
  formatStudentFacingContactLabel,
  formatStudentFacingThreadLabel,
  getDaysInGregorianMonth,
  getDaysUntilExam,
  getFullDailyZodiacBulletin,
  getGradeTermCategoryLabel,
  getNextBirthdayInfo,
  getPerformanceLevelKey,
  getStudentDirectMessageDeleteCapability,
  getZodiacSignByKey,
  getZodiacSignFromDayMonth,
  groupBirthdayGreetingsIntoThreads,
  hasValidDailyBulletinFields,
  CANONICAL_GITHUB_REPO,
  STUDENT_NOTIFICATION_SNAPSHOT_STORAGE_PREFIX,
  isAllowedAvatarImageFile,
  isImageMimeType,
  isValidBirthDateParts,
  isValidStudentTargetTab,
  parseBirthDateParts,
  parseStudentNotificationSnapshot,
  sanitizeUserFacingErrorMessage,
  serializeStudentNotificationSnapshot,
  sortExams,
  sortNotices,
  sortWeeklySchedule,
  validateBirthdayGreetingMessage,
  validateDirectMessageInput,
  type AdminRoleLevel,
  type BirthdayGreetingItem,
  type DayOfWeek,
  type FileTargetScope,
  type GradeTermCategory,
  type ScheduleImageItem,
  type StudentNotificationAlert,
  type StudentNotificationSnapshot,
  type StudentPortalData,
  type ZodiacSignKey,
} from '../utils/schoolLogic';
import firebaseConfig from '../../firebase-applet-config.json';
import { onIdTokenChanged } from 'firebase/auth';
import { auth } from '../firebase';
import { usePublicSchoolConfig } from '../hooks/usePublicSchoolConfig';
import {
  type BackgroundSyncContextPayload,
  type BackgroundSyncStatus,
  getBakedGithubRepoSlug,
  getNativeBackgroundSyncStatus,
  openNativeAppNotificationSettings,
  openNativeOemAutostartSettings,
  requestNativeExactAlarmPermission,
  requestNativeIgnoreBatteryOptimizations,
  sendNativeTestHeadsUpNotification,
  syncNativeBackgroundContext,
} from '../plugins/nativeUpdater';
import { apiFetch, getBakedApiOrigin } from '../utils/api';
import { useLanguage } from '../hooks/useLanguage';
import {
  formatLocalizedAge,
  formatLocalizedDateParts,
  formatLocalizedDaysUntilBirthday,
  formatTemplate,
  getLocalizedMonths,
  getLocalizedZodiacDetails,
  localizeDayOfWeek,
  localizePerformanceLabel,
  type AppLanguage,
} from '../utils/i18n';
import { BirthdayCelebrationsBoard } from './BirthdayCelebrationsBoard';
import { CrestBackground } from './CrestBackground';
import { DeveloperContactBar } from './DeveloperContactBar';
import { FilePreviewImage } from './FilePreviewImage';
import {
  ArrivingRosePetalsOverlay,
  RoseBouquetBadge,
} from './FloralBirthdayDecoration';
import { InAppNotificationBanner } from './InAppNotificationBanner';
import { LanguageToggle } from './LanguageToggle';
import { SchoolCrest } from './SchoolCrest';
import { StudentAvatar } from './StudentAvatar';
import { ThemeToggle } from './ThemeToggle';
import { ZodiacArtIcon } from './ZodiacArtIcon';
import { getSeasonalThemeForDate } from '../utils/seasonalTheme';

interface StudentPortalProps {
  studentId: string;
  initialGradeLevel: string;
  initialSection: string;
  onLogout: () => void;
}

type StudentTab =
  | 'profile'
  | 'grades'
  | 'schedule'
  | 'exams'
  | 'notices'
  | 'files'
  | 'messages';

interface AiHoroscopeBulletin {
  dateIso: string;
  signKey: ZodiacSignKey;
  language: AppLanguage;
  title: string;
  paragraph: string;
  compatibility: string;
  studyAdvice: string;
  positiveFocus: string;
  model: string;
}

function fileScopeLabel(
  scope: FileTargetScope,
  grade: string,
  section: string,
  lang: AppLanguage
): string {
  if (lang === 'en') {
    switch (scope) {
      case 'school':
        return 'School-wide file';
      case 'grade':
        return `${grade} file`;
      case 'section':
        return `${grade} · ${section}`;
      case 'student':
        return 'Personal file';
    }
  }
  if (lang === 'ku') {
    switch (scope) {
      case 'school':
        return 'فایلی گشتی قوتابخانە';
      case 'grade':
        return `فایلی پۆلی ${grade}`;
      case 'section':
        return `فایلی ${grade} · ${section}`;
      case 'student':
        return 'فایلی تایبەت بە تۆ';
    }
  }
  switch (scope) {
    case 'school':
      return 'ملف عام للمدرسة';
    case 'grade':
      return `ملف صف ${grade}`;
    case 'section':
      return `ملف ${grade} · ${section}`;
    case 'student':
      return 'ملف خاص بك';
  }
}

export const StudentPortal: React.FC<StudentPortalProps> = ({
  studentId,
  initialGradeLevel,
  initialSection,
  onLogout,
}) => {
  const { language, t, dir, intlLocale } = useLanguage();
  const publicConfig = usePublicSchoolConfig();
  const token = studentId;
  const [activeTab, setActiveTab] = useState<StudentTab>(() => {
    try {
      const pending = window.sessionStorage.getItem('mutafawiqat_pending_tab');
      if (pending && isValidStudentTargetTab(pending)) {
        window.sessionStorage.removeItem('mutafawiqat_pending_tab');
        return pending;
      }
    } catch {
      // ignore
    }
    return 'profile';
  });
  const [showMobileMoreSheet, setShowMobileMoreSheet] = useState(false);
  const [portal, setPortal] = useState<StudentPortalData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedDay, setSelectedDay] = useState<DayOfWeek>('الأحد');
  const [gradeFilterCategory, setGradeFilterCategory] = useState<'all' | GradeTermCategory>('all');
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [zoomScheduleImage, setZoomScheduleImage] = useState<{
    item: ScheduleImageItem;
    url: string;
  } | null>(null);

  // Private direct messaging state (strictly private between student & chosen supervisor/director)
  const [msgRecipientId, setMsgRecipientId] = useState('');
  const [msgSubject, setMsgSubject] = useState('');
  const [msgBody, setMsgBody] = useState('');
  const [msgSending, setMsgSending] = useState(false);
  const [msgStatus, setMsgStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const markingReadMsgIdsRef = useRef<Set<string>>(new Set());
  const hidingNoticeIdsRef = useRef<Set<string>>(new Set());
  const hidingMsgIdsRef = useRef<Set<string>>(new Set());
  const [optimisticReadMsgIds, setOptimisticReadMsgIds] = useState<Set<string>>(() => new Set());
  const [optimisticHiddenMsgIds, setOptimisticHiddenMsgIds] = useState<Set<string>>(() => new Set());
  const [optimisticReadNoticeIds, setOptimisticReadNoticeIds] = useState<Set<string>>(() => new Set());
  const [optimisticHiddenNoticeIds, setOptimisticHiddenNoticeIds] = useState<Set<string>>(() => new Set());
  const [noticeActionStatus, setNoticeActionStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [deletingNoticeId, setDeletingNoticeId] = useState<string | null>(null);
  const [osNotifPermission, setOsNotifPermission] = useState<OsNotificationPermissionState>('unsupported');
  const [bgSyncStatus, setBgSyncStatus] = useState<BackgroundSyncStatus | null>(null);
  const [notifActionMsg, setNotifActionMsg] = useState<string | null>(null);
  const [notifBannerDismissed, setNotifBannerDismissed] = useState(false);
  const autoRequestedNotifRef = useRef(false);
  const [confirmDeleteMsgAction, setConfirmDeleteMsgAction] = useState<{
    id: string;
    mode: 'unsend' | 'self';
  } | null>(null);
  const [deletingMsgId, setDeletingMsgId] = useState<string | null>(null);

  // Profile avatar upload state
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarFeedback, setAvatarFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );
  const [avatarOverride, setAvatarOverride] = useState<string | null | undefined>(undefined);
  const [syncNonce, setSyncNonce] = useState(0);

  // Student personal info / optional birthdate, age, zodiac & AI daily horoscope
  const [birthDayInput, setBirthDayInput] = useState('');
  const [birthMonthInput, setBirthMonthInput] = useState('');
  const [birthYearInput, setBirthYearInput] = useState('');
  const [birthdayPublicInput, setBirthdayPublicInput] = useState(false);
  const [savingBirthProfile, setSavingBirthProfile] = useState(false);
  const [birthProfileStatus, setBirthProfileStatus] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [ownBirthdayGreetings, setOwnBirthdayGreetings] = useState<BirthdayGreetingItem[]>([]);
  const [birthdayGreetingsLoaded, setBirthdayGreetingsLoaded] = useState(false);
  const [archiveReplyTarget, setArchiveReplyTarget] = useState<{
    threadRootId: string;
    senderName: string;
    message: string;
  } | null>(null);
  const [archiveReplyText, setArchiveReplyText] = useState('');
  const [archiveReplySending, setArchiveReplySending] = useState(false);
  const [archiveReplyFeedback, setArchiveReplyFeedback] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [aiHoroscope, setAiHoroscope] = useState<AiHoroscopeBulletin | null>(null);
  const [aiHoroscopeLoading, setAiHoroscopeLoading] = useState(false);
  const [aiHoroscopeError, setAiHoroscopeError] = useState<string | null>(null);
  const [aiHoroscopeNonce, setAiHoroscopeNonce] = useState(0);

  // Live social-media-style top in-app notifications & tab badges
  const notificationSnapshotRef = useRef<StudentNotificationSnapshot | null>(null);
  const [activeAlerts, setActiveAlerts] = useState<StudentNotificationAlert[]>([]);
  const [unseenGradesCount, setUnseenGradesCount] = useState(0);
  const [unseenScheduleCount, setUnseenScheduleCount] = useState(0);
  const [unseenExamsCount, setUnseenExamsCount] = useState(0);
  const [unseenFilesCount, setUnseenFilesCount] = useState(0);

  const loadPortal = useCallback(() => {
    markingReadMsgIdsRef.current.clear();
    setSyncNonce((n) => n + 1);
  }, []);

  useEffect(() => {
    let persisted: StudentNotificationSnapshot | null = null;
    try {
      const raw = window.localStorage.getItem(
        `${STUDENT_NOTIFICATION_SNAPSHOT_STORAGE_PREFIX}${studentId}`
      );
      persisted = parseStudentNotificationSnapshot(raw, studentId);
    } catch {
      persisted = null;
    }
    notificationSnapshotRef.current = persisted;
    setActiveAlerts([]);
    setUnseenGradesCount(0);
    setUnseenScheduleCount(0);
    setUnseenExamsCount(0);
    setUnseenFilesCount(0);
  }, [studentId]);

  useEffect(() => {
    const onOnlineRefresh = () => {
      markingReadMsgIdsRef.current.clear();
      setSyncNonce((n) => n + 1);
    };
    window.addEventListener('online', onOnlineRefresh);
    window.addEventListener('mutafawiqat:online-refresh', onOnlineRefresh);
    return () => {
      window.removeEventListener('online', onOnlineRefresh);
      window.removeEventListener('mutafawiqat:online-refresh', onOnlineRefresh);
    };
  }, []);

  useEffect(() => {
    let active = true;

    const refreshAndMaybePrompt = async () => {
      await ensureOsNotificationChannel();
      const perm = await getOsNotificationPermissionState();
      if (!active) return;
      setOsNotifPermission(perm);

      if (perm === 'prompt' && isNativeNotificationPlatform() && !autoRequestedNotifRef.current) {
        autoRequestedNotifRef.current = true;
        const requested = await requestOsNotificationPermission();
        if (active) setOsNotifPermission(requested);
      }

      if (isNativeNotificationPlatform()) {
        const status = await getNativeBackgroundSyncStatus();
        if (active) setBgSyncStatus(status);
      }
    };

    void refreshAndMaybePrompt();

    const onVisibilityRefresh = () => {
      if (document.visibilityState === 'visible') {
        void clearOsDeliveredNotifications();
        void getOsNotificationPermissionState().then((perm) => {
          if (active) setOsNotifPermission(perm);
        });
        if (isNativeNotificationPlatform()) {
          void getNativeBackgroundSyncStatus().then((status) => {
            if (active) setBgSyncStatus(status);
          });
        }
      }
    };
    document.addEventListener('visibilitychange', onVisibilityRefresh);
    window.addEventListener('focus', onVisibilityRefresh);

    const applyOpenTab = (tab: StudentTab) => {
      setActiveTab(tab);
      setShowMobileMoreSheet(false);
      if (tab === 'grades') setUnseenGradesCount(0);
      else if (tab === 'schedule') setUnseenScheduleCount(0);
      else if (tab === 'exams') setUnseenExamsCount(0);
      else if (tab === 'files') setUnseenFilesCount(0);
    };

    try {
      const pending = window.sessionStorage.getItem('mutafawiqat_pending_tab');
      if (pending && isValidStudentTargetTab(pending)) {
        window.sessionStorage.removeItem('mutafawiqat_pending_tab');
        applyOpenTab(pending);
      }
    } catch {
      // ignore
    }

    const onOpenTabEvent = (ev: Event) => {
      const target = (ev as CustomEvent<string>).detail;
      if (isValidStudentTargetTab(target)) {
        try {
          window.sessionStorage.removeItem('mutafawiqat_pending_tab');
        } catch {
          // ignore
        }
        applyOpenTab(target);
      }
    };
    window.addEventListener('mutafawiqat:open-tab', onOpenTabEvent);

    let cleanupTap: (() => void) | null = null;
    void registerOsNotificationTapListener(
      (tab) => {
        if (!active) return;
        applyOpenTab(tab);
      },
      () => {
        window.dispatchEvent(new CustomEvent('mutafawiqat:focus-update-banner'));
      }
    ).then((fn) => {
      if (!active) fn();
      else cleanupTap = fn;
    });
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', onVisibilityRefresh);
      window.removeEventListener('focus', onVisibilityRefresh);
      window.removeEventListener('mutafawiqat:open-tab', onOpenTabEvent);
      cleanupTap?.();
    };
  }, []);

  useEffect(() => {
    if (osNotifPermission !== 'granted' || !isNativeNotificationPlatform()) return;
    let active = true;
    let cleanupPush: (() => void) | null = null;
    void registerDevicePushNotifications({
      onToken: (token, platform) => {
        if (!active) return;
        return saveDevicePushTokenFirestore({
          token,
          platform,
          role: 'student',
          studentId,
        });
      },
      onOpenTab: (tab) => {
        if (!active) return;
        setActiveTab(tab);
        setShowMobileMoreSheet(false);
        if (tab === 'grades') setUnseenGradesCount(0);
        else if (tab === 'schedule') setUnseenScheduleCount(0);
        else if (tab === 'exams') setUnseenExamsCount(0);
        else if (tab === 'files') setUnseenFilesCount(0);
      },
      onTriggerUpdate: () => {
        window.dispatchEvent(new CustomEvent('mutafawiqat:focus-update-banner'));
      },
    }).then((fn) => {
      if (!active) fn();
      else cleanupPush = fn;
    });
    return () => {
      active = false;
      cleanupPush?.();
    };
  }, [osNotifPermission, studentId]);

  const handleEnableOsNotifications = useCallback(async () => {
    const next = await requestOsNotificationPermission();
    setOsNotifPermission(next);
    if (isNativeNotificationPlatform()) {
      const status = await getNativeBackgroundSyncStatus();
      setBgSyncStatus(status);
    }
  }, []);

  const handleStudentBatteryExemption = useCallback(async () => {
    setNotifActionMsg(null);
    const ok = await requestNativeIgnoreBatteryOptimizations();
    setNotifActionMsg(
      ok
        ? 'تم فتح إعداد البطارية — اختاري "بلا قيود" لضمان وصول الإشعارات أثناء إغلاق التطبيق.'
        : 'افتحي إعدادات الهاتف > التطبيقات > بوابة المتفوقات > البطارية > بلا قيود.'
    );
    window.setTimeout(() => {
      void getNativeBackgroundSyncStatus().then((s) => setBgSyncStatus(s));
    }, 1200);
  }, []);

  const handleStudentAutostartSettings = useCallback(async () => {
    setNotifActionMsg(null);
    const openedAuto = await openNativeOemAutostartSettings();
    if (openedAuto) {
      setNotifActionMsg('فعّلي التشغيل التلقائي والسماح بالنوافذ المنبثقة لبوابة المتفوقات.');
      return;
    }
    const openedNotif = await openNativeAppNotificationSettings();
    setNotifActionMsg(
      openedNotif
        ? 'تأكدي من تفعيل "الإشعارات المنبثقة / العائمة" والصوت.'
        : 'افتحي إعدادات الجهاز > التطبيقات > بوابة المتفوقات > الإشعارات.'
    );
  }, []);

  const handleStudentTestPopup = useCallback(async () => {
    const ok = await sendNativeTestHeadsUpNotification();
    setNotifActionMsg(
      ok
        ? 'تم إرسال إشعار منبثق تجريبي — ارجعي للشاشة الرئيسية لمشاهدته.'
        : 'تأكدي من تفعيل إذن الإشعارات أولاً.'
    );
  }, []);

  const handleStudentExactAlarmPermission = useCallback(async () => {
    setNotifActionMsg(null);
    const ok = await requestNativeExactAlarmPermission();
    setNotifActionMsg(
      ok
        ? 'تم فتح إذن المنبه الدقيق — فعّلي السماح لتصل التنبيهات بسرعة في الخلفية.'
        : 'افتحي إعدادات التطبيق > المنبهات والتذكيرات وفعّلي السماح.'
    );
    window.setTimeout(() => {
      void getNativeBackgroundSyncStatus().then((s) => setBgSyncStatus(s));
    }, 1200);
  }, []);

  const latestBgPayloadRef = useRef<BackgroundSyncContextPayload | null>(null);
  useEffect(() => {
    if (!isNativeNotificationPlatform()) return;
    const unsubscribeToken = onIdTokenChanged(auth, (firebaseUser) => {
      const basePayload = latestBgPayloadRef.current;
      const nextRefreshToken = firebaseUser?.refreshToken || '';
      if (!basePayload || !nextRefreshToken) return;
      if (basePayload.refreshToken === nextRefreshToken && basePayload.studentUid === (firebaseUser?.uid || '')) {
        return;
      }
      const updated: BackgroundSyncContextPayload = {
        ...basePayload,
        studentUid: firebaseUser?.uid || basePayload.studentUid || '',
        refreshToken: nextRefreshToken,
      };
      latestBgPayloadRef.current = updated;
      void syncNativeBackgroundContext(updated);
    });
    return () => {
      unsubscribeToken();
    };
  }, []);

  useEffect(() => {
    setLoading(true);
    const unsubscribe = subscribeStudentLivePortal(
      studentId,
      initialGradeLevel,
      initialSection,
      (data) => {
        setPortal(data);
        setError(null);
        setLoading(false);
      },
      (err) => {
        setError(sanitizeUserFacingErrorMessage(err, 'تعذر تحميل بيانات الطالب حالياً.'));
        setLoading(false);
      }
    );
    return () => {
      unsubscribe();
    };
  }, [studentId, initialGradeLevel, initialSection, syncNonce]);

  useEffect(() => {
    if (!portal || portal.hydrated === false) return;
    const effectiveNotices = (portal.notices ?? []).map((n) =>
      optimisticReadNoticeIds.has(n.id) ? { ...n, isRead: true } : n
    );
    const effectiveDirectMessages = (portal.directMessages ?? [])
      .filter((m) => !optimisticHiddenMsgIds.has(m.id))
      .map((m) => (optimisticReadMsgIds.has(m.id) ? { ...m, isReadByStudent: true } : m));

    const { nextSnapshot, alerts } = detectNewStudentNotifications(
      notificationSnapshotRef.current,
      {
        student: { id: portal.student.id, linkedUid: auth.currentUser?.uid ?? null },
        grades: portal.grades,
        weeklySchedule: portal.weeklySchedule,
        scheduleImages: portal.scheduleImages,
        notices: effectiveNotices,
        examSchedule: portal.examSchedule,
        files: portal.files,
        directMessages: effectiveDirectMessages,
        ...(birthdayGreetingsLoaded ? { birthdayGreetings: ownBirthdayGreetings } : {}),
      }
    );
    notificationSnapshotRef.current = nextSnapshot;
    const serializedSnapshot = serializeStudentNotificationSnapshot(nextSnapshot);
    try {
      window.localStorage.setItem(
        `${STUDENT_NOTIFICATION_SNAPSHOT_STORAGE_PREFIX}${portal.student.id}`,
        serializedSnapshot
      );
    } catch {
      // ignore storage quota errors on restricted WebViews
    }

    const githubRepo =
      getBakedGithubRepoSlug() ||
      extractGithubRepoFromUrls(publicConfig.apkDownloadUrl, publicConfig.iosDownloadUrl) ||
      CANONICAL_GITHUB_REPO;

    const apiOrigin = getBakedApiOrigin();
    const bgPayload: BackgroundSyncContextPayload = {
      ...(apiOrigin ? { apiOrigin } : {}),
      githubRepo,
      apiKey: firebaseConfig.apiKey,
      projectId: firebaseConfig.projectId,
      firestoreDatabaseId: firebaseConfig.firestoreDatabaseId || '(default)',
      role: 'student',
      studentId: portal.student.id,
      studentUid: auth.currentUser?.uid || '',
      schoolId: portal.student.schoolId || 'main_school',
      gradeLevel: portal.student.gradeLevel,
      section: portal.student.section,
      refreshToken: auth.currentUser?.refreshToken || '',
      snapshotJson: serializedSnapshot,
    };
    latestBgPayloadRef.current = bgPayload;
    void syncNativeBackgroundContext(bgPayload);

    if (alerts.length === 0) return;

    setActiveAlerts((prev) => {
      const seen = new Set(prev.map((a) => a.id));
      const fresh = alerts.filter((a) => !seen.has(a.id));
      if (fresh.length === 0) return prev;
      return [...fresh, ...prev].slice(0, 6);
    });

    const newGrades = alerts.filter((a) => a.type === 'grade').length;
    const newSchedules = alerts.filter((a) => a.type === 'schedule').length;
    const newExams = alerts.filter((a) => a.type === 'exam').length;
    const newFiles = alerts.filter((a) => a.type === 'file').length;
    if (newGrades > 0 && activeTab !== 'grades') {
      setUnseenGradesCount((c) => c + newGrades);
    }
    if (newSchedules > 0 && activeTab !== 'schedule') {
      setUnseenScheduleCount((c) => c + newSchedules);
    }
    if (newExams > 0 && activeTab !== 'exams') {
      setUnseenExamsCount((c) => c + newExams);
    }
    if (newFiles > 0 && activeTab !== 'files') {
      setUnseenFilesCount((c) => c + newFiles);
    }

    // Trigger native/OS-level local notification only when the app isn't actively visible
    void showOsLocalNotifications(
      alerts,
      (tab) => {
        setActiveTab(tab);
        setShowMobileMoreSheet(false);
        if (tab === 'grades') setUnseenGradesCount(0);
        else if (tab === 'schedule') setUnseenScheduleCount(0);
        else if (tab === 'exams') setUnseenExamsCount(0);
        else if (tab === 'files') setUnseenFilesCount(0);
      },
      undefined,
      { skipIfAppVisible: true }
    );
  }, [
    portal,
    optimisticReadNoticeIds,
    optimisticReadMsgIds,
    optimisticHiddenMsgIds,
    ownBirthdayGreetings,
    birthdayGreetingsLoaded,
    publicConfig.apkDownloadUrl,
    publicConfig.iosDownloadUrl,
    activeTab,
  ]);

  useEffect(() => {
    if (activeTab === 'grades' && unseenGradesCount > 0) {
      setUnseenGradesCount(0);
    } else if (activeTab === 'schedule' && unseenScheduleCount > 0) {
      setUnseenScheduleCount(0);
    } else if (activeTab === 'exams' && unseenExamsCount > 0) {
      setUnseenExamsCount(0);
    } else if (activeTab === 'files' && unseenFilesCount > 0) {
      setUnseenFilesCount(0);
    }
  }, [activeTab, unseenGradesCount, unseenScheduleCount, unseenExamsCount, unseenFilesCount]);

  const handleDismissAlert = useCallback((alertId: string) => {
    setActiveAlerts((prev) => prev.filter((a) => a.id !== alertId));
  }, []);

  const handleOpenAlert = useCallback((alert: StudentNotificationAlert) => {
    setActiveAlerts((prev) => prev.filter((a) => a.id !== alert.id));
    setActiveTab(alert.targetTab);
    setShowMobileMoreSheet(false);
    if (alert.targetTab === 'grades') {
      setUnseenGradesCount(0);
    } else if (alert.targetTab === 'schedule') {
      setUnseenScheduleCount(0);
    } else if (alert.targetTab === 'exams') {
      setUnseenExamsCount(0);
    } else if (alert.targetTab === 'files') {
      setUnseenFilesCount(0);
    }
  }, []);

  const adminContacts = useMemo(() => portal?.adminContacts ?? [], [portal?.adminContacts]);
  const studentSelectContacts = useMemo(() => {
    const result: typeof adminContacts = [];
    let hasGeneralAdmin = false;
    const sorted = [...adminContacts].sort((a, b) => {
      const aHasSubj = a.subjects.some((s) => s.trim().length > 0) ? 1 : 0;
      const bHasSubj = b.subjects.some((s) => s.trim().length > 0) ? 1 : 0;
      if (aHasSubj !== bHasSubj) return bHasSubj - aHasSubj; // Subject teachers first, then general administration
      return (b.isPrimary ? 1 : 0) - (a.isPrimary ? 1 : 0);
    });
    for (const c of sorted) {
      const hasSubj = c.subjects.some((s) => s.trim().length > 0);
      if (!hasSubj) {
        if (hasGeneralAdmin) continue;
        hasGeneralAdmin = true;
      }
      result.push(c);
    }
    return result;
  }, [adminContacts]);

  useEffect(() => {
    if (
      studentSelectContacts.length > 0 &&
      !studentSelectContacts.some((c) => c.id === msgRecipientId)
    ) {
      setMsgRecipientId(studentSelectContacts[0].id);
    }
  }, [studentSelectContacts, msgRecipientId]);

  useEffect(() => {
    if (activeTab !== 'messages' || !portal?.directMessages) return;
    const pending = portal.directMessages.filter(
      (m) =>
        !m.hiddenByStudent &&
        !optimisticHiddenMsgIds.has(m.id) &&
        !hidingMsgIdsRef.current.has(m.id) &&
        !m.isReadByStudent &&
        !markingReadMsgIdsRef.current.has(m.id)
    );
    if (pending.length === 0) return;
    for (const m of pending) {
      markingReadMsgIdsRef.current.add(m.id);
    }
    setOptimisticReadMsgIds((prev) => {
      const next = new Set(prev);
      for (const m of pending) next.add(m.id);
      return next;
    });
    void markStudentMessagesReadFirestore(pending);
  }, [activeTab, portal?.directMessages, optimisticHiddenMsgIds]);

  useEffect(() => {
    const rawBirthDate = portal?.student.birthDate ?? '';
    const parsed = parseBirthDateParts(rawBirthDate);
    if (parsed) {
      setBirthDayInput(String(parsed.day));
      setBirthMonthInput(String(parsed.month));
      setBirthYearInput(String(parsed.year));
    } else {
      setBirthDayInput('');
      setBirthMonthInput('');
      setBirthYearInput('');
    }
    setBirthdayPublicInput(Boolean(portal?.student.birthdayPublic));
  }, [portal?.student.birthDate, portal?.student.birthdayPublic]);

  useEffect(() => {
    if (!portal?.student.birthdayPublic) {
      setOwnBirthdayGreetings([]);
      setBirthdayGreetingsLoaded(false);
      return undefined;
    }
    const unsub = subscribeBirthdayGreetingsFirestore(
      studentId,
      (items) => {
        setOwnBirthdayGreetings(items);
        setBirthdayGreetingsLoaded(true);
      },
      () => {}
    );
    return () => unsub();
  }, [portal?.student.birthdayPublic, studentId]);

  const filteredGrades = useMemo(() => {
    const all = portal?.grades ?? [];
    if (gradeFilterCategory === 'all') return all;
    return all.filter((g) => classifyGradeTermCategory(g.term) === gradeFilterCategory);
  }, [portal?.grades, gradeFilterCategory]);

  const gradeSummary = useMemo(() => calculateGradeSummary(filteredGrades), [filteredGrades]);
  const overallSummary = useMemo(
    () => calculateGradeSummary(portal?.grades ?? []),
    [portal?.grades]
  );
  const termGradesSummary = useMemo(
    () =>
      calculateGradeSummary(
        (portal?.grades ?? []).filter((g) => classifyGradeTermCategory(g.term) === 'term')
      ),
    [portal?.grades]
  );
  const finalGradesSummary = useMemo(
    () =>
      calculateGradeSummary(
        (portal?.grades ?? []).filter((g) => classifyGradeTermCategory(g.term) === 'final')
      ),
    [portal?.grades]
  );
  const termGradesCount = termGradesSummary.count;
  const finalGradesCount = finalGradesSummary.count;
  const scheduleImages = useMemo(
    () => portal?.scheduleImages ?? [],
    [portal?.scheduleImages]
  );

  const sortedSchedule = useMemo(
    () => sortWeeklySchedule(portal?.weeklySchedule ?? []),
    [portal?.weeklySchedule]
  );

  const daySchedule = useMemo(
    () => sortedSchedule.filter((item) => item.dayOfWeek === selectedDay),
    [sortedSchedule, selectedDay]
  );

  const sortedExams = useMemo(
    () => sortExams(portal?.examSchedule ?? []),
    [portal?.examSchedule]
  );

  const sortedNotices = useMemo(
    () =>
      sortNotices(
        filterVisibleStudentNotices(portal?.notices ?? [])
          .filter((n) => !optimisticHiddenNoticeIds.has(n.id))
          .map((n) => (optimisticReadNoticeIds.has(n.id) ? { ...n, isRead: true } : n))
      ),
    [portal?.notices, optimisticReadNoticeIds, optimisticHiddenNoticeIds]
  );

  const unreadCount = useMemo(
    () => countUnreadNotices(sortedNotices),
    [sortedNotices]
  );

  const markRead = async (noticeId: string) => {
    if (hidingNoticeIdsRef.current.has(noticeId)) return;
    setOptimisticReadNoticeIds((prev) => {
      if (prev.has(noticeId)) return prev;
      const next = new Set(prev);
      next.add(noticeId);
      return next;
    });
    try {
      await markNoticeReadFirestore(noticeId);
    } catch {
      // ignore transient errors
    }
  };

  const handleHideNoticeForSelf = async (noticeId: string) => {
    setNoticeActionStatus(null);
    setDeletingNoticeId(noticeId);
    hidingNoticeIdsRef.current.add(noticeId);
    setOptimisticHiddenNoticeIds((prev) => {
      if (prev.has(noticeId)) return prev;
      const next = new Set(prev);
      next.add(noticeId);
      return next;
    });
    try {
      await hideNoticeForStudentFirestore(noticeId);
      setNoticeActionStatus({
        type: 'ok',
        text: 'تم حذف التبليغ من قائمتكِ بنجاح.',
      });
    } catch (err) {
      setOptimisticHiddenNoticeIds((prev) => {
        const next = new Set(prev);
        next.delete(noticeId);
        return next;
      });
      setNoticeActionStatus({
        type: 'err',
        text: sanitizeUserFacingErrorMessage(
          err,
          'تعذر حذف التبليغ حالياً، يرجى التحقق من الاتصال والمحاولة مرة أخرى.'
        ),
      });
    } finally {
      hidingNoticeIdsRef.current.delete(noticeId);
      setDeletingNoticeId((cur) => (cur === noticeId ? null : cur));
    }
  };

  const handleDownloadFile = async (fileId: string, originalName: string, mimeType?: string) => {
    setFileError(null);
    setDownloadingId(fileId);
    try {
      await downloadAuthenticatedFile(fileId, originalName, token, mimeType);
    } catch (err) {
      setFileError(sanitizeUserFacingErrorMessage(err, 'تعذر تحميل الملف.'));
    } finally {
      setDownloadingId(null);
    }
  };

  const handleOpenScheduleZoom = async (img: ScheduleImageItem) => {
    const url = await fetchAuthenticatedImageUrl(
      img.id,
      token,
      undefined,
      'schedule-image',
      img.mimeType
    );
    if (url) {
      setZoomScheduleImage({ item: img, url });
    }
  };

  const handleCloseScheduleZoom = () => {
    if (zoomScheduleImage?.url) {
      URL.revokeObjectURL(zoomScheduleImage.url);
    }
    setZoomScheduleImage(null);
  };

  const directMessages = useMemo(
    () =>
      (portal?.directMessages ?? []).filter(
        (m) => !m.hiddenByStudent && !optimisticHiddenMsgIds.has(m.id)
      ),
    [portal?.directMessages, optimisticHiddenMsgIds]
  );
  const unreadMessagesCount = useMemo(
    () => countUnreadDirectMessagesForStudent(directMessages, optimisticReadMsgIds),
    [directMessages, optimisticReadMsgIds]
  );

  const groupedDirectThreads = useMemo(() => {
    const map = new Map<
      string,
      {
        adminId: string;
        adminName: string;
        adminRole: AdminRoleLevel;
        messages: typeof directMessages;
      }
    >();
    for (const m of directMessages) {
      const existing = map.get(m.recipientAdminId);
      if (existing) {
        existing.messages.push(m);
      } else {
        map.set(m.recipientAdminId, {
          adminId: m.recipientAdminId,
          adminName: m.recipientAdminName,
          adminRole: m.recipientAdminRole,
          messages: [m],
        });
      }
    }
    return Array.from(map.values()).reverse();
  }, [directMessages]);

  const openMessageAboutGrade = (subject: string, createdByAdminId?: string | null) => {
    const subjectMatch = studentSelectContacts.find((c) =>
      c.subjects.some((s) => s.trim() === subject.trim())
    );
    const exactMatch =
      createdByAdminId && studentSelectContacts.some((c) => c.id === createdByAdminId)
        ? createdByAdminId
        : null;
    const fallbackAdminId = studentSelectContacts[0]?.id ?? '';
    const targetId = exactMatch ?? subjectMatch?.id ?? fallbackAdminId;
    setMsgRecipientId(targetId);
    setMsgSubject(subject);
    setMsgStatus(null);
    setActiveTab('messages');
  };

  const handleSendDirectMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsgStatus(null);
    if (portal?.student.messagingBlocked) {
      setMsgStatus({
        type: 'err',
        text: t.messagesBlockedTitle,
      });
      return;
    }
    const validationErr = validateDirectMessageInput({
      recipientAdminId: msgRecipientId,
      subject: msgSubject,
      body: msgBody,
    });
    if (validationErr) {
      setMsgStatus({ type: 'err', text: validationErr });
      return;
    }
    const targetContact = adminContacts.find((c) => c.id === msgRecipientId);
    if (!portal?.student || !targetContact) {
      setMsgStatus({ type: 'err', text: 'تعذر تحديد المستلم المطلوب.' });
      return;
    }
    setMsgSending(true);
    try {
      await sendStudentDirectMessageFirestore({
        student: portal.student,
        recipient: targetContact,
        subject: msgSubject.trim(),
        body: msgBody.trim(),
      });
      setMsgBody('');
      setMsgStatus({
        type: 'ok',
        text: formatTemplate(t.msgSentOk, {
          name: formatStudentFacingContactLabel(targetContact, language),
        }),
      });
    } catch (err) {
      setMsgStatus({
        type: 'err',
        text: sanitizeUserFacingErrorMessage(err, t.msgDeleteErr),
      });
    } finally {
      setMsgSending(false);
    }
  };

  const handleConfirmStudentMessageDelete = async (
    messageId: string,
    mode: 'unsend' | 'self'
  ) => {
    setMsgStatus(null);
    setDeletingMsgId(messageId);
    hidingMsgIdsRef.current.add(messageId);
    try {
      if (mode === 'unsend') {
        await deleteDirectMessageForeverFirestore(messageId, { isStudentUnsend: true });
        setOptimisticHiddenMsgIds((prev) => {
          const next = new Set(prev);
          next.add(messageId);
          return next;
        });
        setMsgStatus({
          type: 'ok',
          text: t.msgUnsentOk,
        });
      } else {
        setOptimisticHiddenMsgIds((prev) => {
          const next = new Set(prev);
          next.add(messageId);
          return next;
        });
        try {
          await hideDirectMessageForStudentFirestore(messageId);
        } catch (hideErr) {
          setOptimisticHiddenMsgIds((prev) => {
            const next = new Set(prev);
            next.delete(messageId);
            return next;
          });
          throw hideErr;
        }
        setMsgStatus({
          type: 'ok',
          text: t.msgDeletedSelfOk,
        });
      }
      setConfirmDeleteMsgAction(null);
    } catch (err) {
      setConfirmDeleteMsgAction(null);
      setMsgStatus({
        type: 'err',
        text: sanitizeUserFacingErrorMessage(err, t.msgDeleteErr),
      });
    } finally {
      hidingMsgIdsRef.current.delete(messageId);
      setDeletingMsgId(null);
    }
  };

  const handleAvatarFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (avatarInputRef.current) avatarInputRef.current.value = '';
    if (!file) return;

    setAvatarFeedback(null);
    const check = isAllowedAvatarImageFile(file.name, file.type, file.size);
    if (!check.valid) {
      setAvatarFeedback({ type: 'err', text: check.reason ?? 'ملف الصورة غير صالح.' });
      return;
    }

    setAvatarBusy(true);
    try {
      const nextAvatarRef = await uploadStudentAvatarFirestore(studentId, file);
      setAvatarOverride(nextAvatarRef);
      setAvatarFeedback({ type: 'ok', text: 'تم تحديث صورتكِ الشخصية بنجاح.' });
    } catch (err) {
      setAvatarFeedback({
        type: 'err',
        text: sanitizeUserFacingErrorMessage(err, 'تعذر رفع الصورة الشخصية.'),
      });
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleRemoveAvatar = async () => {
    setAvatarFeedback(null);
    setAvatarBusy(true);
    try {
      await removeStudentAvatarFirestore(studentId);
      setAvatarOverride(null);
      setAvatarFeedback({ type: 'ok', text: 'تمت إزالة الصورة الشخصية.' });
    } catch (err) {
      setAvatarFeedback({
        type: 'err',
        text: sanitizeUserFacingErrorMessage(err, 'تعذر إزالة الصورة.'),
      });
    } finally {
      setAvatarBusy(false);
    }
  };

  const effectiveAvatarUrl =
    avatarOverride !== undefined ? avatarOverride : (portal?.student.avatarUrl ?? null);

  const currentYear = new Date().getFullYear();
  const birthYearOptions = useMemo(() => {
    const years: number[] = [];
    for (let y = currentYear - 4; y >= 1975; y -= 1) {
      years.push(y);
    }
    return years;
  }, [currentYear]);

  const maxDayInSelectedMonth = useMemo(() => {
    const m = Number(birthMonthInput);
    const y = Number(birthYearInput) || 2004;
    if (!Number.isInteger(m) || m < 1 || m > 12) return 31;
    return getDaysInGregorianMonth(y, m);
  }, [birthMonthInput, birthYearInput]);

  useEffect(() => {
    const d = Number(birthDayInput);
    if (birthDayInput && Number.isInteger(d) && d > maxDayInSelectedMonth) {
      setBirthDayInput(String(maxDayInSelectedMonth));
    }
  }, [birthDayInput, maxDayInSelectedMonth]);

  const draftBirthDateIso = useMemo(() => {
    const d = Number(birthDayInput);
    const m = Number(birthMonthInput);
    const y = Number(birthYearInput);
    if (!birthDayInput || !birthMonthInput || !birthYearInput) return null;
    if (!isValidBirthDateParts(y, m, d)) return null;
    return formatBirthDateIso(y, m, d);
  }, [birthDayInput, birthMonthInput, birthYearInput]);

  const activeBirthDateIso = draftBirthDateIso ?? (parseBirthDateParts(portal?.student.birthDate) ? portal?.student.birthDate ?? null : null);

  const birthInsights = useMemo(() => {
    if (!activeBirthDateIso) return null;
    const parts = parseBirthDateParts(activeBirthDateIso);
    if (!parts) return null;
    const age = calculateAgeDetails(activeBirthDateIso);
    const nextBirthday = getNextBirthdayInfo(activeBirthDateIso);
    const nextParts = nextBirthday ? parseBirthDateParts(nextBirthday.nextBirthdayIso) : null;
    const zodiac = getZodiacSignFromDayMonth(parts.month, parts.day);
    return {
      parts,
      formattedBirthDate: formatLocalizedDateParts(parts.year, parts.month, parts.day, language),
      formattedAge: age
        ? formatLocalizedAge(age.years, age.months, age.days, language, age.formattedArabic)
        : '',
      formattedNextBirthday: nextParts
        ? formatLocalizedDateParts(nextParts.year, nextParts.month, nextParts.day, language)
        : (nextBirthday?.formattedDateArabic ?? ''),
      formattedDaysRemaining: nextBirthday
        ? formatLocalizedDaysUntilBirthday(nextBirthday.daysUntil, language)
        : '',
      age,
      nextBirthday,
      zodiac,
      zodiacDetails: zodiac ? getLocalizedZodiacDetails(zodiac.key, language) : null,
    };
  }, [activeBirthDateIso, language]);

  const zodiacSignKey = birthInsights?.zodiac?.key ?? null;
  const todayDateIso = new Date().toISOString().slice(0, 10);
  const seasonalTheme = useMemo(
    () => getSeasonalThemeForDate(new Date(), language),
    [language]
  );

  const ownGreetingThreads = useMemo(
    () => groupBirthdayGreetingsIntoThreads(ownBirthdayGreetings),
    [ownBirthdayGreetings]
  );

  const buildOfflineHoroscopeFallback = useCallback(
    (signKey: ZodiacSignKey, lang: AppLanguage, dateIso: string): AiHoroscopeBulletin | null => {
      const sign = getZodiacSignByKey(signKey);
      if (!sign) return null;
      const fullBulletin = getFullDailyZodiacBulletin(signKey, lang, new Date());
      return {
        ...fullBulletin,
        dateIso,
        model: 'daily-guide',
      };
    },
    []
  );

  useEffect(() => {
    if (activeTab !== 'profile' || !zodiacSignKey) {
      if (!zodiacSignKey) {
        setAiHoroscope(null);
        setAiHoroscopeError(null);
      }
      return undefined;
    }

    const cacheKey = `abu_edwad_ai_horoscope_v3::${todayDateIso}::${zodiacSignKey}::${language}`;
    if (aiHoroscopeNonce === 0) {
      try {
        const cachedRaw = window.sessionStorage.getItem(cacheKey);
        if (cachedRaw) {
          const cached = JSON.parse(cachedRaw) as AiHoroscopeBulletin;
          if (hasValidDailyBulletinFields(cached) && cached.dateIso === todayDateIso) {
            setAiHoroscope(cached);
            setAiHoroscopeError(null);
            setAiHoroscopeLoading(false);
            return undefined;
          }
        }
      } catch {
        // ignore storage access issues
      }
    }

    let cancelled = false;
    setAiHoroscopeLoading(true);
    setAiHoroscopeError(null);

    void apiFetch<AiHoroscopeBulletin>('/api/horoscope/daily', null, {
      method: 'POST',
      body: JSON.stringify({
        signKey: zodiacSignKey,
        language,
        dateIso: todayDateIso,
        forceRefresh: aiHoroscopeNonce > 0,
      }),
    })
      .then((bulletin) => {
        if (cancelled) return;
        const resolved = hasValidDailyBulletinFields(bulletin)
          ? {
              ...bulletin,
              dateIso: bulletin.dateIso || todayDateIso,
              signKey: bulletin.signKey || zodiacSignKey,
              language: bulletin.language || language,
            }
          : buildOfflineHoroscopeFallback(zodiacSignKey, language, todayDateIso);

        if (resolved) {
          setAiHoroscope(resolved);
          setAiHoroscopeError(null);
          try {
            window.sessionStorage.setItem(cacheKey, JSON.stringify(resolved));
          } catch {
            // ignore storage quota errors
          }
        } else {
          setAiHoroscope(null);
          setAiHoroscopeError(t.horoscopeErrorFallback);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        const offlineFallback = buildOfflineHoroscopeFallback(zodiacSignKey, language, todayDateIso);
        if (offlineFallback) {
          setAiHoroscope(offlineFallback);
          setAiHoroscopeError(null);
        } else {
          setAiHoroscope(null);
          setAiHoroscopeError(sanitizeUserFacingErrorMessage(err, t.horoscopeErrorFallback));
        }
      })
      .finally(() => {
        if (!cancelled) setAiHoroscopeLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    activeTab,
    zodiacSignKey,
    language,
    todayDateIso,
    aiHoroscopeNonce,
    t.horoscopeErrorFallback,
    buildOfflineHoroscopeFallback,
  ]);

  const handleSaveBirthProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!portal?.student) return;
    setBirthProfileStatus(null);

    const anySelected = Boolean(birthDayInput || birthMonthInput || birthYearInput);
    const allSelected = Boolean(birthDayInput && birthMonthInput && birthYearInput);
    if (anySelected && !allSelected) {
      setBirthProfileStatus({
        type: 'err',
        text: t.profileIncompleteError,
      });
      return;
    }

    let nextBirthDate = '';
    if (allSelected) {
      const y = Number(birthYearInput);
      const m = Number(birthMonthInput);
      const d = Number(birthDayInput);
      if (!isValidBirthDateParts(y, m, d)) {
        setBirthProfileStatus({
          type: 'err',
          text: t.profileInvalidDateError,
        });
        return;
      }
      nextBirthDate = formatBirthDateIso(y, m, d);
    }

    setSavingBirthProfile(true);
    try {
      await updateOwnStudentBirthdayProfileFirestore({
        studentId: portal.student.id,
        schoolId: portal.student.schoolId,
        fullName: portal.student.fullName,
        gradeLevel: portal.student.gradeLevel,
        section: portal.student.section,
        birthDate: nextBirthDate,
        birthdayPublic: Boolean(nextBirthDate && birthdayPublicInput),
      });
      setBirthProfileStatus({
        type: 'ok',
        text: nextBirthDate ? t.profileSavedOk : t.profileClearedBySaveOk,
      });
    } catch (err) {
      setBirthProfileStatus({
        type: 'err',
        text: sanitizeUserFacingErrorMessage(err, t.horoscopeErrorFallback),
      });
    } finally {
      setSavingBirthProfile(false);
    }
  };

  const handleClearBirthProfile = async () => {
    if (!portal?.student) return;
    setBirthProfileStatus(null);
    setBirthDayInput('');
    setBirthMonthInput('');
    setBirthYearInput('');
    setBirthdayPublicInput(false);
    setSavingBirthProfile(true);
    try {
      await updateOwnStudentBirthdayProfileFirestore({
        studentId: portal.student.id,
        schoolId: portal.student.schoolId,
        fullName: portal.student.fullName,
        gradeLevel: portal.student.gradeLevel,
        section: portal.student.section,
        birthDate: '',
        birthdayPublic: false,
      });
      setBirthProfileStatus({
        type: 'ok',
        text: t.profileClearedOk,
      });
    } catch (err) {
      setBirthProfileStatus({
        type: 'err',
        text: sanitizeUserFacingErrorMessage(err, t.horoscopeErrorFallback),
      });
    } finally {
      setSavingBirthProfile(false);
    }
  };

  const handleSubmitArchiveReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!portal?.student || !archiveReplyTarget) return;
    setArchiveReplyFeedback(null);
    const valErr = validateBirthdayGreetingMessage(archiveReplyText);
    if (valErr) {
      setArchiveReplyFeedback({ type: 'err', text: valErr });
      return;
    }
    setArchiveReplySending(true);
    try {
      await sendBirthdayGreetingFirestore({
        targetStudentId: portal.student.id,
        schoolId: portal.student.schoolId,
        senderRole: 'student',
        senderName: portal.student.fullName,
        senderGradeInfo: `${portal.student.gradeLevel} · ${portal.student.section}`,
        message: archiveReplyText.trim(),
        celebrationYear: new Date().getFullYear(),
        parentGreetingId: archiveReplyTarget.threadRootId,
        replyToSenderName: archiveReplyTarget.senderName,
        replyToMessage: archiveReplyTarget.message,
      });
      setArchiveReplyText('');
      setArchiveReplyTarget(null);
      setArchiveReplyFeedback({ type: 'ok', text: t.replySentOk });
    } catch (err) {
      setArchiveReplyFeedback({
        type: 'err',
        text: sanitizeUserFacingErrorMessage(err, t.horoscopeErrorFallback),
      });
    } finally {
      setArchiveReplySending(false);
    }
  };

  if (loading) {
    return (
      <div dir={dir} className="relative min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
        <CrestBackground />
        <p className="relative z-10 text-sm font-semibold text-slate-600 dark:text-slate-300">
          {t.loadingPortal}
        </p>
      </div>
    );
  }

  if (error || !portal) {
    return (
      <div dir={dir} className="relative min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-6 gap-4 text-center">
        <CrestBackground />
        <p className="relative z-10 text-sm font-bold text-red-700 dark:text-red-300">
          {error ?? t.loadingPortal}
        </p>
        <button
          type="button"
          onClick={onLogout}
          className="relative z-10 min-h-[44px] px-5 rounded-xl bg-[#0F4C81] text-white text-sm font-bold cursor-pointer"
        >
          {t.backToLogin}
        </button>
      </div>
    );
  }

  return (
    <div dir={dir} className={`relative flex-1 w-full max-w-full min-w-0 overflow-x-clip pb-20 lg:pb-12 ${seasonalTheme.pageAmbientGradient}`}>
      <CrestBackground />
      <InAppNotificationBanner
        alerts={activeAlerts}
        dir={dir}
        onOpenAlert={handleOpenAlert}
        onDismissAlert={handleDismissAlert}
      />
      {/* Compact Sticky Top Bar */}
      <header className="sticky top-0 z-30 pt-safe bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-6xl mx-auto px-2.5 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-1.5 sm:gap-3">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <span className="inline-flex shrink-0">
              <SchoolCrest size="sm" />
            </span>
            <span className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-slate-100 font-display truncate">
              {t.brandName}
            </span>
          </div>

          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <LanguageToggle compact />
            <ThemeToggle compact />
            <button
              type="button"
              onClick={() => void loadPortal()}
              aria-label={t.refreshData}
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer shrink-0"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onLogout}
              aria-label={t.logout}
              data-testid="student-logout-btn"
              className="min-w-[38px] min-h-[38px] sm:min-h-[40px] px-2 sm:px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">{t.logout}</span>
            </button>
          </div>
        </div>
      </header>

      <input
        ref={avatarInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={handleAvatarFileSelected}
        className="hidden"
        aria-label={t.avatarAdd}
      />

      <div className="relative z-10 max-w-6xl mx-auto px-3 sm:px-6 pt-4 sm:pt-5 grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
        {/* Desktop Sidebar Navigation (Start/Right in RTL, Profile Tab FIRST at Top) */}
        <aside className={`hidden lg:block lg:col-span-3 backdrop-blur-xs border rounded-2xl p-3.5 sticky top-20 ${seasonalTheme.cardSurface}`}>
          <nav className="space-y-1.5" aria-label={t.tabProfile}>
            <button
              type="button"
              data-testid="student-nav-profile"
              onClick={() => setActiveTab('profile')}
              className={`w-full min-h-[48px] px-3.5 py-2.5 rounded-xl text-base font-bold flex items-center justify-between transition cursor-pointer ${
                activeTab === 'profile'
                  ? seasonalTheme.navActiveTab
                  : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <User className="w-4 h-4 shrink-0" />
                <span>{t.tabProfile}</span>
              </span>
              {birthInsights?.nextBirthday?.isBirthdayToday ? (
                <Cake className="w-4 h-4 text-rose-300" />
              ) : (
                <span className="text-xs opacity-80">{t.optionalTag}</span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('grades')}
              className={`w-full min-h-[48px] px-3.5 py-2.5 rounded-xl text-base font-bold flex items-center justify-between transition cursor-pointer ${
                activeTab === 'grades'
                  ? seasonalTheme.navActiveTab
                  : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <BookOpen className="w-4 h-4 shrink-0" />
                <span>{t.tabGrades}</span>
              </span>
              <span className="flex items-center gap-1.5">
                {unseenGradesCount > 0 && (
                  <span className="font-mono-num text-xs font-bold px-2 py-0.5 rounded-md bg-emerald-600 text-white">
                    {unseenGradesCount}
                  </span>
                )}
                <span className="font-mono-num text-sm opacity-85">{portal.grades.length}</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('schedule')}
              className={`w-full min-h-[48px] px-3.5 py-2.5 rounded-xl text-base font-bold flex items-center justify-between transition cursor-pointer ${
                activeTab === 'schedule'
                  ? seasonalTheme.navActiveTab
                  : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Calendar className="w-4 h-4 shrink-0" />
                <span>{t.tabSchedule}</span>
              </span>
              <span className="flex items-center gap-1.5">
                {unseenScheduleCount > 0 && (
                  <span className="font-mono-num text-xs font-bold px-2 py-0.5 rounded-md bg-sky-600 text-white">
                    {unseenScheduleCount}
                  </span>
                )}
                <span className="font-mono-num text-sm opacity-85">
                  {portal.weeklySchedule.length + scheduleImages.length}
                </span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('exams')}
              className={`w-full min-h-[48px] px-3.5 py-2.5 rounded-xl text-base font-bold flex items-center justify-between transition cursor-pointer ${
                activeTab === 'exams'
                  ? seasonalTheme.navActiveTab
                  : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <ClipboardList className="w-4 h-4 shrink-0" />
                <span>{t.tabExams}</span>
              </span>
              <span className="flex items-center gap-1.5">
                {unseenExamsCount > 0 && (
                  <span className="font-mono-num text-xs font-bold px-2 py-0.5 rounded-md bg-violet-600 text-white">
                    {unseenExamsCount}
                  </span>
                )}
                <span className="font-mono-num text-sm opacity-85">{portal.examSchedule.length}</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('notices')}
              className={`w-full min-h-[48px] px-3.5 py-2.5 rounded-xl text-base font-bold flex items-center justify-between transition cursor-pointer ${
                activeTab === 'notices'
                  ? seasonalTheme.navActiveTab
                  : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Bell className="w-4 h-4 shrink-0" />
                <span>{t.tabNotices}</span>
              </span>
              {unreadCount > 0 && (
                <span className="font-mono-num text-xs font-bold px-2 py-0.5 rounded-md bg-amber-500 text-white">
                  {unreadCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('files')}
              className={`w-full min-h-[48px] px-3.5 py-2.5 rounded-xl text-base font-bold flex items-center justify-between transition cursor-pointer ${
                activeTab === 'files'
                  ? seasonalTheme.navActiveTab
                  : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <FolderOpen className="w-4 h-4 shrink-0" />
                <span>{t.tabFiles}</span>
              </span>
              <span className="flex items-center gap-1.5">
                {unseenFilesCount > 0 && (
                  <span className="font-mono-num text-xs font-bold px-2 py-0.5 rounded-md bg-teal-600 text-white">
                    {unseenFilesCount}
                  </span>
                )}
                <span className="font-mono-num text-sm opacity-85">{portal.files?.length ?? 0}</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('messages')}
              className={`w-full min-h-[48px] px-3.5 py-2.5 rounded-xl text-base font-bold flex items-center justify-between transition cursor-pointer ${
                activeTab === 'messages'
                  ? seasonalTheme.navActiveTab
                  : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <MessageSquare className="w-4 h-4 shrink-0" />
                <span>{t.tabMessages}</span>
              </span>
              {unreadMessagesCount > 0 ? (
                <span className="font-mono-num text-xs font-bold px-2 py-0.5 rounded-md bg-emerald-600 text-white">
                  {unreadMessagesCount}
                </span>
              ) : (
                <span className="font-mono-num text-sm opacity-85">{directMessages.length}</span>
              )}
            </button>
          </nav>

          <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 px-2 space-y-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            <p>{t.studentSidebarNote}</p>
            <DeveloperContactBar compact />
          </div>
        </aside>

        {/* Main Content Area */}
        <main className="lg:col-span-9 space-y-5">
          {!notifBannerDismissed &&
            (osNotifPermission === 'prompt' ||
              osNotifPermission === 'denied' ||
              (bgSyncStatus?.platform === 'android' &&
                (!bgSyncStatus.ignoringBatteryOptimizations || !bgSyncStatus.exactAlarmAllowed))) && (
              <div
                role="region"
                aria-label="إذن الإشعارات"
                className="flex flex-col gap-2.5 rounded-2xl border border-sky-200 dark:border-sky-900 bg-sky-50/90 dark:bg-sky-950/40 px-4 py-3 text-xs sm:text-sm"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <Bell className="w-4 h-4 text-[#0F4C81] dark:text-sky-400 shrink-0 mt-0.5" />
                  <p className="text-slate-800 dark:text-slate-100 leading-relaxed">
                    {osNotifPermission === 'prompt'
                      ? 'فعّلي إشعارات الجهاز لتصلكِ التنبيهات المنبثقة حتى خارج التطبيق عند إضافة أو تعديل الدرجات والامتحانات والملفات والجداول والرسائل والتحديثات.'
                      : osNotifPermission === 'denied'
                      ? 'الإشعارات معطلة من إعدادات الجهاز. فعّليها من إعدادات التطبيق في الهاتف لتظهر التنبيهات المنبثقة للدرجات والامتحانات والتبليغات والتحديثات.'
                      : 'لضمان وصول الإشعارات المنبثقة حتى عند إغلاق التطبيق (خصوصاً هواتف شاومي وسامسونج)، ألغِي تقييد البطارية وفعّلي التشغيل التلقائي والمنبه الدقيق.'}
                  </p>
                </div>
                {notifActionMsg && (
                  <p className="text-[11px] font-semibold text-sky-900 dark:text-sky-200 bg-white/70 dark:bg-slate-900/50 border border-sky-200/70 dark:border-sky-800/70 rounded-lg px-2.5 py-1.5">
                    {notifActionMsg}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  {osNotifPermission === 'prompt' && (
                    <button
                      type="button"
                      onClick={() => void handleEnableOsNotifications()}
                      className="min-h-[34px] px-3.5 rounded-xl bg-[#0F4C81] text-white text-xs font-bold hover:bg-[#0c3e6a] cursor-pointer"
                    >
                      تفعيل الإشعارات
                    </button>
                  )}
                  {bgSyncStatus?.platform === 'android' &&
                    !bgSyncStatus.ignoringBatteryOptimizations && (
                      <button
                        type="button"
                        onClick={() => void handleStudentBatteryExemption()}
                        className="min-h-[34px] px-3 rounded-xl bg-amber-600 text-white text-xs font-bold hover:bg-amber-700 cursor-pointer"
                      >
                        استثناء البطارية
                      </button>
                    )}
                  {bgSyncStatus?.platform === 'android' && !bgSyncStatus.exactAlarmAllowed && (
                    <button
                      type="button"
                      onClick={() => void handleStudentExactAlarmPermission()}
                      className="min-h-[34px] px-3 rounded-xl bg-sky-700 text-white text-xs font-bold hover:bg-sky-800 cursor-pointer"
                    >
                      ضبط المنبه الدقيق
                    </button>
                  )}
                  {isNativeNotificationPlatform() && (
                    <button
                      type="button"
                      onClick={() => void handleStudentAutostartSettings()}
                      className="min-h-[34px] px-3 rounded-xl border border-sky-300 dark:border-sky-700 bg-white/80 dark:bg-slate-900/60 text-sky-900 dark:text-sky-200 text-xs font-bold hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
                    >
                      {bgSyncStatus?.platform === 'android'
                        ? 'التشغيل التلقائي'
                        : 'إعدادات النوافذ المنبثقة'}
                    </button>
                  )}
                  {isNativeNotificationPlatform() && osNotifPermission === 'granted' && (
                    <button
                      type="button"
                      onClick={() => void handleStudentTestPopup()}
                      className="min-h-[34px] px-3 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 text-xs font-bold hover:bg-emerald-100 cursor-pointer"
                    >
                      إشعار تجريبي
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setNotifBannerDismissed(true)}
                    aria-label="إخفاء تنبيه الإشعارات"
                    className="min-h-[34px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-semibold hover:bg-white/70 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    إغلاق
                  </button>
                </div>
              </div>
            )}

          {/* PRIVATE LEVELS & GRADES (ACCOUNT OWNER ONLY) */}
          {activeTab === 'grades' && (
            <section aria-labelledby="grades-heading" className="space-y-4">
              {/* Student's Private Performance Level Card */}
              <div className="bg-white/90 dark:bg-slate-900/90 backdrop-blur-xs border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-sky-50 dark:bg-sky-950/60 text-[#0F4C81] dark:text-sky-400 flex items-center justify-center shrink-0 border border-sky-100 dark:border-sky-900">
                    <Award className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-slate-100">
                        {t.myLevelPrefix}{' '}
                        {overallSummary.count > 0
                          ? localizePerformanceLabel(
                              getPerformanceLevelKey(overallSummary.averagePercentage),
                              language
                            )
                          : t.noGradesYet}
                      </h2>
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                        <Lock className="w-3 h-3" />
                        <span>{t.accountOwnerOnly}</span>
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                      {overallSummary.count > 0
                        ? `${t.termShort}: ${
                            termGradesSummary.count > 0
                              ? `${termGradesSummary.averagePercentage}% (${localizePerformanceLabel(
                                  getPerformanceLevelKey(termGradesSummary.averagePercentage),
                                  language
                                )})`
                              : '—'
                          } · ${t.finalShort}: ${
                            finalGradesSummary.count > 0
                              ? `${finalGradesSummary.averagePercentage}% (${localizePerformanceLabel(
                                  getPerformanceLevelKey(finalGradesSummary.averagePercentage),
                                  language
                                )})`
                              : '—'
                          }`
                        : t.gradesEmptySubtitle}
                    </p>
                  </div>
                </div>
                {overallSummary.count > 0 && (
                  <span
                    className={`px-3 py-1.5 rounded-xl text-xs font-extrabold ${
                      getPerformanceLevelKey(overallSummary.averagePercentage) === 'excellent' ||
                      getPerformanceLevelKey(overallSummary.averagePercentage) === 'very_good'
                        ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                        : getPerformanceLevelKey(overallSummary.averagePercentage) === 'weak'
                        ? 'bg-red-100 dark:bg-red-950/60 text-red-800 dark:text-red-300'
                        : 'bg-sky-100 dark:bg-sky-950/60 text-[#0F4C81] dark:text-sky-300'
                    }`}
                  >
                    {localizePerformanceLabel(
                      getPerformanceLevelKey(overallSummary.averagePercentage),
                      language
                    )}{' '}
                    · {overallSummary.averagePercentage}%
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div className="bg-white/90 dark:bg-slate-900/90 backdrop-blur-xs border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
                  <p className="text-xs text-slate-500 dark:text-slate-400">{t.generalAverage}</p>
                  <p className="mt-1 text-2xl font-extrabold font-mono-num text-[#0F4C81] dark:text-sky-400">
                    {gradeSummary.averagePercentage}%
                  </p>
                  <p className="mt-0.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {gradeSummary.count > 0
                      ? localizePerformanceLabel(
                          getPerformanceLevelKey(gradeSummary.averagePercentage),
                          language
                        )
                      : t.noGradesYet}
                  </p>
                </div>

                <div className="bg-white/90 dark:bg-slate-900/90 backdrop-blur-xs border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
                  <p className="text-xs text-slate-500 dark:text-slate-400">{t.recordedSubjects}</p>
                  <p className="mt-1 text-2xl font-extrabold font-mono-num text-slate-900 dark:text-slate-100">
                    {gradeSummary.passedCount} / {gradeSummary.count}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">{t.passedSubjectsLabel}</p>
                </div>

                <div className="col-span-2 sm:col-span-1 bg-white/90 dark:bg-slate-900/90 backdrop-blur-xs border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
                  <p className="text-xs text-slate-500 dark:text-slate-400">{t.highestSubject}</p>
                  <p className="mt-1 text-base font-extrabold text-slate-900 dark:text-slate-100 truncate">
                    {gradeSummary.highestSubject ? gradeSummary.highestSubject.subject : '—'}
                  </p>
                  <p className="mt-0.5 text-xs font-mono-num text-emerald-700 dark:text-emerald-400 font-semibold">
                    {gradeSummary.highestSubject
                      ? `${gradeSummary.highestSubject.score} / ${gradeSummary.highestSubject.maxScore}`
                      : t.noDataLabel}
                  </p>
                </div>
              </div>

              <div className="bg-white/90 dark:bg-slate-900/90 backdrop-blur-xs border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
                <div className="px-4 sm:px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h1 id="grades-heading" className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-slate-100">
                      {t.gradesLogHeading}
                    </h1>
                    <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums font-mono-num">
                      {filteredGrades.length} / {portal.grades.length}
                    </span>
                  </div>

                  <div className="w-full sm:w-auto grid grid-cols-3 sm:inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 gap-1">
                    {(
                      [
                        ['all', `${t.filterAll} (${portal.grades.length})`],
                        ['term', `${t.filterTerm} (${termGradesCount})`],
                        ['final', `${t.filterFinal} (${finalGradesCount})`],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setGradeFilterCategory(key)}
                        className={`min-h-[34px] px-2 sm:px-3 rounded-lg text-[11px] sm:text-xs font-bold transition cursor-pointer whitespace-nowrap text-center ${
                          gradeFilterCategory === key
                            ? 'bg-white dark:bg-slate-900 text-[#0F4C81] dark:text-sky-400 shadow-xs'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredGrades.length === 0 ? (
                  <p className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                    {portal.grades.length === 0 ? t.noGradesRecorded : t.noGradesInCategory}
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredGrades.map((g) => {
                      const pct = g.maxScore > 0 ? Math.round((g.score / g.maxScore) * 100) : 0;
                      const passed = pct >= 50;
                      const cat = classifyGradeTermCategory(g.term);
                      return (
                        <div
                          key={g.id}
                          className="p-4 sm:px-5 flex items-center justify-between gap-4"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                                {g.subject}
                              </p>
                              <span
                                className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                                  cat === 'final'
                                    ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                                    : 'bg-sky-100 dark:bg-sky-950/60 text-[#0F4C81] dark:text-sky-300'
                                }`}
                              >
                                {cat === 'final'
                                  ? t.finalShort
                                  : language === 'ar'
                                  ? getGradeTermCategoryLabel(g.term)
                                  : t.termShort}
                              </span>
                            </div>
                            {(g.term || g.teacherNote) && (
                              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                                <span>{g.term}</span>
                                {g.teacherNote && (
                                  <>
                                    <span aria-hidden="true"> · </span>
                                    <span>{g.teacherNote}</span>
                                  </>
                                )}
                              </p>
                            )}
                            {adminContacts.length > 0 && !portal.student.messagingBlocked && (
                              <div className="mt-2">
                                <button
                                  type="button"
                                  onClick={() => openMessageAboutGrade(g.subject, g.createdByAdminId)}
                                  className="min-h-[32px] px-2.5 py-1 rounded-lg border border-sky-200 dark:border-sky-800 bg-sky-50/80 dark:bg-sky-950/40 text-[11px] font-bold text-[#0F4C81] dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-900/50 inline-flex items-center gap-1.5 cursor-pointer"
                                >
                                  <MessageSquare className="w-3.5 h-3.5" />
                                  <span>{t.messageAboutSubject}</span>
                                </button>
                              </div>
                            )}
                          </div>
                          <div className="text-end shrink-0">
                            <p
                              className={`text-base sm:text-lg font-extrabold font-mono-num ${
                                passed
                                  ? 'text-[#0F4C81] dark:text-sky-400'
                                  : 'text-red-700 dark:text-red-400'
                              }`}
                              dir="ltr"
                            >
                              {g.score} / {g.maxScore}
                            </p>
                            <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                              {passed ? t.passedLabel : t.needsFollowupLabel} · {pct}%
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>
          )}

          {/* WEEKLY SCHEDULE (WRITTEN + IMAGE) */}
          {activeTab === 'schedule' && (
            <section
              aria-labelledby="schedule-heading"
              className="space-y-4"
            >
              <div className="bg-white/90 dark:bg-slate-900/90 backdrop-blur-xs border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
                <div className="px-4 sm:px-5 py-4 border-b border-slate-200 dark:border-slate-800 space-y-3">
                  <div>
                    <h1 id="schedule-heading" className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-slate-100">
                      {t.weeklyScheduleHeading}
                    </h1>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {portal.student.gradeLevel} · {portal.student.section}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 overflow-x-auto pb-1">
                    {DAYS_ORDER.map((day) => {
                      const count = sortedSchedule.filter((i) => i.dayOfWeek === day).length;
                      const active = selectedDay === day;
                      return (
                        <button
                          key={day}
                          type="button"
                          onClick={() => setSelectedDay(day)}
                          className={`min-h-[40px] px-4 py-2 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 transition cursor-pointer ${
                            active
                              ? 'bg-[#0F4C81] text-white'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
                          }`}
                        >
                          {localizeDayOfWeek(day, language)} ({count})
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Schedule Image Cards */}
                {scheduleImages.length > 0 && (
                    <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 space-y-3">
                      <div className="flex items-center gap-2 text-xs font-bold text-[#0F4C81] dark:text-sky-400">
                        <ImageIcon className="w-4 h-4" />
                        <span>{t.scheduleImageHeading} ({scheduleImages.length})</span>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {scheduleImages.map((img) => (
                          <article
                            key={img.id}
                            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3.5 space-y-3"
                          >
                            <FilePreviewImage
                              fileId={img.id}
                              kind="schedule-image"
                              mimeType={img.mimeType}
                              alt={img.title}
                              token={token}
                              className="w-full h-56 object-contain bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700"
                            />
                            <div className="flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                                  {img.title}
                                </h2>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                                  {fileScopeLabel(img.targetScope, img.targetGrade, img.targetSection, language)} ·{' '}
                                  {formatFileSize(img.fileSize)}
                                </p>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => void handleOpenScheduleZoom(img)}
                                  aria-label={`${t.zoomLabel} ${img.title}`}
                                  className="min-w-[38px] min-h-[38px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center gap-1 cursor-pointer"
                                >
                                  <Maximize2 className="w-3.5 h-3.5" />
                                  <span>{t.zoomLabel}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void downloadAuthenticatedScheduleImage(
                                      img.id,
                                      img.originalName,
                                      token,
                                      img.mimeType
                                    )
                                  }
                                  aria-label={`${t.saveLabel} ${img.title}`}
                                  className="min-w-[38px] min-h-[38px] px-2.5 rounded-xl bg-[#0F4C81] text-white text-xs font-bold hover:bg-[#0c3e6a] flex items-center gap-1 cursor-pointer"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  <span>{t.saveLabel}</span>
                                </button>
                              </div>
                            </div>
                          </article>
                        ))}
                      </div>
                    </div>
                )}

                {/* Written Day Schedule */}
                {daySchedule.length === 0 ? (
                  <p className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                    {t.noWrittenPeriodsForDay} ({localizeDayOfWeek(selectedDay, language)})
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {daySchedule.map((item) => (
                      <div key={item.id} className="p-4 sm:px-5 flex items-center justify-between gap-4">
                        <div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                            <span>{t.periodLabel} {item.periodOrder}</span>
                            <span className="mx-1.5" aria-hidden="true">·</span>
                            <span className="font-mono-num" dir="ltr">
                              {item.startTime} - {item.endTime}
                            </span>
                          </p>
                          <p className="mt-1 text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                            {item.subject}
                          </p>
                          {(item.teacherName || item.room) && (
                            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                              {[item.teacherName, item.room].filter(Boolean).join(' · ')}
                            </p>
                          )}
                        </div>
                        <span className="text-xs font-bold font-mono-num text-[#0F4C81] dark:text-sky-400 shrink-0">
                          #{item.periodOrder}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          )}

          {/* EXAM SCHEDULE */}
          {activeTab === 'exams' && (
            <section
              aria-labelledby="exams-heading"
              className="bg-white/90 dark:bg-slate-900/90 backdrop-blur-xs border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden"
            >
              <div className="px-4 sm:px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <h1 id="exams-heading" className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-slate-100">
                  {t.examsHeading}
                </h1>
                <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums font-mono-num">
                  {sortedExams.length} {t.examsCountUnit}
                </span>
              </div>

              {sortedExams.length === 0 ? (
                <p className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                  {t.noExamsRecorded}
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {sortedExams.map((ex) => {
                    const daysLeft = getDaysUntilExam(ex.examDate);
                    const countdownText =
                      daysLeft === null
                        ? ''
                        : daysLeft === 0
                        ? t.todayLabel
                        : daysLeft === 1
                        ? t.tomorrowLabel
                        : daysLeft > 1
                        ? formatTemplate(t.inDaysPrefix, { days: daysLeft })
                        : t.endedLabel;

                    return (
                      <div key={ex.id} className="p-4 sm:px-5 flex items-start justify-between gap-4">
                        <div>
                          <div
                            className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono-num"
                            dir="ltr"
                          >
                            <span className="font-bold text-[#0F4C81] dark:text-sky-400">
                              {ex.examDate}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{ex.examTime}</span>
                          </div>
                          <p className="mt-1 text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                            {ex.subject}
                          </p>
                          {ex.hall && (
                            <p className="mt-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                              {ex.hall}
                            </p>
                          )}
                          {ex.syllabus && (
                            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                              {t.requiredSyllabusPrefix} {ex.syllabus}
                            </p>
                          )}
                        </div>
                        {countdownText && (
                          <span
                            className={`text-xs font-bold shrink-0 ${
                              daysLeft !== null && daysLeft >= 0 && daysLeft <= 3
                                ? 'text-amber-700 dark:text-amber-400'
                                : 'text-slate-600 dark:text-slate-400'
                            }`}
                          >
                            {countdownText}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* NOTICES */}
          {activeTab === 'notices' && (
            <section
              aria-labelledby="notices-heading"
              className="bg-white/90 dark:bg-slate-900/90 backdrop-blur-xs border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden"
            >
              <div className="px-4 sm:px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <h1 id="notices-heading" className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-slate-100">
                    {t.noticesHeading}
                  </h1>
                  <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {unreadCount} {t.unreadLabel}
                  </span>
                </div>
                {(osNotifPermission === 'prompt' || osNotifPermission === 'denied') && (
                  <button
                    type="button"
                    onClick={() => void handleEnableOsNotifications()}
                    className="min-h-[34px] px-3 rounded-lg bg-[#0F4C81] text-white text-xs font-bold hover:bg-[#0c3e6a] flex items-center gap-1.5 cursor-pointer"
                  >
                    <Bell className="w-3.5 h-3.5" />
                    <span>
                      {osNotifPermission === 'prompt'
                        ? 'تفعيل إشعارات الجهاز'
                        : 'إعادة طلب إذن الإشعارات'}
                    </span>
                  </button>
                )}
              </div>

              {noticeActionStatus && (
                <div
                  role="status"
                  className={`mx-4 sm:mx-5 mt-3 rounded-xl px-3 py-2 text-xs font-bold border ${
                    noticeActionStatus.type === 'ok'
                      ? 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-900/60 text-emerald-800 dark:text-emerald-300'
                      : 'bg-red-50 dark:bg-red-950/35 border-red-200 dark:border-red-900/60 text-red-800 dark:text-red-300'
                  }`}
                >
                  {noticeActionStatus.text}
                </div>
              )}

              {sortedNotices.length === 0 ? (
                <p className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                  {t.noNoticesYet}
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {sortedNotices.map((n) => (
                    <article
                      key={n.id}
                      className={`p-4 sm:px-5 ${!n.isRead ? 'bg-sky-50/40 dark:bg-sky-950/20' : ''}`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                          <span
                            className={
                              n.priority === 'urgent'
                                ? 'font-bold text-red-700 dark:text-red-400'
                                : n.priority === 'important'
                                ? 'font-bold text-amber-700 dark:text-amber-400'
                                : 'font-semibold text-slate-700 dark:text-slate-300'
                            }
                          >
                            {n.priority === 'urgent'
                              ? t.noticeUrgent
                              : n.priority === 'important'
                              ? t.noticeImportant
                              : t.noticeNormal}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-num">
                            {new Date(n.createdAt).toLocaleDateString(intlLocale)}
                          </span>
                          {!n.isRead && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-bold text-[#0F4C81] dark:text-sky-400">{t.newLabel}</span>
                            </>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          {!n.isRead && (
                            <button
                              type="button"
                              onClick={() => void markRead(n.id)}
                              className="min-h-[36px] px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-[#0F4C81] dark:text-sky-400 hover:bg-slate-50 dark:hover:bg-slate-700 flex items-center gap-1.5 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>{t.confirmReadBtn}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={deletingNoticeId === n.id}
                            onClick={() => void handleHideNoticeForSelf(n.id)}
                            aria-label={`حذف تبليغ ${n.title} لدي`}
                            title="حذف التبليغ لدي فقط"
                            className="min-h-[36px] px-2.5 py-1 rounded-lg border border-red-200/80 dark:border-red-900/60 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 text-xs font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>{deletingNoticeId === n.id ? 'جارٍ الحذف...' : 'حذف لدي'}</span>
                          </button>
                        </div>
                      </div>

                      <h2 className="mt-1.5 text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                        {n.title}
                      </h2>
                      <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                        {n.body}
                      </p>
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* FILES & IMAGES */}
          {activeTab === 'files' && (
            <section
              aria-labelledby="files-heading"
              className="bg-white/90 dark:bg-slate-900/90 backdrop-blur-xs border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden"
            >
              <div className="px-4 sm:px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <h1 id="files-heading" className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-slate-100">
                  {t.filesHeading}
                </h1>
                <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {portal.files?.length ?? 0} {t.filesCountUnit}
                </span>
              </div>

              {fileError && (
                <div className="m-4 p-3 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-xs font-semibold text-red-800 dark:text-red-200">
                  {fileError}
                </div>
              )}

              {!portal.files || portal.files.length === 0 ? (
                <p className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                  {t.noFilesYet}
                </p>
              ) : (
                <div className="p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {portal.files.map((file) => {
                    const isImg = isImageMimeType(file.mimeType);
                    return (
                      <article
                        key={file.id}
                        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 flex flex-col justify-between gap-3"
                      >
                        <div className="space-y-2.5">
                          {isImg ? (
                            <FilePreviewImage
                              fileId={file.id}
                              alt={file.title}
                              token={token}
                              mimeType={file.mimeType}
                              className="w-full h-44 object-cover rounded-xl border border-slate-200 dark:border-slate-700"
                            />
                          ) : (
                            <div className="h-24 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 flex items-center justify-center text-[#0F4C81] dark:text-sky-400">
                              <FileText className="w-10 h-10" />
                            </div>
                          )}

                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                            <span className="font-bold text-[#0F4C81] dark:text-sky-400">
                              {fileScopeLabel(file.targetScope, file.targetGrade, file.targetSection, language)}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-num">{formatFileSize(file.fileSize)}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-num">
                              {new Date(file.createdAt).toLocaleDateString(intlLocale)}
                            </span>
                          </div>

                          <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                            {file.title}
                          </h2>
                          {file.description && (
                            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                              {file.description}
                            </p>
                          )}
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate font-mono-num" dir="ltr">
                            {file.originalName}
                          </p>
                        </div>

                        <button
                          type="button"
                          disabled={downloadingId === file.id}
                          onClick={() => void handleDownloadFile(file.id, file.originalName, file.mimeType)}
                          className="w-full min-h-[42px] px-4 rounded-xl bg-[#0F4C81] hover:bg-[#0c3e6a] text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-60 transition cursor-pointer"
                        >
                          <Download className="w-4 h-4 shrink-0" />
                          <span>
                            {downloadingId === file.id ? t.downloadingFileBtn : t.downloadFileBtn}
                          </span>
                        </button>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* TAB 6: PRIVATE DIRECT MESSAGING WITH SUPERVISOR OR DIRECTOR */}
          {activeTab === 'messages' && (
            <section aria-labelledby="messages-heading" className="space-y-4">
              <div className="bg-white/90 dark:bg-slate-900/90 backdrop-blur-xs border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
                  <div>
                    <h1 id="messages-heading" className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-slate-100">
                      {t.messagesHeading}
                    </h1>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {t.messagesSubtitle}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                    <Lock className="w-3.5 h-3.5" />
                    <span>{t.messagesPrivateBadge}</span>
                  </span>
                </div>

                <div className="p-3 rounded-xl bg-sky-50/80 dark:bg-sky-950/35 border border-sky-200 dark:border-sky-900 text-xs text-sky-950 dark:text-sky-200 leading-relaxed">
                  {t.messagesPrivacyNote}
                </div>

                {portal.student.messagingBlocked ? (
                  <div
                    role="alert"
                    className="p-4 rounded-xl bg-red-50 dark:bg-red-950/45 border border-red-200 dark:border-red-900 flex items-start gap-3 text-red-900 dark:text-red-200"
                  >
                    <MessageSquareOff className="w-5 h-5 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <p className="text-sm font-extrabold">
                        {t.messagesBlockedTitle}
                      </p>
                      <p className="text-xs leading-relaxed">
                        {t.messagesBlockedDesc}
                        {portal.student.messagingBlockedReason
                          ? ` (${portal.student.messagingBlockedReason})`
                          : ''}
                      </p>
                    </div>
                  </div>
                ) : adminContacts.length === 0 ? (
                  <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
                    {t.noAdminsToMessage}
                  </p>
                ) : (
                  <form onSubmit={handleSendDirectMessage} className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="dm-recipient"
                          className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                        >
                          {t.recipientLabel}
                        </label>
                        <select
                          id="dm-recipient"
                          value={msgRecipientId}
                          onChange={(e) => setMsgRecipientId(e.target.value)}
                          className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-sm text-slate-900 dark:text-slate-100 focus:border-[#0F4C81] focus:outline-none"
                        >
                          {studentSelectContacts.map((c) => (
                            <option key={c.id} value={c.id}>
                              {formatStudentFacingContactLabel(c, language)}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor="dm-subject"
                          className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                        >
                          {t.subjectOptionalLabel}
                        </label>
                        <input
                          id="dm-subject"
                          type="text"
                          value={msgSubject}
                          onChange={(e) => setMsgSubject(e.target.value)}
                          placeholder={t.subjectPlaceholder}
                          className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-sm text-slate-900 dark:text-slate-100 focus:border-[#0F4C81] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="dm-body"
                        className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                      >
                        {t.messageBodyLabel}
                      </label>
                      <textarea
                        id="dm-body"
                        rows={3}
                        value={msgBody}
                        onChange={(e) => setMsgBody(e.target.value)}
                        placeholder={t.messageBodyPlaceholder}
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 p-3 text-sm text-slate-900 dark:text-slate-100 focus:border-[#0F4C81] focus:outline-none"
                      />
                    </div>

                    {msgStatus && (
                      <div
                        role="status"
                        className={`p-3 rounded-xl border text-xs font-semibold ${
                          msgStatus.type === 'ok'
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-900 dark:text-emerald-200'
                            : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-900 dark:text-red-200'
                        }`}
                      >
                        {msgStatus.text}
                      </div>
                    )}

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={msgSending}
                        className="min-h-[42px] px-5 rounded-xl bg-[#0F4C81] text-white text-xs sm:text-sm font-bold hover:bg-[#0c3e6a] disabled:opacity-60 inline-flex items-center gap-2 cursor-pointer"
                      >
                        <Send className="w-4 h-4" />
                        <span>{msgSending ? t.sendingMessageBtn : t.sendMessageBtn}</span>
                      </button>
                    </div>
                  </form>
                )}
              </div>

              {/* Private Conversation History */}
              <div className="bg-white/90 dark:bg-slate-900/90 backdrop-blur-xs border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
                <div className="px-4 sm:px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                  <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-slate-100">
                    {t.messagesHistoryHeading} ({directMessages.length})
                  </h2>
                </div>

                {msgStatus && (
                  <div className="px-4 sm:px-5 pt-3">
                    <div
                      role="status"
                      className={`p-3 rounded-xl border text-xs font-semibold ${
                        msgStatus.type === 'ok'
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-900 dark:text-emerald-200'
                          : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-900 dark:text-red-200'
                      }`}
                    >
                      {msgStatus.text}
                    </div>
                  </div>
                )}

                {groupedDirectThreads.length === 0 ? (
                  <p className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                    {t.noMessagesHistory}
                  </p>
                ) : (
                  <div className="divide-y divide-slate-200 dark:divide-slate-800">
                    {groupedDirectThreads.map((thread) => {
                      const matchedContact = adminContacts.find((c) => c.id === thread.adminId);
                      const latestMsgWithSubject = thread.messages.find((item) => item.subject?.trim());
                      const threadDisplayLabel = formatStudentFacingThreadLabel(
                        matchedContact,
                        latestMsgWithSubject?.subject,
                        language
                      );
                      return (
                      <div key={thread.adminId} className="p-4 sm:px-5 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <UserCheck className="w-4 h-4 text-[#0F4C81] dark:text-sky-400" />
                            <span className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                              {threadDisplayLabel}
                            </span>
                          </div>
                          {!portal.student.messagingBlocked && (
                            <button
                              type="button"
                              onClick={() => {
                                setMsgRecipientId(thread.adminId);
                                setMsgStatus(null);
                              }}
                              className="text-xs font-bold text-[#0F4C81] dark:text-sky-400 hover:underline cursor-pointer"
                            >
                              {t.messageAgainBtn}
                            </button>
                          )}
                        </div>

                        <div className="space-y-2">
                          {thread.messages.map((m) => {
                            const isFromStudent = m.senderRole === 'student';
                            const delCap = getStudentDirectMessageDeleteCapability(m);
                            const isConfirming =
                              confirmDeleteMsgAction?.id === m.id ? confirmDeleteMsgAction.mode : null;
                            const isDeletingThis = deletingMsgId === m.id;
                            return (
                              <div
                                key={m.id}
                                data-testid={`student-dm-item-${m.id}`}
                                className={`p-3 rounded-xl border text-xs sm:text-sm ${
                                  isFromStudent
                                    ? 'bg-sky-50/70 dark:bg-sky-950/35 border-sky-200 dark:border-sky-900 me-0 sm:me-6'
                                    : 'bg-emerald-50/70 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-900 ms-0 sm:ms-6'
                                }`}
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                                  <span className="font-bold text-slate-800 dark:text-slate-200">
                                    {isFromStudent
                                      ? t.yourMessageLabel
                                      : `${t.replyFromPrefix} ${threadDisplayLabel}`}
                                    {m.subject ? ` · ${m.subject}` : ''}
                                  </span>
                                  <span className="font-mono-num">
                                    {new Date(m.createdAt).toLocaleString(intlLocale, {
                                      dateStyle: 'short',
                                      timeStyle: 'short',
                                    })}
                                  </span>
                                </div>
                                <p className="mt-1.5 text-slate-800 dark:text-slate-100 leading-relaxed whitespace-pre-wrap">
                                  {m.body}
                                </p>
                                {m.attachmentDataBase64 && (
                                  <div className="mt-2.5 pt-2.5 border-t border-slate-200/70 dark:border-slate-700/70 space-y-2">
                                    {isImageMimeType(m.attachmentMimeType || '') && (
                                      <img
                                        src={`data:${m.attachmentMimeType || 'image/jpeg'};base64,${m.attachmentDataBase64}`}
                                        alt={m.attachmentName || t.downloadAttachmentBtn}
                                        className="max-h-56 max-w-full rounded-lg border border-slate-200 dark:border-slate-700 object-contain bg-white"
                                      />
                                    )}
                                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/85 dark:bg-slate-900/75 border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-[11px]">
                                      <span className="font-bold text-slate-700 dark:text-slate-200 truncate">
                                        {m.attachmentName || t.downloadAttachmentBtn}
                                        {m.attachmentSize ? ` (${formatFileSize(m.attachmentSize)})` : ''}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => void downloadDirectMessageAttachment(m)}
                                        className="px-2.5 py-1 rounded-lg bg-[#0F4C81] text-white font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                                      >
                                        <Download className="w-3 h-3" />
                                        <span>{t.downloadAttachmentBtn}</span>
                                      </button>
                                    </div>
                                  </div>
                                )}
                                <div className="mt-2.5 pt-2 border-t border-slate-200/70 dark:border-slate-700/60 flex flex-wrap items-center justify-between gap-2">
                                  <span
                                    className={`text-[11px] font-semibold ${
                                      isFromStudent
                                        ? m.isReadByAdmin
                                          ? 'text-emerald-700 dark:text-emerald-400'
                                          : 'text-amber-700 dark:text-amber-400'
                                        : 'text-slate-500 dark:text-slate-400'
                                    }`}
                                  >
                                    {isFromStudent
                                      ? m.isReadByAdmin
                                        ? t.statusReadForSelfOnly
                                        : t.statusUnreadCanUnsend
                                      : t.statusReceivedForSelfOnly}
                                  </span>

                                  {isConfirming ? (
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="text-[11px] font-bold text-red-700 dark:text-red-400">
                                        {isConfirming === 'unsend'
                                          ? t.confirmUnsendPrompt
                                          : t.confirmDeleteSelfPrompt}
                                      </span>
                                      <button
                                        type="button"
                                        disabled={isDeletingThis}
                                        onClick={() =>
                                          void handleConfirmStudentMessageDelete(m.id, isConfirming)
                                        }
                                        className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold disabled:opacity-50 cursor-pointer"
                                      >
                                        {isDeletingThis
                                          ? t.executingBtn
                                          : isConfirming === 'unsend'
                                          ? t.confirmUnsendBtn
                                          : t.confirmDeleteSelfBtn}
                                      </button>
                                      <button
                                        type="button"
                                        disabled={isDeletingThis}
                                        onClick={() => setConfirmDeleteMsgAction(null)}
                                        className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 text-[11px] font-semibold cursor-pointer"
                                      >
                                        {t.cancelBtn}
                                      </button>
                                    </div>
                                  ) : (
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      {delCap.canUnsendForBoth && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setConfirmDeleteMsgAction({ id: m.id, mode: 'unsend' })
                                          }
                                          aria-label={`${t.unsendForBothBtn} (${m.subject || m.id})`}
                                          className="px-2.5 py-1 rounded-lg border border-red-200 dark:border-red-900/70 bg-white/90 dark:bg-slate-900/75 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                          <span>{t.unsendForBothBtn}</span>
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setConfirmDeleteMsgAction({ id: m.id, mode: 'self' })
                                        }
                                        aria-label={`${t.deleteForMeOnlyBtn} (${m.subject || m.id})`}
                                        className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white/90 dark:bg-slate-900/75 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                        <span>{t.deleteForMeOnlyBtn}</span>
                                      </button>
                                    </div>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>
          )}

          {/* TAB 1 (DEFAULT): STUDENT PROFILE, OPTIONAL BIRTHDATE, ZODIAC & AI DAILY HOROSCOPE */}
          {activeTab === 'profile' && (
            <section aria-labelledby="student-profile-heading" className="space-y-5">
              {/* Seasonal & Monthly Vibrant Profile Banner Card */}
              <div
                data-testid="student-profile-seasonal-card"
                data-season={seasonalTheme.season}
                data-month={seasonalTheme.month}
                className={`backdrop-blur-xs border rounded-2xl p-5 sm:p-6 space-y-5 transition-colors ${seasonalTheme.heroCard}`}
              >
                <div className="flex flex-col items-center text-center gap-3">
                  <div className="relative shrink-0">
                    <StudentAvatar
                      avatarUrl={effectiveAvatarUrl}
                      fullName={portal.student.fullName}
                      token={token}
                      size="lg"
                    />
                    <button
                      type="button"
                      disabled={avatarBusy}
                      onClick={() => avatarInputRef.current?.click()}
                      aria-label={effectiveAvatarUrl ? t.avatarChange : t.avatarAdd}
                      title={effectiveAvatarUrl ? t.avatarChange : t.avatarAdd}
                      className={`absolute -bottom-1 -end-1 w-8 h-8 rounded-full border-2 border-white dark:border-slate-900 shadow-sm flex items-center justify-center cursor-pointer disabled:opacity-60 transition ${seasonalTheme.primaryBtn}`}
                    >
                      <Camera className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="space-y-1.5 min-w-0 max-w-full">
                    <h1
                      id="student-profile-heading"
                      className="text-lg sm:text-2xl font-extrabold text-slate-900 dark:text-slate-100 leading-snug break-words [text-wrap:balance]"
                    >
                      {portal.student.fullName}
                    </h1>
                    <p className={`text-sm sm:text-base font-bold ${seasonalTheme.accentText}`}>
                      {portal.student.gradeLevel} · {portal.student.section}
                    </p>
                    <p
                      data-testid="student-private-account-note"
                      className="inline-flex items-center justify-center gap-1.5 text-xs sm:text-sm font-semibold text-emerald-800 dark:text-emerald-300 leading-relaxed [text-wrap:balance] pt-0.5"
                    >
                      <Lock className="w-3.5 h-3.5 shrink-0" />
                      <span>{t.profilePrivateAccountNote}</span>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      disabled={avatarBusy}
                      onClick={() => avatarInputRef.current?.click()}
                      className={`min-h-[36px] px-3.5 rounded-lg text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 transition ${seasonalTheme.primaryBtn}`}
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>
                        {avatarBusy ? t.avatarUploading : effectiveAvatarUrl ? t.avatarChange : t.avatarAdd}
                      </span>
                    </button>
                    {effectiveAvatarUrl && (
                      <button
                        type="button"
                        disabled={avatarBusy}
                        onClick={() => void handleRemoveAvatar()}
                        aria-label={t.avatarRemoveAria}
                        className="min-h-[36px] px-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-white/80 dark:bg-slate-800/80 text-xs sm:text-sm font-bold text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {avatarFeedback && (
                    <p
                      role="status"
                      className={`text-xs sm:text-sm font-semibold ${
                        avatarFeedback.type === 'ok'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-red-700 dark:text-red-400'
                      }`}
                    >
                      {avatarFeedback.text}
                    </p>
                  )}
                </div>

                <form
                  onSubmit={(e) => void handleSaveBirthProfile(e)}
                  className="pt-4 border-t border-slate-200/80 dark:border-slate-700/70 space-y-4"
                >
                  <div>
                    <p className="text-base font-bold text-slate-900 dark:text-slate-100 mb-3">
                      {t.birthdatePrompt}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label
                          htmlFor="birth-day-select"
                          className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5"
                        >
                          {t.dayLabel}
                        </label>
                        <select
                          id="birth-day-select"
                          value={birthDayInput}
                          onChange={(e) => setBirthDayInput(e.target.value)}
                          className="w-full min-h-[48px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 text-base text-slate-900 dark:text-slate-100 font-mono-num focus:border-sky-600 dark:focus:border-sky-400 focus:outline-none"
                        >
                          <option value="">{t.dayPlaceholder}</option>
                          {Array.from({ length: maxDayInSelectedMonth }, (_, i) => i + 1).map((d) => (
                            <option key={d} value={String(d)}>
                              {d}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor="birth-month-select"
                          className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5"
                        >
                          {t.monthLabel}
                        </label>
                        <select
                          id="birth-month-select"
                          value={birthMonthInput}
                          onChange={(e) => setBirthMonthInput(e.target.value)}
                          className="w-full min-h-[48px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 text-base text-slate-900 dark:text-slate-100 focus:border-sky-600 dark:focus:border-sky-400 focus:outline-none"
                        >
                          <option value="">{t.monthPlaceholder}</option>
                          {getLocalizedMonths(language).map((mName, idx) => (
                            <option key={`${idx + 1}-${mName}`} value={String(idx + 1)}>
                              {idx + 1} - {mName}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor="birth-year-select"
                          className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5"
                        >
                          {t.yearLabel}
                        </label>
                        <select
                          id="birth-year-select"
                          value={birthYearInput}
                          onChange={(e) => setBirthYearInput(e.target.value)}
                          className="w-full min-h-[48px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 text-base text-slate-900 dark:text-slate-100 font-mono-num focus:border-sky-600 dark:focus:border-sky-400 focus:outline-none"
                        >
                          <option value="">{t.yearPlaceholder}</option>
                          {birthYearOptions.map((y) => (
                            <option key={y} value={String(y)}>
                              {y}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>

                  <label className={`flex items-start gap-3 p-4 rounded-xl border cursor-pointer ${seasonalTheme.softPanel}`}>
                    <input
                      type="checkbox"
                      checked={birthdayPublicInput}
                      disabled={!draftBirthDateIso && !portal.student.birthDate}
                      onChange={(e) => setBirthdayPublicInput(e.target.checked)}
                      className="mt-1 w-5 h-5 accent-[#0F4C81] rounded cursor-pointer disabled:opacity-50"
                    />
                    <span className="text-sm sm:text-base leading-relaxed text-slate-800 dark:text-slate-200">
                      <span className="font-extrabold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
                        <Globe className={`w-4 h-4 ${seasonalTheme.accentText}`} />
                        <span>{t.makeBirthdayPublicTitle}</span>
                      </span>
                      <br />
                      <span className="text-sm text-slate-700 dark:text-slate-300">
                        {t.makeBirthdayPublicDesc}
                      </span>
                    </span>
                  </label>

                  {birthProfileStatus && (
                    <div
                      role="status"
                      className={`p-3.5 rounded-xl text-sm sm:text-base font-semibold ${
                        birthProfileStatus.type === 'ok'
                          ? 'bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-300'
                          : 'bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300'
                      }`}
                    >
                      {birthProfileStatus.text}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <button
                      type="submit"
                      disabled={savingBirthProfile}
                      className={`min-h-[48px] px-6 rounded-xl text-sm sm:text-base font-bold disabled:opacity-60 inline-flex items-center gap-2 cursor-pointer transition ${seasonalTheme.primaryBtn}`}
                    >
                      <CheckCircle2 className="w-5 h-5" />
                      <span>{savingBirthProfile ? t.savingLabel : t.saveProfileBtn}</span>
                    </button>

                    {(birthDayInput || birthMonthInput || birthYearInput || portal.student.birthDate) && (
                      <button
                        type="button"
                        disabled={savingBirthProfile}
                        onClick={() => void handleClearBirthProfile()}
                        className="min-h-[48px] px-5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white/80 dark:bg-slate-800/80 text-sm sm:text-base font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer disabled:opacity-50"
                      >
                        {t.clearBirthdateBtn}
                      </button>
                    )}
                  </div>
                </form>
              </div>

              <BirthdayCelebrationsBoard
                viewerRole="student"
                viewerName={portal.student.fullName}
                viewerGradeInfo={`${portal.student.gradeLevel} · ${portal.student.section}`}
                viewerStudentId={portal.student.id}
                schoolId={portal.student.schoolId}
              />

              {!birthInsights ? (
                <div className={`border rounded-2xl p-6 sm:p-8 text-center space-y-3 ${seasonalTheme.cardSurface}`}>
                  <Cake className={`w-10 h-10 mx-auto ${seasonalTheme.accentText}`} />
                  <p className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-slate-100">
                    {t.noBirthdateTitle}
                  </p>
                  <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 max-w-lg mx-auto leading-7">
                    {t.noBirthdateDesc}
                  </p>
                </div>
              ) : (
                <>
                  {birthInsights.nextBirthday?.isBirthdayToday && (
                    <div
                      data-testid="own-floral-birthday-banner"
                      className="relative overflow-hidden p-5 sm:p-6 rounded-2xl border border-rose-200 dark:border-rose-900 bg-rose-50/90 dark:bg-rose-950/40 flex flex-wrap items-center justify-between gap-4"
                    >
                      <ArrivingRosePetalsOverlay />
                      <div className="relative z-10 flex items-center gap-4">
                        <RoseBouquetBadge size="md" />
                        <div className="space-y-1.5">
                          <span className="inline-flex items-center gap-1.5 text-sm font-bold text-rose-800 dark:text-rose-200">
                            <Sparkles className="w-4 h-4" />
                            <span>{t.birthdayRoseArrivalTag}</span>
                          </span>
                          <p className="text-lg sm:text-xl font-extrabold text-rose-950 dark:text-rose-100 [text-wrap:balance]">
                            {t.todayIsYourBirthday} — {portal.student.fullName}
                          </p>
                          <p className="text-sm sm:text-base text-rose-900 dark:text-rose-200">
                            {formatTemplate(t.birthdayOnDateTurning, {
                              date: birthInsights.formattedNextBirthday,
                              age: birthInsights.nextBirthday.turningAge,
                            })}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Age Card */}
                    {birthInsights.age && (
                      <div className={`border rounded-2xl p-5 space-y-2.5 ${seasonalTheme.cardSurface}`}>
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-bold text-slate-600 dark:text-slate-300">
                            {t.yourAgeNowLabel}
                          </p>
                          <span className={`font-mono-num text-sm font-bold ${seasonalTheme.accentText}`}>
                            {birthInsights.formattedBirthDate}
                          </span>
                        </div>
                        <p className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-slate-100">
                          {birthInsights.formattedAge}
                        </p>
                        <p className="text-sm text-slate-600 dark:text-slate-300 font-mono-num">
                          {t.totalDaysSinceBirth}{' '}
                          {birthInsights.age.totalDays.toLocaleString(intlLocale)} {t.daysUnitLabel}
                        </p>
                      </div>
                    )}

                    {/* Next Birthday Card */}
                    {birthInsights.nextBirthday && (
                      <div className={`border rounded-2xl p-5 space-y-2.5 ${seasonalTheme.cardSurface}`}>
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-bold text-slate-600 dark:text-slate-300">
                            {t.nextBirthdayLabel}
                          </p>
                          <Cake className="w-5 h-5 text-rose-600 dark:text-rose-400" />
                        </div>
                        <p className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-slate-100">
                          {birthInsights.nextBirthday.isBirthdayToday
                            ? t.todayIsYourBirthday
                            : birthInsights.formattedDaysRemaining}
                        </p>
                        <p className="text-sm sm:text-base text-slate-700 dark:text-slate-300">
                          {formatTemplate(t.birthdayOnDateTurning, {
                            date: birthInsights.formattedNextBirthday,
                            age: birthInsights.nextBirthday.turningAge,
                          })}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Zodiac & Positive-Only Gemini AI Daily Horoscope Bulletin */}
                  {birthInsights.zodiac && birthInsights.zodiacDetails && (
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
                      <div className={`lg:col-span-5 border rounded-2xl p-5 sm:p-6 space-y-4 ${seasonalTheme.cardSurface}`}>
                        <div className="flex items-center gap-4">
                          <ZodiacArtIcon signKey={birthInsights.zodiac.key} size="lg" />
                          <div className="space-y-1">
                            <p className={`text-sm font-bold ${seasonalTheme.accentText}`}>
                              {t.zodiacTitle}
                            </p>
                            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-slate-100">
                              {birthInsights.zodiacDetails.name}
                            </h2>
                          </div>
                        </div>
                        <div className="space-y-2.5 text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-7">
                          <p>
                            <span className="font-bold text-slate-900 dark:text-slate-100">
                              {t.zodiacElementLabel}
                            </span>{' '}
                            {birthInsights.zodiacDetails.element}
                          </p>
                          <p>
                            <span className="font-bold text-slate-900 dark:text-slate-100">
                              {t.zodiacPeriodLabel}
                            </span>{' '}
                            {birthInsights.zodiacDetails.dateRange}
                          </p>
                          <p className={`p-3.5 rounded-xl border text-base leading-7 ${seasonalTheme.softPanel}`}>
                            {birthInsights.zodiacDetails.traits}
                          </p>
                        </div>
                      </div>

                      <div
                        data-testid="ai-horoscope-card"
                        className={`lg:col-span-7 border rounded-2xl overflow-hidden shadow-xs ${seasonalTheme.cardSurface}`}
                      >
                        <div className={`p-5 sm:p-6 border-b border-slate-200/80 dark:border-slate-700/70 ${seasonalTheme.softPanel}`}>
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-3.5 min-w-0">
                              <ZodiacArtIcon signKey={birthInsights.zodiac.key} size="md" />
                              <div className="space-y-1 min-w-0">
                                <span className={`inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide ${seasonalTheme.accentText}`}>
                                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                                  <span>{t.horoscopeFullBulletinTag}</span>
                                </span>
                                <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-slate-100 [text-wrap:balance]">
                                  {t.horoscopeAiTitlePrefix} {birthInsights.zodiacDetails.name}
                                </h2>
                                <p className="text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-300">
                                  {t.horoscopeAiBadge} · {t.horoscopeDailyBulletinSub} ·{' '}
                                  <span className="font-mono-num">{todayDateIso}</span>
                                </p>
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={aiHoroscopeLoading}
                              onClick={() => setAiHoroscopeNonce((n) => n + 1)}
                              className="min-h-[40px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white/90 dark:bg-slate-800/90 text-sm font-bold text-slate-800 dark:text-slate-100 hover:bg-white dark:hover:bg-slate-700 inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer shrink-0 transition"
                            >
                              <RefreshCw
                                className={`w-4 h-4 ${aiHoroscopeLoading ? 'animate-spin' : ''}`}
                              />
                              <span>{t.horoscopeRefreshBtn}</span>
                            </button>
                          </div>
                        </div>

                        <div className="p-5 sm:p-6">
                          {aiHoroscopeLoading ? (
                            <div className="py-10 flex flex-col items-center justify-center gap-3 text-center">
                              <RefreshCw className={`w-7 h-7 animate-spin ${seasonalTheme.accentText}`} />
                              <p className="text-base font-semibold text-slate-700 dark:text-slate-200">
                                {t.horoscopeGenerating}
                              </p>
                            </div>
                          ) : aiHoroscopeError ? (
                            <div className="p-4 rounded-xl bg-red-50/85 dark:bg-red-950/35 border border-red-200 dark:border-red-900 space-y-3">
                              <p className="text-sm sm:text-base font-semibold text-red-800 dark:text-red-200 leading-relaxed">
                                {aiHoroscopeError}
                              </p>
                              <button
                                type="button"
                                onClick={() => setAiHoroscopeNonce((n) => n + 1)}
                                className="min-h-[40px] px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <RefreshCw className="w-4 h-4" />
                                <span>{t.horoscopeRetryBtn}</span>
                              </button>
                            </div>
                          ) : aiHoroscope ? (
                            <article className="space-y-4 overflow-visible">
                              {aiHoroscope.title && (
                                <div className="flex items-start gap-2.5">
                                  <Sparkles className={`w-5 h-5 mt-1 shrink-0 ${seasonalTheme.accentText}`} />
                                  <h3 className={`text-lg sm:text-xl font-extrabold leading-snug [text-wrap:balance] ${seasonalTheme.accentText}`}>
                                    {aiHoroscope.title}
                                  </h3>
                                </div>
                              )}
                              <div className="p-4 sm:p-5 rounded-2xl border border-slate-200/80 dark:border-slate-700/70 bg-white/80 dark:bg-slate-900/60 space-y-2">
                                <p className={`text-xs sm:text-sm font-extrabold ${seasonalTheme.accentText}`}>
                                  {t.horoscopeFullForecastTitle}
                                </p>
                                <p className="text-base sm:text-[17px] text-slate-800 dark:text-slate-100 leading-8 whitespace-pre-line">
                                  {aiHoroscope.paragraph}
                                </p>
                              </div>

                              {aiHoroscope.compatibility && (
                                <div
                                  data-testid="ai-horoscope-compatibility"
                                  className="p-4 sm:p-5 rounded-2xl border border-rose-200/80 dark:border-rose-900/70 bg-rose-50/75 dark:bg-rose-950/30 space-y-2"
                                >
                                  <p className="text-sm sm:text-base font-extrabold text-rose-800 dark:text-rose-300 inline-flex items-center gap-1.5">
                                    <HeartHandshake className="w-4 h-4 shrink-0" />
                                    <span>{t.horoscopeCompatibilityTitle}</span>
                                  </p>
                                  <p className="text-sm sm:text-base text-slate-800 dark:text-slate-100 leading-7 whitespace-pre-line">
                                    {aiHoroscope.compatibility}
                                  </p>
                                </div>
                              )}

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
                                <div className={`p-4 rounded-xl border ${seasonalTheme.softPanel}`}>
                                  <p className={`text-sm sm:text-base font-extrabold inline-flex items-center gap-1.5 ${seasonalTheme.accentText}`}>
                                    <BookOpen className="w-4 h-4 shrink-0" />
                                    <span>{t.horoscopeCosmicInsightTitle}</span>
                                  </p>
                                  <p className="mt-2 text-sm sm:text-base text-slate-800 dark:text-slate-200 leading-7 whitespace-pre-line">
                                    {aiHoroscope.studyAdvice}
                                  </p>
                                </div>
                                <div className={`p-4 rounded-xl border ${seasonalTheme.secondaryPanel}`}>
                                  <p className="text-sm sm:text-base font-extrabold text-amber-900 dark:text-amber-300 inline-flex items-center gap-1.5">
                                    <Award className="w-4 h-4 shrink-0" />
                                    <span>{t.horoscopeLuckyFocusTitle}</span>
                                  </p>
                                  <p className="mt-2 text-sm sm:text-base font-semibold text-slate-800 dark:text-slate-200 leading-7 whitespace-pre-line">
                                    {aiHoroscope.positiveFocus}
                                  </p>
                                </div>
                              </div>
                            </article>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Owner Student Wishes Archive when Public Mode Enabled */}
                  {portal.student.birthdayPublic && (
                    <div className={`border rounded-2xl p-5 space-y-3.5 ${seasonalTheme.cardSurface}`}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-slate-100">
                          {t.wishesArchiveTitle} ({ownBirthdayGreetings.length})
                        </h2>
                        <span className="text-sm font-bold text-emerald-700 dark:text-emerald-400">
                          {t.wishesPublicActive}
                        </span>
                      </div>

                      {archiveReplyFeedback && (
                        <p
                          role="status"
                          className={`text-xs sm:text-sm font-semibold ${
                            archiveReplyFeedback.type === 'ok'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-red-700 dark:text-red-400'
                          }`}
                        >
                          {archiveReplyFeedback.text}
                        </p>
                      )}

                      {ownGreetingThreads.length === 0 ? (
                        <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300">
                          {t.wishesArchiveEmpty}
                        </p>
                      ) : (
                        <div className="space-y-3">
                          {ownGreetingThreads.map(({ root: g, replies }) => {
                            const isReplyingHere = archiveReplyTarget?.threadRootId === g.id;
                            return (
                              <div
                                key={g.id}
                                className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/60 space-y-2.5"
                              >
                                <div className="flex items-start justify-between gap-3">
                                  <div className="min-w-0 flex-1">
                                    <p className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-slate-100">
                                      {g.senderName}
                                      {g.senderGradeInfo && (
                                        <span className="font-normal text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                                          {' '}
                                          · {g.senderGradeInfo}
                                        </span>
                                      )}
                                    </p>
                                    <p className="mt-1 text-sm sm:text-base text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
                                      {g.message}
                                    </p>
                                  </div>
                                  <div className="flex items-center gap-1 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setArchiveReplyFeedback(null);
                                        if (isReplyingHere && archiveReplyTarget.senderName === g.senderName) {
                                          setArchiveReplyTarget(null);
                                          setArchiveReplyText('');
                                        } else {
                                          setArchiveReplyTarget({
                                            threadRootId: g.id,
                                            senderName: g.senderName,
                                            message: g.message,
                                          });
                                          setArchiveReplyText('');
                                        }
                                      }}
                                      className="min-h-[34px] px-2.5 rounded-lg border border-rose-200 dark:border-rose-800/70 bg-white dark:bg-slate-900 text-xs font-bold text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      <Reply className="w-3.5 h-3.5" />
                                      <span>{t.replyWishBtn}</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => void deleteBirthdayGreetingFirestore(studentId, g.id)}
                                      aria-label={t.deleteGreetingAria}
                                      className="p-2 rounded-lg text-slate-500 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 shrink-0 cursor-pointer"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  </div>
                                </div>

                                {replies.length > 0 && (
                                  <div className="ms-3 sm:ms-5 ps-3 border-s-2 border-rose-200 dark:border-rose-800/70 space-y-2 pt-1">
                                    <p className="text-xs font-bold text-rose-700 dark:text-rose-300">
                                      {formatTemplate(t.repliesCountLabel, { count: replies.length })}
                                    </p>
                                    {replies.map((reply) => (
                                      <div
                                        key={reply.id}
                                        className="p-3 rounded-xl bg-white dark:bg-slate-900/80 border border-slate-200/90 dark:border-slate-700 flex items-start justify-between gap-2.5"
                                      >
                                        <div className="min-w-0 flex-1">
                                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                            <p className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-slate-100">
                                              {reply.senderName}
                                              {reply.senderGradeInfo && (
                                                <span className="font-normal text-slate-600 dark:text-slate-400">
                                                  {' '}
                                                  · {reply.senderGradeInfo}
                                                </span>
                                              )}
                                            </p>
                                            {reply.replyToSenderName && (
                                              <span className="text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                                                {formatTemplate(t.replyingToWishLabel, {
                                                  name: reply.replyToSenderName,
                                                })}
                                              </span>
                                            )}
                                          </div>
                                          <p className="mt-1 text-sm text-slate-800 dark:text-slate-100 leading-relaxed whitespace-pre-wrap">
                                            {reply.message}
                                          </p>
                                        </div>
                                        <div className="flex items-center gap-1 shrink-0">
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setArchiveReplyFeedback(null);
                                              setArchiveReplyTarget({
                                                threadRootId: g.id,
                                                senderName: reply.senderName,
                                                message: reply.message,
                                              });
                                              setArchiveReplyText('');
                                            }}
                                            aria-label={formatTemplate(t.replyingToWishLabel, {
                                              name: reply.senderName,
                                            })}
                                            className="p-1.5 rounded-lg text-rose-600 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                                          >
                                            <Reply className="w-3.5 h-3.5" />
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              void deleteBirthdayGreetingFirestore(studentId, reply.id)
                                            }
                                            aria-label={t.deleteGreetingAria}
                                            className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                                          >
                                            <Trash2 className="w-3.5 h-3.5" />
                                          </button>
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                )}

                                {isReplyingHere && archiveReplyTarget && (
                                  <form
                                    onSubmit={(e) => void handleSubmitArchiveReply(e)}
                                    className="ms-3 sm:ms-5 ps-3 border-s-2 border-rose-400 dark:border-rose-500 space-y-2 pt-1"
                                  >
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <span className="text-xs font-bold text-rose-800 dark:text-rose-200">
                                        {formatTemplate(t.replyingToWishLabel, {
                                          name: archiveReplyTarget.senderName,
                                        })}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setArchiveReplyTarget(null);
                                          setArchiveReplyText('');
                                        }}
                                        className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                                      >
                                        {t.cancelBtn}
                                      </button>
                                    </div>
                                    <div className="flex flex-wrap gap-1.5">
                                      {t.replyPresets.map((preset) => (
                                        <button
                                          key={preset}
                                          type="button"
                                          onClick={() => setArchiveReplyText(preset)}
                                          className="px-2.5 py-1 rounded-lg border border-rose-200 dark:border-rose-800 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:border-rose-400 cursor-pointer text-start"
                                        >
                                          {preset}
                                        </button>
                                      ))}
                                    </div>
                                    <div className="flex flex-col sm:flex-row gap-2">
                                      <input
                                        type="text"
                                        maxLength={300}
                                        value={archiveReplyText}
                                        onChange={(e) => setArchiveReplyText(e.target.value)}
                                        placeholder={formatTemplate(t.replyWishPlaceholder, {
                                          name: archiveReplyTarget.senderName,
                                        })}
                                        aria-label={formatTemplate(t.replyWishPlaceholder, {
                                          name: archiveReplyTarget.senderName,
                                        })}
                                        className="flex-1 min-h-[40px] rounded-xl border border-rose-300 dark:border-rose-800 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100 focus:border-rose-500 focus:outline-none"
                                      />
                                      <button
                                        type="submit"
                                        disabled={archiveReplySending}
                                        className="min-h-[40px] px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-bold disabled:opacity-60 inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 transition"
                                      >
                                        <Send className="w-3.5 h-3.5" />
                                        <span>{archiveReplySending ? t.boardSendingWish : t.sendReplyBtn}</span>
                                      </button>
                                    </div>
                                  </form>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </section>
          )}

          {/* Mobile developer contact footer */}
          <div className="lg:hidden bg-white/90 dark:bg-slate-900/90 backdrop-blur-xs border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
            <DeveloperContactBar />
          </div>
        </main>
      </div>

      {/* Schedule Image Lightbox Modal */}
      {zoomScheduleImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="zoom-schedule-title"
        >
          <div className="w-full max-w-4xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xl">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <h2 id="zoom-schedule-title" className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-slate-100 truncate">
                {zoomScheduleImage.item.title}
              </h2>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    void downloadAuthenticatedScheduleImage(
                      zoomScheduleImage.item.id,
                      zoomScheduleImage.item.originalName,
                      token,
                      zoomScheduleImage.item.mimeType
                    )
                  }
                  className="min-h-[36px] px-3 rounded-xl bg-[#0F4C81] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{t.saveImageLabel}</span>
                </button>
                <button
                  type="button"
                  onClick={handleCloseScheduleZoom}
                  aria-label={t.closePreviewAria}
                  className="min-w-[36px] min-h-[36px] rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="p-3 bg-slate-100 dark:bg-slate-950 max-h-[78vh] overflow-auto flex items-center justify-center">
              <img
                src={zoomScheduleImage.url}
                alt={zoomScheduleImage.item.title}
                className="max-w-full max-h-[72vh] object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}

      {/* Mobile Native Bottom Sheet Drawer for Secondary Student Sections */}
      {showMobileMoreSheet && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex flex-col justify-end bg-slate-950/55 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={t.moreMenuTitle}
          onClick={() => setShowMobileMoreSheet(false)}
        >
          <div
            className="w-full rounded-t-3xl bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 p-4 pb-safe shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700" />
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
                {t.moreMenuTitle}
              </h2>
              <button
                type="button"
                onClick={() => setShowMobileMoreSheet(false)}
                aria-label={t.closeLabel}
                className="min-w-[36px] min-h-[36px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2.5 pb-2">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('exams');
                  setShowMobileMoreSheet(false);
                }}
                className={`relative min-h-[82px] p-3 rounded-2xl border flex flex-col items-center justify-center gap-2 text-xs font-bold cursor-pointer transition ${
                  activeTab === 'exams'
                    ? `border-[#0F4C81] dark:border-sky-400 bg-sky-50/80 dark:bg-sky-950/50 ${seasonalTheme.accentText}`
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/60 text-slate-700 dark:text-slate-200'
                }`}
              >
                <ClipboardList className="w-5 h-5" />
                <span>{t.tabExamsShort}</span>
                {unseenExamsCount > 0 && (
                  <span className="absolute top-2 end-2 min-w-[18px] h-[18px] px-1 rounded-full bg-violet-600 text-white text-[10px] font-mono-num font-bold flex items-center justify-center">
                    {unseenExamsCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('notices');
                  setShowMobileMoreSheet(false);
                }}
                className={`relative min-h-[82px] p-3 rounded-2xl border flex flex-col items-center justify-center gap-2 text-xs font-bold cursor-pointer transition ${
                  activeTab === 'notices'
                    ? `border-[#0F4C81] dark:border-sky-400 bg-sky-50/80 dark:bg-sky-950/50 ${seasonalTheme.accentText}`
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/60 text-slate-700 dark:text-slate-200'
                }`}
              >
                <Bell className="w-5 h-5" />
                <span>{t.tabNoticesShort}</span>
                {unreadCount > 0 && (
                  <span className="absolute top-2 end-2 min-w-[18px] h-[18px] px-1 rounded-full bg-amber-500 text-white text-[10px] font-mono-num font-bold flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('files');
                  setShowMobileMoreSheet(false);
                }}
                className={`relative min-h-[82px] p-3 rounded-2xl border flex flex-col items-center justify-center gap-2 text-xs font-bold cursor-pointer transition ${
                  activeTab === 'files'
                    ? `border-[#0F4C81] dark:border-sky-400 bg-sky-50/80 dark:bg-sky-950/50 ${seasonalTheme.accentText}`
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/60 text-slate-700 dark:text-slate-200'
                }`}
              >
                <FolderOpen className="w-5 h-5" />
                <span>{t.tabFilesShort}</span>
                {unseenFilesCount > 0 && (
                  <span className="absolute top-2 end-2 min-w-[18px] h-[18px] px-1 rounded-full bg-teal-600 text-white text-[10px] font-mono-num font-bold flex items-center justify-center">
                    {unseenFilesCount}
                  </span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Native 5-Tab Bottom Navigation (Profile FIRST + More Sheet) */}
      <nav
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 pb-safe"
        aria-label={t.tabProfile}
      >
        <div className="grid grid-cols-5 h-16">
          <button
            type="button"
            data-testid="mobile-nav-profile"
            onClick={() => {
              setActiveTab('profile');
              setShowMobileMoreSheet(false);
            }}
            className={`px-1 flex flex-col items-center justify-center gap-1 text-[11px] font-bold cursor-pointer ${
              activeTab === 'profile'
                ? seasonalTheme.accentText
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <User className="w-5 h-5" />
            <span className="truncate max-w-full">{t.tabProfileShort}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('grades');
              setShowMobileMoreSheet(false);
            }}
            className={`px-1 relative flex flex-col items-center justify-center gap-1 text-[11px] font-bold cursor-pointer ${
              activeTab === 'grades'
                ? seasonalTheme.accentText
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <BookOpen className="w-5 h-5" />
            <span className="truncate max-w-full">{t.tabGradesShort}</span>
            {unseenGradesCount > 0 && (
              <span className="absolute top-1.5 end-1/4 min-w-[16px] h-[16px] px-1 rounded-full bg-emerald-600 text-white text-[10px] font-mono-num font-bold flex items-center justify-center">
                {unseenGradesCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('schedule');
              setShowMobileMoreSheet(false);
            }}
            className={`px-1 relative flex flex-col items-center justify-center gap-1 text-[11px] font-bold cursor-pointer ${
              activeTab === 'schedule'
                ? seasonalTheme.accentText
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Calendar className="w-5 h-5" />
            <span className="truncate max-w-full">{t.tabScheduleShort}</span>
            {unseenScheduleCount > 0 && (
              <span className="absolute top-1.5 end-1/4 min-w-[16px] h-[16px] px-1 rounded-full bg-sky-600 text-white text-[10px] font-mono-num font-bold flex items-center justify-center">
                {unseenScheduleCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('messages');
              setShowMobileMoreSheet(false);
            }}
            className={`px-1 relative flex flex-col items-center justify-center gap-1 text-[11px] font-bold cursor-pointer ${
              activeTab === 'messages'
                ? seasonalTheme.accentText
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <MessageSquare className="w-5 h-5" />
            <span className="truncate max-w-full">{t.tabMessagesShort}</span>
            {unreadMessagesCount > 0 && (
              <span className="absolute top-1.5 end-1/4 min-w-[16px] h-[16px] px-1 rounded-full bg-emerald-600 text-white text-[10px] font-mono-num font-bold flex items-center justify-center">
                {unreadMessagesCount}
              </span>
            )}
          </button>

          <button
            type="button"
            data-testid="mobile-nav-more"
            aria-expanded={showMobileMoreSheet}
            onClick={() => setShowMobileMoreSheet((v) => !v)}
            className={`px-1 relative flex flex-col items-center justify-center gap-1 text-[11px] font-bold cursor-pointer ${
              activeTab === 'exams' || activeTab === 'notices' || activeTab === 'files' || showMobileMoreSheet
                ? seasonalTheme.accentText
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <LayoutGrid className="w-5 h-5" />
            <span className="truncate max-w-full">{t.moreTab}</span>
            {unreadCount + unseenExamsCount + unseenFilesCount > 0 && (
              <span className="absolute top-1.5 end-1/4 min-w-[16px] h-[16px] px-1 rounded-full bg-amber-500 text-white text-[10px] font-mono-num font-bold flex items-center justify-center">
                {unreadCount + unseenExamsCount + unseenFilesCount}
              </span>
            )}
          </button>
        </div>
      </nav>
    </div>
  );
};
