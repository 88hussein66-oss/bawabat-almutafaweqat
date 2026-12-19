import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  BookOpen,
  Calendar,
  Check,
  ClipboardList,
  Download,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  KeyRound,
  MessageSquare,
  MessageSquareOff,
  Pencil,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  downloadAuthenticatedFile,
  downloadAuthenticatedScheduleImage,
  readFileAsBase64,
} from '../utils/fileHelpers';
import {
  DAYS_ORDER,
  GRADE_TERM_PRESETS,
  buildUsernameConflictAlert,
  calculateGradeSummary,
  classifyGradeTermCategory,
  filterVisibleAdminNotices,
  findUsernameConflicts,
  formatFileSize,
  generateUsernameSuggestions,
  getGradeTermCategoryLabel,
  isAllowedScheduleImageFile,
  isAllowedUploadFile,
  isImageMimeType,
  parseGradeNumber,
  sanitizeUserFacingErrorMessage,
  sortExams,
  sortNotices,
  sortWeeklySchedule,
  validateGradeInput,
  type AccountCredentialIndexEntry,
  type AdminRoleLevel,
  type DayOfWeek,
  type FileTargetScope,
  type GradeRecord,
  type GradeTermCategory,
  type NoticePriority,
  type ScheduleScope,
  type StudentPortalData,
} from '../utils/schoolLogic';
import {
  addExamFirestore,
  addGradeFirestore,
  addNoticeFirestore,
  addStudentScheduleFirestore,
  deleteExamFirestore,
  deleteGradeFirestore,
  deleteIndividualOrSectionScheduleFirestore,
  deleteNoticeForEveryoneFirestore,
  deleteScheduleImageFirestore,
  deleteSchoolFileFirestore,
  deleteStudentFirestore,
  hideNoticeForAdminFirestore,
  regenerateStudentCredentialsFirestore,
  updateGradeFirestore,
  updateStudentProfileFirestore,
  uploadScheduleImageFirestore,
  uploadSchoolFileFirestore,
} from '../services/firestoreSchool';
import { FilePreviewImage } from './FilePreviewImage';
import { StudentAvatar } from './StudentAvatar';

interface AdminStudentEditorProps {
  token: string;
  adminId: string;
  adminDisplayName: string;
  roleLevel: AdminRoleLevel;
  knownSectionsInGrade: string[];
  existingUsernames: string[];
  credentialIndex?: AccountCredentialIndexEntry[];
  currentUsername?: string;
  currentLinkedEmail?: string;
  portal: StudentPortalData;
  onRefresh?: () => Promise<void>;
  onBack?: () => void;
  onDeleted: () => Promise<void>;
}

type EditorTab = 'grades' | 'schedule' | 'exams' | 'notices' | 'files';

