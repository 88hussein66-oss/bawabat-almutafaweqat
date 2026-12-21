import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Bell,
  BellPlus,
  BookOpen,
  Building2,
  CalendarDays,
  Check,
  Copy,
  Download,
  DownloadCloud,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  KeyRound,
  LayoutGrid,
  Lock,
  LogOut,
  Megaphone,
  MessageSquare,
  MessageSquareOff,
  Paperclip,
  Pencil,
  Plus,
  Search,
  Send,
  ShieldPlus,
  Sparkles,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  downloadAuthenticatedFile,
  downloadAuthenticatedScheduleImage,
  readFileAsBase64,
} from '../utils/fileHelpers';
import {
  CANONICAL_GITHUB_REPO,
  CANONICAL_SCHOOL_NAME,
  DAYS_ORDER,
  GRADE_TERM_PRESETS,
  buildGithubReleaseAssetUrls,
  buildUsernameConflictAlert,
  classifyGradeTermCategory,
  countUnreadDirectMessagesForAdmin,
  extractGithubRepoFromUrls,
  findUsernameConflicts,
  formatDownloadBytesLabel,
  formatFileSize,
  generateReadableStudentPassword,
  generateShortRandomUsernameSuggestions,
  generateUsernameSuggestions,
  getGradeEvaluationLabel,
  getGradeTermCategoryLabel,
  getPerformanceLevelKey,
  getPerformanceLevelLabel,
  isAllowedScheduleImageFile,
  isAllowedUploadFile,
  isAiStudioPreviewHostUrl,
  isImageMimeType,
  parseGradeNumber,
  sanitizeContactLinks,
  sanitizeUserFacingErrorMessage,
  serializeAdminBackgroundMessageSnapshot,
  sortWeeklySchedule,
  summarizeStudentLevels,
  validateDirectMessageInput,
  validateGradeInput,
  validateStudentInput,
  type AccountCredentialIndexEntry,
  type AdminRoleLevel,
  type AdminSummary,
  type DayOfWeek,
  type DirectMessageItem,
  type FileTargetScope,
  type GradeTermCategory,
  type NoticePriority,
  type PerformanceLevelKey,
  type ScheduleImageItem,
  type SchoolFileItem,
  type SchoolGradebookItem,
  type SectionScheduleItem,
  type SocialContactLink,
  type SocialContactPlatform,
  type StudentCredentialDirectoryItem,
  type StudentPortalData,
  type StudentProfile,
  type StudentSummary,
} from '../utils/schoolLogic';
import {
  clearOsDeliveredNotifications,
  ensureOsNotificationChannel,
  getOsNotificationPermissionState,
  isNativeNotificationPlatform,
  registerDevicePushNotifications,
  requestOsNotificationPermission,
  showOsLocalNotifications,
} from '../utils/nativeNotifications';
import firebaseConfig from '../../firebase-applet-config.json';
import { onIdTokenChanged } from 'firebase/auth';
import { auth } from '../firebase';
import { getBakedApiOrigin, resolveApiEndpointUrl } from '../utils/api';
import {
  getBakedGithubRepoSlug,
  syncNativeBackgroundContext,
} from '../plugins/nativeUpdater';
import {
  type AdminLiveSnapshotState,
  type DirectMessageAttachmentPayload,
  addGradeFirestore,
  addSectionScheduleFirestore,
  broadcastNoticeFirestore,
  createSingleStudentFirestore,
  deleteAdminAccountFirestore,
  deleteAdminInviteFirestore,
  deleteDirectMessageForeverFirestore,
  deleteGradeFirestore,
  deleteScheduleImageFirestore,
  deleteSchoolFileFirestore,
  deleteSectionScheduleFirestore,
  downloadDirectMessageAttachment,
  inviteSchoolAdminFirestore,
  markAdminMessagesReadFirestore,
  prepareDirectMessageAttachment,
  publishPublicAppReleaseFirestore,
  regenerateStudentCredentialsFirestore,
  replyAdminDirectMessageFirestore,
  saveDevicePushTokenFirestore,
  savePublicSchoolBrandingFirestore,
  subscribeAdminLiveDashboard,
  subscribeSelectedStudentPortal,
  transferPrimaryAdminEmailFirestore,
  updateAdminCredentialsFirestore,
  updateGradeFirestore,
  updateOwnAdminDisplayNameFirestore,
  uploadScheduleImageFirestore,
  uploadSchoolFileFirestore,
} from '../services/firestoreSchool';
import { useLanguage } from '../hooks/useLanguage';
import { usePublicSchoolConfig } from '../hooks/usePublicSchoolConfig';
import { localizeAdminRole } from '../utils/i18n';
import { AdminAppIconCard } from './AdminAppIconCard';
import { AdminPushNotificationsCard } from './AdminPushNotificationsCard';
import { AdminCredentialsDirectory } from './AdminCredentialsDirectory';
import { AdminStudentEditor } from './AdminStudentEditor';
import { BirthdayCelebrationsBoard } from './BirthdayCelebrationsBoard';
import { CrestBackground } from './CrestBackground';
import { DeveloperContactBar } from './DeveloperContactBar';
import { FilePreviewImage } from './FilePreviewImage';
import { LanguageToggle } from './LanguageToggle';
import { SchoolCrest } from './SchoolCrest';
import { StudentAvatar } from './StudentAvatar';
import { ThemeToggle } from './ThemeToggle';

interface AdminDashboardProps {
  token: string;
  adminId: string;
  schoolId: string;
  adminDisplayName: string;
  adminEmail?: string;
  schoolName: string;
  roleLevel: AdminRoleLevel;
  isPrimary: boolean;
  onUpdateAdminContext: (next: {
    schoolName: string;
    fullName: string;
    roleLevel?: AdminRoleLevel;
    isPrimary?: boolean;
    email?: string;
  }) => void;
  onLogout: () => void;
}