export const AdminStudentEditor: React.FC<AdminStudentEditorProps> = ({
  token,
  adminId,
  adminDisplayName,
  roleLevel,
  knownSectionsInGrade,
  existingUsernames,
  credentialIndex = [],
  currentUsername = '',
  currentLinkedEmail = '',
  portal,
  onBack,
  onDeleted,
}) => {
  const [activeTab, setActiveTab] = useState<EditorTab>('grades');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // Account controls (Supervisor / Director / Admin only)
  const [showProfileEdit, setShowProfileEdit] = useState(false);
  const [editFullName, setEditFullName] = useState(portal.student.fullName);
  const [editGradeLevel, setEditGradeLevel] = useState(portal.student.gradeLevel);
  const [editSection, setEditSection] = useState(portal.student.section);
  const [editParentPhone, setEditParentPhone] = useState(portal.student.parentPhone);
  const [editNotes, setEditNotes] = useState(portal.student.notes);
  const [editLinkedEmail, setEditLinkedEmail] = useState(currentLinkedEmail);
  const [editNewUsername, setEditNewUsername] = useState('');
  const [editNewPassword, setEditNewPassword] = useState('');
  const [editUsernameSuggestions, setEditUsernameSuggestions] = useState<string[]>([]);

  const [showPasswordReset, setShowPasswordReset] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmDeleteStudent, setConfirmDeleteStudent] = useState(false);

  const editUsernameConflict = useMemo(
    () =>
      editNewUsername.trim()
        ? findUsernameConflicts(editNewUsername, credentialIndex, portal.student.id)
        : { exactMatch: null, similarMatches: [] },
    [editNewUsername, credentialIndex, portal.student.id]
  );
  const editUsernameAlert = useMemo(
    () => buildUsernameConflictAlert(editUsernameConflict),
    [editUsernameConflict]
  );

  // Grade form, filter & inline edit state
  const [gSubject, setGSubject] = useState('');
  const [gScore, setGScore] = useState('');
  const [gMaxScore, setGMaxScore] = useState('100');
  const [gTerm, setGTerm] = useState('الفصل الأول');
  const [gNote, setGNote] = useState('');
  const [gradeCategoryFilter, setGradeCategoryFilter] = useState<'all' | GradeTermCategory>('all');
  const [editingGradeId, setEditingGradeId] = useState<string | null>(null);
  const [editSubject, setEditSubject] = useState('');
  const [editScore, setEditScore] = useState('');
  const [editMaxScore, setEditMaxScore] = useState('100');
  const [editTerm, setEditTerm] = useState('');
  const [editNote, setEditNote] = useState('');

  // Weekly schedule form (written period OR schedule image)
  const [scheduleInputMode, setScheduleInputMode] = useState<'written' | 'image'>('written');
  const [sDay, setSDay] = useState<DayOfWeek>('الأحد');
  const [sPeriod, setSPeriod] = useState('1');
  const [sStart, setSStart] = useState('08:00');
  const [sEnd, setSEnd] = useState('08:45');
  const [sSubject, setSSubject] = useState('');
  const [sTeacher, setSTeacher] = useState('');
  const [sRoom, setSRoom] = useState('');
  const [sScope, setSScope] = useState<ScheduleScope>('section');
  const [deleteSyncSection, setDeleteSyncSection] = useState(true);

  const [sImgTitle, setSImgTitle] = useState('');
  const [sImgScope, setSImgScope] = useState<FileTargetScope>('section');
  const [sImgFile, setSImgFile] = useState<File | null>(null);
  const sImgInputRef = useRef<HTMLInputElement | null>(null);

  // Exam form
  const [eSubject, setESubject] = useState('');
  const [eDate, setEDate] = useState('2026-12-15');
  const [eTime, setETime] = useState('08:30');
  const [eHall, setEHall] = useState('');
  const [eSyllabus, setESyllabus] = useState('');

  // Notice form
  const [nTitle, setNTitle] = useState('');
  const [nBody, setNBody] = useState('');
  const [nPriority, setNPriority] = useState<NoticePriority>('normal');

  // Direct student file upload form
  const [fTitle, setFTitle] = useState('');
  const [fDescription, setFDescription] = useState('');
  const [fFile, setFFile] = useState<File | null>(null);

  useEffect(() => {
    setEditingGradeId(null);
    setGradeCategoryFilter('all');
    setShowProfileEdit(false);
    setEditFullName(portal.student.fullName);
    setEditGradeLevel(portal.student.gradeLevel);
    setEditSection(portal.student.section);
    setEditParentPhone(portal.student.parentPhone);
    setEditNotes(portal.student.notes);
    setEditLinkedEmail(currentLinkedEmail);
    setEditNewUsername('');
    setEditNewPassword('');
    setEditUsernameSuggestions([]);
  }, [
    portal.student.id,
    portal.student.fullName,
    portal.student.gradeLevel,
    portal.student.section,
    portal.student.parentPhone,
    portal.student.notes,
    currentLinkedEmail,
  ]);

  const gradeSummary = calculateGradeSummary(portal.grades);
  const filteredGrades = portal.grades.filter(
    (g) => gradeCategoryFilter === 'all' || classifyGradeTermCategory(g.term) === gradeCategoryFilter
  );
  const sortedSchedule = sortWeeklySchedule(portal.weeklySchedule);
  const scheduleImages = portal.scheduleImages ?? [];
  const sortedExams = sortExams(portal.examSchedule);
  const [confirmDeleteNoticeId, setConfirmDeleteNoticeId] = useState<string | null>(null);
  const sortedNotices = sortNotices(filterVisibleAdminNotices(portal.notices));

  const showMessage = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
  };

  const handleSaveProfileAndCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    setEditUsernameSuggestions([]);
    if (editFullName.trim().length < 2) {
      showMessage('err', 'يرجى إدخال اسم الطالبة الكامل (حرفان على الأقل).');
      return;
    }
    if (editGradeLevel.trim().length < 2) {
      showMessage('err', 'يرجى تحديد الصف الدراسي.');
      return;
    }
    const cleanUser = editNewUsername.trim();
    if (cleanUser && !/^[a-zA-Z0-9._-]{3,32}$/.test(cleanUser)) {
      showMessage(
        'err',
        'اسم المستخدم الجديد يجب أن يكون من 3 إلى 32 حرفاً بالإنكليزية أو أرقام أو (._-) بدون مسافات.'
      );
      return;
    }
    if (cleanUser) {
      const takenSet = new Set(
        [
          ...existingUsernames.map((u) => u.trim().toLowerCase()),
          ...credentialIndex.map((e) => e.usernameLower),
        ].filter((u) => u && u !== currentUsername.trim().toLowerCase())
      );
      const conflict = findUsernameConflicts(cleanUser, credentialIndex, portal.student.id);
      if (conflict.exactMatch || takenSet.has(cleanUser.toLowerCase())) {
        setEditUsernameSuggestions(
          generateUsernameSuggestions(cleanUser, editFullName, takenSet, 4)
        );
        const alert = buildUsernameConflictAlert(conflict);
        showMessage(
          'err',
          alert?.text || `اسم المستخدم "${cleanUser}" مستخدم مسبقاً لحساب آخر.`
        );
        return;
      }
    }
    if (editNewPassword && editNewPassword.length < 4) {
      showMessage('err', 'كلمة المرور الجديدة يجب أن تكون 4 أحرف على الأقل.');
      return;
    }

    const cleanLinkedEmail = editLinkedEmail.trim().toLowerCase();
    if (cleanLinkedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanLinkedEmail)) {
      showMessage('err', 'صيغة البريد الإلكتروني للطالبة غير صحيحة.');
      return;
    }

    setBusy(true);
    try {
      await updateStudentProfileFirestore(portal.student.id, {
        fullName: editFullName.trim(),
        gradeLevel: editGradeLevel.trim(),
        section: editSection.trim() || 'شعبة أ',
        parentPhone: editParentPhone.trim(),
        notes: editNotes.trim(),
        linkedEmail: cleanLinkedEmail,
        username: cleanUser || undefined,
        accessCode: editNewPassword || undefined,
      });
      setEditNewUsername('');
      setEditNewPassword('');
      setShowProfileEdit(false);
      showMessage(
        'ok',
        'تم تحديث معلومات الطالبة وبيانات الدخول ومزامنتها أونلاين فوراً مع الاحتفاظ بجميع الدرجات والجداول.'
      );
    } catch (err) {
      showMessage('err', sanitizeUserFacingErrorMessage(err, 'تعذر تحديث معلومات الطالبة.'));
    } finally {
      setBusy(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 4) {
      showMessage('err', 'كلمة المرور الجديدة يجب أن تكون 4 أحرف على الأقل.');
      return;
    }
    setBusy(true);
    try {
      await regenerateStudentCredentialsFirestore(portal.student.id, newPassword);
      setNewPassword('');
      setShowPasswordReset(false);
      showMessage('ok', 'تم تحديث رمز دخول الطالبة فوراً أونلاين دون تغيير أي من بياناتها أو درجاتها.');
    } catch (err) {
      showMessage('err', sanitizeUserFacingErrorMessage(err, 'فشل تحديث كلمة المرور.'));
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteStudent = async () => {
    setBusy(true);
    try {
      await deleteStudentFirestore(portal.student.id);
      await onDeleted();
    } catch (err) {
      showMessage('err', sanitizeUserFacingErrorMessage(err, 'تعذر حذف الحساب.'));
      setBusy(false);
    }
  };

  const handleToggleMessagingBlock = async () => {
    const nextBlocked = !portal.student.messagingBlocked;
    setBusy(true);
    try {
      await updateStudentProfileFirestore(portal.student.id, { messagingBlocked: nextBlocked });
      showMessage(
        'ok',
        nextBlocked
          ? `تم حظر المراسلة عن حساب "${portal.student.fullName}" ولن تتمكن من إرسال رسائل للمشرفين أو الإدارة.`
          : `تم إلغاء حظر المراسلة عن حساب "${portal.student.fullName}" بنجاح.`
      );
    } catch (err) {
      showMessage('err', sanitizeUserFacingErrorMessage(err, 'تعذر تحديث حالة حظر المراسلة.'));
    } finally {
      setBusy(false);
    }
  };

  const handleAddGrade = async (e: React.FormEvent) => {
    e.preventDefault();
    const score = parseGradeNumber(gScore);
    const maxScore = parseGradeNumber(gMaxScore);
    const validationErr = validateGradeInput({
      subject: gSubject,
      score,
      maxScore,
      term: gTerm,
    });
    if (validationErr) {
      showMessage('err', validationErr);
      return;
    }

    setBusy(true);
    try {
      await addGradeFirestore({
        student: portal.student,
        subject: gSubject.trim(),
        score,
        maxScore,
        term: gTerm.trim(),
        teacherNote: gNote.trim(),
        adminId,
        adminName: adminDisplayName,
        adminRole: roleLevel,
      });
      setGSubject('');
      setGScore('');
      setGNote('');
      showMessage('ok', 'تمت إضافة الدرجة ومزامنتها مباشرة مع حساب الطالبة.');
    } catch (err) {
      showMessage('err', sanitizeUserFacingErrorMessage(err, 'تعذر إضافة الدرجة.'));
    } finally {
      setBusy(false);
    }
  };

  const startEditGrade = (grade: GradeRecord) => {
    setEditingGradeId(grade.id);
    setEditSubject(grade.subject);
    setEditScore(String(grade.score));
    setEditMaxScore(String(grade.maxScore));
    setEditTerm(grade.term);
    setEditNote(grade.teacherNote);
    setFeedback(null);
  };

  const handleSaveGradeEdit = async (e: React.FormEvent, gradeId: string) => {
    e.preventDefault();
    const score = parseGradeNumber(editScore);
    const maxScore = parseGradeNumber(editMaxScore);
    const validationErr = validateGradeInput({
      subject: editSubject,
      score,
      maxScore,
      term: editTerm,
    });
    if (validationErr) {
      showMessage('err', validationErr);
      return;
    }

    setBusy(true);
    try {
      await updateGradeFirestore(gradeId, {
        subject: editSubject.trim(),
        score,
        maxScore,
        term: editTerm.trim(),
        teacherNote: editNote.trim(),
      });
      setEditingGradeId(null);
      showMessage('ok', 'تم تعديل الدرجة وتحديثها تلقائياً في سجل الطالبة.');
    } catch (err) {
      showMessage('err', sanitizeUserFacingErrorMessage(err, 'تعذر تعديل الدرجة.'));
    } finally {
      setBusy(false);
    }
  };

  const handleUploadScheduleImage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sImgFile) {
      showMessage('err', 'يرجى اختيار صورة للجدول أولاً.');
      return;
    }
    const validation = isAllowedScheduleImageFile(sImgFile.name, sImgFile.type, sImgFile.size);
    if (!validation.valid) {
      showMessage('err', validation.reason ?? 'صيغة الصورة غير مدعومة.');
      return;
    }
    const title = sImgTitle.trim() || `جدول ${portal.student.gradeLevel} - ${portal.student.section}`;
    setBusy(true);
    try {
      const dataBase64 = await readFileAsBase64(sImgFile);
      await uploadScheduleImageFirestore({
        targetScope: sImgScope,
        targetGrade: sImgScope === 'grade' || sImgScope === 'section' ? portal.student.gradeLevel : '',
        targetSection: sImgScope === 'section' ? portal.student.section : '',
        targetStudentId: sImgScope === 'student' ? portal.student.id : null,
        title,
        originalName: sImgFile.name,
        mimeType: sImgFile.type,
        fileSize: sImgFile.size,
        dataBase64,
      });
      setSImgTitle('');
      setSImgFile(null);
      if (sImgInputRef.current) sImgInputRef.current.value = '';
      showMessage(
        'ok',
        sImgScope === 'section'
          ? `تم إرسال صورة الجدول مباشرة لشعبة ${portal.student.section}.`
          : sImgScope === 'grade'
          ? `تم تعميم صورة الجدول مباشرة على جميع شعب ${portal.student.gradeLevel}.`
          : 'تم إرسال صورة الجدول لهذه الطالبة مباشرة.'
      );
    } catch (err) {
      showMessage('err', sanitizeUserFacingErrorMessage(err, 'تعذر رفع صورة الجدول.'));
    } finally {
      setBusy(false);
    }
  };

  const handleAddSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sSubject.trim().length < 2) {
      showMessage('err', 'يرجى إدخال اسم المادة الدراسية.');
      return;
    }
    setBusy(true);
    try {
      await addStudentScheduleFirestore({
        student: portal.student,
        scope: sScope,
        knownSectionsInGrade,
        dayOfWeek: sDay,
        periodOrder: Number(sPeriod) || 1,
        startTime: sStart,
        endTime: sEnd,
        subject: sSubject.trim(),
        teacherName: sTeacher.trim(),
        room: sRoom.trim(),
      });
      setSSubject('');
      setSTeacher('');
      setSRoom('');
      showMessage(
        'ok',
        sScope === 'grade'
          ? `تم تعميم الحصة مباشرة على جميع شعب ${portal.student.gradeLevel}.`
          : sScope === 'section'
          ? `تم تحديث جدول ${portal.student.section} بالكامل ومزامنته فوراً.`
          : 'تمت إضافة الحصة لهذا الطالب مباشرة.'
      );
    } catch (err) {
      showMessage('err', sanitizeUserFacingErrorMessage(err, 'تعذر إضافة الحصة.'));
    } finally {
      setBusy(false);
    }
  };

  const handleAddExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (eSubject.trim().length < 2 || !eDate || !eTime) {
      showMessage('err', 'يرجى إدخال المادة وتاريخ ووقت الامتحان.');
      return;
    }
    setBusy(true);
    try {
      await addExamFirestore({
        studentId: portal.student.id,
        subject: eSubject.trim(),
        examDate: eDate,
        examTime: eTime,
        hall: eHall.trim(),
        syllabus: eSyllabus.trim(),
      });
      setESubject('');
      setEHall('');
      setESyllabus('');
      showMessage('ok', 'تمت إضافة موعد الامتحان ومزامنته مباشرة مع حساب الطالبة.');
    } catch (err) {
      showMessage('err', sanitizeUserFacingErrorMessage(err, 'تعذر إضافة الامتحان.'));
    } finally {
      setBusy(false);
    }
  };

  const handleAddNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (nTitle.trim().length < 2 || nBody.trim().length < 2) {
      showMessage('err', 'يرجى إدخال عنوان التبليغ وتفاصيله.');
      return;
    }
    setBusy(true);
    try {
      await addNoticeFirestore({
        studentId: portal.student.id,
        title: nTitle.trim(),
        body: nBody.trim(),
        priority: nPriority,
      });
      setNTitle('');
      setNBody('');
      setNPriority('normal');
      showMessage('ok', 'تم إرسال التبليغ الفوري إلى صفحة الطالبة.');
    } catch (err) {
      showMessage('err', sanitizeUserFacingErrorMessage(err, 'تعذر إرسال التبليغ.'));
    } finally {
      setBusy(false);
    }
  };

  const runDeleteAction = async (action: () => Promise<void>, okText: string) => {
    setBusy(true);
    try {
      await action();
      showMessage('ok', okText);
    } catch (err) {
      showMessage('err', sanitizeUserFacingErrorMessage(err, 'تعذر الحذف.'));
    } finally {
      setBusy(false);
    }
  };

  const handleUploadStudentFile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fFile) {
      showMessage('err', 'يرجى اختيار ملف أو صورة أولاً.');
      return;
    }
    const title = fTitle.trim() || fFile.name;
    const validation = isAllowedUploadFile(fFile.name, fFile.type, fFile.size);
    if (!validation.valid) {
      showMessage('err', validation.reason ?? 'صيغة الملف غير مدعومة.');
      return;
    }
    setBusy(true);
    try {
      const dataBase64 = await readFileAsBase64(fFile);
      await uploadSchoolFileFirestore({
        targetScope: 'student',
        targetGrade: '',
        targetSection: '',
        targetStudentId: portal.student.id,
        title,
        description: fDescription.trim(),
        originalName: fFile.name,
        mimeType: fFile.type,
        fileSize: fFile.size,
        dataBase64,
      });
      setFTitle('');
      setFDescription('');
      setFFile(null);
      showMessage('ok', 'تم رفع الملف وإرساله لحساب الطالبة فوراً.');
    } catch (err) {
      showMessage('err', sanitizeUserFacingErrorMessage(err, 'تعذر رفع الملف.'));
    } finally {
      setBusy(false);
    }
  };

  const inputClass =
    'w-full min-h-[42px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-[#0F4C81] dark:focus:border-sky-400 focus:outline-none';

  return (
    <div className="bg-white/90 dark:bg-slate-900/90 backdrop-blur-xs border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-start gap-3">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              aria-label="الرجوع لقائمة الطلبة"
              className="lg:hidden min-w-[44px] min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <ArrowRight className="w-5 h-5" />
            </button>
          )}
          <StudentAvatar
            avatarUrl={portal.student.avatarUrl}
            fullName={portal.student.fullName}
            token={token}
            size="md"
          />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-extrabold text-slate-900 dark:text-slate-100">
                {portal.student.fullName}
              </h2>
              {portal.student.messagingBlocked && (
                <span className="px-2 py-0.5 rounded-md bg-red-100 dark:bg-red-950/60 text-red-800 dark:text-red-300 text-[11px] font-bold inline-flex items-center gap-1">
                  <MessageSquareOff className="w-3 h-3" />
                  <span>المراسلة محظورة</span>
                </span>
              )}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              <span>{portal.student.gradeLevel}</span>
              <span aria-hidden="true">·</span>
              <span>{portal.student.section}</span>
              {portal.student.parentPhone && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-num" dir="ltr">
                    {portal.student.parentPhone}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleToggleMessagingBlock()}
            className={`min-h-[40px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-60 ${
              portal.student.messagingBlocked
                ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/35 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100'
                : 'border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/35 text-amber-800 dark:text-amber-300 hover:bg-amber-100'
            }`}
          >
            {portal.student.messagingBlocked ? (
              <>
                <MessageSquare className="w-3.5 h-3.5" />
                <span>إلغاء حظر المراسلة</span>
              </>
            ) : (
              <>
                <MessageSquareOff className="w-3.5 h-3.5" />
                <span>حظر المراسلة</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setShowProfileEdit((v) => !v);
              setShowPasswordReset(false);
            }}
            className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-[#0F4C81] dark:text-sky-300 hover:bg-sky-50 dark:hover:bg-sky-950/40 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5" />
            <span>تعديل المعلومات والدخول</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setShowPasswordReset((v) => !v);
              setShowProfileEdit(false);
            }}
            className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>كلمة المرور فقط</span>
          </button>

          {!confirmDeleteStudent ? (
            <button
              type="button"
              onClick={() => setConfirmDeleteStudent(true)}
              aria-label={`حذف حساب ${portal.student.fullName}`}
              className="min-h-[40px] px-3 py-2 rounded-xl border border-red-200 dark:border-red-900/60 text-xs font-semibold text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>حذف الحساب</span>
            </button>
          ) : (
            <div className="flex items-center gap-1.5 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 rounded-xl px-2.5 py-1">
              <span className="text-xs text-red-800 dark:text-red-200 font-semibold">تأكيد الحذف؟</span>
              <button
                type="button"
                disabled={busy}
                onClick={handleDeleteStudent}
                className="min-h-[32px] px-2.5 rounded-lg bg-red-700 text-white text-xs font-bold cursor-pointer"
              >
                نعم
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteStudent(false)}
                className="min-h-[32px] px-2.5 rounded-lg bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Full Student Info & Login Credentials Edit Panel (Supervisor/Director Only) */}
      {showProfileEdit && (
        <form
          onSubmit={handleSaveProfileAndCredentials}
          className="mt-4 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-slate-100">
              تعديل معلومات الطالبة واسم المستخدم وكلمة المرور (بصلاحية الإدارة فقط)
            </h3>
            <button
              type="button"
              onClick={() => setShowProfileEdit(false)}
              className="text-xs text-slate-500 hover:text-slate-800 dark:text-slate-400 cursor-pointer"
            >
              إغلاق
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <label htmlFor="edit-st-fullname" className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                الاسم الكامل
              </label>
              <input
                id="edit-st-fullname"
                type="text"
                value={editFullName}
                onChange={(e) => setEditFullName(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="edit-st-grade" className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                الصف الدراسي
              </label>
              <input
                id="edit-st-grade"
                type="text"
                value={editGradeLevel}
                onChange={(e) => setEditGradeLevel(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="edit-st-section" className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                الشعبة
              </label>
              <input
                id="edit-st-section"
                type="text"
                value={editSection}
                onChange={(e) => setEditSection(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="edit-st-phone" className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                رقم هاتف ولي الأمر
              </label>
              <input
                id="edit-st-phone"
                type="tel"
                dir="ltr"
                value={editParentPhone}
                onChange={(e) => setEditParentPhone(e.target.value)}
                className={`${inputClass} text-left font-mono-num`}
              />
            </div>
            <div>
              <label htmlFor="edit-st-username" className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                اسم مستخدم جديد (اختياري)
              </label>
              <input
                id="edit-st-username"
                type="text"
                dir="ltr"
                value={editNewUsername}
                onChange={(e) => setEditNewUsername(e.target.value)}
                placeholder="اتركيه فارغاً للإبقاء على الحالي"
                className={`${inputClass} text-left font-mono-num`}
              />
            </div>
            <div>
              <label htmlFor="edit-st-password" className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                كلمة مرور جديدة (اختياري)
              </label>
              <input
                id="edit-st-password"
                type="text"
                dir="ltr"
                value={editNewPassword}
                onChange={(e) => setEditNewPassword(e.target.value)}
                placeholder="اتركيها فارغة للإبقاء على الحالية"
                className={`${inputClass} text-left font-mono-num`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="edit-st-email" className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                البريد الإلكتروني للطالبة (اختياري)
              </label>
              <input
                id="edit-st-email"
                type="email"
                dir="ltr"
                value={editLinkedEmail}
                onChange={(e) => setEditLinkedEmail(e.target.value)}
                placeholder="student@gmail.com"
                className={`${inputClass} text-left font-mono-num`}
              />
            </div>
            <div>
              <label htmlFor="edit-st-notes" className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                ملاحظات إدارية
              </label>
              <input
                id="edit-st-notes"
                type="text"
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                placeholder="ملاحظات اختيارية..."
                className={inputClass}
              />
            </div>
          </div>

          {editUsernameAlert && (
            <div
              role="alert"
              className={`p-2.5 rounded-xl border text-xs font-semibold flex items-start gap-2 ${
                editUsernameAlert.type === 'exact'
                  ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-900 dark:text-red-200'
                  : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900 text-amber-900 dark:text-amber-200'
              }`}
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{editUsernameAlert.text}</span>
            </div>
          )}

          {editUsernameSuggestions.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="font-semibold text-amber-800 dark:text-amber-300">مقترحات متاحة:</span>
              {editUsernameSuggestions.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setEditNewUsername(s)}
                  className="px-2 py-1 rounded-lg bg-white dark:bg-slate-800 border border-amber-300 dark:border-amber-700 font-mono-num text-xs font-bold cursor-pointer"
                  dir="ltr"
                >
                  {s}
                </button>
              ))}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="submit"
              disabled={busy}
              className="min-h-[40px] px-5 rounded-lg bg-[#0F4C81] text-white text-xs font-bold hover:bg-[#0c3e6a] disabled:opacity-60 cursor-pointer"
            >
              {busy ? 'جاري الحفظ...' : 'حفظ المعلومات وبيانات الدخول'}
            </button>
          </div>
        </form>
      )}

      {/* Password reset inline panel */}
      {showPasswordReset && (
        <form
          onSubmit={handleResetPassword}
          className="mt-4 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-wrap items-end gap-3"
        >
          <div className="flex-1 min-w-[200px]">
            <label htmlFor="reset-student-pw" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              كلمة المرور الجديدة للطالبة
            </label>
            <input
              id="reset-student-pw"
              type="text"
              dir="ltr"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="كلمة مرور جديدة (4 أحرف فأكثر)"
              className={`${inputClass} text-left font-mono-num`}
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="min-h-[40px] px-4 rounded-lg bg-[#0F4C81] text-white text-xs font-bold hover:bg-[#0c3e6a] disabled:opacity-60 cursor-pointer"
          >
            حفظ كلمة المرور
          </button>
        </form>
      )}

      {/* Feedback Banner */}
      {feedback && (
        <div
          role="status"
          className={`mt-4 px-4 py-3 rounded-xl border text-sm font-medium flex items-center justify-between gap-2 ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-900 dark:text-emerald-200'
              : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-900 dark:text-red-200'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs underline cursor-pointer"
          >
            إخفاء
          </button>
        </div>
      )}

      {/* Segmented Section Tabs */}
      <div
        className="mt-5 grid grid-cols-2 sm:grid-cols-5 gap-1.5 p-1.5 bg-slate-100 dark:bg-slate-800 rounded-xl"
        role="tablist"
        aria-label="أقسام صفحة الطالب"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'grades'}
          onClick={() => setActiveTab('grades')}
          className={`min-h-[44px] px-3 py-2 rounded-lg text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition whitespace-nowrap cursor-pointer ${
            activeTab === 'grades'
              ? 'bg-white dark:bg-slate-900 text-[#0F4C81] dark:text-sky-400 shadow-xs'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <BookOpen className="w-4 h-4 shrink-0" />
          <span>الدرجات ({portal.grades.length})</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'schedule'}
          onClick={() => setActiveTab('schedule')}
          className={`min-h-[44px] px-3 py-2 rounded-lg text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition whitespace-nowrap cursor-pointer ${
            activeTab === 'schedule'
              ? 'bg-white dark:bg-slate-900 text-[#0F4C81] dark:text-sky-400 shadow-xs'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Calendar className="w-4 h-4 shrink-0" />
          <span>الأسبوعي ({sortedSchedule.length + scheduleImages.length})</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'exams'}
          onClick={() => setActiveTab('exams')}
          className={`min-h-[44px] px-3 py-2 rounded-lg text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition whitespace-nowrap cursor-pointer ${
            activeTab === 'exams'
              ? 'bg-white dark:bg-slate-900 text-[#0F4C81] dark:text-sky-400 shadow-xs'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <ClipboardList className="w-4 h-4 shrink-0" />
          <span>الامتحانات ({portal.examSchedule.length})</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'notices'}
          onClick={() => setActiveTab('notices')}
          className={`min-h-[44px] px-3 py-2 rounded-lg text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition whitespace-nowrap cursor-pointer ${
            activeTab === 'notices'
              ? 'bg-white dark:bg-slate-900 text-[#0F4C81] dark:text-sky-400 shadow-xs'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Bell className="w-4 h-4 shrink-0" />
          <span>التبليغات ({portal.notices.length})</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'files'}
          onClick={() => setActiveTab('files')}
          className={`col-span-2 sm:col-span-1 min-h-[44px] px-3 py-2 rounded-lg text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition whitespace-nowrap cursor-pointer ${
            activeTab === 'files'
              ? 'bg-white dark:bg-slate-900 text-[#0F4C81] dark:text-sky-400 shadow-xs'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <FolderOpen className="w-4 h-4 shrink-0" />
          <span>الملفات ({portal.files?.length ?? 0})</span>
        </button>
      </div>

      {/* TAB 1: GRADES (FULL VIEW, ADD, INLINE EDIT, DELETE) */}
      {activeTab === 'grades' && (
        <div className="mt-6 space-y-5">
          {/* Student Grade Summary Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3.5 rounded-xl bg-sky-50/80 dark:bg-sky-950/35 border border-sky-200 dark:border-sky-900">
              <p className="text-xs font-semibold text-sky-900 dark:text-sky-300">المعدل العام للطالبة</p>
              <p className="mt-1 text-lg font-extrabold text-[#0F4C81] dark:text-sky-300 font-mono-num">
                {gradeSummary.count > 0 ? `${gradeSummary.averagePercentage}%` : '—'}
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800">
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">المستوى والتقدير</p>
              <p className="mt-1 text-lg font-extrabold text-slate-900 dark:text-slate-100">
                {gradeSummary.label}
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800">
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">عدد الدرجات المسجلة</p>
              <p className="mt-1 text-lg font-extrabold text-slate-900 dark:text-slate-100 tabular-nums">
                {gradeSummary.count} {gradeSummary.count > 0 ? `(ناجحة في ${gradeSummary.passedCount})` : ''}
              </p>
            </div>
          </div>

          <form
            onSubmit={handleAddGrade}
            className="p-4 rounded-xl bg-slate-50/90 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-3"
          >
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              إضافة درجة جديدة لحساب الطالبة
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label htmlFor="g-subject" className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  المادة
                </label>
                <input
                  id="g-subject"
                  type="text"
                  value={gSubject}
                  onChange={(e) => setGSubject(e.target.value)}
                  placeholder="الرياضيات"
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor="g-score" className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  الدرجة
                </label>
                <input
                  id="g-score"
                  type="text"
                  inputMode="decimal"
                  dir="ltr"
                  value={gScore}
                  onChange={(e) => setGScore(e.target.value)}
                  placeholder="95"
                  className={`${inputClass} text-left font-mono-num`}
                />
              </div>
              <div>
                <label htmlFor="g-max" className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  من (الدرجة العظمى)
                </label>
                <input
                  id="g-max"
                  type="text"
                  inputMode="decimal"
                  dir="ltr"
                  value={gMaxScore}
                  onChange={(e) => setGMaxScore(e.target.value)}
                  className={`${inputClass} text-left font-mono-num`}
                />
              </div>
              <div>
                <label htmlFor="g-term" className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  الفصل / الاختبار
                </label>
                <input
                  id="g-term"
                  type="text"
                  value={gTerm}
                  onChange={(e) => setGTerm(e.target.value)}
                  placeholder="الفصل الأول / الامتحان النهائي"
                  className={inputClass}
                />
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {GRADE_TERM_PRESETS.map((preset) => (
                    <button
                      key={`g-term-chip-${preset}`}
                      type="button"
                      onClick={() => setGTerm(preset)}
                      className={`px-2 py-0.5 rounded-md border text-[10px] font-bold cursor-pointer ${
                        gTerm.trim() === preset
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
                aria-label="ملاحظة المعلم"
                value={gNote}
                onChange={(e) => setGNote(e.target.value)}
                placeholder="ملاحظة المعلم (اختياري)"
                className={`flex-1 ${inputClass}`}
              />
              <button
                type="submit"
                disabled={busy}
                className="min-h-[42px] px-5 rounded-lg bg-[#0F4C81] text-white text-sm font-bold hover:bg-[#0c3e6a] flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>حفظ الدرجة</span>
              </button>
            </div>
          </form>

          {/* Stored Grades List with Filter & Inline Edit */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200">
                سجل درجات الطالبة ({filteredGrades.length})
              </h3>
              <div className="inline-flex p-1 rounded-lg bg-slate-200/70 dark:bg-slate-900 gap-1">
                {(
                  [
                    { key: 'all', label: 'الكل' },
                    { key: 'term', label: 'فصلية' },
                    { key: 'final', label: 'نهائية' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setGradeCategoryFilter(item.key)}
                    className={`min-h-[30px] px-2.5 rounded-md text-xs font-bold transition cursor-pointer ${
                      gradeCategoryFilter === item.key
                        ? 'bg-white dark:bg-slate-800 text-[#0F4C81] dark:text-sky-400 shadow-xs'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredGrades.length === 0 ? (
              <p className="text-center py-8 text-sm text-slate-500 dark:text-slate-400">
                لا توجد درجات مسجلة لهذه الطالبة في هذا التصنيف.
              </p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredGrades.map((g) => {
                  const pct = g.maxScore > 0 ? Math.round((g.score / g.maxScore) * 1000) / 10 : 0;
                  const isEditing = editingGradeId === g.id;
                  return (
                    <div key={g.id} className="p-3.5 sm:px-4">
                      {isEditing ? (
                        <form
                          onSubmit={(e) => void handleSaveGradeEdit(e, g.id)}
                          className="space-y-3 bg-sky-50/60 dark:bg-sky-950/30 p-3 rounded-xl border border-sky-200 dark:border-sky-800"
                        >
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                            <div>
                              <label htmlFor={`edit-subj-${g.id}`} className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                                المادة
                              </label>
                              <input
                                id={`edit-subj-${g.id}`}
                                type="text"
                                value={editSubject}
                                onChange={(e) => setEditSubject(e.target.value)}
                                className={inputClass}
                              />
                            </div>
                            <div>
                              <label htmlFor={`edit-score-${g.id}`} className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                                الدرجة الجديدة
                              </label>
                              <input
                                id={`edit-score-${g.id}`}
                                type="text"
                                inputMode="decimal"
                                dir="ltr"
                                value={editScore}
                                onChange={(e) => setEditScore(e.target.value)}
                                className={`${inputClass} text-left font-mono-num`}
                              />
                            </div>
                            <div>
                              <label htmlFor={`edit-max-${g.id}`} className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                                من
                              </label>
                              <input
                                id={`edit-max-${g.id}`}
                                type="text"
                                inputMode="decimal"
                                dir="ltr"
                                value={editMaxScore}
                                onChange={(e) => setEditMaxScore(e.target.value)}
                                className={`${inputClass} text-left font-mono-num`}
                              />
                            </div>
                            <div>
                              <label htmlFor={`edit-term-${g.id}`} className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                                الفصل / الاختبار
                              </label>
                              <input
                                id={`edit-term-${g.id}`}
                                type="text"
                                value={editTerm}
                                onChange={(e) => setEditTerm(e.target.value)}
                                className={inputClass}
                              />
                              <div className="mt-1 flex flex-wrap gap-1">
                                {GRADE_TERM_PRESETS.map((preset) => (
                                  <button
                                    key={`edit-term-chip-${g.id}-${preset}`}
                                    type="button"
                                    onClick={() => setEditTerm(preset)}
                                    className={`px-1.5 py-0.5 rounded border text-[10px] font-bold cursor-pointer ${
                                      editTerm.trim() === preset
                                        ? 'border-[#0F4C81] bg-sky-50 dark:bg-sky-950/60 text-[#0F4C81] dark:text-sky-300'
                                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                                    }`}
                                  >
                                    {preset}
                                  </button>
                                ))}
                              </div>
                            </div>
                          </div>
                          <div className="flex flex-col sm:flex-row gap-2.5">
                            <input
                              type="text"
                              aria-label="تعديل ملاحظة المعلم"
                              value={editNote}
                              onChange={(e) => setEditNote(e.target.value)}
                              placeholder="ملاحظة المعلم (اختياري)"
                              className={`flex-1 ${inputClass}`}
                            />
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="submit"
                                disabled={busy}
                                className="min-h-[40px] px-4 rounded-lg bg-[#0F4C81] text-white text-xs font-bold hover:bg-[#0c3e6a] flex items-center gap-1.5 cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>حفظ التعديل</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingGradeId(null)}
                                className="min-h-[40px] px-3 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1 cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                                <span>إلغاء</span>
                              </button>
                            </div>
                          </div>
                        </form>
                      ) : (
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                                {g.subject}
                              </span>
                              <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                                {g.term}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                                  classifyGradeTermCategory(g.term) === 'final'
                                    ? 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300'
                                    : 'bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300'
                                }`}
                              >
                                {getGradeTermCategoryLabel(g.term)}
                              </span>
                            </div>
                            {(g.teacherNote || g.createdByAdminName) && (
                              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                                {[
                                  g.createdByAdminName ? `بإشراف: ${g.createdByAdminName}` : '',
                                  g.teacherNote,
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </p>
                            )}
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <div className="text-left sm:text-right font-mono-num" dir="ltr">
                              <span className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                                {g.score} / {g.maxScore}
                              </span>
                              <span
                                className={`ml-2 inline-block px-2 py-0.5 rounded-md text-xs font-bold ${
                                  pct >= 80
                                    ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                                    : pct >= 50
                                    ? 'bg-sky-50 dark:bg-sky-950/50 text-[#0F4C81] dark:text-sky-300'
                                    : 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300'
                                }`}
                              >
                                {pct}%
                              </span>
                            </div>

                            <button
                              type="button"
                              onClick={() => startEditGrade(g)}
                              aria-label={`تعديل درجة ${g.subject}`}
                              title="تعديل الدرجة"
                              className="min-w-[36px] min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[#0F4C81] dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/40 text-xs font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              <span>تعديل</span>
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                void runDeleteAction(
                                  () => deleteGradeFirestore(g.id),
                                  `تم حذف درجة ${g.subject}.`
                                )
                              }
                              aria-label={`حذف درجة ${g.subject}`}
                              className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: WEEKLY SCHEDULE (WRITTEN OR IMAGE) */}
      {activeTab === 'schedule' && (
        <div className="mt-6 space-y-6">
          <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 gap-1">
            <button
              type="button"
              onClick={() => setScheduleInputMode('written')}
              className={`min-h-[36px] px-3.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                scheduleInputMode === 'written'
                  ? 'bg-white dark:bg-slate-900 text-[#0F4C81] dark:text-sky-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>كتابة حصة</span>
            </button>
            <button
              type="button"
              onClick={() => setScheduleInputMode('image')}
              className={`min-h-[36px] px-3.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                scheduleInputMode === 'image'
                  ? 'bg-white dark:bg-slate-900 text-[#0F4C81] dark:text-sky-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <ImageIcon className="w-3.5 h-3.5" />
              <span>صورة جدول</span>
            </button>
          </div>

          {scheduleInputMode === 'written' ? (
            <form
              key="student-editor-written-schedule-form"
              onSubmit={handleAddSchedule}
              className="p-4 rounded-xl bg-slate-50/90 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  إضافة حصة مكتوبة إلى الجدول الأسبوعي
                </h3>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {portal.student.gradeLevel} · {portal.student.section}
                </span>
              </div>

              <div>
                <label htmlFor="s-scope" className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  نطاق تطبيق الحصة
                </label>
                <select
                  id="s-scope"
                  value={sScope}
                  onChange={(e) => setSScope(e.target.value as ScheduleScope)}
                  className={inputClass}
                >
                  <option value="section">
                    تعميم على جميع طالبات الشعبة ({portal.student.section}) — جدول موحد للشعبة
                  </option>
                  <option value="grade">
                    تعميم على جميع شُعب صف ({portal.student.gradeLevel})
                  </option>
                  <option value="student">لهذه الطالبة فقط</option>
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label htmlFor="s-day" className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    اليوم
                  </label>
                  <select
                    id="s-day"
                    value={sDay}
                    onChange={(e) => setSDay(e.target.value as DayOfWeek)}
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
                  <label htmlFor="s-period" className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    رقم الحصة
                  </label>
                  <input
                    id="s-period"
                    type="number"
                    min={1}
                    max={10}
                    value={sPeriod}
                    onChange={(e) => setSPeriod(e.target.value)}
                    className={`${inputClass} font-mono-num`}
                  />
                </div>
                <div>
                  <label htmlFor="s-start" className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    من الساعة
                  </label>
                  <input
                    id="s-start"
                    type="time"
                    value={sStart}
                    onChange={(e) => setSStart(e.target.value)}
                    className={`${inputClass} font-mono-num`}
                  />
                </div>
                <div>
                  <label htmlFor="s-end" className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    إلى الساعة
                  </label>
                  <input
                    id="s-end"
                    type="time"
                    value={sEnd}
                    onChange={(e) => setSEnd(e.target.value)}
                    className={`${inputClass} font-mono-num`}
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  aria-label="المادة"
                  value={sSubject}
                  onChange={(e) => setSSubject(e.target.value)}
                  placeholder="اسم المادة (مثل: الفيزياء)"
                  className={inputClass}
                />
                <input
                  type="text"
                  aria-label="الأستاذ"
                  value={sTeacher}
                  onChange={(e) => setSTeacher(e.target.value)}
                  placeholder="اسم المدرس (اختياري)"
                  className={inputClass}
                />
                <input
                  type="text"
                  aria-label="القاعة"
                  value={sRoom}
                  onChange={(e) => setSRoom(e.target.value)}
                  placeholder="القاعة / المختبر (اختياري)"
                  className={inputClass}
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[42px] px-5 rounded-lg bg-[#0F4C81] text-white text-sm font-bold hover:bg-[#0c3e6a] flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>إضافة للجدول</span>
                </button>
              </div>
            </form>
          ) : (
            <form
              key="student-editor-image-schedule-form"
              onSubmit={handleUploadScheduleImage}
              className="p-4 rounded-xl bg-slate-50/90 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  رفع الجدول على شكل صورة (JPG / PNG / WEBP)
                </h3>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {portal.student.gradeLevel} · {portal.student.section}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="simg-scope" className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    نطاق صورة الجدول
                  </label>
                  <select
                    id="simg-scope"
                    value={sImgScope}
                    onChange={(e) => setSImgScope(e.target.value as FileTargetScope)}
                    className={inputClass}
                  >
                    <option value="section">
                      تعميم على الشعبة ({portal.student.section})
                    </option>
                    <option value="grade">
                      تعميم على جميع شُعب صف ({portal.student.gradeLevel})
                    </option>
                    <option value="student">لهذه الطالبة فقط</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="simg-title" className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    عنوان صورة الجدول
                  </label>
                  <input
                    id="simg-title"
                    type="text"
                    value={sImgTitle}
                    onChange={(e) => setSImgTitle(e.target.value)}
                    placeholder={`جدول ${portal.student.gradeLevel} - ${portal.student.section}`}
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
                <div className="flex-1">
                  <label htmlFor="simg-file" className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    ملف الصورة (JPG, PNG, WEBP حتى 10MB)
                  </label>
                  <input
                    ref={sImgInputRef}
                    id="simg-file"
                    type="file"
                    accept=".jpg,.jpeg,.png,.webp"
                    onChange={(e) => {
                      const picked = e.target.files?.[0] ?? null;
                      setSImgFile(picked);
                      if (picked && !sImgTitle.trim()) {
                        setSImgTitle(picked.name.replace(/\.[^.]+$/, ''));
                      }
                    }}
                    className="w-full min-h-[42px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-700 dark:text-slate-200 file:ml-3 file:rounded-md file:border-0 file:bg-[#0F4C81] file:px-3 file:py-1 file:text-xs file:font-bold file:text-white cursor-pointer"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[42px] px-5 rounded-lg bg-[#0F4C81] text-white text-sm font-bold hover:bg-[#0c3e6a] flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  <span>نشر صورة الجدول</span>
                </button>
              </div>
            </form>
          )}

          {scheduleImages.length > 0 && (
            <div className="space-y-2.5">
              <h4 className="text-xs font-bold text-slate-600 dark:text-slate-300 px-1">
                صور الجداول المرفقة ({scheduleImages.length})
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {scheduleImages.map((img) => (
                  <div
                    key={img.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-white dark:bg-slate-900"
                  >
                    <div className="bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 p-2 flex items-center justify-center">
                      <FilePreviewImage
                        fileId={img.id}
                        kind="schedule-image"
                        mimeType={img.mimeType}
                        alt={img.title}
                        token={token}
                        className="w-full max-h-44 object-contain rounded-lg"
                      />
                    </div>
                    <div className="p-3 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                          {img.title}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          <span className="font-mono-num">{formatFileSize(img.fileSize)}</span>
                          <span className="mx-1">·</span>
                          <span>
                            {img.targetScope === 'student'
                              ? 'خاص بالطالبة'
                              : img.targetScope === 'section'
                              ? `${img.targetSection}`
                              : img.targetScope === 'grade'
                              ? `${img.targetGrade}`
                              : 'عام للمدرسة'}
                          </span>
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
                          onClick={() =>
                            void runDeleteAction(
                              () => deleteScheduleImageFirestore(img.id),
                              'تم حذف صورة الجدول.'
                            )
                          }
                          aria-label={`حذف صورة ${img.title}`}
                          className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {sortedSchedule.length > 0 && (
            <label className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer select-none px-1">
              <input
                type="checkbox"
                checked={deleteSyncSection}
                onChange={(e) => setDeleteSyncSection(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-[#0F4C81]"
              />
              <span>عند الحذف: إزالة الحصة من جميع طالبات الشعبة ({portal.student.section}) أيضاً</span>
            </label>
          )}

          {sortedSchedule.length === 0 && scheduleImages.length === 0 ? (
            <p className="text-center py-8 text-sm text-slate-500 dark:text-slate-400">
              لا توجد حصص مكتوبة أو صور جدول مضافة بعد.
            </p>
          ) : sortedSchedule.length > 0 ? (
            <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              {sortedSchedule.map((item) => (
                <div
                  key={item.id}
                  className="p-3.5 sm:px-4 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-bold text-[#0F4C81] dark:text-sky-400">{item.dayOfWeek}</span>
                      <span aria-hidden="true">·</span>
                      <span>الحصة {item.periodOrder}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num" dir="ltr">
                        {item.startTime} - {item.endTime}
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-bold text-slate-900 dark:text-slate-100">{item.subject}</p>
                    {(item.teacherName || item.room) && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {[item.teacherName, item.room].filter(Boolean).join(' · ')}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      void runDeleteAction(
                        () => deleteIndividualOrSectionScheduleFirestore(item.id),
                        deleteSyncSection ? 'تم حذف الحصة.' : 'تم حذف الحصة من الجدول.'
                      )
                    }
                    aria-label={`حذف حصة ${item.subject}`}
                    className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      )}

      {/* TAB 3: EXAM SCHEDULE */}
      {activeTab === 'exams' && (
        <div className="mt-6 space-y-6">
          <form
            onSubmit={handleAddExam}
            className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-3"
          >
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">إضافة موعد امتحان</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label htmlFor="e-subject" className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  المادة
                </label>
                <input
                  id="e-subject"
                  type="text"
                  value={eSubject}
                  onChange={(e) => setESubject(e.target.value)}
                  placeholder="الرياضيات"
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor="e-date" className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  تاريخ الامتحان
                </label>
                <input
                  id="e-date"
                  type="date"
                  value={eDate}
                  onChange={(e) => setEDate(e.target.value)}
                  className={`${inputClass} font-mono-num`}
                />
              </div>
              <div>
                <label htmlFor="e-time" className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  الوقت
                </label>
                <input
                  id="e-time"
                  type="time"
                  value={eTime}
                  onChange={(e) => setETime(e.target.value)}
                  className={`${inputClass} font-mono-num`}
                />
              </div>
              <div>
                <label htmlFor="e-hall" className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  القاعة / المقعد
                </label>
                <input
                  id="e-hall"
                  type="text"
                  value={eHall}
                  onChange={(e) => setEHall(e.target.value)}
                  placeholder="قاعة 1 - مقعد 12"
                  className={inputClass}
                />
              </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                aria-label="المادة المطلوبة في الامتحان"
                value={eSyllabus}
                onChange={(e) => setESyllabus(e.target.value)}
                placeholder="الفصول أو الصفحات المطلوبة في الامتحان"
                className={`flex-1 ${inputClass}`}
              />
              <button
                type="submit"
                disabled={busy}
                className="min-h-[42px] px-5 rounded-lg bg-[#0F4C81] text-white text-sm font-bold hover:bg-[#0c3e6a] flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>إضافة الامتحان</span>
              </button>
            </div>
          </form>

          {sortedExams.length === 0 ? (
            <p className="text-center py-8 text-sm text-slate-500 dark:text-slate-400">
              لا توجد امتحانات مسجلة لهذا الطالب.
            </p>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              {sortedExams.map((ex) => (
                <div
                  key={ex.id}
                  className="p-4 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40"
                >
                  <div>
                    <div
                      className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono-num"
                      dir="ltr"
                    >
                      <span className="font-bold text-[#0F4C81] dark:text-sky-400">{ex.examDate}</span>
                      <span aria-hidden="true">·</span>
                      <span>{ex.examTime}</span>
                    </div>
                    <p className="mt-1 text-sm font-bold text-slate-900 dark:text-slate-100">{ex.subject}</p>
                    {(ex.hall || ex.syllabus) && (
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                        {[ex.hall, ex.syllabus].filter(Boolean).join(' · ')}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      void runDeleteAction(
                        () => deleteExamFirestore(ex.id),
                        'تم حذف الامتحان.'
                      )
                    }
                    aria-label={`حذف امتحان ${ex.subject}`}
                    className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: NOTICES */}
      {activeTab === 'notices' && (
        <div className="mt-6 space-y-6">
          <form
            onSubmit={handleAddNotice}
            className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-3"
          >
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              إرسال تبليغ خاص لهذا الطالب
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label htmlFor="n-title" className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  عنوان التبليغ
                </label>
                <input
                  id="n-title"
                  type="text"
                  value={nTitle}
                  onChange={(e) => setNTitle(e.target.value)}
                  placeholder="تنبيه حول موعد تسليم الواجب"
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor="n-priority" className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  الأهمية
                </label>
                <select
                  id="n-priority"
                  value={nPriority}
                  onChange={(e) => setNPriority(e.target.value as NoticePriority)}
                  className={inputClass}
                >
                  <option value="normal">تبليغ عادي</option>
                  <option value="important">مهم</option>
                  <option value="urgent">عاجل</option>
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="n-body" className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                نص التبليغ
              </label>
              <textarea
                id="n-body"
                rows={3}
                value={nBody}
                onChange={(e) => setNBody(e.target.value)}
                placeholder="اكتب نص التبليغ أو الملاحظة الإدارية هنا..."
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 p-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-[#0F4C81] dark:focus:border-sky-400 focus:outline-none"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={busy}
                className="min-h-[42px] px-5 rounded-lg bg-[#0F4C81] text-white text-sm font-bold hover:bg-[#0c3e6a] flex items-center gap-1.5 cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                <span>إرسال التبليغ</span>
              </button>
            </div>
          </form>

          {sortedNotices.length === 0 ? (
            <p className="text-center py-8 text-sm text-slate-500 dark:text-slate-400">
              لا توجد تبليغات مرسلة لهذا الطالب.
            </p>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              {sortedNotices.map((n) => (
                <div key={n.id} className="p-4 flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span
                        className={
                          n.priority === 'urgent'
                            ? 'font-bold text-red-700 dark:text-red-400'
                            : n.priority === 'important'
                            ? 'font-bold text-amber-700 dark:text-amber-400'
                            : 'font-semibold text-slate-700 dark:text-slate-300'
                        }
                      >
                        {n.priority === 'urgent' ? 'عاجل' : n.priority === 'important' ? 'مهم' : 'عادي'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{n.isRead ? 'اطلع عليه الطالب' : 'لم يُقرأ بعد'}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num">
                        {new Date(n.createdAt).toLocaleDateString('ar-IQ')}
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-bold text-slate-900 dark:text-slate-100">{n.title}</p>
                    <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      {n.body}
                    </p>
                  </div>
                  {confirmDeleteNoticeId === n.id ? (
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setConfirmDeleteNoticeId(null);
                          void runDeleteAction(
                            () => hideNoticeForAdminFirestore(n.id),
                            'تم حذف التبليغ لديكِ فقط.'
                          );
                        }}
                        className="min-h-[34px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                      >
                        حذف لدي فقط
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setConfirmDeleteNoticeId(null);
                          void runDeleteAction(
                            async () => {
                              await deleteNoticeForEveryoneFirestore(n.id, n.broadcastId);
                            },
                            n.broadcastId
                              ? 'تم حذف التبليغ من الجميع.'
                              : 'تم حذف التبليغ نهائياً.'
                          );
                        }}
                        className="min-h-[34px] px-2.5 rounded-lg bg-red-600 text-white text-xs font-bold hover:bg-red-700 cursor-pointer"
                      >
                        حذف من الجميع
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteNoticeId(null)}
                        className="min-h-[34px] px-2 rounded-lg text-xs text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        إلغاء
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteNoticeId(n.id)}
                      aria-label={`حذف تبليغ ${n.title}`}
                      className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: FILES & IMAGES FOR THIS STUDENT */}
      {activeTab === 'files' && (
        <div className="mt-6 space-y-6">
          <form
            onSubmit={handleUploadStudentFile}
            className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-3"
          >
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              رفع صورة أو ملف خاص لهذا الطالب
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="st-file-title" className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  عنوان الملف / الصورة
                </label>
                <input
                  id="st-file-title"
                  type="text"
                  value={fTitle}
                  onChange={(e) => setFTitle(e.target.value)}
                  placeholder="مثال: بطاقة الدرجات أو ملخص المادة"
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor="st-file-input" className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  اختر صورة أو ملفاً (حتى 10MB)
                </label>
                <input
                  id="st-file-input"
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,.pdf,.txt,.doc,.docx,.xls,.xlsx,.ppt,.pptx"
                  onChange={(e) => {
                    const picked = e.target.files?.[0] ?? null;
                    setFFile(picked);
                    if (picked && !fTitle.trim()) {
                      setFTitle(picked.name.replace(/\.[^.]+$/, ''));
                    }
                  }}
                  className="w-full min-h-[42px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-700 dark:text-slate-200 file:ml-3 file:rounded-md file:border-0 file:bg-[#0F4C81] file:px-3 file:py-1 file:text-xs file:font-bold file:text-white cursor-pointer"
                />
              </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                aria-label="وصف الملف"
                value={fDescription}
                onChange={(e) => setFDescription(e.target.value)}
                placeholder="ملاحظة أو وصف قصير للملف (اختياري)"
                className={`flex-1 ${inputClass}`}
              />
              <button
                type="submit"
                disabled={busy}
                className="min-h-[42px] px-5 rounded-lg bg-[#0F4C81] text-white text-sm font-bold hover:bg-[#0c3e6a] flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>رفع الملف للطالب</span>
              </button>
            </div>
          </form>

          {!portal.files || portal.files.length === 0 ? (
            <p className="text-center py-8 text-sm text-slate-500 dark:text-slate-400">
              لا توجد ملفات أو صور ظاهرة لهذا الطالب حتى الآن.
            </p>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              {portal.files.map((file) => (
                <div key={file.id} className="p-4 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {isImageMimeType(file.mimeType) ? (
                      <FilePreviewImage
                        fileId={file.id}
                        mimeType={file.mimeType}
                        alt={file.title}
                        token={token}
                        className="w-12 h-12 rounded-lg object-cover shrink-0 border border-slate-200 dark:border-slate-700"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-[#0F4C81] dark:text-sky-400 shrink-0">
                        <FileText className="w-6 h-6" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                        {file.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                        <span className="font-mono-num">{formatFileSize(file.fileSize)}</span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span>
                          {file.targetScope === 'student'
                            ? 'خاص بهذا الطالب'
                            : file.targetScope === 'section'
                            ? `شعبة ${file.targetSection}`
                            : file.targetScope === 'grade'
                            ? `صف ${file.targetGrade}`
                            : 'عام للمدرسة'}
                        </span>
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
                      className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-[#0F4C81] dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/40 cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void runDeleteAction(
                          () => deleteSchoolFileFirestore(file.id),
                          'تم حذف الملف.'
                        )
                      }
                      aria-label={`حذف ملف ${file.title}`}
                      className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