type AdminSection =
  | 'students'
  | 'grades'
  | 'credentials'
  | 'messages'
  | 'schedules'
  | 'files'
  | 'broadcast'
  | 'school'
  | 'admins';

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  token,
  adminId,
  schoolId,
  adminDisplayName,
  adminEmail = '',
  schoolName,
  roleLevel,
  isPrimary,
  onUpdateAdminContext,
  onLogout,
}) => {
  const { language, t, dir, intlLocale } = useLanguage();
  const publicConfig = usePublicSchoolConfig();
  const canManageAdmins = isPrimary || roleLevel === 'director';
  const activeSchoolName = t.schoolName || CANONICAL_SCHOOL_NAME;

  const [section, setSection] = useState<AdminSection>('students');
  const [showMobileMoreSheet, setShowMobileMoreSheet] = useState(false);

  // Editable Supervisor & Student credits + Social contact links (Telegram, Facebook, WhatsApp) + OTA updates
  const [supervisorCreditInput, setSupervisorCreditInput] = useState(publicConfig.supervisorCredit);
  const [preparerCreditInput, setPreparerCreditInput] = useState(publicConfig.preparerCredit);
  const [contactLinksDraft, setContactLinksDraft] = useState<SocialContactLink[]>(
    publicConfig.contactLinks
  );
  const [savingPublicBranding, setSavingPublicBranding] = useState(false);
  const [publicBrandingStatus, setPublicBrandingStatus] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  const [otaVersionLabel, setOtaVersionLabel] = useState(publicConfig.releaseVersionLabel || '1.0.1');
  const [otaTitle, setOtaTitle] = useState(publicConfig.releaseTitle || '');
  const [otaNotes, setOtaNotes] = useState(publicConfig.releaseNotes || '');
  const [otaApkUrl, setOtaApkUrl] = useState(publicConfig.apkDownloadUrl || '');
  const [otaIosUrl, setOtaIosUrl] = useState(publicConfig.iosDownloadUrl || '');
  const [otaGithubRepo, setOtaGithubRepo] = useState(
    () =>
      extractGithubRepoFromUrls(publicConfig.apkDownloadUrl, publicConfig.iosDownloadUrl) ||
      getBakedGithubRepoSlug() ||
      CANONICAL_GITHUB_REPO
  );
  const [publishingOta, setPublishingOta] = useState(false);
  const [otaStatus, setOtaStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [uploadingApk, setUploadingApk] = useState(false);
  const [apkUploadProgress, setApkUploadProgress] = useState<number>(0);
  const [uploadedPkgMeta, setUploadedPkgMeta] = useState<{
    available: boolean;
    versionCode?: number;
    versionName?: string;
    sizeBytes?: number;
    publishedAt?: string;
    apkUrl?: string;
    apkSigningSha256?: string;
  } | null>(null);
  const apkFileInputRef = useRef<HTMLInputElement | null>(null);
  const [students, setStudents] = useState<StudentSummary[]>([]);
  const [rawStudents, setRawStudents] = useState<
    Array<StudentProfile & { username?: string; accessCode?: string; linkedEmail?: string }>
  >([]);
  const [credentials, setCredentials] = useState<StudentCredentialDirectoryItem[]>([]);
  const [credentialIndex, setCredentialIndex] = useState<AccountCredentialIndexEntry[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [gradeFilter, setGradeFilter] = useState('all');

  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const [selectedPortal, setSelectedPortal] = useState<StudentPortalData | null>(null);
  const [loadingPortal, setLoadingPortal] = useState(false);
  const [portalError, setPortalError] = useState<string | null>(null);

  // Create student modal + username collision suggestions
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [cFullName, setCFullName] = useState('');
  const [cUsername, setCUsername] = useState('');
  const [cPassword, setCPassword] = useState('');
  const [cLinkedEmail, setCLinkedEmail] = useState('');
  const [cGrade, setCGrade] = useState('الثاني المتوسط');
  const [cSection, setCSection] = useState('شعبة أ');
  const [cPhone, setCPhone] = useState('');
  const [createErr, setCreateErr] = useState<string | null>(null);
  const [cCollisionWarning, setCCollisionWarning] = useState<string | null>(null);
  const [cSuggestions, setCSuggestions] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);

  // Newly created student credentials banner
  const [createdCredentials, setCreatedCredentials] = useState<{
    fullName: string;
    username: string;
    password: string;
    gradeLevel: string;
    section: string;
  } | null>(null);
  const [copiedNewCreds, setCopiedNewCreds] = useState(false);

  // Unified Section & Grade Weekly Schedules state (written OR image)
  const [usMode, setUsMode] = useState<'written' | 'image'>('written');
  const [sectionSchedules, setSectionSchedules] = useState<SectionScheduleItem[]>([]);
  const [loadingSchedules, setLoadingSchedules] = useState(true);
  const [usGrade, setUsGrade] = useState('الثاني المتوسط');
  const [usSection, setUsSection] = useState('شعبة أ');
  const [usGeneralize, setUsGeneralize] = useState(false);
  const [usDay, setUsDay] = useState<DayOfWeek>('الأحد');
  const [usPeriod, setUsPeriod] = useState('1');
  const [usStart, setUsStart] = useState('08:00');
  const [usEnd, setUsEnd] = useState('08:45');
  const [usSubject, setUsSubject] = useState('');
  const [usTeacher, setUsTeacher] = useState('');
  const [usRoom, setUsRoom] = useState('');
  const [usFilterGrade, setUsFilterGrade] = useState('all');
  const [usFilterSection, setUsFilterSection] = useState('all');
  const [usDeleteAllSections, setUsDeleteAllSections] = useState(false);
  const [usStatus, setUsStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [savingSchedule, setSavingSchedule] = useState(false);

  const [scheduleImages, setScheduleImages] = useState<ScheduleImageItem[]>([]);
  const [loadingScheduleImages, setLoadingScheduleImages] = useState(true);
  const [usImgScope, setUsImgScope] = useState<FileTargetScope>('section');
  const [usImgGrade, setUsImgGrade] = useState('الثاني المتوسط');
  const [usImgSection, setUsImgSection] = useState('شعبة أ');
  const [usImgStudentId, setUsImgStudentId] = useState('');
  const [usImgTitle, setUsImgTitle] = useState('');
  const [usImgFile, setUsImgFile] = useState<File | null>(null);
  const usImgInputRef = useRef<HTMLInputElement | null>(null);
  const [savingScheduleImage, setSavingScheduleImage] = useState(false);

  // Broadcast notice state
  const [bGrade, setBGrade] = useState('all');
  const [bSection, setBSection] = useState('all');
  const [bTitle, setBTitle] = useState('');
  const [bBody, setBBody] = useState('');
  const [bPriority, setBPriority] = useState<NoticePriority>('important');
  const [bStatus, setBStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [sendingBroadcast, setSendingBroadcast] = useState(false);

  // Self school & account settings state
  const [editDisplayName, setEditDisplayName] = useState(adminDisplayName);
  const [schoolStatus, setSchoolStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [savingSchool, setSavingSchool] = useState(false);

  // Quick student password-only reset modal (from student list)
  const [quickPwStudent, setQuickPwStudent] = useState<StudentSummary | null>(null);
  const [quickStudentPw, setQuickStudentPw] = useState('');
  const [quickStudentPwStatus, setQuickStudentPwStatus] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [savingQuickStudentPw, setSavingQuickStudentPw] = useState(false);

  // Primary admin email transfer & own login credentials state
  const [primaryAdminEmail, setPrimaryAdminEmail] = useState(adminEmail || '');
  const [ownCredUsername, setOwnCredUsername] = useState('');
  const [ownCredPassword, setOwnCredPassword] = useState('');
  const [ownCredLoaded, setOwnCredLoaded] = useState(false);
  const [ownCredStatus, setOwnCredStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [savingOwnCred, setSavingOwnCred] = useState(false);

  const [transferEmail, setTransferEmail] = useState('');
  const [revokeOldPrimary, setRevokeOldPrimary] = useState(true);
  const [confirmTransferStep, setConfirmTransferStep] = useState(false);
  const [transferStatus, setTransferStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [transferringPrimary, setTransferringPrimary] = useState(false);

  // School supervisors management state (username+password & optional Google email)
  const [adminAccounts, setAdminAccounts] = useState<AdminSummary[]>([]);
  const [pendingInvites, setPendingInvites] = useState<AdminLiveSnapshotState['pendingInvites']>([]);
  const [loadingAdmins, setLoadingAdmins] = useState(true);
  const [aDisplayName, setADisplayName] = useState('');
  const [aUsername, setAUsername] = useState('');
  const [aPassword, setAPassword] = useState('');
  const [aEmail, setAEmail] = useState('');
  const [aSubjectsText, setASubjectsText] = useState('');
  const [aRoleLevel, setARoleLevel] = useState<'supervisor' | 'director'>('supervisor');
  const [adminFormStatus, setAdminFormStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );
  const [createdAdminBanner, setCreatedAdminBanner] = useState<{
    displayName: string;
    roleLabel: string;
    username?: string;
    password?: string;
    email?: string;
  } | null>(null);
  const [copiedAdminCredId, setCopiedAdminCredId] = useState<string | null>(null);
  const [creatingAdmin, setCreatingAdmin] = useState(false);

  // Inline edit admin credentials state
  const [editingAdminId, setEditingAdminId] = useState<string | null>(null);
  const [eAdminDisplayName, setEAdminDisplayName] = useState('');
  const [eAdminEmail, setEAdminEmail] = useState('');
  const [eAdminUsername, setEAdminUsername] = useState('');
  const [eAdminPassword, setEAdminPassword] = useState('');
  const [eAdminRoleLevel, setEAdminRoleLevel] = useState<'supervisor' | 'director'>('supervisor');
  const [eAdminSubjectsText, setEAdminSubjectsText] = useState('');
  const [eAdminActive, setEAdminActive] = useState(true);
  const [savingAdminEdit, setSavingAdminEdit] = useState(false);

  // School files & images state
  const [schoolFiles, setSchoolFiles] = useState<SchoolFileItem[]>([]);
  const [loadingFiles, setLoadingFiles] = useState(true);
  const [fTitle, setFTitle] = useState('');
  const [fDescription, setFDescription] = useState('');
  const [fScope, setFScope] = useState<FileTargetScope>('school');
  const [fGrade, setFGrade] = useState('الثاني المتوسط');
  const [fSection, setFSection] = useState('شعبة أ');
  const [fStudentId, setFStudentId] = useState('');
  const [fFile, setFFile] = useState<File | null>(null);
  const fInputRef = useRef<HTMLInputElement | null>(null);
  const [fStatus, setFStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [uploadingFile, setUploadingFile] = useState(false);

  // School-wide Levels & Gradebook state (add, view & edit any student's grades)
  const [gradebook, setGradebook] = useState<SchoolGradebookItem[]>([]);
  const [loadingGradebook, setLoadingGradebook] = useState(true);
  const [levelFilter, setLevelFilter] = useState<'all' | PerformanceLevelKey>('all');
  const [gbCategoryFilter, setGbCategoryFilter] = useState<'all' | GradeTermCategory>('all');
  const [gbGradeFilter, setGbGradeFilter] = useState('all');
  const [gbSearch, setGbSearch] = useState('');
  const [gbNewStudentId, setGbNewStudentId] = useState('');
  const [gbNewSubject, setGbNewSubject] = useState('');
  const [gbNewScore, setGbNewScore] = useState('');
  const [gbNewMaxScore, setGbNewMaxScore] = useState('100');
  const [gbNewTerm, setGbNewTerm] = useState('الفصل الأول');
  const [gbNewNote, setGbNewNote] = useState('');
  const [savingGbNew, setSavingGbNew] = useState(false);
  const [editingGbId, setEditingGbId] = useState<string | null>(null);
  const [gbEditSubject, setGbEditSubject] = useState('');
  const [gbEditScore, setGbEditScore] = useState('');
  const [gbEditMaxScore, setGbEditMaxScore] = useState('100');
  const [gbEditTerm, setGbEditTerm] = useState('');
  const [gbEditNote, setGbEditNote] = useState('');
  const [savingGbEdit, setSavingGbEdit] = useState(false);
  const [gbStatus, setGbStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Private direct messages inbox (strictly recipient admin only)
  const [adminMessages, setAdminMessages] = useState<DirectMessageItem[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(true);
  const [activeMsgStudentId, setActiveMsgStudentId] = useState<string | null>(null);
  const [replySubject, setReplySubject] = useState('');
  const [replyBody, setReplyBody] = useState('');
  const [replyAttachment, setReplyAttachment] = useState<DirectMessageAttachmentPayload | null>(null);
  const [preparingReplyAttachment, setPreparingReplyAttachment] = useState(false);
  const replyAttachmentInputRef = useRef<HTMLInputElement | null>(null);
  const [sendingReply, setSendingReply] = useState(false);
  const [msgStatus, setMsgStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const markingReadIdsRef = useRef<Set<string>>(new Set());
  const [optimisticReadMsgIds, setOptimisticReadMsgIds] = useState<Set<string>>(() => new Set());
  const [confirmDeleteMsgId, setConfirmDeleteMsgId] = useState<string | null>(null);
  const [deletingMsgId, setDeletingMsgId] = useState<string | null>(null);
  const [liveAlert, setLiveAlert] = useState<string | null>(null);

  const rawStudentsRef = useRef(rawStudents);
  useEffect(() => {
    rawStudentsRef.current = rawStudents;
  }, [rawStudents]);

  useEffect(() => {
    setEditDisplayName(adminDisplayName);
  }, [schoolName, adminDisplayName]);

  useEffect(() => {
    if (students.length > 0 && !students.some((s) => s.id === gbNewStudentId)) {
      setGbNewStudentId(students[0].id);
    }
  }, [students, gbNewStudentId]);

  const seenAdminMsgIdsRef = useRef<Set<string> | null>(null);
  const adminNotifSetupOnceRef = useRef(false);

  useEffect(() => {
    if (adminNotifSetupOnceRef.current) return;
    adminNotifSetupOnceRef.current = true;
    let active = true;
    let cleanupPush: (() => void) | undefined;

    const initAdminNotifs = async () => {
      await ensureOsNotificationChannel();
      let perm = await getOsNotificationPermissionState();
      if (!active) return;
      if (perm === 'prompt' && isNativeNotificationPlatform()) {
        perm = await requestOsNotificationPermission();
      }
      if (!active) return;
      if (perm === 'granted' && isNativeNotificationPlatform() && adminId) {
        cleanupPush = await registerDevicePushNotifications({
          onToken: async (tokenValue, platform) => {
            await saveDevicePushTokenFirestore({
              token: tokenValue,
              platform,
              role: 'admin',
              adminId,
            });
          },
          onTriggerUpdate: () => {
            window.dispatchEvent(new CustomEvent('mutafawiqat:focus-update-banner'));
          },
        });
      }
    };

    void initAdminNotifs();
    return () => {
      active = false;
      cleanupPush?.();
    };
  }, [adminId]);

  const [authRefreshToken, setAuthRefreshToken] = useState<string>(
    () => auth.currentUser?.refreshToken || ''
  );

  useEffect(() => {
    const unsubToken = onIdTokenChanged(auth, (firebaseUser) => {
      setAuthRefreshToken(firebaseUser?.refreshToken || '');
    });
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void clearOsDeliveredNotifications();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    return () => {
      unsubToken();
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
    };
  }, []);

  const lastSyncedAdminSnapshotRef = useRef<string>('');
  useEffect(() => {
    if (!adminId || loadingMessages || !isNativeNotificationPlatform()) return;
    const serialized = serializeAdminBackgroundMessageSnapshot(adminId, adminMessages);
    const syncKey = `${authRefreshToken}::${serialized}`;
    if (syncKey === lastSyncedAdminSnapshotRef.current) return;
    lastSyncedAdminSnapshotRef.current = syncKey;

    const githubRepo =
      getBakedGithubRepoSlug() ||
      extractGithubRepoFromUrls(publicConfig.apkDownloadUrl, publicConfig.iosDownloadUrl) ||
      CANONICAL_GITHUB_REPO;

    const apiOrigin = getBakedApiOrigin();
    void syncNativeBackgroundContext({
      ...(apiOrigin ? { apiOrigin } : {}),
      githubRepo,
      apiKey: firebaseConfig.apiKey,
      projectId: firebaseConfig.projectId,
      firestoreDatabaseId: firebaseConfig.firestoreDatabaseId || '(default)',
      role: 'admin',
      adminId,
      refreshToken: authRefreshToken || auth.currentUser?.refreshToken || '',
      adminSnapshotJson: serialized,
    });
  }, [
    adminId,
    adminMessages,
    loadingMessages,
    authRefreshToken,
    publicConfig.apkDownloadUrl,
    publicConfig.iosDownloadUrl,
  ]);

  useEffect(() => {
    setLoadingList(true);
    setLoadingGradebook(true);
    setLoadingSchedules(true);
    setLoadingScheduleImages(true);
    setLoadingFiles(true);
    setLoadingMessages(true);
    if (canManageAdmins) setLoadingAdmins(true);

    const unsubscribe = subscribeAdminLiveDashboard(
      adminId,
      canManageAdmins,
      (live) => {
        setPrimaryAdminEmail(live.primaryAdminEmail);
        setStudents(live.students);
        setRawStudents(live.rawStudents);
        setCredentials(live.credentials);
        setCredentialIndex(live.credentialIndex);
        setGradebook(live.gradebook);
        setSectionSchedules(live.sectionSchedules);
        setScheduleImages(live.scheduleImages);
        setSchoolFiles(live.schoolFiles);
        setAdminMessages(live.messages);
        setAdminAccounts(live.admins);
        setPendingInvites(live.pendingInvites);

        const incomingUnread = live.messages.filter(
          (m) => m.senderRole === 'student' && !m.isReadByAdmin
        );
        if (seenAdminMsgIdsRef.current === null) {
          seenAdminMsgIdsRef.current = new Set(incomingUnread.map((m) => m.id));
        } else {
          const freshMsgs = incomingUnread.filter((m) => !seenAdminMsgIdsRef.current!.has(m.id));
          for (const m of incomingUnread) {
            seenAdminMsgIdsRef.current.add(m.id);
          }
          if (freshMsgs.length > 0) {
            void showOsLocalNotifications(
              freshMsgs.slice(0, 4).map((m) => ({
                id: `adm_msg:${m.id}`,
                type: 'message',
                title: `رسالة جديدة من ${m.studentFullName || 'طالبة'}`,
                message: (m.subject ? `${m.subject} — ` : '') + m.body.trim().slice(0, 72),
                targetTab: 'messages',
                createdAt: m.createdAt || new Date().toISOString(),
              })),
              undefined,
              undefined,
              { skipIfAppVisible: true }
            );
          }
        }

        if (!ownCredLoaded) {
          const selfAcc = live.admins.find((a) => a.id === adminId);
          if (selfAcc) {
            setOwnCredUsername(selfAcc.username || '');
            setOwnCredPassword(selfAcc.accessCode || '');
            setOwnCredLoaded(true);
          }
        }

        setLoadingList(false);
        setLoadingGradebook(false);
        setLoadingSchedules(false);
        setLoadingScheduleImages(false);
        setLoadingFiles(false);
        setLoadingMessages(false);
        setLoadingAdmins(false);
      },
      (err) => {
        setLoadingList(false);
        setLoadingGradebook(false);
        setLoadingSchedules(false);
        setLoadingScheduleImages(false);
        setLoadingFiles(false);
        setLoadingMessages(false);
        setLoadingAdmins(false);
        setLiveAlert(
          sanitizeUserFacingErrorMessage(err, 'تعذرت المزامنة السحابية المباشرة حالياً.')
        );
      }
    );

    return () => {
      unsubscribe();
    };
  }, [adminId, canManageAdmins]);

  useEffect(() => {
    setSupervisorCreditInput(publicConfig.supervisorCredit);
    setPreparerCreditInput(publicConfig.preparerCredit);
    setContactLinksDraft(publicConfig.contactLinks);
    if (publicConfig.releaseVersionLabel) setOtaVersionLabel(publicConfig.releaseVersionLabel);
    if (publicConfig.releaseTitle) setOtaTitle(publicConfig.releaseTitle);
    if (publicConfig.releaseNotes) setOtaNotes(publicConfig.releaseNotes);
    if (publicConfig.apkDownloadUrl) setOtaApkUrl(publicConfig.apkDownloadUrl);
    if (publicConfig.iosDownloadUrl) setOtaIosUrl(publicConfig.iosDownloadUrl);
    const detectedRepo =
      extractGithubRepoFromUrls(publicConfig.apkDownloadUrl, publicConfig.iosDownloadUrl) ||
      getBakedGithubRepoSlug();
    if (detectedRepo) setOtaGithubRepo(detectedRepo);
  }, [publicConfig]);

  const handleAddContactLinkDraft = (platform: SocialContactPlatform, defaultLabel: string, placeholderUrl: string) => {
    if (contactLinksDraft.length >= 8) {
      setPublicBrandingStatus({
        type: 'err',
        text: 'الحد الأقصى هو 8 روابط تواصل.',
      });
      return;
    }
    setPublicBrandingStatus(null);
    setContactLinksDraft((prev) => [
      ...prev,
      {
        id: `link_${platform}_${Date.now().toString(36)}`,
        platform,
        label: defaultLabel,
        url: placeholderUrl,
      },
    ]);
  };

  const handleSavePublicBranding = async (e: React.FormEvent) => {
    e.preventDefault();
    setPublicBrandingStatus(null);
    if (!supervisorCreditInput.trim() || !preparerCreditInput.trim()) {
      setPublicBrandingStatus({
        type: 'err',
        text: 'يرجى إدخال نص المشرف ونص الطالب قبل الحفظ.',
      });
      return;
    }
    const sanitized = sanitizeContactLinks(contactLinksDraft);
    const hasInvalidLink = contactLinksDraft.some((item) => {
      const u = item.url.trim();
      const l = item.label.trim();
      return Boolean(u || l) && !sanitized.some((s) => s.id === item.id || s.url === u);
    });
    if (hasInvalidLink && sanitized.length < contactLinksDraft.filter((i) => i.url.trim() || i.label.trim()).length) {
      setPublicBrandingStatus({
        type: 'err',
        text: 'يرجى التأكد أن كل رابط يبدأ بـ https:// (مثل تيليغرام أو فيسبوك أو واتساب) مع اسم واضح للزر وبدون بريد إلكتروني.',
      });
      return;
    }

    setSavingPublicBranding(true);
    try {
      const saved = await savePublicSchoolBrandingFirestore({
        supervisorCredit: supervisorCreditInput.trim(),
        preparerCredit: preparerCreditInput.trim(),
        contactLinks: sanitized,
      });
      setContactLinksDraft(saved.contactLinks);
      setPublicBrandingStatus({
        type: 'ok',
        text: 'تم حفظ حقلي المشرف والطالب وروابط التواصل وتحديثها فوراً في التطبيق والويب.',
      });
    } catch (err) {
      setPublicBrandingStatus({
        type: 'err',
        text: sanitizeUserFacingErrorMessage(err, 'تعذر حفظ تعديلات الحقول وروابط التواصل.'),
      });
    } finally {
      setSavingPublicBranding(false);
    }
  };

  const handlePublishOtaRelease = async (e: React.FormEvent) => {
    e.preventDefault();
    setOtaStatus(null);
    if (isAiStudioPreviewHostUrl(otaApkUrl) || isAiStudioPreviewHostUrl(otaIosUrl)) {
      setOtaStatus({
        type: 'err',
        text: 'لا يمكن نشر رابط معاينة AI Studio (ais-dev) لأنه محمي ويعيد 404 أو صفحة تسجيل دخول على الهواتف. استخدمي رابط إصدار عام (مثل GitHub Releases لمستودع عام Public) أو انشري التطبيق أولاً.',
      });
      return;
    }
    setPublishingOta(true);
    try {
      const published = await publishPublicAppReleaseFirestore({
        releaseVersionLabel: otaVersionLabel,
        releaseTitle: otaTitle,
        releaseNotes: otaNotes,
        apkDownloadUrl: otaApkUrl,
        iosDownloadUrl: otaIosUrl,
      });
      setOtaStatus({
        type: 'ok',
        text: `تم إرسال التحديث (الإصدار ${published.releaseVersionLabel}) لجميع مستخدمي الويب والأندرويد والآيفون لإجراء التنزيل والتحديث التلقائي.`,
      });
    } catch (err) {
      setOtaStatus({
        type: 'err',
        text: sanitizeUserFacingErrorMessage(err, 'تعذر نشر إشعار التحديث للمستخدمين.'),
      });
    } finally {
      setPublishingOta(false);
    }
  };

  useEffect(() => {
    let active = true;
    const { targetUrl } = resolveApiEndpointUrl('/api/app/release/uploaded-meta');
    fetch(targetUrl, { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok || !active) return;
        const data = (await res.json()) as {
          available?: boolean;
          versionCode?: number;
          versionName?: string;
          sizeBytes?: number;
          publishedAt?: string;
          apkUrl?: string;
          apkSigningSha256?: string;
        };
        if (active && data && typeof data.available === 'boolean') {
          setUploadedPkgMeta({
            available: data.available,
            versionCode: data.versionCode,
            versionName: data.versionName,
            sizeBytes: data.sizeBytes,
            publishedAt: data.publishedAt,
            apkUrl: data.apkUrl,
            apkSigningSha256: data.apkSigningSha256,
          });
        }
      })
      .catch(() => {
        // ignore offline errors
      });
    return () => {
      active = false;
    };
  }, []);

  const handleUploadDirectApk = async (file: File | null) => {
    if (!file || uploadingApk) return;
    if (!file.name.toLowerCase().endsWith('.apk')) {
      setOtaStatus({
        type: 'err',
        text: 'يرجى اختيار ملف حزمة أندرويد بامتداد .apk فقط.',
      });
      return;
    }
    if (file.size < 100 * 1024 || file.size > 150 * 1024 * 1024) {
      setOtaStatus({
        type: 'err',
        text: 'حجم ملف الحزمة يجب أن يكون بين 100 كيلوبايت و150 ميجابايت.',
      });
      return;
    }

    setOtaStatus(null);
    setUploadingApk(true);
    setApkUploadProgress(0);

    try {
      const idToken = auth.currentUser ? await auth.currentUser.getIdToken(false) : '';
      const { targetUrl } = resolveApiEndpointUrl('/api/app/release/upload');
      const uploadRes = await new Promise<{
        ok: boolean;
        versionCode: number;
        versionName: string;
        sizeBytes: number;
        publishedAt: string;
        apkUrl: string;
        apkSigningSha256?: string;
        publicReachable: boolean;
      }>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', targetUrl, true);
        xhr.withCredentials = true;
        xhr.setRequestHeader('Content-Type', 'application/vnd.android.package-archive');
        if (idToken) {
          xhr.setRequestHeader('Authorization', `Bearer ${idToken}`);
        }
        xhr.setRequestHeader('x-release-version-name', encodeURIComponent(otaVersionLabel.trim()));
        xhr.setRequestHeader('x-release-title', encodeURIComponent(otaTitle.trim() || 'تحديث جديد متاح للبوابة'));
        xhr.setRequestHeader('x-release-notes', encodeURIComponent(otaNotes.trim()));

        xhr.upload.onprogress = (ev) => {
          if (ev.lengthComputable && ev.total > 0) {
            setApkUploadProgress(Math.min(99, Math.round((ev.loaded * 100) / ev.total)));
          }
        };
        xhr.onload = () => {
          let json: Record<string, unknown> = {};
          try {
            json = JSON.parse(xhr.responseText || '{}') as Record<string, unknown>;
          } catch {
            // ignore
          }
          if (xhr.status >= 200 && xhr.status < 300 && json.ok && typeof json.apkUrl === 'string') {
            resolve({
              ok: true,
              versionCode: Number(json.versionCode || 1),
              versionName: String(json.versionName || otaVersionLabel.trim() || '1.0.1'),
              sizeBytes: Number(json.sizeBytes || file.size),
              publishedAt: String(json.publishedAt || new Date().toISOString()),
              apkUrl: json.apkUrl,
              apkSigningSha256:
                typeof json.apkSigningSha256 === 'string' ? json.apkSigningSha256 : '',
              publicReachable: json.publicReachable === true,
            });
          } else {
            reject(
              new Error(
                typeof json.error === 'string' && json.error
                  ? json.error
                  : 'تعذر رفع حزمة التحديث حالياً.'
              )
            );
          }
        };
        xhr.onerror = () => reject(new Error('تعذر الاتصال بالخادم أثناء رفع الحزمة.'));
        xhr.send(file);
      });

      setApkUploadProgress(100);
      setOtaVersionLabel(uploadRes.versionName);
      setUploadedPkgMeta({
        available: true,
        versionCode: uploadRes.versionCode,
        versionName: uploadRes.versionName,
        sizeBytes: uploadRes.sizeBytes,
        publishedAt: uploadRes.publishedAt,
        apkUrl: uploadRes.apkUrl,
        apkSigningSha256: uploadRes.apkSigningSha256,
      });

      const isReachableByPhones =
        uploadRes.publicReachable && !isAiStudioPreviewHostUrl(uploadRes.apkUrl);

      if (!isReachableByPhones) {
        setOtaStatus({
          type: 'err',
          text: `تم حفظ الحزمة (${uploadRes.versionName} · ${formatDownloadBytesLabel(uploadRes.sizeBytes)}) محلياً على بيئة المعاينة، لكن رابط المعاينة (ais-dev) محمي ولا يمكن للهواتف تنزيله (يعيد 404/صفحة دخول). لنشر الحزمة لكل المستخدمين دون 404: انشري التطبيق على الرابط العام أو اجعلي مستودع GitHub عاماً (Public) ثم ارفعي الإصدار.`,
        });
        return;
      }

      setOtaApkUrl(uploadRes.apkUrl);

      // Automatically notify all users via Firestore publicConfig so the in-app Download/Cancel dialog pops up immediately
      await publishPublicAppReleaseFirestore({
        releaseVersionLabel: uploadRes.versionName,
        releaseTitle: otaTitle.trim() || 'تحديث جديد متاح للبوابة',
        releaseNotes: otaNotes.trim(),
        apkDownloadUrl: uploadRes.apkUrl,
        iosDownloadUrl: otaIosUrl,
      });

      setOtaStatus({
        type: 'ok',
        text: `تم رفع الحزمة (${uploadRes.versionName} · ${formatDownloadBytesLabel(uploadRes.sizeBytes)}) وإرسال إشعار التنزيل والتحديث الداخلي لكل المستخدمين فوراً.`,
      });
    } catch (err) {
      setOtaStatus({
        type: 'err',
        text: sanitizeUserFacingErrorMessage(err, 'تعذر رفع حزمة التحديث المباشرة.'),
      });
    } finally {
      setUploadingApk(false);
      if (apkFileInputRef.current) {
        apkFileInputRef.current.value = '';
      }
    }
  };

  const selectedStudentExists = Boolean(
    selectedStudentId && rawStudents.some((st) => st.id === selectedStudentId)
  );

  useEffect(() => {
    if (!selectedStudentId) {
      setSelectedPortal(null);
      setLoadingPortal(false);
      setPortalError(null);
      return;
    }
    const found = rawStudentsRef.current.find((st) => st.id === selectedStudentId);
    if (!found) {
      setLoadingPortal(true);
      return;
    }

    setLoadingPortal(true);
    setPortalError(null);
    const unsub = subscribeSelectedStudentPortal(found, (portal) => {
      setSelectedPortal(portal);
      setLoadingPortal(false);
      setPortalError(null);
    });
    return () => unsub();
  }, [selectedStudentId, selectedStudentExists]);

  const existingUsernames = useMemo(() => {
    const all = new Set<string>();
    for (const s of rawStudents) {
      const u = (s.username ?? '').trim();
      if (u) all.add(u);
    }
    for (const a of adminAccounts) {
      const u = (a.username ?? '').trim();
      if (u) all.add(u);
    }
    for (const entry of credentialIndex) {
      if (entry.rawUsername) all.add(entry.rawUsername);
    }
    return Array.from(all);
  }, [rawStudents, adminAccounts, credentialIndex]);

  const ownCredUsernameAlert = useMemo(
    () =>
      ownCredUsername.trim()
        ? buildUsernameConflictAlert(
            findUsernameConflicts(ownCredUsername, credentialIndex, adminId)
          )
        : null,
    [ownCredUsername, credentialIndex, adminId]
  );

  const aUsernameAlert = useMemo(
    () =>
      aUsername.trim()
        ? buildUsernameConflictAlert(findUsernameConflicts(aUsername, credentialIndex))
        : null,
    [aUsername, credentialIndex]
  );

  const eAdminUsernameAlert = useMemo(
    () =>
      editingAdminId && eAdminUsername.trim()
        ? buildUsernameConflictAlert(
            findUsernameConflicts(eAdminUsername, credentialIndex, editingAdminId)
          )
        : null,
    [editingAdminId, eAdminUsername, credentialIndex]
  );

  const selectedStudentUsername = useMemo(() => {
    if (!selectedStudentId) return '';
    return rawStudents.find((s) => s.id === selectedStudentId)?.username ?? '';
  }, [rawStudents, selectedStudentId]);

  const selectedStudentLinkedEmail = useMemo(() => {
    if (!selectedStudentId) return '';
    return rawStudents.find((s) => s.id === selectedStudentId)?.linkedEmail ?? '';
  }, [rawStudents, selectedStudentId]);

  const gradeLevels = useMemo(() => {
    const set = new Set<string>();
    for (const s of students) if (s.gradeLevel) set.add(s.gradeLevel);
    for (const sc of sectionSchedules) if (sc.gradeLevel) set.add(sc.gradeLevel);
    return Array.from(set);
  }, [students, sectionSchedules]);

  const availableSections = useMemo(() => {
    const set = new Set<string>();
    for (const s of students) if (s.section) set.add(s.section);
    for (const sc of sectionSchedules) if (sc.section) set.add(sc.section);
    return Array.from(set);
  }, [students, sectionSchedules]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return students.filter((s) => {
      if (gradeFilter !== 'all' && s.gradeLevel !== gradeFilter) return false;
      if (!q) return true;
      return (
        s.fullName.toLowerCase().includes(q) ||
        s.gradeLevel.toLowerCase().includes(q) ||
        s.section.toLowerCase().includes(q)
      );
    });
  }, [students, searchQuery, gradeFilter]);

  const filteredSectionSchedules = useMemo(() => {
    const filtered = sectionSchedules.filter((item) => {
      if (usFilterGrade !== 'all' && item.gradeLevel !== usFilterGrade) return false;
      if (usFilterSection !== 'all' && item.section !== usFilterSection) return false;
      return true;
    });
    return sortWeeklySchedule(filtered);
  }, [sectionSchedules, usFilterGrade, usFilterSection]);

  const filteredScheduleImages = useMemo(() => {
    return scheduleImages.filter((img) => {
      if (
        usFilterGrade !== 'all' &&
        (img.targetScope === 'grade' || img.targetScope === 'section') &&
        img.targetGrade !== usFilterGrade
      ) {
        return false;
      }
      if (
        usFilterSection !== 'all' &&
        img.targetScope === 'section' &&
        img.targetSection !== usFilterSection
      ) {
        return false;
      }
      return true;
    });
  }, [scheduleImages, usFilterGrade, usFilterSection]);

  const levelCounts = useMemo(() => summarizeStudentLevels(students), [students]);

  const levelFilteredStudents = useMemo(() => {
    const q = gbSearch.trim().toLowerCase();
    return [...students]
      .filter((st) => {
        if (gbGradeFilter !== 'all' && st.gradeLevel !== gbGradeFilter) return false;
        if (levelFilter !== 'all' && getPerformanceLevelKey(st.averagePercentage) !== levelFilter) {
          return false;
        }
        if (q) {
          return (
            st.fullName.toLowerCase().includes(q) ||
            st.gradeLevel.toLowerCase().includes(q) ||
            st.section.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => (b.averagePercentage ?? -1) - (a.averagePercentage ?? -1));
  }, [students, gbGradeFilter, levelFilter, gbSearch]);

  const filteredGradebook = useMemo(() => {
    const q = gbSearch.trim().toLowerCase();
    return gradebook.filter((item) => {
      if (gbCategoryFilter !== 'all' && classifyGradeTermCategory(item.term) !== gbCategoryFilter) {
        return false;
      }
      if (gbGradeFilter !== 'all' && item.gradeLevel !== gbGradeFilter) return false;
      if (q) {
        return (
          item.studentFullName.toLowerCase().includes(q) ||
          item.subject.toLowerCase().includes(q) ||
          item.term.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [gradebook, gbCategoryFilter, gbGradeFilter, gbSearch]);

  const unreadAdminMessagesCount = useMemo(
    () => countUnreadDirectMessagesForAdmin(adminMessages, optimisticReadMsgIds),
    [adminMessages, optimisticReadMsgIds]
  );

  const groupedAdminThreads = useMemo(() => {
    const map = new Map<
      string,
      {
        studentId: string;
        studentFullName: string;
        studentGradeLevel: string;
        studentSection: string;
        unreadCount: number;
        lastCreatedAt: string;
        lastSubject: string;
        messages: DirectMessageItem[];
      }
    >();
    for (const m of adminMessages) {
      const existing = map.get(m.studentId);
      const isUnread =
        m.senderRole === 'student' && !m.isReadByAdmin && !optimisticReadMsgIds.has(m.id);
      if (existing) {
        existing.messages.push(m);
        if (isUnread) existing.unreadCount += 1;
        if (m.createdAt >= existing.lastCreatedAt) {
          existing.lastCreatedAt = m.createdAt;
          if (m.subject) existing.lastSubject = m.subject;
        }
      } else {
        map.set(m.studentId, {
          studentId: m.studentId,
          studentFullName: m.studentFullName ?? 'طالبة',
          studentGradeLevel: m.studentGradeLevel ?? '',
          studentSection: m.studentSection ?? '',
          unreadCount: isUnread ? 1 : 0,
          lastCreatedAt: m.createdAt,
          lastSubject: m.subject,
          messages: [m],
        });
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      b.lastCreatedAt.localeCompare(a.lastCreatedAt)
    );
  }, [adminMessages, optimisticReadMsgIds]);

  useEffect(() => {
    if (groupedAdminThreads.length > 0 && !groupedAdminThreads.some((t) => t.studentId === activeMsgStudentId)) {
      const first = groupedAdminThreads[0];
      setActiveMsgStudentId(first.studentId);
      setReplySubject(first.lastSubject);
    }
  }, [groupedAdminThreads, activeMsgStudentId]);

  const activeAdminThread = useMemo(
    () => groupedAdminThreads.find((t) => t.studentId === activeMsgStudentId) ?? null,
    [groupedAdminThreads, activeMsgStudentId]
  );

  const openAdminThread = (studentId: string, defaultSubject: string) => {
    setActiveMsgStudentId(studentId);
    setReplySubject(defaultSubject);
    setMsgStatus(null);
    setConfirmDeleteMsgId(null);
  };

  useEffect(() => {
    if (section !== 'messages' || !activeAdminThread) {
      return;
    }
    const pendingMessages = activeAdminThread.messages.filter(
      (m) => !m.isReadByAdmin && !markingReadIdsRef.current.has(m.id)
    );
    if (pendingMessages.length === 0) return;
    for (const m of pendingMessages) {
      markingReadIdsRef.current.add(m.id);
    }
    setOptimisticReadMsgIds((prev) => {
      const next = new Set(prev);
      for (const m of pendingMessages) next.add(m.id);
      return next;
    });
    void markAdminMessagesReadFirestore(pendingMessages, activeAdminThread.studentId);
  }, [section, activeAdminThread]);

  const checkStudentUsername = useCallback(
    (usernameToCheck: string, _fullNameHint: string) => {
      const takenSet = new Set(existingUsernames.map((u) => u.toLowerCase()));
      const normalized = usernameToCheck.trim().toLowerCase();
      const suggestions = generateShortRandomUsernameSuggestions(takenSet, 4);
      const conflict = findUsernameConflicts(normalized, credentialIndex);
      const alert = buildUsernameConflictAlert(conflict);
      if (normalized && alert) {
        setCCollisionWarning(
          alert.type === 'exact'
            ? `${alert.text} اختاري أحد المقترحات المتاحة أدناه أو اكتبي اسماً مختلفاً:`
            : alert.text
        );
        setCSuggestions(suggestions);
      } else {
        setCCollisionWarning(null);
        setCSuggestions(suggestions);
      }
      if (!usernameToCheck.trim() && suggestions.length > 0) {
        setCUsername(suggestions[0]);
      }
    },
    [existingUsernames, credentialIndex]
  );

  const handleCreateStudent = async (e: React.FormEvent, autoGenerate = false) => {
    e.preventDefault();
    setCreateErr(null);

    if (!autoGenerate) {
      const err = validateStudentInput({
        username: cUsername,
        password: cPassword,
        fullName: cFullName,
        gradeLevel: cGrade,
        requirePassword: true,
      });
      if (err) {
        setCreateErr(err);
        return;
      }
      const normalized = cUsername.trim().toLowerCase();
      const takenSet = new Set(existingUsernames.map((u) => u.toLowerCase()));
      const userConflict = findUsernameConflicts(normalized, credentialIndex);
      if (userConflict.exactMatch || takenSet.has(normalized)) {
        const alert = buildUsernameConflictAlert(userConflict);
        const suggestions = generateShortRandomUsernameSuggestions(takenSet, 4);
        const msg =
          alert?.text || `اسم المستخدم "${normalized}" مستخدم مسبقاً. اختر أحد المقترحات الجاهزة:`;
        setCCollisionWarning(msg);
        setCSuggestions(suggestions);
        setCreateErr(msg);
        return;
      }
    } else {
      if (cFullName.trim().length < 2) {
        setCreateErr('يرجى إدخال اسم الطالبة الكامل أولاً.');
        return;
      }
      if (cGrade.trim().length < 2) {
        setCreateErr('يرجى تحديد الصف الدراسي.');
        return;
      }
    }

    setCreating(true);
    try {
      const res = await createSingleStudentFirestore({
        fullName: cFullName.trim(),
        gradeLevel: cGrade.trim(),
        section: cSection.trim() || 'شعبة أ',
        parentPhone: cPhone.trim(),
        username: autoGenerate ? undefined : cUsername.trim().toLowerCase(),
        accessCode: autoGenerate ? undefined : cPassword,
        linkedEmail: cLinkedEmail.trim() || undefined,
        existingUsernames,
      });

      setCreatedCredentials({
        fullName: res.student.fullName,
        username: res.username,
        password: res.password,
        gradeLevel: res.student.gradeLevel,
        section: res.student.section,
      });

      setCFullName('');
      setCUsername('');
      setCPassword('');
      setCLinkedEmail('');
      setCPhone('');
      setCCollisionWarning(null);
      setCSuggestions([]);
      setShowCreateForm(false);
      setSelectedStudentId(res.student.id);
    } catch (error) {
      setCreateErr(sanitizeUserFacingErrorMessage(error, 'تعذر إنشاء الحساب.'));
    } finally {
      setCreating(false);
    }
  };

  const fillGeneratedStudentCredentials = () => {
    setCreateErr(null);
    setCPassword(generateReadableStudentPassword(8));
    checkStudentUsername('', cFullName);
  };

  const copyNewCredentials = async () => {
    if (!createdCredentials) return;
    const text = `بوابة المتفوقات — ${activeSchoolName}\nالطالبة: ${createdCredentials.fullName} (${createdCredentials.gradeLevel} - ${createdCredentials.section})\nاسم المستخدم: ${createdCredentials.username}\nرمز الدخول: ${createdCredentials.password}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedNewCreds(true);
      setTimeout(() => setCopiedNewCreds(false), 2000);
    } catch {
      // ignore restricted clipboard
    }
  };

  const handleAddSectionSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    setUsStatus(null);
    if (usGrade.trim().length < 2 || usSubject.trim().length < 2) {
      setUsStatus({ type: 'err', text: 'يرجى تحديد الصف الدراسي واسم المادة.' });
      return;
    }

    const gradeTrimmed = usGrade.trim();
    const knownInGrade = Array.from(
      new Set([
        ...students.filter((s) => s.gradeLevel === gradeTrimmed).map((s) => s.section),
        ...sectionSchedules.filter((sc) => sc.gradeLevel === gradeTrimmed).map((sc) => sc.section),
        usSection.trim() || 'شعبة أ',
      ])
    );

    setSavingSchedule(true);
    try {
      const targetSectionsCount = await addSectionScheduleFirestore({
        gradeLevel: gradeTrimmed,
        section: usSection.trim() || 'شعبة أ',
        generalizeToAllSections: usGeneralize,
        knownSections: knownInGrade,
        dayOfWeek: usDay,
        periodOrder: Number(usPeriod) || 1,
        startTime: usStart,
        endTime: usEnd,
        subject: usSubject.trim(),
        teacherName: usTeacher.trim(),
        room: usRoom.trim(),
      });
      setUsSubject('');
      setUsTeacher('');
      setUsRoom('');
      setUsStatus({
        type: 'ok',
        text: usGeneralize
          ? `تم تعميم الحصة مباشرة على جميع شعب "${gradeTrimmed}" (${targetSectionsCount} شعب) ومزامنتها تلقائياً مع حسابات الطالبات.`
          : `تم حفظ الحصة في جدول "${gradeTrimmed} - ${usSection.trim() || 'شعبة أ'}" ومزامنتها تلقائياً أونلاين.`,
      });
    } catch (error) {
      setUsStatus({
        type: 'err',
        text: sanitizeUserFacingErrorMessage(error, 'تعذر حفظ حصة الشعبة.'),
      });
    } finally {
      setSavingSchedule(false);
    }
  };

  const handleDeleteSectionSchedule = async (item: SectionScheduleItem) => {
    setUsStatus(null);
    try {
      await deleteSectionScheduleFirestore(item, sectionSchedules, usDeleteAllSections);
      setUsStatus({
        type: 'ok',
        text: usDeleteAllSections
          ? `تم حذف الحصة من جميع شعب ${item.gradeLevel} وتحديث حسابات الطالبات تلقائياً.`
          : `تم حذف الحصة من ${item.gradeLevel} - ${item.section}.`,
      });
    } catch (error) {
      setUsStatus({
        type: 'err',
        text: sanitizeUserFacingErrorMessage(error, 'تعذر حذف الحصة.'),
      });
    }
  };

  const handleUploadScheduleImage = async (e: React.FormEvent) => {
    e.preventDefault();
    setUsStatus(null);
    if (!usImgFile) {
      setUsStatus({ type: 'err', text: 'يرجى اختيار صورة للجدول أولاً.' });
      return;
    }
    const validation = isAllowedScheduleImageFile(usImgFile.name, usImgFile.type, usImgFile.size);
    if (!validation.valid) {
      setUsStatus({ type: 'err', text: validation.reason ?? 'صيغة الصورة غير مدعومة.' });
      return;
    }
    if ((usImgScope === 'grade' || usImgScope === 'section') && usImgGrade.trim().length < 2) {
      setUsStatus({ type: 'err', text: 'يرجى تحديد الصف الدراسي المستهدف.' });
      return;
    }
    if (usImgScope === 'section' && usImgSection.trim().length < 1) {
      setUsStatus({ type: 'err', text: 'يرجى تحديد الشعبة المستهدفة.' });
      return;
    }
    if (usImgScope === 'student' && !usImgStudentId) {
      setUsStatus({ type: 'err', text: 'يرجى اختيار الطالبة المستهدفة.' });
      return;
    }

    setSavingScheduleImage(true);
    try {
      const dataBase64 = await readFileAsBase64(usImgFile);
      const defaultTitle =
        usImgScope === 'section'
          ? `جدول ${usImgGrade.trim()} - ${usImgSection.trim()}`
          : usImgScope === 'grade'
          ? `جدول ${usImgGrade.trim()}`
          : usImgFile.name.replace(/\.[^.]+$/, '');
      await uploadScheduleImageFirestore({
        targetScope: usImgScope,
        targetGrade: usImgScope === 'grade' || usImgScope === 'section' ? usImgGrade.trim() : '',
        targetSection: usImgScope === 'section' ? usImgSection.trim() : '',
        targetStudentId: usImgScope === 'student' ? usImgStudentId : null,
        title: usImgTitle.trim() || defaultTitle,
        originalName: usImgFile.name,
        mimeType: usImgFile.type,
        fileSize: usImgFile.size,
        dataBase64,
      });
      setUsImgTitle('');
      setUsImgFile(null);
      if (usImgInputRef.current) usImgInputRef.current.value = '';
      setUsStatus({
        type: 'ok',
        text: 'تم رفع صورة الجدول وإرسالها مباشرة لجميع الحسابات المستهدفة أونلاين.',
      });
    } catch (error) {
      setUsStatus({
        type: 'err',
        text: sanitizeUserFacingErrorMessage(error, 'تعذر رفع صورة الجدول.'),
      });
    } finally {
      setSavingScheduleImage(false);
    }
  };

  const handleDeleteScheduleImage = async (imageId: string) => {
    setUsStatus(null);
    try {
      await deleteScheduleImageFirestore(imageId);
      setUsStatus({ type: 'ok', text: 'تم حذف صورة الجدول.' });
    } catch (error) {
      setUsStatus({
        type: 'err',
        text: sanitizeUserFacingErrorMessage(error, 'تعذر حذف صورة الجدول.'),
      });
    }
  };

  const handleBroadcastSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBStatus(null);
    if (bTitle.trim().length < 2 || bBody.trim().length < 2) {
      setBStatus({ type: 'err', text: 'يرجى كتابة عنوان التبليغ ومحتواه.' });
      return;
    }

    const matchingStudents = students.filter((st) => {
      if (bGrade !== 'all' && st.gradeLevel !== bGrade) return false;
      if (bSection !== 'all' && st.section !== bSection) return false;
      return true;
    });
    if (matchingStudents.length === 0) {
      setBStatus({ type: 'err', text: 'لا توجد طالبات ضمن الصف والشعبة المختارة.' });
      return;
    }

    setSendingBroadcast(true);
    try {
      const sentCount = await broadcastNoticeFirestore({
        targetStudentIds: matchingStudents.map((s) => s.id),
        title: bTitle.trim(),
        body: bBody.trim(),
        priority: bPriority,
      });
      setBTitle('');
      setBBody('');
      setBStatus({
        type: 'ok',
        text: `تم إرسال التبليغ مباشرة إلى ${sentCount} طالبة ضمن "${activeSchoolName}" تلقائياً.`,
      });
    } catch (error) {
      setBStatus({
        type: 'err',
        text: sanitizeUserFacingErrorMessage(error, 'تعذر إرسال التبليغ الجماعي.'),
      });
    } finally {
      setSendingBroadcast(false);
    }
  };

  const handleSaveSchoolSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSchoolStatus(null);

    if (editDisplayName.trim().length < 2) {
      setSchoolStatus({ type: 'err', text: 'يرجى إدخال اسم المشرف أو المدير.' });
      return;
    }

    setSavingSchool(true);
    try {
      await updateOwnAdminDisplayNameFirestore(adminId, editDisplayName.trim());
      onUpdateAdminContext({
        schoolName: activeSchoolName,
        fullName: editDisplayName.trim(),
      });
      setSchoolStatus({
        type: 'ok',
        text: 'تم حفظ اسم المشرف ومزامنته سحابياً بنجاح.',
      });
    } catch (error) {
      setSchoolStatus({
        type: 'err',
        text: sanitizeUserFacingErrorMessage(error, 'تعذر حفظ الإعدادات.'),
      });
    } finally {
      setSavingSchool(false);
    }
  };

  const handleQuickStudentPasswordSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickPwStudent) return;
    setQuickStudentPwStatus(null);
    if (quickStudentPw.length < 4) {
      setQuickStudentPwStatus({
        type: 'err',
        text: 'رمز الدخول الجديد يجب أن يكون 4 أحرف على الأقل.',
      });
      return;
    }
    setSavingQuickStudentPw(true);
    try {
      await regenerateStudentCredentialsFirestore(quickPwStudent.id, quickStudentPw);
      setQuickStudentPw('');
      setQuickStudentPwStatus({
        type: 'ok',
        text: `تم تغيير رمز الدخول للطالبة "${quickPwStudent.fullName}" ومزامنته أونلاين فوراً.`,
      });
    } catch (error) {
      setQuickStudentPwStatus({
        type: 'err',
        text: sanitizeUserFacingErrorMessage(error, 'تعذر تغيير رمز الدخول.'),
      });
    } finally {
      setSavingQuickStudentPw(false);
    }
  };

  const generateAdminUsernameAndPassword = (nameSeed: string): { username: string; password: string } => {
    const taken = new Set(existingUsernames.map((u) => u.toLowerCase()));
    for (const entry of credentialIndex) {
      if (entry.usernameLower) taken.add(entry.usernameLower);
    }
    const baseName = nameSeed.trim() || 'staff';
    const suggested =
      generateUsernameSuggestions(baseName, baseName, taken, 1)[0] ||
      `staff_${Math.floor(Math.random() * 9000 + 1000)}`;
    const password = generateReadableStudentPassword(8);
    return { username: suggested, password };
  };

  const handleSaveOwnAdminCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    setOwnCredStatus(null);
    const cleanUser = ownCredUsername.trim();
    const cleanPass = ownCredPassword.trim();
    if (cleanUser) {
      const userConflict = findUsernameConflicts(cleanUser, credentialIndex, adminId);
      if (userConflict.exactMatch) {
        const alert = buildUsernameConflictAlert(userConflict);
        setOwnCredStatus({
          type: 'err',
          text: alert?.text || 'اسم المستخدم مستخدم لحساب آخر، يرجى اختيار اسم مختلف.',
        });
        return;
      }
    }

    setSavingOwnCred(true);
    try {
      await updateAdminCredentialsFirestore({
        targetAdminId: adminId,
        username: cleanUser,
        accessCode: cleanPass,
      });
      setOwnCredStatus({
        type: 'ok',
        text: cleanUser
          ? 'تم حفظ اسم المستخدم وكلمة المرور الإدارية! يمكنكِ الآن تسجيل الدخول بهما من تبويب «دخول الإدارة» من أي جهاز.'
          : 'تم إزالة بيانات الدخول بكلمة المرور والإبقاء على الدخول بالبريد الإلكتروني.',
      });
    } catch (error) {
      setOwnCredStatus({
        type: 'err',
        text: sanitizeUserFacingErrorMessage(error, 'تعذر حفظ بيانات الدخول.'),
      });
    } finally {
      setSavingOwnCred(false);
    }
  };

  const handleTransferPrimaryAdminEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setTransferStatus(null);
    const cleanTarget = transferEmail.trim().toLowerCase();
    if (!cleanTarget || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanTarget)) {
      setTransferStatus({
        type: 'err',
        text: 'يرجى إدخال بريد إلكتروني صحيح للتحويل إليه.',
      });
      return;
    }
    if (!confirmTransferStep) {
      setConfirmTransferStep(true);
      return;
    }

    setTransferringPrimary(true);
    try {
      const result = await transferPrimaryAdminEmailFirestore({
        newEmail: cleanTarget,
        currentAdminId: adminId,
        revokePreviousAccess: revokeOldPrimary,
      });
      setConfirmTransferStep(false);
      setTransferEmail('');
      setPrimaryAdminEmail(result.newEmail);

      if (revokeOldPrimary) {
        setTransferStatus({
          type: 'ok',
          text: `تم نقل الإدارة الرئيسية إلى البريد (${result.newEmail}) وإلغاء صلاحية البريد السابق. جاري تسجيل الخروج لتتمكن من الدخول بالبريد الجديد...`,
        });
        setTimeout(() => {
          onLogout();
        }, 1600);
      } else {
        onUpdateAdminContext({
          schoolName: activeSchoolName,
          fullName: editDisplayName.trim() || adminDisplayName,
          roleLevel: 'director',
          isPrimary: false,
        });
        setTransferStatus({
          type: 'ok',
          text: `تم نقل الإدارة الرئيسية إلى البريد (${result.newEmail}) بنجاح، وبقي حسابكِ الحالي بصلاحية مدير مدرسة مساعد.`,
        });
      }
    } catch (error) {
      setTransferStatus({
        type: 'err',
        text: sanitizeUserFacingErrorMessage(error, 'تعذر تحويل البريد الرئيسي.'),
      });
    } finally {
      setTransferringPrimary(false);
    }
  };

  const handleCreateAdminAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminFormStatus(null);
    setCreatedAdminBanner(null);

    const targetRole: 'supervisor' | 'director' = isPrimary ? aRoleLevel : 'supervisor';
    const subjects = aSubjectsText
      .split(/[،,]/)
      .map((s) => s.trim())
      .filter(Boolean);

    const cleanUser = aUsername.trim();
    const cleanPass = aPassword.trim();
    if (cleanUser) {
      const userConflict = findUsernameConflicts(cleanUser, credentialIndex);
      if (userConflict.exactMatch) {
        const alert = buildUsernameConflictAlert(userConflict);
        setAdminFormStatus({
          type: 'err',
          text:
            alert?.text ||
            'اسم المستخدم مستخدم بالفعل، يرجى اختيار اسم آخر أو الضغط على «توليد تلقائي».',
        });
        return;
      }
    }

    setCreatingAdmin(true);
    try {
      const created = await inviteSchoolAdminFirestore({
        email: aEmail.trim(),
        username: cleanUser,
        accessCode: cleanPass,
        displayName: aDisplayName.trim(),
        roleLevel: targetRole,
        subjects,
      });
      const savedName = aDisplayName.trim();
      setADisplayName('');
      setAUsername('');
      setAPassword('');
      setAEmail('');
      setASubjectsText('');
      setCreatedAdminBanner({
        displayName: savedName,
        roleLabel: targetRole === 'director' ? 'مدير مدرسة' : 'مشرف مدرسة',
        username: created.username,
        password: created.accessCode,
        email: created.email,
      });
      setAdminFormStatus({
        type: 'ok',
        text: `تمت إضافة (${savedName}) وتفعيل حسابه مباشرة وبشكل تلقائي.`,
      });
    } catch (error) {
      setAdminFormStatus({
        type: 'err',
        text: sanitizeUserFacingErrorMessage(error, 'تعذر إضافة الحساب الإداري.'),
      });
    } finally {
      setCreatingAdmin(false);
    }
  };

  const startEditAdminAccount = (acc: AdminSummary) => {
    setEditingAdminId(acc.id);
    setEAdminDisplayName(acc.displayName);
    setEAdminEmail(acc.email || '');
    setEAdminUsername(acc.username || '');
    setEAdminPassword(acc.accessCode || '');
    setEAdminRoleLevel(acc.roleLevel === 'director' ? 'director' : 'supervisor');
    setEAdminSubjectsText((acc.subjects ?? []).join('، '));
    setEAdminActive(acc.active !== false);
    setAdminFormStatus(null);
  };

  const handleSaveAdminAccountEdit = async (e: React.FormEvent, acc: AdminSummary) => {
    e.preventDefault();
    setAdminFormStatus(null);
    const cleanUser = eAdminUsername.trim();
    const cleanPass = eAdminPassword.trim();
    if (cleanUser) {
      const userConflict = findUsernameConflicts(cleanUser, credentialIndex, acc.id);
      if (userConflict.exactMatch) {
        const alert = buildUsernameConflictAlert(userConflict);
        setAdminFormStatus({
          type: 'err',
          text: alert?.text || 'اسم المستخدم مستخدم لحساب آخر.',
        });
        return;
      }
    }

    const subjects = eAdminSubjectsText
      .split(/[،,]/)
      .map((s) => s.trim())
      .filter(Boolean);

    setSavingAdminEdit(true);
    try {
      await updateAdminCredentialsFirestore({
        targetAdminId: acc.id,
        displayName: eAdminDisplayName.trim(),
        email: acc.isPrimary ? undefined : eAdminEmail.trim(),
        username: cleanUser,
        accessCode: eAdminPassword.trim(),
        roleLevel: !acc.isPrimary && isPrimary ? eAdminRoleLevel : undefined,
        subjects,
        active: acc.isPrimary ? true : eAdminActive,
      });
      setEditingAdminId(null);
      setAdminFormStatus({
        type: 'ok',
        text: `تم تحديث بيانات الدخول والصلاحيات للحساب (${eAdminDisplayName.trim()}) ومزامنتها فوراً.`,
      });
    } catch (error) {
      setAdminFormStatus({
        type: 'err',
        text: sanitizeUserFacingErrorMessage(error, 'تعذر حفظ تعديلات الحساب الإداري.'),
      });
    } finally {
      setSavingAdminEdit(false);
    }
  };

  const copyAdminCredentialText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedAdminCredId(id);
      setTimeout(() => {
        setCopiedAdminCredId((prev) => (prev === id ? null : prev));
      }, 2000);
    } catch {
      // ignore clipboard error
    }
  };

  const handleDeletePendingInvite = async (inviteId: string) => {
    setAdminFormStatus(null);
    try {
      await deleteAdminInviteFirestore(inviteId);
      setAdminFormStatus({ type: 'ok', text: 'تم إلغاء التفويض المعلّق.' });
    } catch (error) {
      setAdminFormStatus({
        type: 'err',
        text: sanitizeUserFacingErrorMessage(error, 'تعذر إلغاء التفويض.'),
      });
    }
  };

  const handleDeleteAdminAccount = async (targetId: string) => {
    setAdminFormStatus(null);
    try {
      await deleteAdminAccountFirestore(targetId);
      if (editingAdminId === targetId) setEditingAdminId(null);
      setAdminFormStatus({ type: 'ok', text: 'تم حذف الحساب الإداري.' });
    } catch (error) {
      setAdminFormStatus({
        type: 'err',
        text: sanitizeUserFacingErrorMessage(error, 'تعذر حذف الحساب.'),
      });
    }
  };

  const handleUploadSchoolFile = async (e: React.FormEvent) => {
    e.preventDefault();
    setFStatus(null);
    if (!fFile) {
      setFStatus({ type: 'err', text: 'يرجى اختيار صورة أو ملف للرفع.' });
      return;
    }
    const validation = isAllowedUploadFile(fFile.name, fFile.type, fFile.size);
    if (!validation.valid) {
      setFStatus({ type: 'err', text: validation.reason || 'صيغة الملف غير مدعومة.' });
      return;
    }
    if (fScope === 'grade' && fGrade.trim().length < 2) {
      setFStatus({ type: 'err', text: 'يرجى تحديد الصف الدراسي المستهدف.' });
      return;
    }
    if (fScope === 'section' && (fGrade.trim().length < 2 || fSection.trim().length < 1)) {
      setFStatus({ type: 'err', text: 'يرجى تحديد الصف والشعبة المستهدفين.' });
      return;
    }
    if (fScope === 'student' && !fStudentId) {
      setFStatus({ type: 'err', text: 'يرجى اختيار الطالب المستهدف.' });
      return;
    }

    setUploadingFile(true);
    try {
      const dataBase64 = await readFileAsBase64(fFile);
      await uploadSchoolFileFirestore({
        targetScope: fScope,
        targetGrade: fScope === 'grade' || fScope === 'section' ? fGrade.trim() : '',
        targetSection: fScope === 'section' ? fSection.trim() : '',
        targetStudentId: fScope === 'student' ? fStudentId : null,
        title: fTitle.trim() || fFile.name.replace(/\.[^.]+$/, ''),
        description: fDescription.trim(),
        originalName: fFile.name,
        mimeType: fFile.type,
        fileSize: fFile.size,
        dataBase64,
      });
      setFTitle('');
      setFDescription('');
      setFFile(null);
      if (fInputRef.current) fInputRef.current.value = '';
      setFStatus({ type: 'ok', text: 'تم رفع الملف ومزامنته تلقائياً لحسابات الطالبات.' });
    } catch (error) {
      setFStatus({
        type: 'err',
        text: sanitizeUserFacingErrorMessage(error, 'تعذر رفع الملف.'),
      });
    } finally {
      setUploadingFile(false);
    }
  };

  const handleDeleteSchoolFile = async (fileId: string) => {
    setFStatus(null);
    try {
      await deleteSchoolFileFirestore(fileId);
      setFStatus({ type: 'ok', text: 'تم حذف الملف.' });
    } catch (error) {
      setFStatus({
        type: 'err',
        text: sanitizeUserFacingErrorMessage(error, 'تعذر حذف الملف.'),
      });
    }
  };

  const handleAddGradebookGrade = async (e: React.FormEvent) => {
    e.preventDefault();
    setGbStatus(null);
    if (!gbNewStudentId) {
      setGbStatus({ type: 'err', text: 'يرجى اختيار الطالبة أولاً.' });
      return;
    }
    const targetStudent = rawStudents.find((s) => s.id === gbNewStudentId);
    if (!targetStudent) {
      setGbStatus({ type: 'err', text: 'تعذر العثور على الطالبة المختارة.' });
      return;
    }
    const score = parseGradeNumber(gbNewScore);
    const maxScore = parseGradeNumber(gbNewMaxScore);
    const err = validateGradeInput({
      subject: gbNewSubject,
      score,
      maxScore,
      term: gbNewTerm,
    });
    if (err) {
      setGbStatus({ type: 'err', text: err });
      return;
    }

    setSavingGbNew(true);
    try {
      await addGradeFirestore({
        student: targetStudent,
        subject: gbNewSubject.trim(),
        score,
        maxScore,
        term: gbNewTerm.trim(),
        teacherNote: gbNewNote.trim(),
        adminId,
        adminName: adminDisplayName,
        adminRole: roleLevel,
      });
      setGbNewSubject('');
      setGbNewScore('');
      setGbNewNote('');
      setGbStatus({
        type: 'ok',
        text: `تمت إضافة درجة مادة ${gbNewSubject.trim()} للطالبة ${targetStudent.fullName} ومزامنتها فوراً أونلاين.`,
      });
    } catch (error) {
      setGbStatus({
        type: 'err',
        text: sanitizeUserFacingErrorMessage(error, 'تعذر إضافة الدرجة.'),
      });
    } finally {
      setSavingGbNew(false);
    }
  };

  const startEditGradebookItem = (item: SchoolGradebookItem) => {
    setEditingGbId(item.id);
    setGbEditSubject(item.subject);
    setGbEditScore(String(item.score));
    setGbEditMaxScore(String(item.maxScore));
    setGbEditTerm(item.term);
    setGbEditNote(item.teacherNote);
    setGbStatus(null);
  };

  const handleSaveGradebookEdit = async (e: React.FormEvent, item: SchoolGradebookItem) => {
    e.preventDefault();
    setGbStatus(null);
    const score = parseGradeNumber(gbEditScore);
    const maxScore = parseGradeNumber(gbEditMaxScore);
    const err = validateGradeInput({
      subject: gbEditSubject,
      score,
      maxScore,
      term: gbEditTerm,
    });
    if (err) {
      setGbStatus({ type: 'err', text: err });
      return;
    }

    setSavingGbEdit(true);
    try {
      await updateGradeFirestore(item.id, {
        subject: gbEditSubject.trim(),
        score,
        maxScore,
        term: gbEditTerm.trim(),
        teacherNote: gbEditNote.trim(),
      });
      setEditingGbId(null);
      setGbStatus({
        type: 'ok',
        text: `تم تعديل درجة مادة ${gbEditSubject.trim()} للطالبة ${item.studentFullName} وتحديثها تلقائياً.`,
      });
    } catch (error) {
      setGbStatus({
        type: 'err',
        text: sanitizeUserFacingErrorMessage(error, 'تعذر تعديل الدرجة.'),
      });
    } finally {
      setSavingGbEdit(false);
    }
  };

  const handleDeleteGradebookItem = async (item: SchoolGradebookItem) => {
    setGbStatus(null);
    try {
      await deleteGradeFirestore(item.id);
      setGbStatus({
        type: 'ok',
        text: `تم حذف درجة ${item.subject} للطالبة ${item.studentFullName}.`,
      });
    } catch (error) {
      setGbStatus({
        type: 'err',
        text: sanitizeUserFacingErrorMessage(error, 'تعذر حذف الدرجة.'),
      });
    }
  };

  const handlePickReplyAttachment = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (replyAttachmentInputRef.current) replyAttachmentInputRef.current.value = '';
    if (!file) return;
    setMsgStatus(null);
    setPreparingReplyAttachment(true);
    try {
      const prepared = await prepareDirectMessageAttachment(file);
      setReplyAttachment(prepared);
    } catch (err) {
      setMsgStatus({
        type: 'err',
        text: sanitizeUserFacingErrorMessage(err, 'تعذر تجهيز المرفق المختار.'),
      });
    } finally {
      setPreparingReplyAttachment(false);
    }
  };

  const handleSendAdminReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeMsgStudentId) return;
    setMsgStatus(null);
    const validationErr = validateDirectMessageInput({
      recipientAdminId: adminId || 'admin',
      subject: replySubject,
      body: replyBody,
      hasAttachment: Boolean(replyAttachment),
    });
    if (validationErr) {
      setMsgStatus({ type: 'err', text: validationErr });
      return;
    }
    const targetStudent = students.find((s) => s.id === activeMsgStudentId) ?? {
      id: activeMsgStudentId,
      fullName: activeAdminThread?.studentFullName ?? 'طالبة',
      gradeLevel: activeAdminThread?.studentGradeLevel ?? '',
      section: activeAdminThread?.studentSection ?? 'شعبة أ',
    };
    setSendingReply(true);
    try {
      await replyAdminDirectMessageFirestore({
        adminId,
        adminDisplayName,
        adminRoleLevel: roleLevel,
        student: targetStudent,
        subject: replySubject.trim(),
        body: replyBody.trim(),
        attachment: replyAttachment,
      });
      setReplyBody('');
      setReplyAttachment(null);
      if (replyAttachmentInputRef.current) replyAttachmentInputRef.current.value = '';
      setMsgStatus({
        type: 'ok',
        text: 'تم إرسال ردكِ الخاص إلى الطالبة مباشرة مع التزامن الفوري.',
      });
    } catch (err) {
      setMsgStatus({
        type: 'err',
        text: sanitizeUserFacingErrorMessage(err, 'تعذر إرسال الرد.'),
      });
    } finally {
      setSendingReply(false);
    }
  };

  const handleDeleteAdminMessageForever = async (messageId: string) => {
    setMsgStatus(null);
    setDeletingMsgId(messageId);
    try {
      await deleteDirectMessageForeverFirestore(messageId);
      setConfirmDeleteMsgId(null);
      setMsgStatus({
        type: 'ok',
        text: 'تم حذف الرسالة نهائياً لدى الإدارة والطالبة.',
      });
    } catch (err) {
      setMsgStatus({
        type: 'err',
        text: sanitizeUserFacingErrorMessage(err, 'تعذر حذف الرسالة.'),
      });
    } finally {
      setDeletingMsgId(null);
    }
  };

  const roleArabicLabel = localizeAdminRole(roleLevel, language, isPrimary);

  const inputClass =
    'w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-[#0F4C81] dark:focus:border-sky-400 focus:outline-none';

  return (
    <div
      dir={dir}
      className="relative flex-1 w-full max-w-full min-w-0 overflow-x-clip bg-slate-50/70 dark:bg-slate-950/80 pb-24 md:pb-8 print:block print:overflow-visible print:bg-white print:p-0 print:pb-0"
    >
      <CrestBackground />
      {/* Top Bar Contract */}
      <header className="sticky top-0 z-30 pt-safe bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 print:hidden">
        <div className="max-w-7xl mx-auto px-2.5 sm:px-5 h-14 flex items-center justify-between gap-1.5 xl:gap-3">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1 md:flex-initial">
            <SchoolCrest size="sm" />
            <span className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-slate-100 font-display truncate">
              {t.brandName}
            </span>
          </div>

          <nav
            className="hidden md:flex flex-1 min-w-0 items-center justify-center gap-2 xl:gap-3 text-xs font-semibold overflow-x-auto"
            aria-label={t.adminTitleStudents}
          >
            <button
              type="button"
              onClick={() => setSection('students')}
              className={`py-1 border-b-2 transition whitespace-nowrap shrink-0 cursor-pointer ${
                section === 'students'
                  ? 'border-[#0F4C81] dark:border-sky-400 text-[#0F4C81] dark:text-sky-400'
                  : 'border-transparent text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {t.adminNavStudents}
            </button>
            <button
              type="button"
              onClick={() => setSection('grades')}
              className={`py-1 border-b-2 transition whitespace-nowrap shrink-0 cursor-pointer ${
                section === 'grades'
                  ? 'border-[#0F4C81] dark:border-sky-400 text-[#0F4C81] dark:text-sky-400'
                  : 'border-transparent text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {t.adminNavGrades}
            </button>
            <button
              type="button"
              onClick={() => setSection('credentials')}
              className={`py-1 border-b-2 transition whitespace-nowrap shrink-0 cursor-pointer ${
                section === 'credentials'
                  ? 'border-[#0F4C81] dark:border-sky-400 text-[#0F4C81] dark:text-sky-400'
                  : 'border-transparent text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {t.adminNavCredentials}
            </button>
            <button
              type="button"
              onClick={() => setSection('messages')}
              className={`py-1 border-b-2 transition whitespace-nowrap shrink-0 flex items-center gap-1 cursor-pointer ${
                section === 'messages'
                  ? 'border-[#0F4C81] dark:border-sky-400 text-[#0F4C81] dark:text-sky-400'
                  : 'border-transparent text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <span>{t.adminNavMessages}</span>
              {unreadAdminMessagesCount > 0 && (
                <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-emerald-600 text-white text-[10px] font-mono-num font-bold inline-flex items-center justify-center">
                  {unreadAdminMessagesCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setSection('schedules')}
              className={`py-1 border-b-2 transition whitespace-nowrap shrink-0 cursor-pointer ${
                section === 'schedules'
                  ? 'border-[#0F4C81] dark:border-sky-400 text-[#0F4C81] dark:text-sky-400'
                  : 'border-transparent text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {t.adminNavSchedules}
            </button>
            <button
              type="button"
              onClick={() => setSection('files')}
              className={`py-1 border-b-2 transition whitespace-nowrap shrink-0 cursor-pointer ${
                section === 'files'
                  ? 'border-[#0F4C81] dark:border-sky-400 text-[#0F4C81] dark:text-sky-400'
                  : 'border-transparent text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {t.adminNavFiles}
            </button>
            <button
              type="button"
              onClick={() => setSection('broadcast')}
              className={`py-1 border-b-2 transition whitespace-nowrap shrink-0 cursor-pointer ${
                section === 'broadcast'
                  ? 'border-[#0F4C81] dark:border-sky-400 text-[#0F4C81] dark:text-sky-400'
                  : 'border-transparent text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {t.adminNavBroadcast}
            </button>
            <button
              type="button"
              onClick={() => setSection('school')}
              className={`py-1 border-b-2 transition whitespace-nowrap shrink-0 cursor-pointer ${
                section === 'school'
                  ? 'border-[#0F4C81] dark:border-sky-400 text-[#0F4C81] dark:text-sky-400'
                  : 'border-transparent text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {t.adminNavSchool}
            </button>
            {canManageAdmins && (
              <button
                type="button"
                onClick={() => setSection('admins')}
                className={`py-1 border-b-2 transition whitespace-nowrap shrink-0 cursor-pointer ${
                  section === 'admins'
                    ? 'border-[#0F4C81] dark:border-sky-400 text-[#0F4C81] dark:text-sky-400'
                    : 'border-transparent text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {t.adminNavAdmins}
              </button>
            )}
          </nav>

          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <LanguageToggle compact />
            <ThemeToggle compact />
            <button
              type="button"
              data-testid="admin-logout-btn"
              onClick={onLogout}
              aria-label={t.logout}
              className="min-h-[38px] sm:min-h-[40px] px-2 sm:px-3 py-1.5 sm:py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 flex items-center gap-1.5 whitespace-nowrap cursor-pointer shrink-0"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">{t.logout}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-10 max-w-7xl mx-auto px-3 sm:px-6 pt-4 sm:pt-6 print:max-w-none print:p-0">
        {liveAlert && (
          <div
            role="status"
            className="mb-4 rounded-xl bg-[#0F4C81] text-white px-4 py-2.5 flex items-center justify-between gap-3 shadow-sm print:hidden"
          >
            <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold">
              <Bell className="w-4 h-4 shrink-0" />
              <span>{liveAlert}</span>
            </div>
            <button
              type="button"
              onClick={() => setLiveAlert(null)}
              className="text-xs underline shrink-0 cursor-pointer"
            >
              {t.closeLabel}
            </button>
          </div>
        )}
        {/* Page Heading + Primary CTA */}
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6 print:hidden">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-slate-100">
              {section === 'students'
                ? `${t.adminTitleStudents} — ${activeSchoolName}`
                : section === 'grades'
                ? `${t.adminTitleGrades} — ${activeSchoolName}`
                : section === 'credentials'
                ? `${t.adminTitleCredentials} — ${activeSchoolName}`
                : section === 'messages'
                ? `${t.adminTitleMessages} — ${activeSchoolName}`
                : section === 'schedules'
                ? `${t.adminTitleSchedules} — ${activeSchoolName}`
                : section === 'files'
                ? `${t.adminTitleFiles} — ${activeSchoolName}`
                : section === 'broadcast'
                ? `${t.adminTitleBroadcast} — ${activeSchoolName}`
                : section === 'school'
                ? `${t.adminTitleSchool} — ${activeSchoolName}`
                : `${t.adminTitleAdmins} — ${activeSchoolName}`}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              <span>{adminDisplayName}</span>
              <span className="mx-1.5" aria-hidden="true">·</span>
              <span className="font-semibold text-[#0F4C81] dark:text-sky-400">{roleArabicLabel}</span>
              <span className="mx-1.5" aria-hidden="true">·</span>
              <span className="tabular-nums">{students.length}</span>
            </p>
          </div>

          {section === 'students' && (
            <button
              type="button"
              onClick={() => {
                setCreateErr(null);
                setCCollisionWarning(null);
                setCSuggestions([]);
                setShowCreateForm(true);
              }}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#0F4C81] text-white text-sm font-bold hover:bg-[#0c3e6a] flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>إنشاء حساب طالب</span>
            </button>
          )}
        </div>

        <div className="mb-5 empty:hidden print:hidden">
          <BirthdayCelebrationsBoard
            viewerRole="admin"
            viewerName={adminDisplayName}
            viewerGradeInfo={roleArabicLabel}
            schoolId={schoolId}
          />
        </div>

        {/* Newly created student credentials banner */}
        {createdCredentials && section === 'students' && (
          <div className="mb-6 p-4 sm:p-5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-sm font-extrabold text-emerald-950 dark:text-emerald-200">
                تم إنشاء حساب {createdCredentials.fullName} ({createdCredentials.gradeLevel} -{' '}
                {createdCredentials.section}) بنجاح
              </p>
              <p className="text-xs text-emerald-800 dark:text-emerald-300 mt-1">
                تم حفظ بيانات الدخول وتأمينها (مخفية لحماية الخصوصية)، يمكنك نسخها مباشرة لتسليمها للطالب.
              </p>
              <p className="text-xs text-emerald-800 dark:text-emerald-400 mt-0.5">
                تم ربط الحساب تلقائياً بالجدول الأسبوعي الموحد لشعبته في حال وجوده.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={copyNewCredentials}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800 flex items-center gap-1.5 cursor-pointer"
              >
                {copiedNewCreds ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>{copiedNewCreds ? 'تم النسخ' : 'نسخ بيانات الدخول'}</span>
              </button>
              <button
                type="button"
                onClick={() => setCreatedCredentials(null)}
                aria-label="إغلاق بطاقة البيانات"
                className="min-w-[40px] min-h-[40px] rounded-xl text-emerald-900 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* SECTION 1: STUDENTS */}
        {section === 'students' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div
              className={`lg:col-span-4 bg-white/90 dark:bg-slate-900/90 backdrop-blur-xs border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden ${
                selectedStudentId ? 'hidden lg:block' : 'block'
              }`}
            >
              <div className="p-4 border-b border-slate-200 dark:border-slate-800 space-y-3">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    aria-label="بحث عن طالب"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="ابحث بالاسم أو الصف أو الشعبة..."
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pr-9 pl-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-800 focus:border-[#0F4C81] focus:outline-none"
                  />
                </div>
                {gradeLevels.length > 0 && (
                  <select
                    aria-label="تصفية حسب الصف"
                    value={gradeFilter}
                    onChange={(e) => setGradeFilter(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    <option value="all">جميع الصفوف الدراسية</option>
                    {gradeLevels.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {loadingList ? (
                <div className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">
                  جاري تحميل قائمة الطلبة...
                </div>
              ) : filteredStudents.length === 0 ? (
                <div className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">
                  لا توجد حسابات مسجلة لمدرستك حتى الآن. اضغط "إنشاء حساب طالب" للبدء.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[68vh] overflow-y-auto">
                  {filteredStudents.map((st) => {
                    const isSelected = st.id === selectedStudentId;
                    return (
                      <div
                        key={st.id}
                        className={`flex items-center justify-between gap-2 transition ${
                          isSelected
                            ? 'bg-sky-50/80 dark:bg-sky-950/40'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedStudentId(st.id)}
                          className="flex-1 min-w-0 text-start p-3.5 sm:p-4 flex items-start gap-2.5 cursor-pointer"
                        >
                          <StudentAvatar
                            avatarUrl={st.avatarUrl}
                            fullName={st.fullName}
                            token={token}
                            size="sm"
                          />
                          <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap items-center justify-between gap-1.5">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <p className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                                  {st.fullName}
                                </p>
                                {st.messagingBlocked && (
                                  <span
                                    title="المراسلة محظورة"
                                    className="text-red-600 dark:text-red-400 shrink-0"
                                  >
                                    <MessageSquareOff className="w-3.5 h-3.5" />
                                  </span>
                                )}
                              </div>
                              {st.averagePercentage !== null && (
                                <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-bold text-[#0F4C81] dark:text-sky-300 tabular-nums whitespace-nowrap shrink-0">
                                  {st.averagePercentage}% · {getGradeEvaluationLabel(st.averagePercentage)}
                                </span>
                              )}
                            </div>
                            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed break-words">
                              <span>{st.gradeLevel}</span>
                              <span aria-hidden="true"> · </span>
                              <span>{st.section}</span>
                            </p>
                            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                              {st.gradesCount} درجات · {st.scheduleCount} حصص · {st.unreadNoticesCount} تبليغ غير مقروء
                            </p>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setQuickPwStudent(st);
                            setQuickStudentPw('');
                            setQuickStudentPwStatus(null);
                          }}
                          title={`تغيير كلمة مرور ${st.fullName}`}
                          aria-label={`تغيير كلمة مرور ${st.fullName}`}
                          className="me-3 min-w-[38px] min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-[#0F4C81] dark:hover:text-sky-400 hover:border-[#0F4C81]/40 flex items-center justify-center shrink-0 cursor-pointer"
                        >
                          <KeyRound className="w-4 h-4" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className={`lg:col-span-8 ${selectedStudentId ? 'block' : 'hidden lg:block'}`}>
              {loadingPortal ? (
                <div className="bg-white/90 dark:bg-slate-900/90 backdrop-blur-xs border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center text-sm text-slate-500 dark:text-slate-400">
                  جاري تحميل ملف الطالبة...
                </div>
              ) : portalError ? (
                <div
                  role="alert"
                  className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-2xl p-6 text-center space-y-3"
                >
                  <p className="text-sm font-bold text-red-800 dark:text-red-200">{portalError}</p>
                </div>
              ) : selectedPortal ? (
                <AdminStudentEditor
                  token={token}
                  adminId={adminId}
                  adminDisplayName={adminDisplayName}
                  roleLevel={roleLevel}
                  knownSectionsInGrade={Array.from(
                    new Set([
                      ...students
                        .filter((s) => s.gradeLevel === selectedPortal.student.gradeLevel)
                        .map((s) => s.section),
                      ...sectionSchedules
                        .filter((sc) => sc.gradeLevel === selectedPortal.student.gradeLevel)
                        .map((sc) => sc.section),
                      selectedPortal.student.section || 'شعبة أ',
                    ])
                  )}
                  existingUsernames={existingUsernames}
                  credentialIndex={credentialIndex}
                  currentUsername={selectedStudentUsername}
                  currentLinkedEmail={selectedStudentLinkedEmail}
                  portal={selectedPortal}
                  onBack={() => setSelectedStudentId(null)}
                  onDeleted={async () => {
                    setSelectedStudentId(null);
                    setSelectedPortal(null);
                  }}
                />
              ) : (
                <div className="bg-white/90 dark:bg-slate-900/90 backdrop-blur-xs border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center">
                  <Users className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    اختر طالبة لإدارة صفحتها
                  </h2>
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                    حدد أي حساب طالبة من القائمة لإضافة أو تعديل درجاتها أو إرسال تبليغ خاص، أو انتقل إلى تبويب "المستويات والدرجات" لإضافة وتعديل درجات جميع الطالبات مباشرة.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* SECTION 1B: STUDENT PERFORMANCE LEVELS & SCHOOL-WIDE GRADEBOOK */}
        {section === 'grades' && (
          <div className="space-y-6">
            {/* Performance Levels Filter Strip */}
            <section className="bg-white/90 dark:bg-slate-900/90 backdrop-blur-xs border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div className="flex items-center gap-2.5">
                  <Award className="w-5 h-5 text-[#0F4C81] dark:text-sky-400" />
                  <div>
                    <h2 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
                      تصنيف مستويات الطالبات
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      اضغط على أي مستوى لتصفية قائمة الطالبات والاطلاع على معدلاتهن وتعديل درجاتهن.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative min-w-[200px]">
                    <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      aria-label="بحث في المستويات والدرجات"
                      value={gbSearch}
                      onChange={(e) => setGbSearch(e.target.value)}
                      placeholder="ابحث باسم الطالبة أو المادة..."
                      className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pr-9 pl-3 text-xs text-slate-900 dark:text-slate-100 focus:border-[#0F4C81] focus:outline-none"
                    />
                  </div>
                  {gradeLevels.length > 0 && (
                    <select
                      aria-label="تصفية المستويات حسب الصف"
                      value={gbGradeFilter}
                      onChange={(e) => setGbGradeFilter(e.target.value)}
                      className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                      <option value="all">جميع الصفوف</option>
                      {gradeLevels.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
                <button
                  type="button"
                  onClick={() => setLevelFilter('all')}
                  className={`p-3 rounded-xl border text-right transition cursor-pointer ${
                    levelFilter === 'all'
                      ? 'border-[#0F4C81] bg-[#0F4C81] text-white'
                      : 'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <p className="text-[11px] font-semibold opacity-80">الكل</p>
                  <p className="text-lg font-extrabold tabular-nums mt-0.5">{students.length}</p>
                </button>
                {(
                  [
                    'excellent',
                    'very_good',
                    'good',
                    'medium',
                    'acceptable',
                    'weak',
                    'ungraded',
                  ] as PerformanceLevelKey[]
                ).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setLevelFilter(lvl)}
                    className={`p-3 rounded-xl border text-right transition cursor-pointer ${
                      levelFilter === lvl
                        ? 'border-[#0F4C81] bg-[#0F4C81] text-white'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <p className="text-[11px] font-semibold opacity-80 truncate">
                      {getPerformanceLevelLabel(lvl)}
                    </p>
                    <p className="text-lg font-extrabold tabular-nums mt-0.5">{levelCounts[lvl]}</p>
                  </button>
                ))}
              </div>

              {/* Filtered Students by Performance Level */}
              <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800">
                {levelFilteredStudents.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-4">
                    لا توجد طالبات ضمن هذا التصفية.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {levelFilteredStudents.map((st) => {
                      const lvlKey = getPerformanceLevelKey(st.averagePercentage);
                      return (
                        <div
                          key={st.id}
                          className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/60 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                              {st.fullName}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                              {st.gradeLevel} · {st.section} ·{' '}
                              <span className="tabular-nums">{st.gradesCount} درجات</span>
                            </p>
                            <p className="text-xs font-extrabold text-[#0F4C81] dark:text-sky-400 mt-1 tabular-nums">
                              {st.averagePercentage !== null
                                ? `${st.averagePercentage}% · ${getPerformanceLevelLabel(lvlKey)}`
                                : 'بدون درجات مسجلة'}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedStudentId(st.id);
                              setSection('students');
                            }}
                            className="min-h-[36px] px-3 py-1.5 rounded-xl bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800 text-xs font-bold text-[#0F4C81] dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-900/60 whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            إدارة الدرجات
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>

            {/* Direct Add Grade Card in Levels & Gradebook */}
            <section className="bg-white/90 dark:bg-slate-900/90 backdrop-blur-xs border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-2.5">
                  <Plus className="w-5 h-5 text-[#0F4C81] dark:text-sky-400" />
                  <div>
                    <h2 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
                      إضافة درجة جديدة لأي طالبة
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      يمكن للمدير أو المشرف إضافة الدرجات الفصلية والنهائية هنا مباشرة أو من ملف الطالبة.
                    </p>
                  </div>
                </div>
              </div>

              {students.length === 0 ? (
                <div className="mt-4 p-4 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-900 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs sm:text-sm font-semibold text-amber-900 dark:text-amber-200">
                    لا توجد طالبات مسجلات بعد لإضافة درجات لهن. أنشئي حساب طالبة أولاً.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSection('students');
                      setShowCreateForm(true);
                    }}
                    className="min-h-[38px] px-4 rounded-xl bg-[#0F4C81] text-white text-xs font-bold hover:bg-[#0c3e6a] flex items-center gap-1.5 cursor-pointer"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>إنشاء حساب طالب</span>
                  </button>
                </div>
              ) : (
                <form onSubmit={handleAddGradebookGrade} className="mt-4 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
                    <div className="lg:col-span-4">
                      <label htmlFor="gb-new-student" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        الطالبة
                      </label>
                      <select
                        id="gb-new-student"
                        value={gbNewStudentId}
                        onChange={(e) => setGbNewStudentId(e.target.value)}
                        className={inputClass}
                      >
                        {students.map((st) => (
                          <option key={st.id} value={st.id}>
                            {st.fullName} ({st.gradeLevel} - {st.section})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="lg:col-span-3">
                      <label htmlFor="gb-new-subject" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        المادة الدراسية
                      </label>
                      <input
                        id="gb-new-subject"
                        type="text"
                        value={gbNewSubject}
                        onChange={(e) => setGbNewSubject(e.target.value)}
                        placeholder="الرياضيات"
                        className={inputClass}
                      />
                    </div>
                    <div className="lg:col-span-1">
                      <label htmlFor="gb-new-score" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        الدرجة
                      </label>
                      <input
                        id="gb-new-score"
                        type="text"
                        inputMode="decimal"
                        dir="ltr"
                        value={gbNewScore}
                        onChange={(e) => setGbNewScore(e.target.value)}
                        placeholder="95"
                        className={`${inputClass} text-left font-mono-num`}
                      />
                    </div>
                    <div className="lg:col-span-1">
                      <label htmlFor="gb-new-max" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        العظمى
                      </label>
                      <input
                        id="gb-new-max"
                        type="text"
                        inputMode="decimal"
                        dir="ltr"
                        value={gbNewMaxScore}
                        onChange={(e) => setGbNewMaxScore(e.target.value)}
                        className={`${inputClass} text-left font-mono-num`}
                      />
                    </div>
                    <div className="lg:col-span-3">
                      <label htmlFor="gb-new-term" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        الفصل / نوع الامتحان
                      </label>
                      <input
                        id="gb-new-term"
                        type="text"
                        value={gbNewTerm}
                        onChange={(e) => setGbNewTerm(e.target.value)}
                        placeholder="الفصل الأول / الامتحان النهائي"
                        className={inputClass}
                      />
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {GRADE_TERM_PRESETS.map((preset) => (
                          <button
                            key={`gb-new-term-chip-${preset}`}
                            type="button"
                            onClick={() => setGbNewTerm(preset)}
                            className={`px-2 py-0.5 rounded-md border text-[10px] font-bold cursor-pointer ${
                              gbNewTerm.trim() === preset
                                ? 'border-[#0F4C81] bg-sky-50 dark:bg-sky-950/60 text-[#0F4C81] dark:text-sky-300'
                                : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {preset}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-3">
                    <input
                      type="text"
                      aria-label="ملاحظة التدريسية"
                      value={gbNewNote}
                      onChange={(e) => setGbNewNote(e.target.value)}
                      placeholder="ملاحظة التدريسية (اختياري)"
                      className={`flex-1 ${inputClass}`}
                    />
                    <button
                      type="submit"
                      disabled={savingGbNew}
                      className="min-h-[42px] px-5 rounded-xl bg-[#0F4C81] text-white text-sm font-bold hover:bg-[#0c3e6a] disabled:opacity-60 flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>{savingGbNew ? 'جاري الحفظ...' : 'إضافة وحفظ الدرجة'}</span>
                    </button>
                  </div>
                </form>
              )}
            </section>

            {/* School-wide Term & Final Gradebook with Inline Editing */}
            <section className="bg-white/90 dark:bg-slate-900/90 backdrop-blur-xs border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-2.5">
                  <BookOpen className="w-5 h-5 text-[#0F4C81] dark:text-sky-400" />
                  <div>
                    <h2 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
                      سجل الدرجات الفصلية والنهائية ({filteredGradebook.length})
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      استعراض وتعديل أو حذف أي درجة مسجلة لأي طالبة بشكل مباشر.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                  {(
                    [
                      { key: 'all', label: 'الكل' },
                      { key: 'term', label: 'الدرجات الفصلية' },
                      { key: 'final', label: 'الدرجات النهائية' },
                    ] as const
                  ).map((cat) => (
                    <button
                      key={cat.key}
                      type="button"
                      onClick={() => setGbCategoryFilter(cat.key)}
                      className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer transition ${
                        gbCategoryFilter === cat.key
                          ? 'bg-white dark:bg-slate-900 text-[#0F4C81] dark:text-sky-400 shadow-xs'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
              </div>

              {gbStatus && (
                <div
                  role="status"
                  className={`mt-4 p-3 rounded-xl border text-xs font-semibold ${
                    gbStatus.type === 'ok'
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-900 dark:text-emerald-200'
                      : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-900 dark:text-red-200'
                  }`}
                >
                  {gbStatus.text}
                </div>
              )}

              {loadingGradebook ? (
                <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                  جاري تحميل سجل الدرجات...
                </p>
              ) : filteredGradebook.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                  لا توجد درجات مطابقة للبحث أو التصفية الحالية.
                </p>
              ) : (
                <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredGradebook.map((item) => {
                    const pct =
                      item.maxScore > 0 ? Math.round((item.score / item.maxScore) * 100) : 0;
                    const isEditing = editingGbId === item.id;
                    return (
                      <div key={item.id} className="py-3.5 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                                {item.studentFullName}
                              </span>
                              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                ({item.gradeLevel} · {item.section})
                              </span>
                              <span className="px-2 py-0.5 rounded-lg bg-sky-50 dark:bg-sky-950/50 text-[11px] font-bold text-[#0F4C81] dark:text-sky-300">
                                {item.subject}
                              </span>
                              <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                                {item.term} · {getGradeTermCategoryLabel(item.term)}
                              </span>
                            </div>
                            {item.teacherNote && (
                              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                                ملاحظة المدرسة: {item.teacherNote}
                              </p>
                            )}
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <div className="text-left px-2.5 py-1 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                              <p className="text-sm font-extrabold text-slate-900 dark:text-slate-100 font-mono-num tabular-nums">
                                {item.score} / {item.maxScore}
                              </p>
                              <p className="text-[11px] font-bold text-[#0F4C81] dark:text-sky-400 tabular-nums">
                                {pct}% · {getGradeEvaluationLabel(pct)}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                isEditing ? setEditingGbId(null) : startEditGradebookItem(item)
                              }
                              aria-label={`تعديل درجة ${item.subject} للطالبة ${item.studentFullName}`}
                              className="min-w-[38px] min-h-[38px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-[#0F4C81] dark:text-sky-300 hover:bg-sky-50 dark:hover:bg-sky-950/40 flex items-center gap-1 cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              <span>{isEditing ? 'إغلاق' : 'تعديل'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteGradebookItem(item)}
                              aria-label={`حذف درجة ${item.subject} للطالبة ${item.studentFullName}`}
                              className="min-w-[38px] min-h-[38px] rounded-xl text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        {isEditing && (
                          <form
                            onSubmit={(e) => void handleSaveGradebookEdit(e, item)}
                            className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
                          >
                            <div className="sm:col-span-3">
                              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                المادة
                              </label>
                              <input
                                type="text"
                                value={gbEditSubject}
                                onChange={(e) => setGbEditSubject(e.target.value)}
                                className={inputClass}
                              />
                            </div>
                            <div className="sm:col-span-2">
                              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                الدرجة
                              </label>
                              <input
                                type="text"
                                inputMode="decimal"
                                dir="ltr"
                                value={gbEditScore}
                                onChange={(e) => setGbEditScore(e.target.value)}
                                className={`${inputClass} text-left font-mono-num`}
                              />
                            </div>
                            <div className="sm:col-span-2">
                              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                العظمى
                              </label>
                              <input
                                type="text"
                                inputMode="decimal"
                                dir="ltr"
                                value={gbEditMaxScore}
                                onChange={(e) => setGbEditMaxScore(e.target.value)}
                                className={`${inputClass} text-left font-mono-num`}
                              />
                            </div>
                            <div className="sm:col-span-3">
                              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                الفصل / نوع الامتحان
                              </label>
                              <input
                                type="text"
                                value={gbEditTerm}
                                onChange={(e) => setGbEditTerm(e.target.value)}
                                className={inputClass}
                              />
                            </div>
                            <div className="sm:col-span-2 flex items-center gap-1.5">
                              <button
                                type="submit"
                                disabled={savingGbEdit}
                                className="flex-1 min-h-[42px] px-3 rounded-xl bg-[#0F4C81] text-white text-xs font-bold hover:bg-[#0c3e6a] disabled:opacity-60 cursor-pointer"
                              >
                                {savingGbEdit ? 'حفظ...' : 'حفظ'}
                              </button>
                            </div>
                            <div className="sm:col-span-12">
                              <div className="flex flex-wrap gap-1 mb-2">
                                {GRADE_TERM_PRESETS.map((preset) => (
                                  <button
                                    key={`gb-edit-term-chip-${item.id}-${preset}`}
                                    type="button"
                                    onClick={() => setGbEditTerm(preset)}
                                    className={`px-2 py-0.5 rounded-md border text-[10px] font-bold cursor-pointer ${
                                      gbEditTerm.trim() === preset
                                        ? 'border-[#0F4C81] bg-sky-50 dark:bg-sky-950/60 text-[#0F4C81] dark:text-sky-300'
                                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                                    }`}
                                  >
                                    {preset}
                                  </button>
                                ))}
                              </div>
                              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                ملاحظة التدريسية
                              </label>
                              <input
                                type="text"
                                value={gbEditNote}
                                onChange={(e) => setGbEditNote(e.target.value)}
                                placeholder="ملاحظة اختيارية..."
                                className={inputClass}
                              />
                            </div>
                          </form>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}

        {/* SECTION 1C: PRIVATE DIRECT MESSAGES INBOX (RECIPIENT ADMIN ONLY) */}
        {section === 'messages' && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-2xl bg-sky-50/90 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-900 flex items-center gap-2.5 text-xs sm:text-sm text-sky-950 dark:text-sky-200">
              <Lock className="w-4 h-4 shrink-0 text-[#0F4C81] dark:text-sky-400" />
              <span>
                الخصوصية التامة مفعّلة: لا تظهر هنا إلا الرسائل الموجّهة إلى حسابكِ الشخصي ({adminDisplayName}) فقط، ولا يمكن لأي مشرف آخر أو طالبة أخرى الاطلاع عليها.
              </span>
            </div>

            {loadingMessages ? (
              <div className="bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center text-sm text-slate-500 dark:text-slate-400">
                جاري تحميل الرسائل الخاصة...
              </div>
            ) : groupedAdminThreads.length === 0 ? (
              <div className="bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center space-y-2">
                <MessageSquare className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto" />
                <p className="text-base font-bold text-slate-900 dark:text-slate-100">
                  لا توجد رسائل واردة لحسابكِ حتى الآن
                </p>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  عندما ترسل أي طالبة رسالة موجهة إليكِ (أو حول مادة قمتِ بإضافتها)، ستظهر هنا مباشرة وبسرية تامة.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* Threads List */}
                <div className="lg:col-span-4 bg-white/90 dark:bg-slate-900/90 backdrop-blur-xs border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden divide-y divide-slate-100 dark:divide-slate-800">
                  {groupedAdminThreads.map((t) => {
                    const selected = t.studentId === activeAdminThread?.studentId;
                    const lastMsg = t.messages[t.messages.length - 1];
                    return (
                      <button
                        key={t.studentId}
                        type="button"
                        onClick={() => openAdminThread(t.studentId, t.lastSubject)}
                        className={`w-full text-right p-4 transition cursor-pointer ${
                          selected
                            ? 'bg-sky-50/80 dark:bg-sky-950/40'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-extrabold text-slate-900 dark:text-slate-100 truncate">
                            {t.studentFullName}
                          </span>
                          {t.unreadCount > 0 && (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-mono-num font-bold shrink-0">
                              {t.unreadCount} جديد
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {t.studentGradeLevel} · {t.studentSection}
                          {t.lastSubject ? ` · ${t.lastSubject}` : ''}
                        </p>
                        {lastMsg && (
                          <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300 truncate">
                            {lastMsg.body}
                          </p>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Active Conversation & Reply Form */}
                <div className="lg:col-span-8 bg-white/90 dark:bg-slate-900/90 backdrop-blur-xs border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
                  {activeAdminThread && (
                    <>
                      <div className="pb-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h2 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
                            {activeAdminThread.studentFullName}
                          </h2>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {activeAdminThread.studentGradeLevel} · {activeAdminThread.studentSection}
                          </p>
                        </div>
                        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                          {activeAdminThread.messages.length} رسالة
                        </span>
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

                      <div className="space-y-2.5 max-h-[50vh] overflow-y-auto pr-1">
                        {activeAdminThread.messages.map((m) => {
                          const fromStudent = m.senderRole === 'student';
                          const isConfirmingDelete = confirmDeleteMsgId === m.id;
                          const isDeletingThis = deletingMsgId === m.id;
                          return (
                            <div
                              key={m.id}
                              className={`p-3.5 rounded-xl border text-xs sm:text-sm ${
                                fromStudent
                                  ? 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700'
                                  : 'bg-sky-50/80 dark:bg-sky-950/35 border-sky-200 dark:border-sky-900 mr-0 sm:mr-6'
                              }`}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                                <span className="font-bold text-slate-800 dark:text-slate-200">
                                  {fromStudent ? activeAdminThread.studentFullName : `أنتِ (${m.senderDisplayName})`}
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
                                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/80 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-[11px]">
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
                                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                  {fromStudent ? t.adminReceivedFromStudent : t.adminSentFromAdmin}
                                </span>
                                {isConfirmingDelete ? (
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="text-[11px] font-bold text-red-700 dark:text-red-400">
                                      {t.adminConfirmDeleteForever}
                                    </span>
                                    <button
                                      type="button"
                                      disabled={isDeletingThis}
                                      onClick={() => void handleDeleteAdminMessageForever(m.id)}
                                      className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold disabled:opacity-50 cursor-pointer"
                                    >
                                      {isDeletingThis ? t.executingBtn : t.adminConfirmBtn}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isDeletingThis}
                                      onClick={() => setConfirmDeleteMsgId(null)}
                                      className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 text-[11px] font-semibold cursor-pointer"
                                    >
                                      {t.cancelBtn}
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteMsgId(m.id)}
                                    aria-label={`${t.adminDeleteForeverBtn} (${fromStudent ? activeAdminThread.studentFullName : m.senderDisplayName})`}
                                    className="px-2.5 py-1 rounded-lg border border-red-200 dark:border-red-900/70 bg-white/85 dark:bg-slate-900/70 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>{t.adminDeleteForeverBtn}</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      <form onSubmit={handleSendAdminReply} className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
                        <div>
                          <label htmlFor="adm-reply-subject" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                            المادة / الموضوع (اختياري)
                          </label>
                          <input
                            id="adm-reply-subject"
                            type="text"
                            value={replySubject}
                            onChange={(e) => setReplySubject(e.target.value)}
                            placeholder="مثال: التربية الإسلامية"
                            className={inputClass}
                          />
                        </div>
                        <div>
                          <label htmlFor="adm-reply-body" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                            نص الرد الخاص للطالبة
                          </label>
                          <textarea
                            id="adm-reply-body"
                            rows={3}
                            value={replyBody}
                            onChange={(e) => setReplyBody(e.target.value)}
                            placeholder="اكتبي ردكِ كاملاً هنا ثم اضغطي إرسال..."
                            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 p-3 text-sm text-slate-900 dark:text-slate-100 focus:border-[#0F4C81] focus:outline-none"
                          />
                        </div>

                        <div className="space-y-2">
                          <input
                            ref={replyAttachmentInputRef}
                            id="adm-reply-attachment"
                            type="file"
                            accept=".jpg,.jpeg,.png,.webp,.pdf,.txt,.doc,.docx,.xls,.xlsx,.ppt,.pptx"
                            onChange={(e) => void handlePickReplyAttachment(e)}
                            className="hidden"
                          />
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <button
                              type="button"
                              disabled={preparingReplyAttachment || sendingReply}
                              onClick={() => replyAttachmentInputRef.current?.click()}
                              className="min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                            >
                              <Paperclip className="w-4 h-4 text-[#0F4C81] dark:text-sky-400" />
                              <span>
                                {preparingReplyAttachment
                                  ? 'جاري تجهيز المرفق...'
                                  : 'إرفاق صورة أو ملف (اختياري)'}
                              </span>
                            </button>

                            <span className="text-[11px] text-slate-500 dark:text-slate-400">
                              الإرفاق اختياري (صور، PDF، Word، Excel حتى 450KB)
                            </span>
                          </div>

                          {replyAttachment && (
                            <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl border border-sky-200 dark:border-sky-800 bg-sky-50/80 dark:bg-sky-950/40 text-xs">
                              <div className="flex items-center gap-2 min-w-0">
                                {isImageMimeType(replyAttachment.mimeType) ? (
                                  <img
                                    src={`data:${replyAttachment.mimeType};base64,${replyAttachment.dataBase64}`}
                                    alt={replyAttachment.name}
                                    className="w-10 h-10 rounded-lg object-cover border border-sky-200 dark:border-sky-800 shrink-0"
                                  />
                                ) : (
                                  <FileText className="w-5 h-5 text-[#0F4C81] dark:text-sky-400 shrink-0" />
                                )}
                                <div className="min-w-0">
                                  <p className="font-bold text-slate-800 dark:text-slate-100 truncate">
                                    {replyAttachment.name}
                                  </p>
                                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                    {formatFileSize(replyAttachment.size)}
                                  </p>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setReplyAttachment(null);
                                  if (replyAttachmentInputRef.current) {
                                    replyAttachmentInputRef.current.value = '';
                                  }
                                }}
                                aria-label="إزالة المرفق"
                                className="min-h-[32px] px-2.5 rounded-lg border border-red-200 dark:border-red-800 bg-white dark:bg-slate-900 text-red-600 dark:text-red-400 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                                <span>إزالة</span>
                              </button>
                            </div>
                          )}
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
                            disabled={sendingReply || preparingReplyAttachment}
                            className="min-h-[42px] px-5 rounded-xl bg-[#0F4C81] text-white text-xs sm:text-sm font-bold hover:bg-[#0c3e6a] disabled:opacity-60 inline-flex items-center gap-2 cursor-pointer"
                          >
                            <Send className="w-4 h-4" />
                            <span>{sendingReply ? 'جاري الإرسال...' : 'إرسال الرد الخاص'}</span>
                          </button>
                        </div>
                      </form>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* SECTION 2: UNIFIED SECTION & GRADE SCHEDULES (WRITTEN OR IMAGE) */}
        {section === 'schedules' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-5 bg-white/90 dark:bg-slate-900/90 backdrop-blur-xs border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-2.5">
                  <CalendarDays className="w-5 h-5 text-[#0F4C81] dark:text-sky-400" />
                  <h2 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
                    نشر الجدول الأسبوعي
                  </h2>
                </div>
              </div>
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                يمكنك إضافة الجدول الأسبوعي كتابةً (حصة بحصة) أو رفعه على شكل صورة واضحة للشعبة أو الصف أو المدرسة.
              </p>

              {/* Toggle Written vs Image Schedule */}
              <div className="mt-3 grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setUsMode('written');
                    setUsStatus(null);
                  }}
                  className={`min-h-[38px] px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    usMode === 'written'
                      ? 'bg-white dark:bg-slate-900 text-[#0F4C81] dark:text-sky-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <CalendarDays className="w-3.5 h-3.5" />
                  <span>كتابة حصص</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUsMode('image');
                    setUsStatus(null);
                  }}
                  className={`min-h-[38px] px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    usMode === 'image'
                      ? 'bg-white dark:bg-slate-900 text-[#0F4C81] dark:text-sky-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>صورة جدول</span>
                </button>
              </div>

              {usMode === 'written' ? (
                <form
                  key="admin-written-schedule-form"
                  onSubmit={handleAddSectionSchedule}
                  className="mt-4 space-y-3"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="us-grade" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        الصف الدراسي
                      </label>
                      <input
                        id="us-grade"
                        type="text"
                        value={usGrade}
                        onChange={(e) => setUsGrade(e.target.value)}
                        placeholder="الثاني المتوسط أو السادس العلمي"
                        className={inputClass}
                      />
                      {gradeLevels.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {gradeLevels.map((g) => (
                            <button
                              key={`us-grade-chip-${g}`}
                              type="button"
                              onClick={() => setUsGrade(g)}
                              className={`px-2 py-0.5 rounded-md border text-[10px] font-bold cursor-pointer ${
                                usGrade.trim() === g
                                  ? 'border-[#0F4C81] bg-sky-50 dark:bg-sky-950/60 text-[#0F4C81] dark:text-sky-300'
                                  : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              {g}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <div>
                      <label htmlFor="us-section" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        الشعبة
                      </label>
                      <input
                        id="us-section"
                        type="text"
                        disabled={usGeneralize}
                        value={usSection}
                        onChange={(e) => setUsSection(e.target.value)}
                        placeholder="شعبة أ"
                        className={`${inputClass} ${usGeneralize ? 'opacity-50' : ''}`}
                      />
                      {!usGeneralize && availableSections.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {availableSections.map((sec) => (
                            <button
                              key={`us-sec-chip-${sec}`}
                              type="button"
                              onClick={() => setUsSection(sec)}
                              className={`px-2 py-0.5 rounded-md border text-[10px] font-bold cursor-pointer ${
                                usSection.trim() === sec
                                  ? 'border-[#0F4C81] bg-sky-50 dark:bg-sky-950/60 text-[#0F4C81] dark:text-sky-300'
                                  : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              {sec}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <label
                    htmlFor="us-generalize"
                    className="flex items-center gap-2.5 p-3 rounded-xl border border-sky-200 dark:border-sky-900/60 bg-sky-50/60 dark:bg-sky-950/30 text-xs font-bold text-sky-950 dark:text-sky-200 cursor-pointer select-none"
                  >
                    <input
                      id="us-generalize"
                      type="checkbox"
                      checked={usGeneralize}
                      onChange={(e) => setUsGeneralize(e.target.checked)}
                      className="w-4 h-4 rounded border-slate-300 text-[#0F4C81]"
                    />
                    <span>تعميم الحصة على جميع شُعب صف ({usGrade || 'المحدد'}) في المدرسة</span>
                  </label>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="us-day" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        اليوم
                      </label>
                      <select
                        id="us-day"
                        value={usDay}
                        onChange={(e) => setUsDay(e.target.value as DayOfWeek)}
                        className={inputClass}
                      >
                        {DAYS_ORDER.map((day) => (
                          <option key={day} value={day}>
                            {day}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="us-period" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        رقم الحصة
                      </label>
                      <input
                        id="us-period"
                        type="number"
                        min={1}
                        max={10}
                        value={usPeriod}
                        onChange={(e) => setUsPeriod(e.target.value)}
                        className={`${inputClass} font-mono-num`}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="us-start" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        من الساعة
                      </label>
                      <input
                        id="us-start"
                        type="time"
                        value={usStart}
                        onChange={(e) => setUsStart(e.target.value)}
                        className={`${inputClass} font-mono-num`}
                      />
                    </div>
                    <div>
                      <label htmlFor="us-end" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        إلى الساعة
                      </label>
                      <input
                        id="us-end"
                        type="time"
                        value={usEnd}
                        onChange={(e) => setUsEnd(e.target.value)}
                        className={`${inputClass} font-mono-num`}
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="us-subject" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      المادة الدراسية
                    </label>
                    <input
                      id="us-subject"
                      type="text"
                      value={usSubject}
                      onChange={(e) => setUsSubject(e.target.value)}
                      placeholder="الرياضيات / الكيمياء"
                      className={inputClass}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      aria-label="اسم المدرس"
                      value={usTeacher}
                      onChange={(e) => setUsTeacher(e.target.value)}
                      placeholder="اسم المدرس (اختياري)"
                      className={inputClass}
                    />
                    <input
                      type="text"
                      aria-label="القاعة"
                      value={usRoom}
                      onChange={(e) => setUsRoom(e.target.value)}
                      placeholder="القاعة (اختياري)"
                      className={inputClass}
                    />
                  </div>

                  {usStatus && (
                    <div
                      role="status"
                      className={`p-3 rounded-xl border text-xs font-medium ${
                        usStatus.type === 'ok'
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-900 dark:text-emerald-200'
                          : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-900 dark:text-red-200'
                      }`}
                    >
                      {usStatus.text}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={savingSchedule}
                    className="w-full min-h-[44px] rounded-xl bg-[#0F4C81] text-white text-sm font-bold hover:bg-[#0c3e6a] flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>
                      {savingSchedule
                        ? 'جاري الحفظ...'
                        : usGeneralize
                        ? 'تعميم على جميع شعب الصف'
                        : 'حفظ في جدول الشعبة'}
                    </span>
                  </button>
                </form>
              ) : (
                <form
                  key="admin-image-schedule-form"
                  onSubmit={handleUploadScheduleImage}
                  className="mt-4 space-y-3"
                >
                  <div>
                    <label htmlFor="us-img-scope" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      نطاق صورة الجدول
                    </label>
                    <select
                      id="us-img-scope"
                      value={usImgScope}
                      onChange={(e) => setUsImgScope(e.target.value as FileTargetScope)}
                      className={inputClass}
                    >
                      <option value="section">شعبة محددة</option>
                      <option value="grade">تعميم على جميع شُعب صف محدد</option>
                      <option value="school">جميع طالبات {activeSchoolName}</option>
                      <option value="student">طالبة محددة</option>
                    </select>
                  </div>

                  {(usImgScope === 'grade' || usImgScope === 'section') && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="us-img-grade" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          الصف الدراسي
                        </label>
                        <input
                          id="us-img-grade"
                          type="text"
                          value={usImgGrade}
                          onChange={(e) => setUsImgGrade(e.target.value)}
                          placeholder="الثاني المتوسط"
                          className={inputClass}
                        />
                        {gradeLevels.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {gradeLevels.map((g) => (
                              <button
                                key={`us-img-grade-chip-${g}`}
                                type="button"
                                onClick={() => setUsImgGrade(g)}
                                className={`px-2 py-0.5 rounded-md border text-[10px] font-bold cursor-pointer ${
                                  usImgGrade.trim() === g
                                    ? 'border-[#0F4C81] bg-sky-50 dark:bg-sky-950/60 text-[#0F4C81] dark:text-sky-300'
                                    : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                                }`}
                              >
                                {g}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                      {usImgScope === 'section' && (
                        <div>
                          <label htmlFor="us-img-section" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                            الشعبة
                          </label>
                          <input
                            id="us-img-section"
                            type="text"
                            value={usImgSection}
                            onChange={(e) => setUsImgSection(e.target.value)}
                            placeholder="شعبة أ"
                            className={inputClass}
                          />
                          {availableSections.length > 0 && (
                            <div className="mt-1.5 flex flex-wrap gap-1">
                              {availableSections.map((sec) => (
                                <button
                                  key={`us-img-sec-chip-${sec}`}
                                  type="button"
                                  onClick={() => setUsImgSection(sec)}
                                  className={`px-2 py-0.5 rounded-md border text-[10px] font-bold cursor-pointer ${
                                    usImgSection.trim() === sec
                                      ? 'border-[#0F4C81] bg-sky-50 dark:bg-sky-950/60 text-[#0F4C81] dark:text-sky-300'
                                      : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                                  }`}
                                >
                                  {sec}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {usImgScope === 'student' && (
                    <div>
                      <label htmlFor="us-img-student" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        اختر الطالبة
                      </label>
                      <select
                        id="us-img-student"
                        value={usImgStudentId}
                        onChange={(e) => setUsImgStudentId(e.target.value)}
                        className={inputClass}
                      >
                        <option value="">-- اختر طالبة --</option>
                        {students.map((st) => (
                          <option key={st.id} value={st.id}>
                            {st.fullName} ({st.gradeLevel} - {st.section})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div>
                    <label htmlFor="us-img-title" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      عنوان صورة الجدول
                    </label>
                    <input
                      id="us-img-title"
                      type="text"
                      value={usImgTitle}
                      onChange={(e) => setUsImgTitle(e.target.value)}
                      placeholder="مثال: جدول الدروس الأسبوعي - الثاني أ"
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label htmlFor="us-img-file" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      اختر صورة الجدول (JPG, PNG, WEBP حتى 10MB)
                    </label>
                    <input
                      ref={usImgInputRef}
                      id="us-img-file"
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp"
                      onChange={(e) => {
                        const picked = e.target.files?.[0] ?? null;
                        setUsImgFile(picked);
                        if (picked && !usImgTitle.trim()) {
                          setUsImgTitle(picked.name.replace(/\.[^.]+$/, ''));
                        }
                      }}
                      className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-700 dark:text-slate-200 file:ml-3 file:rounded-lg file:border-0 file:bg-[#0F4C81] file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-white cursor-pointer"
                    />
                  </div>

                  {usStatus && (
                    <div
                      role="status"
                      className={`p-3 rounded-xl border text-xs font-medium ${
                        usStatus.type === 'ok'
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-900 dark:text-emerald-200'
                          : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-900 dark:text-red-200'
                      }`}
                    >
                      {usStatus.text}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={savingScheduleImage}
                    className="w-full min-h-[44px] rounded-xl bg-[#0F4C81] text-white text-sm font-bold hover:bg-[#0c3e6a] flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Upload className="w-4 h-4" />
                    <span>{savingScheduleImage ? 'جاري النشر...' : 'نشر صورة الجدول'}</span>
                  </button>
                </form>
              )}
            </div>

            <div className="lg:col-span-7 bg-white/90 dark:bg-slate-900/90 backdrop-blur-xs border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
              <div className="p-4 sm:px-5 border-b border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
                    جداول الشُعب المعتمدة ({filteredSectionSchedules.length + filteredScheduleImages.length})
                  </h2>
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={usDeleteAllSections}
                      onChange={(e) => setUsDeleteAllSections(e.target.checked)}
                      className="w-4 h-4 rounded border-slate-300 text-[#0F4C81]"
                    />
                    <span>تعميم الحذف على كل شعب الصف</span>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <select
                    aria-label="تصفية جدول الشعبة حسب الصف"
                    value={usFilterGrade}
                    onChange={(e) => setUsFilterGrade(e.target.value)}
                    className={inputClass}
                  >
                    <option value="all">جميع الصفوف</option>
                    {gradeLevels.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="تصفية جدول الشعبة حسب الشعبة"
                    value={usFilterSection}
                    onChange={(e) => setUsFilterSection(e.target.value)}
                    className={inputClass}
                  >
                    <option value="all">جميع الشُعب</option>
                    {availableSections.map((sec) => (
                      <option key={sec} value={sec}>
                        {sec}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {loadingSchedules || loadingScheduleImages ? (
                <p className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">
                  جاري تحميل الجداول الأسبوعية...
                </p>
              ) : filteredSectionSchedules.length === 0 && filteredScheduleImages.length === 0 ? (
                <p className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                  لا توجد حصص مكتوبة أو صور جداول بعد. أضف جدولاً كتابياً أو ارفع صورة للجدول لتظهر للطالبات فوراً.
                </p>
              ) : (
                <div className="max-h-[70vh] overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800">
                  {filteredScheduleImages.length > 0 && (
                    <div className="p-4 sm:p-5 space-y-3 bg-slate-50/60 dark:bg-slate-950/30">
                      <h3 className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
                        صور الجداول المعتمدة ({filteredScheduleImages.length})
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {filteredScheduleImages.map((img) => {
                          const targetStudent =
                            img.targetScope === 'student' && img.targetStudentId
                              ? students.find((s) => s.id === img.targetStudentId)
                              : null;
                          const scopeLabel =
                            img.targetScope === 'school'
                              ? 'عام للمدرسة'
                              : img.targetScope === 'grade'
                              ? `صف ${img.targetGrade}`
                              : img.targetScope === 'section'
                              ? `${img.targetGrade} · ${img.targetSection}`
                              : targetStudent
                              ? `طالبة: ${targetStudent.fullName}`
                              : 'طالبة محددة';
                          return (
                            <div
                              key={img.id}
                              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
                            >
                              <div className="p-2 bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 flex items-center justify-center">
                                <FilePreviewImage
                                  fileId={img.id}
                                  kind="schedule-image"
                                  mimeType={img.mimeType}
                                  alt={img.title}
                                  token={token}
                                  className="w-full max-h-40 object-contain rounded-lg"
                                />
                              </div>
                              <div className="p-3 flex items-center justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                                    {img.title}
                                  </p>
                                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                                    <span className="font-semibold text-[#0F4C81] dark:text-sky-400">
                                      {scopeLabel}
                                    </span>
                                    <span className="mx-1">·</span>
                                    <span className="font-mono-num">{formatFileSize(img.fileSize)}</span>
                                  </p>
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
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
                                    aria-label={`تحميل ${img.title}`}
                                    className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg text-[#0F4C81] dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/40 cursor-pointer"
                                  >
                                    <Download className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteScheduleImage(img.id)}
                                    aria-label={`حذف صورة ${img.title}`}
                                    className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {filteredSectionSchedules.length > 0 && (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                      {filteredSectionSchedules.map((item) => (
                        <div
                          key={item.id}
                          className="p-4 sm:px-5 flex items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                              <span className="font-bold text-[#0F4C81] dark:text-sky-400">
                                {item.gradeLevel} · {item.section}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>{item.dayOfWeek}</span>
                              <span aria-hidden="true">·</span>
                              <span>الحصة {item.periodOrder}</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono-num" dir="ltr">
                                {item.startTime} - {item.endTime}
                              </span>
                            </div>
                            <p className="mt-1 text-sm font-bold text-slate-900 dark:text-slate-100">
                              {item.subject}
                            </p>
                            {(item.teacherName || item.room) && (
                              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                {[item.teacherName, item.room].filter(Boolean).join(' · ')}
                              </p>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleDeleteSectionSchedule(item)}
                            aria-label={`حذف حصة ${item.subject} من ${item.section}`}
                            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 shrink-0 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* SECTION 2.5: FILES & IMAGES FOR STUDENTS */}
        {section === 'files' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-5 bg-white/90 dark:bg-slate-900/90 backdrop-blur-xs border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
              <div className="flex items-center gap-2.5 pb-3 border-b border-slate-200 dark:border-slate-800">
                <FolderOpen className="w-5 h-5 text-[#0F4C81] dark:text-sky-400" />
                <h2 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
                  رفع صورة أو ملف للطلبة
                </h2>
              </div>
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                ارفع صوراً أو ملازم PDF أو مستندات دراسية لمدرسة {schoolName} أو لصف أو شعبة أو طالب محدد ليتمكن الطالب من معاينتها وتحميلها فوراً.
              </p>

              <form onSubmit={handleUploadSchoolFile} className="mt-4 space-y-3">
                <div>
                  <label htmlFor="f-title" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    عنوان الملف أو الصورة
                  </label>
                  <input
                    id="f-title"
                    type="text"
                    value={fTitle}
                    onChange={(e) => setFTitle(e.target.value)}
                    placeholder="مثال: جدول الامتحانات النهائي أو ملخص الكيمياء"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label htmlFor="f-scope" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    نطاق النشر
                  </label>
                  <select
                    id="f-scope"
                    value={fScope}
                    onChange={(e) => setFScope(e.target.value as FileTargetScope)}
                    className={inputClass}
                  >
                    <option value="school">جميع طلبة {schoolName}</option>
                    <option value="grade">صف دراسي محدد</option>
                    <option value="section">شعبة محددة</option>
                    <option value="student">طالب محدد</option>
                  </select>
                </div>

                {(fScope === 'grade' || fScope === 'section') && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="f-grade" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        الصف الدراسي
                      </label>
                      <input
                        id="f-grade"
                        type="text"
                        value={fGrade}
                        onChange={(e) => setFGrade(e.target.value)}
                        placeholder="السادس العلمي"
                        className={inputClass}
                      />
                      {gradeLevels.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {gradeLevels.map((g) => (
                            <button
                              key={`f-grade-chip-${g}`}
                              type="button"
                              onClick={() => setFGrade(g)}
                              className={`px-2 py-0.5 rounded-md border text-[10px] font-bold cursor-pointer ${
                                fGrade.trim() === g
                                  ? 'border-[#0F4C81] bg-sky-50 dark:bg-sky-950/60 text-[#0F4C81] dark:text-sky-300'
                                  : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              {g}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    {fScope === 'section' && (
                      <div>
                        <label htmlFor="f-section" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          الشعبة
                        </label>
                        <input
                          id="f-section"
                          type="text"
                          value={fSection}
                          onChange={(e) => setFSection(e.target.value)}
                          placeholder="شعبة أ"
                          className={inputClass}
                        />
                        {availableSections.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {availableSections.map((sec) => (
                              <button
                                key={`f-sec-chip-${sec}`}
                                type="button"
                                onClick={() => setFSection(sec)}
                                className={`px-2 py-0.5 rounded-md border text-[10px] font-bold cursor-pointer ${
                                  fSection.trim() === sec
                                    ? 'border-[#0F4C81] bg-sky-50 dark:bg-sky-950/60 text-[#0F4C81] dark:text-sky-300'
                                    : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                                }`}
                              >
                                {sec}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {fScope === 'student' && (
                  <div>
                    <label htmlFor="f-student" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      اختر الطالب
                    </label>
                    <select
                      id="f-student"
                      value={fStudentId}
                      onChange={(e) => setFStudentId(e.target.value)}
                      className={inputClass}
                    >
                      <option value="">-- اختر طالباً --</option>
                      {students.map((st) => (
                        <option key={st.id} value={st.id}>
                          {st.fullName} ({st.gradeLevel} - {st.section})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label htmlFor="f-file" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    اختر ملفاً أو صورة (JPG, PNG, PDF, Word, Excel, PowerPoint حتى 10MB)
                  </label>
                  <input
                    ref={fInputRef}
                    id="f-file"
                    type="file"
                    accept=".jpg,.jpeg,.png,.webp,.pdf,.txt,.doc,.docx,.xls,.xlsx,.ppt,.pptx"
                    onChange={(e) => {
                      const picked = e.target.files?.[0] ?? null;
                      setFFile(picked);
                      if (picked && !fTitle.trim()) {
                        setFTitle(picked.name.replace(/\.[^.]+$/, ''));
                      }
                    }}
                    className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-700 dark:text-slate-200 file:ml-3 file:rounded-lg file:border-0 file:bg-[#0F4C81] file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-white cursor-pointer"
                  />
                </div>

                <div>
                  <label htmlFor="f-desc" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    وصف أو ملاحظة (اختياري)
                  </label>
                  <input
                    id="f-desc"
                    type="text"
                    value={fDescription}
                    onChange={(e) => setFDescription(e.target.value)}
                    placeholder="توضيح مختصر للطلبة..."
                    className={inputClass}
                  />
                </div>

                {fStatus && (
                  <div
                    role="status"
                    className={`p-3 rounded-xl border text-xs font-medium ${
                      fStatus.type === 'ok'
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-900 dark:text-emerald-200'
                        : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-900 dark:text-red-200'
                    }`}
                  >
                    {fStatus.text}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={uploadingFile}
                  className="w-full min-h-[44px] rounded-xl bg-[#0F4C81] text-white text-sm font-bold hover:bg-[#0c3e6a] flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  <span>{uploadingFile ? 'جاري الرفع...' : 'رفع ونشر الملف الآن'}</span>
                </button>
              </form>
            </div>

            <div className="lg:col-span-7 bg-white/90 dark:bg-slate-900/90 backdrop-blur-xs border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
              <div className="p-4 sm:px-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <h2 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
                  الملفات والصور المرفوعة ({schoolFiles.length})
                </h2>
              </div>

              {loadingFiles ? (
                <p className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">
                  جاري تحميل الملفات...
                </p>
              ) : schoolFiles.length === 0 ? (
                <p className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                  لا توجد ملفات أو صور مرفوعة لمدرستك بعد.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[68vh] overflow-y-auto">
                  {schoolFiles.map((file) => {
                    const targetStudent =
                      file.targetScope === 'student' && file.targetStudentId
                        ? students.find((s) => s.id === file.targetStudentId)
                        : null;
                    const scopeLabel =
                      file.targetScope === 'school'
                        ? 'عام للمدرسة'
                        : file.targetScope === 'grade'
                        ? `صف ${file.targetGrade}`
                        : file.targetScope === 'section'
                        ? `${file.targetGrade} · ${file.targetSection}`
                        : targetStudent
                        ? `طالب: ${targetStudent.fullName}`
                        : 'طالب محدد';
                    return (
                      <div
                        key={file.id}
                        className="p-4 sm:px-5 flex items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {isImageMimeType(file.mimeType) ? (
                            <FilePreviewImage
                              fileId={file.id}
                              mimeType={file.mimeType}
                              alt={file.title}
                              token={token}
                              className="w-14 h-14 rounded-xl object-cover shrink-0 border border-slate-200 dark:border-slate-700"
                            />
                          ) : (
                            <div className="w-14 h-14 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-[#0F4C81] dark:text-sky-400 shrink-0">
                              <FileText className="w-6 h-6" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                              {file.title}
                            </p>
                            {file.description && (
                              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 truncate">
                                {file.description}
                              </p>
                            )}
                            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 truncate">
                              <span className="font-semibold text-[#0F4C81] dark:text-sky-400">
                                {scopeLabel}
                              </span>
                              <span className="mx-1.5" aria-hidden="true">·</span>
                              <span className="font-mono-num">{formatFileSize(file.fileSize)}</span>
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              void downloadAuthenticatedFile(
                                file.id,
                                file.originalName,
                                token,
                                file.mimeType
                              )
                            }
                            aria-label={`تحميل ${file.title}`}
                            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-[#0F4C81] dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/40 cursor-pointer"
                          >
                            <Download className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteSchoolFile(file.id)}
                            aria-label={`حذف ملف ${file.title}`}
                            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* SECTION 3: BROADCAST NOTICE */}
        {section === 'broadcast' && (
          <div className="max-w-2xl bg-white/90 dark:bg-slate-900/90 backdrop-blur-xs border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-7">
            <div className="flex items-center gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div className="w-10 h-10 rounded-xl bg-sky-50 dark:bg-sky-950/50 text-[#0F4C81] dark:text-sky-400 flex items-center justify-center shrink-0">
                <Megaphone className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  نشر تبليغ لطالبات {activeSchoolName}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  يصل التبليغ فوراً إلى طالبات الصف أو الشعبة المحددة ضمن المدرسة.
                </p>
              </div>
            </div>

            <form onSubmit={handleBroadcastSubmit} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="b-grade" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    الصف المستهدف
                  </label>
                  <select
                    id="b-grade"
                    value={bGrade}
                    onChange={(e) => setBGrade(e.target.value)}
                    className={inputClass}
                  >
                    <option value="all">جميع الصفوف ({students.length})</option>
                    {gradeLevels.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="b-section" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    الشعبة
                  </label>
                  <select
                    id="b-section"
                    value={bSection}
                    onChange={(e) => setBSection(e.target.value)}
                    className={inputClass}
                  >
                    <option value="all">جميع الشُعب</option>
                    {availableSections.map((sec) => (
                      <option key={sec} value={sec}>
                        {sec}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="b-priority" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    درجة الأهمية
                  </label>
                  <select
                    id="b-priority"
                    value={bPriority}
                    onChange={(e) => setBPriority(e.target.value as NoticePriority)}
                    className={inputClass}
                  >
                    <option value="normal">تبليغ عادي</option>
                    <option value="important">مهم</option>
                    <option value="urgent">عاجل</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="b-title" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  عنوان التبليغ
                </label>
                <input
                  id="b-title"
                  type="text"
                  value={bTitle}
                  onChange={(e) => setBTitle(e.target.value)}
                  placeholder="مثال: تعطيل الدوام الرسمي ليوم الخميس"
                  className={inputClass}
                />
              </div>

              <div>
                <label htmlFor="b-body" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  تفاصيل التبليغ
                </label>
                <textarea
                  id="b-body"
                  rows={4}
                  value={bBody}
                  onChange={(e) => setBBody(e.target.value)}
                  placeholder="اكتب التعليمات والتفاصيل الكاملة..."
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 p-3.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-[#0F4C81] focus:outline-none"
                />
              </div>

              {bStatus && (
                <div
                  role="status"
                  className={`p-3.5 rounded-xl border text-sm font-medium ${
                    bStatus.type === 'ok'
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-900 dark:text-emerald-200'
                      : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-900 dark:text-red-200'
                  }`}
                >
                  {bStatus.text}
                </div>
              )}

              <button
                type="submit"
                disabled={sendingBroadcast}
                className="w-full sm:w-auto min-h-[46px] px-6 rounded-xl bg-[#0F4C81] text-white text-sm font-bold hover:bg-[#0c3e6a] flex items-center justify-center gap-2 cursor-pointer"
              >
                <BellPlus className="w-4 h-4" />
                <span>{sendingBroadcast ? 'جاري الإرسال...' : 'إرسال التبليغ الآن'}</span>
              </button>
            </form>
          </div>
        )}

        {/* SECTION 4: SCHOOL & ACCOUNT SETTINGS + CREDENTIALS CHANGE */}
        {section === 'school' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-7">
              <div className="flex items-center gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
                <div className="w-10 h-10 rounded-xl bg-sky-50 dark:bg-sky-950/50 text-[#0F4C81] dark:text-sky-400 flex items-center justify-center shrink-0">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    إعدادات الحساب والمدرسة
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    هذه البوابة مخصصة حصرياً لـ {activeSchoolName}.
                  </p>
                </div>
              </div>

              <form onSubmit={handleSaveSchoolSettings} className="mt-5 space-y-4">
                <div>
                  <label htmlFor="s-school-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    اسم المدرسة المعتمد
                  </label>
                  <input
                    id="s-school-name"
                    type="text"
                    readOnly
                    value={activeSchoolName}
                    className={`${inputClass} opacity-80 bg-slate-50 dark:bg-slate-800/70`}
                  />
                </div>

                <div>
                  <label htmlFor="s-display-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    اسم المشرف / المدير
                  </label>
                  <input
                    id="s-display-name"
                    type="text"
                    value={editDisplayName}
                    onChange={(e) => setEditDisplayName(e.target.value)}
                    className={inputClass}
                  />
                </div>

                {schoolStatus && (
                  <div
                    role="status"
                    className={`p-3.5 rounded-xl border text-sm font-medium ${
                      schoolStatus.type === 'ok'
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-900 dark:text-emerald-200'
                        : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-900 dark:text-red-200'
                    }`}
                  >
                    {schoolStatus.text}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={savingSchool}
                  className="min-h-[46px] px-6 rounded-xl bg-[#0F4C81] text-white text-sm font-bold hover:bg-[#0c3e6a] cursor-pointer"
                >
                  {savingSchool ? 'جاري الحفظ...' : 'حفظ اسم المشرف'}
                </button>
              </form>
            </div>

            <div className="space-y-5">
              <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-7 space-y-4">
                <div className="flex items-center gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                    <Lock className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                      الحساب السحابي والمزامنة الفورية التلقائية
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      متصل مباشرة بالسحابة لجميع أجهزة الويب والأندرويد والآيفون بدون الحاجة لأي زر نشر.
                    </p>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-sky-50/80 dark:bg-sky-950/35 border border-sky-200 dark:border-sky-900 text-xs text-sky-950 dark:text-sky-200 leading-relaxed">
                  الدخول الإداري يعتمد على <strong>اسم المستخدم وكلمة المرور فقط</strong> بدون الحاجة للبريد الإلكتروني، ويمكن لأي مدير أو مدرس أو مشرف إنشاء وتوليد يوزرات وكلمات مرور الطالبات من تبويب «يوزرات الصفوف».
                </div>

                {canManageAdmins && (
                  <form
                    onSubmit={handleSaveOwnAdminCredentials}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-slate-100">
                          بيانات دخولكِ باسم المستخدم وكلمة المرور
                        </h3>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          تتيح لكِ دخول الإدارة من أي جهاز باستخدام اسم المستخدم وكلمة المرور فقط.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const g = generateAdminUsernameAndPassword(editDisplayName || adminDisplayName);
                          setOwnCredUsername(g.username);
                          setOwnCredPassword(g.password);
                          setOwnCredStatus(null);
                        }}
                        className="min-h-[32px] px-2.5 rounded-lg bg-[#0F4C81] text-white text-[11px] font-bold hover:bg-[#0c3e6a] inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Sparkles className="w-3 h-3" />
                        <span>توليد تلقائي</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="own-admin-user" className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          اسم المستخدم
                        </label>
                        <input
                          id="own-admin-user"
                          type="text"
                          dir="ltr"
                          value={ownCredUsername}
                          onChange={(e) => setOwnCredUsername(e.target.value)}
                          placeholder="admin_user"
                          className={`${inputClass} text-left font-mono-num`}
                        />
                      </div>
                      <div>
                        <label htmlFor="own-admin-pass" className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          كلمة المرور
                        </label>
                        <input
                          id="own-admin-pass"
                          type="text"
                          dir="ltr"
                          value={ownCredPassword}
                          onChange={(e) => setOwnCredPassword(e.target.value)}
                          placeholder="4 أحرف فأكثر"
                          className={`${inputClass} text-left font-mono-num`}
                        />
                      </div>
                    </div>

                    {ownCredUsernameAlert && (
                      <div
                        role="alert"
                        className={`p-2.5 rounded-lg border text-xs font-semibold flex items-start gap-2 ${
                          ownCredUsernameAlert.type === 'exact'
                            ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-900 dark:text-red-200'
                            : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900 text-amber-900 dark:text-amber-200'
                        }`}
                      >
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{ownCredUsernameAlert.text}</span>
                      </div>
                    )}

                    {ownCredStatus && (
                      <div
                        role="status"
                        className={`p-2.5 rounded-lg border text-xs font-medium ${
                          ownCredStatus.type === 'ok'
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-900 dark:text-emerald-200'
                            : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-900 dark:text-red-200'
                        }`}
                      >
                        {ownCredStatus.text}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="submit"
                        disabled={savingOwnCred}
                        className="min-h-[40px] px-4 rounded-xl bg-[#0F4C81] text-white text-xs font-bold hover:bg-[#0c3e6a] disabled:opacity-60 cursor-pointer"
                      >
                        {savingOwnCred ? 'جاري الحفظ...' : 'حفظ اسم المستخدم وكلمة المرور'}
                      </button>
                      {ownCredUsername.trim() && ownCredPassword.trim() && (
                        <button
                          type="button"
                          onClick={() =>
                            void copyAdminCredentialText(
                              'own-cred',
                              `اسم المستخدم: ${ownCredUsername.trim()}\nكلمة المرور: ${ownCredPassword.trim()}`
                            )
                          }
                          className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          {copiedAdminCredId === 'own-cred' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                          <span>{copiedAdminCredId === 'own-cred' ? 'تم النسخ' : 'نسخ البيانات'}</span>
                        </button>
                      )}
                    </div>
                  </form>
                )}

                {isPrimary && (
                  <details className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/35">
                    <summary className="px-4 py-3 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer select-none">
                      إعدادات البريد الاحتياطي الاختياري (غير مطلوب لتسجيل الدخول)
                    </summary>
                    <form
                      onSubmit={handleTransferPrimaryAdminEmail}
                      className="px-4 pb-4 pt-1 space-y-3 border-t border-slate-200/70 dark:border-slate-700/70"
                    >
                      {primaryAdminEmail && (
                        <div
                          dir="ltr"
                          className="w-full min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-left text-xs font-mono-num font-bold text-slate-700 dark:text-slate-200 flex items-center justify-between gap-2"
                        >
                          <span className="truncate">{primaryAdminEmail}</span>
                          <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        </div>
                      )}

                      <div>
                        <label htmlFor="transfer-primary-email" className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          تحديث البريد الاحتياطي (اختياري)
                        </label>
                        <input
                          id="transfer-primary-email"
                          type="email"
                          dir="ltr"
                          value={transferEmail}
                          onChange={(e) => {
                            setTransferEmail(e.target.value);
                            setConfirmTransferStep(false);
                            setTransferStatus(null);
                          }}
                          placeholder="newadmin@gmail.com"
                          className={`${inputClass} text-left font-mono-num`}
                        />
                      </div>

                      <label className="flex items-start gap-2 text-xs text-slate-800 dark:text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={revokeOldPrimary}
                          onChange={(e) => {
                            setRevokeOldPrimary(e.target.checked);
                            setConfirmTransferStep(false);
                          }}
                          className="mt-0.5 rounded border-slate-300 text-[#0F4C81] focus:ring-[#0F4C81]"
                        />
                        <span>
                          إلغاء صلاحية البريد السابق بعد التحويل (عند إلغاء التحديد يبقى البريد السابق كمدير مدرسة مساعد)
                        </span>
                      </label>

                      {transferStatus && (
                        <div
                          role="status"
                          className={`p-2.5 rounded-lg border text-xs font-medium ${
                            transferStatus.type === 'ok'
                              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-900 dark:text-emerald-200'
                              : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-900 dark:text-red-200'
                          }`}
                        >
                          {transferStatus.text}
                        </div>
                      )}

                      {confirmTransferStep && (
                        <div className="p-2.5 rounded-lg bg-amber-100/90 dark:bg-amber-900/40 border border-amber-300 dark:border-amber-700 text-xs font-bold text-amber-950 dark:text-amber-100">
                          تأكيد: سيتم تعيين ({transferEmail.trim().toLowerCase()}) كبريد احتياطي فوراً{' '}
                          {revokeOldPrimary ? 'وإلغاء صلاحية البريد الحالي.' : 'مع إبقاء حسابكِ كمدير مساعد.'}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="submit"
                          disabled={transferringPrimary}
                          className="min-h-[40px] px-4 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-xs font-bold disabled:opacity-60 cursor-pointer"
                        >
                          {transferringPrimary
                            ? 'جاري الحفظ...'
                            : confirmTransferStep
                            ? 'تأكيد التحديث الآن'
                            : 'تحديث البريد الاحتياطي'}
                        </button>
                        {confirmTransferStep && (
                          <button
                            type="button"
                            onClick={() => setConfirmTransferStep(false)}
                            className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                          >
                            تراجع
                          </button>
                        )}
                      </div>
                    </form>
                  </details>
                )}

                <div className="p-3.5 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-950 dark:text-emerald-200 leading-relaxed">
                  أي إضافة أو تعديل على الطالبات أو اليوزرات أو الدرجات أو الجداول أو الملفات أو التبليغات ينتقل تلقائياً وفورياً إلى السحابة وإلى جميع حسابات الطالبات والإدارة عبر الويب والأندرويد والآيفون في نفس اللحظة.
                </div>

                {/* Admin-Uploaded Dynamic App Icon / Emblem */}
                <AdminAppIconCard />

                {/* Device Push Notification Activation & Firebase Certificate Checklist */}
                <AdminPushNotificationsCard
                  adminId={adminId}
                  githubRepo={otaGithubRepo || getBakedGithubRepoSlug() || CANONICAL_GITHUB_REPO}
                />

                {/* Editable Supervisor & Student Credits + Social Links (Telegram, Facebook, WhatsApp) */}
                <form
                  onSubmit={handleSavePublicBranding}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/85 dark:bg-slate-800/50 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-slate-100">
                        تعديل حقلي المشرف والطالب وروابط التواصل
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        يظهر التعديل فوراً في أسفل جميع شاشات التطبيق (تيليغرام، فيسبوك، واتساب بدون بريد إلكتروني).
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5">
                    <div>
                      <label htmlFor="edit-supervisor-credit" className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        حقل المشرف
                      </label>
                      <input
                        id="edit-supervisor-credit"
                        type="text"
                        dir="auto"
                        value={supervisorCreditInput}
                        onChange={(e) => setSupervisorCreditInput(e.target.value)}
                        placeholder="Supervised by: Ms. Shahrazad"
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label htmlFor="edit-preparer-credit" className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        حقل الطالب / الإعداد
                      </label>
                      <input
                        id="edit-preparer-credit"
                        type="text"
                        dir="auto"
                        value={preparerCreditInput}
                        onChange={(e) => setPreparerCreditInput(e.target.value)}
                        placeholder="Prepared by: ..."
                        className={inputClass}
                      />
                    </div>
                  </div>

                  <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-700">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-slate-800 dark:text-slate-200">
                        روابط التواصل الاجتماعي ({contactLinksDraft.length})
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleAddContactLinkDraft('telegram', 'تيليغرام', 'https://t.me/')}
                          className="min-h-[30px] px-2.5 rounded-lg border border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/50 text-[11px] font-bold text-sky-700 dark:text-sky-300 cursor-pointer"
                        >
                          + تيليغرام
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAddContactLinkDraft('facebook', 'فيسبوك', 'https://www.facebook.com/')}
                          className="min-h-[30px] px-2.5 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/50 text-[11px] font-bold text-blue-700 dark:text-blue-300 cursor-pointer"
                        >
                          + فيسبوك
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAddContactLinkDraft('whatsapp', 'واتساب', 'https://wa.me/')}
                          className="min-h-[30px] px-2.5 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 cursor-pointer"
                        >
                          + واتساب
                        </button>
                      </div>
                    </div>

                    {contactLinksDraft.length === 0 ? (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        لا توجد روابط مضافة حالياً. اضغطي على تيليغرام أو فيسبوك أو واتساب لإضافة رابط.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {contactLinksDraft.map((item, idx) => (
                          <div
                            key={item.id}
                            className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                          >
                            <select
                              aria-label="المنصة"
                              value={item.platform}
                              onChange={(e) => {
                                const nextPlatform = e.target.value as SocialContactPlatform;
                                setContactLinksDraft((prev) =>
                                  prev.map((row, rIdx) => (rIdx === idx ? { ...row, platform: nextPlatform } : row))
                                );
                              }}
                              className="sm:col-span-3 min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 text-xs font-bold text-slate-800 dark:text-slate-100"
                            >
                              <option value="telegram">تيليغرام</option>
                              <option value="facebook">فيسبوك</option>
                              <option value="whatsapp">واتساب</option>
                              <option value="instagram">إنستغرام</option>
                              <option value="website">موقع إلكتروني</option>
                              <option value="custom">رابط آخر</option>
                            </select>
                            <input
                              type="text"
                              value={item.label}
                              onChange={(e) => {
                                const val = e.target.value;
                                setContactLinksDraft((prev) =>
                                  prev.map((row, rIdx) => (rIdx === idx ? { ...row, label: val } : row))
                                );
                              }}
                              placeholder="اسم الزر"
                              className="sm:col-span-3 min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 text-xs text-slate-900 dark:text-slate-100"
                            />
                            <input
                              type="url"
                              dir="ltr"
                              value={item.url}
                              onChange={(e) => {
                                const val = e.target.value;
                                setContactLinksDraft((prev) =>
                                  prev.map((row, rIdx) => (rIdx === idx ? { ...row, url: val } : row))
                                );
                              }}
                              placeholder="https://t.me/..."
                              className="sm:col-span-5 min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 text-xs text-left font-mono-num text-slate-900 dark:text-slate-100"
                            />
                            <button
                              type="button"
                              aria-label="حذف الرابط"
                              onClick={() =>
                                setContactLinksDraft((prev) => prev.filter((_, rIdx) => rIdx !== idx))
                              }
                              className="sm:col-span-1 min-h-[38px] rounded-lg border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {publicBrandingStatus && (
                    <div
                      role="status"
                      className={`p-2.5 rounded-lg border text-xs font-medium ${
                        publicBrandingStatus.type === 'ok'
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-900 dark:text-emerald-200'
                          : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-900 dark:text-red-200'
                      }`}
                    >
                      {publicBrandingStatus.text}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={savingPublicBranding}
                    className="min-h-[40px] px-4 rounded-xl bg-[#0F4C81] text-white text-xs font-bold hover:bg-[#0c3e6a] disabled:opacity-60 cursor-pointer"
                  >
                    {savingPublicBranding ? 'جاري الحفظ...' : 'حفظ الحقوق وروابط التواصل'}
                  </button>
                </form>

                {/* In-App OTA Update Publisher for Android, iOS & Web Users */}
                <form
                  onSubmit={handlePublishOtaRelease}
                  className="p-4 rounded-xl border border-sky-200 dark:border-sky-900/70 bg-sky-50/70 dark:bg-sky-950/25 space-y-3"
                >
                  <div>
                    <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-slate-100">
                      إرسال تحديث تلقائي لجميع المستخدمين (الأندرويد والآيفون والويب)
                    </h3>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                      عند نشر التحديث سيظهر إشعار للمستخدمين داخل التطبيق مع زر تنزيل وتحديث تلقائي دون الحاجة لإعادة تثبيت التطبيق.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label htmlFor="ota-version-label" className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        رقم الإصدار
                      </label>
                      <input
                        id="ota-version-label"
                        type="text"
                        dir="ltr"
                        value={otaVersionLabel}
                        onChange={(e) => setOtaVersionLabel(e.target.value)}
                        placeholder="1.0.2"
                        className={`${inputClass} text-left font-mono-num`}
                      />
                    </div>
                    <div>
                      <label htmlFor="ota-title" className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        عنوان التحديث
                      </label>
                      <input
                        id="ota-title"
                        type="text"
                        value={otaTitle}
                        onChange={(e) => setOtaTitle(e.target.value)}
                        placeholder="تحديث جديد للبوابة"
                        className={inputClass}
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="ota-notes" className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      ما الجديد في التحديث؟
                    </label>
                    <textarea
                      id="ota-notes"
                      rows={2}
                      value={otaNotes}
                      onChange={(e) => setOtaNotes(e.target.value)}
                      placeholder="تحسينات في الأداء وإضافة ميزات جديدة..."
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:border-[#0F4C81] focus:outline-none"
                    />
                  </div>

                  <div className="p-3.5 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/70 space-y-2.5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-emerald-950 dark:text-emerald-100">
                          رفع حزمة APK مباشرة وإرسالها لكل المستخدمين (بدون روابط)
                        </p>
                        <p className="text-[11px] text-emerald-900/80 dark:text-emerald-200/85 mt-0.5 leading-relaxed">
                          ارفعي ملف التحديث (.apk) مباشرة من جهازك ليظهر لكل المستخدمين داخل التطبيق مع زري «تنزيل وتحديث» و«إلغاء» ويُثبّت كتحديث مباشر دون حذف التطبيق السابق.
                        </p>
                      </div>
                      <input
                        ref={apkFileInputRef}
                        type="file"
                        accept=".apk,application/vnd.android.package-archive"
                        onChange={(e) => {
                          const picked = e.target.files?.[0] ?? null;
                          void handleUploadDirectApk(picked);
                        }}
                        className="sr-only"
                        id="ota-direct-apk-file"
                      />
                      <button
                        type="button"
                        disabled={uploadingApk}
                        onClick={() => apkFileInputRef.current?.click()}
                        className="min-h-[38px] px-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-60 transition"
                      >
                        <Upload className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {uploadingApk
                            ? `جاري رفع الحزمة ${apkUploadProgress}%`
                            : 'اختيار ورفع ملف APK'}
                        </span>
                      </button>
                    </div>

                    {uploadingApk && (
                      <div className="h-2 w-full rounded-full bg-emerald-200/70 dark:bg-emerald-900/70 overflow-hidden">
                        <div
                          className="h-full bg-emerald-600 transition-all duration-150"
                          style={{ width: `${Math.max(4, Math.min(100, apkUploadProgress))}%` }}
                        />
                      </div>
                    )}

                    {uploadedPkgMeta?.available && (
                      <div className="text-[11px] font-semibold text-emerald-900 dark:text-emerald-200 bg-white/80 dark:bg-slate-900/60 border border-emerald-200/80 dark:border-emerald-800/60 rounded-lg px-2.5 py-1.5 space-y-1">
                        <p>
                          الحزمة المرفوعة حالياً: الإصدار{' '}
                          <span dir="ltr" className="font-mono-num font-bold">
                            {uploadedPkgMeta.versionName}
                          </span>
                          {uploadedPkgMeta.sizeBytes
                            ? ` (${formatDownloadBytesLabel(uploadedPkgMeta.sizeBytes)})`
                            : ''}
                          {' · '}جاهزة للتنزيل الداخلي المباشر لجميع الأجهزة.
                        </p>
                        {uploadedPkgMeta.apkSigningSha256 && (
                          <p dir="ltr" className="text-[10px] font-mono-num text-emerald-800/80 dark:text-emerald-300/80">
                            APK Sign SHA-256: {uploadedPkgMeta.apkSigningSha256.slice(0, 12)}…{uploadedPkgMeta.apkSigningSha256.slice(-8)}
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="p-3 rounded-lg bg-white/80 dark:bg-slate-900/70 border border-sky-200/80 dark:border-sky-800/60 space-y-2">
                    <label
                      htmlFor="ota-github-repo"
                      className="block text-[11px] font-bold text-slate-700 dark:text-slate-200"
                    >
                      ربط مستودع GitHub للتنزيل والتحديث المباشر داخل التطبيق (APK و IPA)
                    </label>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        id="ota-github-repo"
                        type="text"
                        dir="ltr"
                        value={otaGithubRepo}
                        onChange={(e) => setOtaGithubRepo(e.target.value)}
                        placeholder="owner/repo أو رابط المستودع على GitHub"
                        className={`${inputClass} text-left font-mono-num flex-1`}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const generated = buildGithubReleaseAssetUrls(otaGithubRepo);
                          if (!generated) {
                            setOtaStatus({
                              type: 'err',
                              text: 'يرجى إدخال اسم المستودع بصيغة owner/repo أو رابط GitHub الصحيح.',
                            });
                            return;
                          }
                          setOtaGithubRepo(generated.repoSlug);
                          setOtaApkUrl(generated.apkUrl);
                          setOtaIosUrl(generated.ipaUrl);
                          setOtaStatus({
                            type: 'ok',
                            text: 'تم تعبئة روابط التنزيل المباشر لأحدث إصدار APK و IPA تلقائياً. اضغط «إرسال التحديث للمستخدمين الآن» لنشره.',
                          });
                        }}
                        className="min-h-[38px] px-3 rounded-xl bg-[#0F4C81] hover:bg-sky-900 text-white text-xs font-bold shrink-0 cursor-pointer"
                      >
                        توليد روابط GitHub المباشرة
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label htmlFor="ota-apk-url" className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        رابط حزمة APK المباشر للأندرويد
                      </label>
                      <input
                        id="ota-apk-url"
                        type="url"
                        dir="ltr"
                        value={otaApkUrl}
                        onChange={(e) => setOtaApkUrl(e.target.value)}
                        placeholder="https://github.com/owner/repo/releases/latest/download/BawabatAlMutafaweqat-android.apk"
                        className={`${inputClass} text-left font-mono-num`}
                      />
                    </div>
                    <div>
                      <label htmlFor="ota-ios-url" className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        رابط حزمة IPA المباشر للآيفون
                      </label>
                      <input
                        id="ota-ios-url"
                        type="url"
                        dir="ltr"
                        value={otaIosUrl}
                        onChange={(e) => setOtaIosUrl(e.target.value)}
                        placeholder="https://github.com/owner/repo/releases/latest/download/BawabatAlMutafaweqat-ios.ipa"
                        className={`${inputClass} text-left font-mono-num`}
                      />
                    </div>
                  </div>

                  {otaStatus && (
                    <div
                      role="status"
                      className={`p-2.5 rounded-lg border text-xs font-medium ${
                        otaStatus.type === 'ok'
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-900 dark:text-emerald-200'
                          : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-900 dark:text-red-200'
                      }`}
                    >
                      {otaStatus.text}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={publishingOta}
                    className="min-h-[40px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold disabled:opacity-60 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <DownloadCloud className="w-4 h-4 shrink-0" />
                    <span>{publishingOta ? 'جاري إرسال التحديث...' : 'إرسال التحديث للمستخدمين الآن'}</span>
                  </button>
                </form>
              </div>
            </div>
          </div>
        )}

        {/* SECTION 5: SCHOOL SUPERVISORS (USERNAME+PASSWORD & OPTIONAL GOOGLE EMAIL) */}
        {section === 'admins' && canManageAdmins && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-5 bg-white/90 dark:bg-slate-900/90 backdrop-blur-xs border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
              <div className="flex items-center gap-2.5 pb-3 border-b border-slate-200 dark:border-slate-800">
                <ShieldPlus className="w-5 h-5 text-[#0F4C81] dark:text-sky-400" />
                <h2 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
                  إضافة مشرفة أو مديرة (اسم المستخدم وكلمة المرور)
                </h2>
              </div>
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                أنشئي حساباً إدارياً باسم مستخدم فريد (لا يتطابق مع الطالبات أو المشرفات الأخريات) وكلمة مرور، ويتفعل فوراً.
              </p>

              <form onSubmit={handleCreateAdminAccount} className="mt-4 space-y-3">
                <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-3 py-2 text-xs">
                  <span className="text-slate-500 dark:text-slate-400">المدرسة: </span>
                  <strong className="text-slate-900 dark:text-slate-100">{activeSchoolName}</strong>
                </div>

                <div>
                  <label htmlFor="a-display" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    اسم المدير / المشرفة
                  </label>
                  <input
                    id="a-display"
                    type="text"
                    value={aDisplayName}
                    onChange={(e) => setADisplayName(e.target.value)}
                    placeholder="الأستاذة شهرزاد"
                    className={inputClass}
                  />
                </div>

                <div className="p-3 rounded-xl border border-sky-200/80 dark:border-sky-900 bg-sky-50/60 dark:bg-sky-950/30 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-sky-950 dark:text-sky-200">
                      الدخول باسم المستخدم وكلمة المرور
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const g = generateAdminUsernameAndPassword(aDisplayName);
                        setAUsername(g.username);
                        setAPassword(g.password);
                      }}
                      className="min-h-[30px] px-2.5 rounded-lg bg-[#0F4C81] text-white text-[11px] font-bold hover:bg-[#0c3e6a] inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>توليد تلقائي</span>
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label htmlFor="a-username" className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        اسم المستخدم (اختياري)
                      </label>
                      <input
                        id="a-username"
                        type="text"
                        dir="ltr"
                        value={aUsername}
                        onChange={(e) => setAUsername(e.target.value)}
                        placeholder="supervisor_1"
                        className={`${inputClass} text-left font-mono-num`}
                      />
                    </div>
                    <div>
                      <label htmlFor="a-password" className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        كلمة المرور (اختياري)
                      </label>
                      <input
                        id="a-password"
                        type="text"
                        dir="ltr"
                        value={aPassword}
                        onChange={(e) => setAPassword(e.target.value)}
                        placeholder="4 أحرف فأكثر"
                        className={`${inputClass} text-left font-mono-num`}
                      />
                    </div>
                  </div>
                  {aUsernameAlert && (
                    <div
                      role="alert"
                      className={`p-2.5 rounded-lg border text-xs font-semibold flex items-start gap-2 mt-1 ${
                        aUsernameAlert.type === 'exact'
                          ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-900 dark:text-red-200'
                          : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900 text-amber-900 dark:text-amber-200'
                      }`}
                    >
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{aUsernameAlert.text}</span>
                    </div>
                  )}
                </div>

                <div>
                  <label htmlFor="a-email" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    البريد الإلكتروني للمشرفة (اختياري)
                  </label>
                  <input
                    id="a-email"
                    type="email"
                    dir="ltr"
                    value={aEmail}
                    onChange={(e) => setAEmail(e.target.value)}
                    placeholder="teacher@gmail.com"
                    className={`${inputClass} text-left font-mono-num`}
                  />
                </div>

                {isPrimary && (
                  <div>
                    <label htmlFor="a-role" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      الصلاحية الإدارية
                    </label>
                    <select
                      id="a-role"
                      value={aRoleLevel}
                      onChange={(e) =>
                        setARoleLevel(e.target.value === 'director' ? 'director' : 'supervisor')
                      }
                      className={inputClass}
                    >
                      <option value="supervisor">مشرف / مشرفة مدرسة (إدارة الطالبات والدرجات والجداول)</option>
                      <option value="director">مدير / مديرة مدرسة (صلاحيات كاملة للمدرسة والمشرفين)</option>
                    </select>
                  </div>
                )}

                <div>
                  <label htmlFor="a-subjects" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    المواد الدراسية (اختياري، مفصولة بفاصلة)
                  </label>
                  <input
                    id="a-subjects"
                    type="text"
                    value={aSubjectsText}
                    onChange={(e) => setASubjectsText(e.target.value)}
                    placeholder="مثال: الرياضيات، الفيزياء"
                    className={inputClass}
                  />
                </div>

                {adminFormStatus && (
                  <div
                    role="status"
                    className={`p-3 rounded-xl border text-xs font-medium ${
                      adminFormStatus.type === 'ok'
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-900 dark:text-emerald-200'
                        : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-900 dark:text-red-200'
                    }`}
                  >
                    {adminFormStatus.text}
                  </div>
                )}

                {createdAdminBanner && (
                  <div className="p-3 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/90 dark:bg-emerald-950/40 space-y-1.5 text-xs">
                    <p className="font-bold text-emerald-950 dark:text-emerald-200">
                      بيانات دخول {createdAdminBanner.displayName} ({createdAdminBanner.roleLabel})
                    </p>
                    {createdAdminBanner.username && createdAdminBanner.password && (
                      <p className="font-mono-num text-emerald-900 dark:text-emerald-100" dir="ltr">
                        User: {createdAdminBanner.username} | Pass: {createdAdminBanner.password}
                      </p>
                    )}
                    {createdAdminBanner.email && (
                      <p className="font-mono-num text-emerald-900 dark:text-emerald-100" dir="ltr">
                        Email: {createdAdminBanner.email}
                      </p>
                    )}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={creatingAdmin}
                  className="w-full min-h-[44px] rounded-xl bg-[#0F4C81] text-white text-sm font-bold hover:bg-[#0c3e6a] cursor-pointer"
                >
                  {creatingAdmin ? 'جاري الإنشاء...' : 'إضافة وتفعيل الحساب الإداري'}
                </button>
              </form>
            </div>

            <div className="lg:col-span-7 space-y-5">
              {pendingInvites.length > 0 && (
                <div className="bg-white/90 dark:bg-slate-900/90 backdrop-blur-xs border border-amber-200 dark:border-amber-900/70 rounded-2xl overflow-hidden">
                  <div className="px-5 py-3.5 bg-amber-50/70 dark:bg-amber-950/30 border-b border-amber-200 dark:border-amber-900/70 flex items-center justify-between">
                    <h2 className="text-sm font-extrabold text-amber-950 dark:text-amber-200">
                      دعوات البريد المعلقة بانتظار التفعيل
                    </h2>
                    <span className="text-xs font-bold text-amber-800 dark:text-amber-300 tabular-nums">
                      {pendingInvites.length} دعوة
                    </span>
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {pendingInvites.map((inv) => (
                      <div key={inv.id} className="p-4 sm:px-5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                              {inv.displayName}
                            </p>
                            <span className="text-xs font-semibold text-[#0F4C81] dark:text-sky-400">
                              · {inv.roleLevel === 'director' ? 'مدير مدرسة' : 'مشرف مدرسة'}
                            </span>
                          </div>
                          <p className="mt-1 text-xs font-mono-num text-slate-600 dark:text-slate-400 truncate" dir="ltr">
                            {inv.email}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleDeletePendingInvite(inv.id)}
                          aria-label={`إلغاء دعوة ${inv.displayName}`}
                          className="min-w-[40px] min-h-[40px] rounded-xl text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center justify-center shrink-0 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="bg-white/90 dark:bg-slate-900/90 backdrop-blur-xs border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                  <h2 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
                    الحسابات الإدارية المسجلة
                  </h2>
                  <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {adminAccounts.length} حساب
                  </span>
                </div>

                {loadingAdmins ? (
                  <p className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">
                    جاري تحميل حسابات الإدارة...
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {adminAccounts.map((acc) => {
                      const accRoleLabel = acc.isPrimary
                        ? 'الأدمن الرئيسي'
                        : acc.roleLevel === 'director'
                        ? 'مدير مدرسة'
                        : 'مشرف مدرسة';
                      const canEditThisAcc = isPrimary || !acc.isPrimary;
                      const isEditingThis = editingAdminId === acc.id;
                      const hasCreds = Boolean(acc.username && acc.accessCode);
                      return (
                        <div key={acc.id} className="p-4 sm:px-5 space-y-3">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                                  {acc.displayName}
                                </p>
                                <span className="text-xs font-semibold text-[#0F4C81] dark:text-sky-400">
                                  · {accRoleLabel}
                                </span>
                                {acc.active === false && (
                                  <span className="text-[11px] font-bold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 px-2 py-0.5 rounded-md">
                                    موقوف
                                  </span>
                                )}
                              </div>
                              {acc.email && (
                                <p className="text-xs font-mono-num text-slate-600 dark:text-slate-400 truncate" dir="ltr">
                                  {acc.email}
                                </p>
                              )}
                              {hasCreds && (
                                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                                  <span
                                    dir="ltr"
                                    className="inline-flex items-center gap-1.5 text-[11px] font-mono-num bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700"
                                  >
                                    <span>{acc.username}</span>
                                    <span className="text-slate-400">/</span>
                                    <span>{acc.accessCode}</span>
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void copyAdminCredentialText(
                                        acc.id,
                                        `الاسم: ${acc.displayName}\nاسم المستخدم: ${acc.username}\nكلمة المرور: ${acc.accessCode}`
                                      )
                                    }
                                    className="text-[11px] font-bold text-[#0F4C81] dark:text-sky-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    {copiedAdminCredId === acc.id ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                                    <span>{copiedAdminCredId === acc.id ? 'تم النسخ' : 'نسخ'}</span>
                                  </button>
                                </div>
                              )}
                              {acc.subjects && acc.subjects.length > 0 && (
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                  المواد: {acc.subjects.join('، ')}
                                </p>
                              )}
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              {canEditThisAcc && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    isEditingThis ? setEditingAdminId(null) : startEditAdminAccount(acc)
                                  }
                                  aria-label={`تعديل بيانات ${acc.displayName}`}
                                  className="min-w-[38px] min-h-[38px] rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
                                >
                                  {isEditingThis ? <X className="w-4 h-4" /> : <Pencil className="w-4 h-4" />}
                                </button>
                              )}
                              {!acc.isPrimary && acc.id !== adminId && (
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteAdminAccount(acc.id)}
                                  aria-label={`حذف حساب ${acc.displayName}`}
                                  className="min-w-[38px] min-h-[38px] rounded-xl text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center justify-center cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </div>

                          {isEditingThis && (
                            <form
                              onSubmit={(e) => void handleSaveAdminAccountEdit(e, acc)}
                              className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/50 space-y-3"
                            >
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                <div>
                                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                                    الاسم
                                  </label>
                                  <input
                                    type="text"
                                    value={eAdminDisplayName}
                                    onChange={(e) => setEAdminDisplayName(e.target.value)}
                                    className={inputClass}
                                  />
                                </div>
                                {!acc.isPrimary && (
                                  <div>
                                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                                      البريد الإلكتروني (اختياري)
                                    </label>
                                    <input
                                      type="email"
                                      dir="ltr"
                                      value={eAdminEmail}
                                      onChange={(e) => setEAdminEmail(e.target.value)}
                                      placeholder="teacher@gmail.com"
                                      className={`${inputClass} text-left font-mono-num`}
                                    />
                                  </div>
                                )}
                              </div>

                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                                  بيانات الدخول باسم المستخدم وكلمة المرور
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const g = generateAdminUsernameAndPassword(eAdminDisplayName);
                                    setEAdminUsername(g.username);
                                    setEAdminPassword(g.password);
                                  }}
                                  className="text-[11px] font-bold text-[#0F4C81] dark:text-sky-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Sparkles className="w-3 h-3" />
                                  <span>توليد يوزر وباسورد</span>
                                </button>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                <input
                                  type="text"
                                  dir="ltr"
                                  value={eAdminUsername}
                                  onChange={(e) => setEAdminUsername(e.target.value)}
                                  placeholder="اسم المستخدم"
                                  className={`${inputClass} text-left font-mono-num`}
                                />
                                <input
                                  type="text"
                                  dir="ltr"
                                  value={eAdminPassword}
                                  onChange={(e) => setEAdminPassword(e.target.value)}
                                  placeholder="كلمة المرور"
                                  className={`${inputClass} text-left font-mono-num`}
                                />
                              </div>

                              {eAdminUsernameAlert && (
                                <div
                                  role="alert"
                                  className={`p-2.5 rounded-lg border text-xs font-semibold flex items-start gap-2 ${
                                    eAdminUsernameAlert.type === 'exact'
                                      ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-900 dark:text-red-200'
                                      : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900 text-amber-900 dark:text-amber-200'
                                  }`}
                                >
                                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                                  <span>{eAdminUsernameAlert.text}</span>
                                </div>
                              )}

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                {!acc.isPrimary && isPrimary && (
                                  <div>
                                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                                      الصلاحية
                                    </label>
                                    <select
                                      value={eAdminRoleLevel}
                                      onChange={(e) =>
                                        setEAdminRoleLevel(e.target.value === 'director' ? 'director' : 'supervisor')
                                      }
                                      className={inputClass}
                                    >
                                      <option value="supervisor">مشرف / مشرفة مدرسة</option>
                                      <option value="director">مدير / مديرة مدرسة</option>
                                    </select>
                                  </div>
                                )}
                                <div>
                                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                                    المواد (اختياري)
                                  </label>
                                  <input
                                    type="text"
                                    value={eAdminSubjectsText}
                                    onChange={(e) => setEAdminSubjectsText(e.target.value)}
                                    className={inputClass}
                                  />
                                </div>
                              </div>

                              {!acc.isPrimary && (
                                <label className="flex items-center gap-2 text-xs text-slate-800 dark:text-slate-200 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={eAdminActive}
                                    onChange={(e) => setEAdminActive(e.target.checked)}
                                    className="rounded border-slate-300 text-[#0F4C81] focus:ring-[#0F4C81]"
                                  />
                                  <span>الحساب مفعّل ويُسمح له بتسجيل الدخول</span>
                                </label>
                              )}

                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="submit"
                                  disabled={savingAdminEdit}
                                  className="min-h-[38px] px-4 rounded-xl bg-[#0F4C81] text-white text-xs font-bold hover:bg-[#0c3e6a] disabled:opacity-60 cursor-pointer"
                                >
                                  {savingAdminEdit ? 'جاري الحفظ...' : 'حفظ التعديلات'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingAdminId(null)}
                                  className="min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                                >
                                  إلغاء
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
            </div>
          </div>
        )}

        {/* SECTION: CLASS CREDENTIALS DIRECTORY + EXCEL IMPORT */}
        {section === 'credentials' && (
          <AdminCredentialsDirectory items={credentials} loading={loadingList} />
        )}

        <footer className="mt-10 pt-5 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 print:hidden">
          <DeveloperContactBar />
          <p className="text-xs text-slate-500 dark:text-slate-400 text-center sm:text-left">
            {activeSchoolName}
          </p>
        </footer>
      </main>

      {/* Create Student Modal */}
      {showCreateForm && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-student-title"
        >
          <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="w-10 h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full mx-auto mb-4 sm:hidden" />
            <div className="flex items-center justify-between gap-4 pb-3 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h2 id="create-student-title" className="text-lg font-extrabold text-slate-900 dark:text-slate-100">
                  إنشاء حساب طالب جديد
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  يتبع لمدرسة: {schoolName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                aria-label="إغلاق"
                className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleCreateStudent(e, false)} className="mt-4 space-y-3.5">
              <div>
                <label htmlFor="c-fullname" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  اسم الطالب الكامل
                </label>
                <input
                  id="c-fullname"
                  type="text"
                  value={cFullName}
                  onChange={(e) => setCFullName(e.target.value)}
                  placeholder="مثال: فاطمة علي حسين"
                  className={inputClass}
                />
              </div>

              <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-sky-50/70 dark:bg-sky-950/35 border border-sky-200/80 dark:border-sky-900">
                <span className="text-[11px] font-semibold text-sky-950 dark:text-sky-200">
                  يمكنكِ توليد يوزر وكلمة سر عشوائية تلقائياً وتشفيرها أونلاين
                </span>
                <button
                  type="button"
                  onClick={() => void fillGeneratedStudentCredentials()}
                  className="min-h-[32px] px-2.5 rounded-lg bg-[#0F4C81] text-white text-[11px] font-bold hover:bg-[#0c3e6a] inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Sparkles className="w-3 h-3" />
                  <span>توليد تلقائي</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label htmlFor="c-username" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      اسم المستخدم
                    </label>
                    <button
                      type="button"
                      onClick={() => void checkStudentUsername(cUsername, cFullName)}
                      className="text-[11px] font-bold text-[#0F4C81] dark:text-sky-400 hover:underline flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>فحص / اقتراح</span>
                    </button>
                  </div>
                  <input
                    id="c-username"
                    type="text"
                    dir="ltr"
                    value={cUsername}
                    onChange={(e) => {
                      const nextVal = e.target.value;
                      setCUsername(nextVal);
                      if (nextVal.trim().length >= 3) {
                        void checkStudentUsername(nextVal, cFullName);
                      } else {
                        setCCollisionWarning(null);
                      }
                    }}
                    onBlur={() => {
                      if (cUsername.trim()) void checkStudentUsername(cUsername, cFullName);
                    }}
                    placeholder="اسم مستخدم بالإنكليزية"
                    className={`${inputClass} text-left font-mono-num`}
                  />
                </div>
                <div>
                  <label htmlFor="c-password" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    كلمة المرور
                  </label>
                  <input
                    id="c-password"
                    type="text"
                    dir="ltr"
                    value={cPassword}
                    onChange={(e) => {
                      setCPassword(e.target.value);
                      setCreateErr(null);
                    }}
                    placeholder="4 أحرف فأكثر"
                    className={`${inputClass} text-left font-mono-num`}
                  />
                </div>
              </div>

              {(cCollisionWarning || cSuggestions.length > 0) && (
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 space-y-2">
                  {cCollisionWarning && (
                    <p className="text-xs font-bold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>{cCollisionWarning}</span>
                    </p>
                  )}
                  {cSuggestions.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                        أسماء متاحة مقترحة:
                      </span>
                      {cSuggestions.map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => {
                            setCUsername(s);
                            setCCollisionWarning(null);
                            setCreateErr(null);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-amber-300 dark:border-amber-700 text-xs font-mono-num font-bold text-slate-900 dark:text-slate-100 hover:bg-amber-100 dark:hover:bg-slate-700 cursor-pointer"
                          dir="ltr"
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="c-grade" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    الصف الدراسي
                  </label>
                  <input
                    id="c-grade"
                    type="text"
                    value={cGrade}
                    onChange={(e) => setCGrade(e.target.value)}
                    placeholder="السادس العلمي"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="c-section" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    الشعبة
                  </label>
                  <input
                    id="c-section"
                    type="text"
                    value={cSection}
                    onChange={(e) => setCSection(e.target.value)}
                    placeholder="شعبة أ"
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="c-phone" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    رقم هاتف ولي الأمر (اختياري)
                  </label>
                  <input
                    id="c-phone"
                    type="tel"
                    dir="ltr"
                    value={cPhone}
                    onChange={(e) => setCPhone(e.target.value)}
                    placeholder="07701234567"
                    className={`${inputClass} text-left font-mono-num`}
                  />
                </div>
                <div>
                  <label htmlFor="c-email" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    البريد الإلكتروني للطالبة (اختياري)
                  </label>
                  <input
                    id="c-email"
                    type="email"
                    dir="ltr"
                    value={cLinkedEmail}
                    onChange={(e) => setCLinkedEmail(e.target.value)}
                    placeholder="student@gmail.com"
                    className={`${inputClass} text-left font-mono-num`}
                  />
                </div>
              </div>

              {createErr && !cCollisionWarning && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs font-semibold text-red-800 dark:text-red-200"
                >
                  {createErr}
                </div>
              )}

              <div className="pt-2 flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreateForm(false)}
                  className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  disabled={creating}
                  onClick={(e) => void handleCreateStudent(e, true)}
                  className="min-h-[44px] px-4 rounded-xl border border-[#0F4C81] text-[#0F4C81] dark:border-sky-400 dark:text-sky-300 text-xs sm:text-sm font-bold hover:bg-sky-50 dark:hover:bg-sky-950/40 cursor-pointer"
                >
                  إنشاء وتوليد تلقائي
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="min-h-[44px] px-5 rounded-xl bg-[#0F4C81] text-white text-sm font-bold hover:bg-[#0c3e6a] cursor-pointer"
                >
                  {creating ? 'جاري الإنشاء...' : 'إنشاء الحساب'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Quick Student Password-Only Reset Modal */}
      {quickPwStudent && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="quick-student-pw-title"
        >
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xl">
            <div className="w-10 h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full mx-auto mb-4 sm:hidden" />
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h2 id="quick-student-pw-title" className="text-base font-extrabold text-slate-900 dark:text-slate-100">
                  تغيير كلمة مرور الطالبة
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {quickPwStudent.fullName} — لن تتغير أي بيانات أخرى للطالبة أو المشرفين أو الإدارة.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQuickPwStudent(null)}
                aria-label="إغلاق"
                className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleQuickStudentPasswordSave} className="mt-4 space-y-3.5">
              <div>
                <label htmlFor="quick-st-pw-input" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  كلمة المرور الجديدة للطالبة
                </label>
                <input
                  id="quick-st-pw-input"
                  type="text"
                  dir="ltr"
                  value={quickStudentPw}
                  onChange={(e) => {
                    setQuickStudentPw(e.target.value);
                    setQuickStudentPwStatus(null);
                  }}
                  placeholder="4 أحرف فأكثر"
                  className={`${inputClass} text-left font-mono-num`}
                />
              </div>

              {quickStudentPwStatus && (
                <div
                  role="status"
                  className={`p-3 rounded-xl border text-xs font-semibold ${
                    quickStudentPwStatus.type === 'ok'
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-900 dark:text-emerald-200'
                      : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-900 dark:text-red-200'
                  }`}
                >
                  {quickStudentPwStatus.text}
                </div>
              )}

              <div className="pt-1 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setQuickPwStudent(null)}
                  className="min-h-[42px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  إغلاق
                </button>
                <button
                  type="submit"
                  disabled={savingQuickStudentPw}
                  className="min-h-[42px] px-5 rounded-xl bg-[#0F4C81] text-white text-xs sm:text-sm font-bold hover:bg-[#0c3e6a] disabled:opacity-60 cursor-pointer"
                >
                  {savingQuickStudentPw ? 'جاري التحديث...' : 'حفظ كلمة المرور فقط'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Mobile Native Bottom Sheet Drawer for Secondary Admin Sections */}
      {showMobileMoreSheet && (
        <div
          className="md:hidden fixed inset-0 z-50 flex flex-col justify-end bg-slate-950/55 backdrop-blur-xs print:hidden"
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
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pb-2">
              <button
                type="button"
                onClick={() => {
                  setSection('schedules');
                  setShowMobileMoreSheet(false);
                }}
                className={`min-h-[78px] p-3 rounded-2xl border flex flex-col items-center justify-center gap-2 text-xs font-bold cursor-pointer transition ${
                  section === 'schedules'
                    ? 'border-[#0F4C81] dark:border-sky-400 bg-sky-50/80 dark:bg-sky-950/50 text-[#0F4C81] dark:text-sky-400'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/60 text-slate-700 dark:text-slate-200'
                }`}
              >
                <CalendarDays className="w-5 h-5" />
                <span>{t.adminNavSchedules}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSection('files');
                  setShowMobileMoreSheet(false);
                }}
                className={`min-h-[78px] p-3 rounded-2xl border flex flex-col items-center justify-center gap-2 text-xs font-bold cursor-pointer transition ${
                  section === 'files'
                    ? 'border-[#0F4C81] dark:border-sky-400 bg-sky-50/80 dark:bg-sky-950/50 text-[#0F4C81] dark:text-sky-400'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/60 text-slate-700 dark:text-slate-200'
                }`}
              >
                <FolderOpen className="w-5 h-5" />
                <span>{t.adminNavFiles}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSection('broadcast');
                  setShowMobileMoreSheet(false);
                }}
                className={`min-h-[78px] p-3 rounded-2xl border flex flex-col items-center justify-center gap-2 text-xs font-bold cursor-pointer transition ${
                  section === 'broadcast'
                    ? 'border-[#0F4C81] dark:border-sky-400 bg-sky-50/80 dark:bg-sky-950/50 text-[#0F4C81] dark:text-sky-400'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/60 text-slate-700 dark:text-slate-200'
                }`}
              >
                <Megaphone className="w-5 h-5" />
                <span>{t.adminNavBroadcast}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSection('school');
                  setShowMobileMoreSheet(false);
                }}
                className={`min-h-[78px] p-3 rounded-2xl border flex flex-col items-center justify-center gap-2 text-xs font-bold cursor-pointer transition ${
                  section === 'school'
                    ? 'border-[#0F4C81] dark:border-sky-400 bg-sky-50/80 dark:bg-sky-950/50 text-[#0F4C81] dark:text-sky-400'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/60 text-slate-700 dark:text-slate-200'
                }`}
              >
                <Building2 className="w-5 h-5" />
                <span>{t.adminNavSchool}</span>
              </button>
              {canManageAdmins && (
                <button
                  type="button"
                  onClick={() => {
                    setSection('admins');
                    setShowMobileMoreSheet(false);
                  }}
                  className={`min-h-[78px] p-3 rounded-2xl border flex flex-col items-center justify-center gap-2 text-xs font-bold cursor-pointer transition ${
                    section === 'admins'
                      ? 'border-[#0F4C81] dark:border-sky-400 bg-sky-50/80 dark:bg-sky-950/50 text-[#0F4C81] dark:text-sky-400'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/60 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <ShieldPlus className="w-5 h-5" />
                  <span>{t.adminNavAdmins}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Mobile Native 5-Tab Bottom Bar */}
      <nav
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 pb-safe print:hidden"
        aria-label={t.adminTitleStudents}
      >
        <div className="grid grid-cols-5 h-16">
          <button
            type="button"
            onClick={() => {
              setSection('students');
              setShowMobileMoreSheet(false);
            }}
            className={`px-1 flex flex-col items-center justify-center gap-1 text-[11px] font-bold cursor-pointer ${
              section === 'students'
                ? 'text-[#0F4C81] dark:text-sky-400'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Users className="w-5 h-5" />
            <span className="truncate max-w-full">{t.adminNavStudents}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSection('grades');
              setShowMobileMoreSheet(false);
            }}
            className={`px-1 flex flex-col items-center justify-center gap-1 text-[11px] font-bold cursor-pointer ${
              section === 'grades'
                ? 'text-[#0F4C81] dark:text-sky-400'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Award className="w-5 h-5" />
            <span className="truncate max-w-full">{t.adminNavGrades}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSection('credentials');
              setShowMobileMoreSheet(false);
            }}
            className={`px-1 flex flex-col items-center justify-center gap-1 text-[11px] font-bold cursor-pointer ${
              section === 'credentials'
                ? 'text-[#0F4C81] dark:text-sky-400'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <KeyRound className="w-5 h-5" />
            <span className="truncate max-w-full">{t.adminNavCredentialsShort}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSection('messages');
              setShowMobileMoreSheet(false);
            }}
            className={`px-1 relative flex flex-col items-center justify-center gap-1 text-[11px] font-bold cursor-pointer ${
              section === 'messages'
                ? 'text-[#0F4C81] dark:text-sky-400'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <MessageSquare className="w-5 h-5" />
            <span className="truncate max-w-full">{t.adminNavMessages}</span>
            {unreadAdminMessagesCount > 0 && (
              <span className="absolute top-1.5 end-1/4 min-w-[16px] h-[16px] px-1 rounded-full bg-emerald-600 text-white text-[10px] font-mono-num font-bold flex items-center justify-center">
                {unreadAdminMessagesCount}
              </span>
            )}
          </button>
          <button
            type="button"
            data-testid="admin-mobile-nav-more"
            aria-expanded={showMobileMoreSheet}
            onClick={() => setShowMobileMoreSheet((v) => !v)}
            className={`px-1 flex flex-col items-center justify-center gap-1 text-[11px] font-bold cursor-pointer ${
              section === 'schedules' ||
              section === 'files' ||
              section === 'broadcast' ||
              section === 'school' ||
              section === 'admins' ||
              showMobileMoreSheet
                ? 'text-[#0F4C81] dark:text-sky-400'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <LayoutGrid className="w-5 h-5" />
            <span className="truncate max-w-full">{t.moreTab}</span>
          </button>
        </div>
      </nav>
    </div>
  );
};
