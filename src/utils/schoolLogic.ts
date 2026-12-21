export type UserRole = 'admin' | 'student';
export type AdminRoleLevel = 'primary' | 'director' | 'supervisor';

export type DayOfWeek =
  | 'الأحد'
  | 'الإثنين'
  | 'الثلاثاء'
  | 'الأربعاء'
  | 'الخميس'
  | 'السبت';

export const DAYS_ORDER: DayOfWeek[] = [
  'الأحد',
  'الإثنين',
  'الثلاثاء',
  'الأربعاء',
  'الخميس',
  'السبت',
];

export type NoticePriority = 'normal' | 'important' | 'urgent';
export type ScheduleScope = 'student' | 'section' | 'grade';
export type FileTargetScope = 'school' | 'grade' | 'section' | 'student';

export const CANONICAL_PACKAGE_NAME = 'abu_edwad_baneen';
export const CANONICAL_PACKAGE_ID = 'iq.edu.abu_edwad_baneen';
export const CANONICAL_BRAND_NAME = 'بوابة المتفوقات';
export const CANONICAL_SCHOOL_NAME = 'ثانوية المتفوقات الثانية في تربية ميسان';
export const APP_SUPERVISOR_EN = 'Supervised by: Ms. Shahrazad';
export const APP_PREPARED_BY_STUDENT_EN =
  'Prepared by: Um Al-Baneen Hussein · 2nd Intermediate Grade (A)';
export const APP_PREPARED_BY_EN = `${APP_SUPERVISOR_EN} · ${APP_PREPARED_BY_STUDENT_EN}`;
export const CANONICAL_PACKAGE_SHA256 =
  '9c838b3a9325744b0a7a476cf7d00d6e736d36066ce3f12438c8ba3a721b6fcf';

export interface AppReleaseConfig {
  versionCode: number;
  versionLabel: string;
  releaseTitle: string;
  releaseNotes: string;
  supervisorCredit: string;
  preparerCredit: string;
  updatedAt: string;
}

export type PerformanceLevelKey =
  | 'excellent'
  | 'very_good'
  | 'good'
  | 'medium'
  | 'acceptable'
  | 'weak'
  | 'ungraded';

export type GradeTermCategory = 'term' | 'final';

export const GRADE_TERM_PRESETS = [
  'الفصل الأول',
  'نصف السنة',
  'الفصل الثاني',
  'السعي السنوي',
  'الامتحان النهائي',
] as const;

export interface SchoolGradebookItem {
  id: string;
  studentId: string;
  studentFullName: string;
  gradeLevel: string;
  section: string;
  subject: string;
  score: number;
  maxScore: number;
  term: string;
  teacherNote: string;
  updatedAt: string;
  createdByAdminId?: string | null;
  createdByAdminName?: string;
  createdByAdminRole?: AdminRoleLevel;
}

export interface SchoolInfo {
  id: string;
  name: string;
  createdAt: string;
  adminsCount?: number;
  studentsCount?: number;
}

export interface AdminAccount {
  id: string;
  schoolId: string;
  displayName: string;
  schoolName: string;
  roleLevel: AdminRoleLevel;
  isPrimary: boolean;
  email?: string;
  username?: string;
  accessCode?: string;
  subjects?: string[];
  active?: boolean;
  createdAt: string;
}

export interface AdminSummary extends AdminAccount {
  studentsCount: number;
}

export interface StudentProfile {
  id: string;
  adminId: string | null;
  schoolId: string | null;
  schoolName: string;
  fullName: string;
  gradeLevel: string;
  section: string;
  parentPhone: string;
  notes: string;
  avatarUrl?: string | null;
  birthDate?: string;
  birthdayPublic?: boolean;
  messagingBlocked?: boolean;
  messagingBlockedReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StudentSummary extends StudentProfile {
  gradesCount: number;
  scheduleCount: number;
  examsCount: number;
  unreadNoticesCount: number;
  averagePercentage: number | null;
}

export interface GradeRecord {
  id: string;
  studentId: string;
  subject: string;
  score: number;
  maxScore: number;
  term: string;
  teacherNote: string;
  updatedAt: string;
  createdByAdminId?: string | null;
  createdByAdminName?: string;
  createdByAdminRole?: AdminRoleLevel;
}

export interface WeeklyScheduleItem {
  id: string;
  studentId: string;
  dayOfWeek: DayOfWeek;
  periodOrder: number;
  startTime: string;
  endTime: string;
  subject: string;
  teacherName: string;
  room: string;
}

export interface SectionScheduleItem {
  id: string;
  schoolId: string;
  gradeLevel: string;
  section: string;
  dayOfWeek: DayOfWeek;
  periodOrder: number;
  startTime: string;
  endTime: string;
  subject: string;
  teacherName: string;
  room: string;
}

export interface ExamScheduleItem {
  id: string;
  studentId: string;
  subject: string;
  examDate: string;
  examTime: string;
  hall: string;
  syllabus: string;
}

export interface NoticeItem {
  id: string;
  studentId: string;
  broadcastId?: string;
  title: string;
  body: string;
  priority: NoticePriority;
  isRead: boolean;
  hiddenByStudent?: boolean;
  hiddenByAdmin?: boolean;
  createdAt: string;
}

export interface SchoolFileItem {
  id: string;
  schoolId: string;
  targetScope: FileTargetScope;
  targetGrade: string;
  targetSection: string;
  targetStudentId: string | null;
  title: string;
  description: string;
  originalName: string;
  mimeType: string;
  fileSize: number;
  createdAt: string;
}

export interface ScheduleImageItem {
  id: string;
  schoolId: string;
  targetScope: FileTargetScope;
  targetGrade: string;
  targetSection: string;
  targetStudentId: string | null;
  title: string;
  originalName: string;
  mimeType: string;
  fileSize: number;
  createdAt: string;
}

export interface SchoolContactAdmin {
  id: string;
  displayName: string;
  roleLevel: AdminRoleLevel;
  isPrimary: boolean;
  subjects: string[];
}

export type DirectMessageSenderRole = 'student' | 'admin';

export interface DirectMessageItem {
  id: string;
  schoolId: string;
  studentId: string;
  studentFullName?: string;
  studentGradeLevel?: string;
  studentSection?: string;
  recipientAdminId: string;
  recipientAdminName: string;
  recipientAdminRole: AdminRoleLevel;
  senderRole: DirectMessageSenderRole;
  senderAdminId: string | null;
  senderDisplayName: string;
  subject: string;
  body: string;
  attachmentName?: string;
  attachmentMimeType?: string;
  attachmentSize?: number;
  attachmentDataBase64?: string;
  isReadByAdmin: boolean;
  isReadByStudent: boolean;
  hiddenByStudent?: boolean;
  createdAt: string;
}

export interface StudentPortalData {
  student: StudentProfile;
  grades: GradeRecord[];
  weeklySchedule: WeeklyScheduleItem[];
  scheduleImages?: ScheduleImageItem[];
  examSchedule: ExamScheduleItem[];
  notices: NoticeItem[];
  files: SchoolFileItem[];
  adminContacts?: SchoolContactAdmin[];
  directMessages?: DirectMessageItem[];
  unreadDirectMessagesCount?: number;
  hydrated?: boolean;
}

export interface StudentCredentialDirectoryItem {
  studentId: string;
  fullName: string;
  gradeLevel: string;
  section: string;
  username: string | null;
  password: string | null;
  vaultStatus: 'available' | 'needs_reset';
  messagingBlocked: boolean;
  avatarUrl?: string | null;
  updatedAt: string;
}

export interface BulkStudentImportRow {
  fullName: string;
  gradeLevel: string;
  section: string;
}

export interface GradeSummary {
  count: number;
  averagePercentage: number;
  label: string;
  passedCount: number;
  highestSubject: GradeRecord | null;
  lowestSubject: GradeRecord | null;
}

export function getGradeEvaluationLabel(percentage: number): string {
  if (percentage >= 90) return 'امتياز';
  if (percentage >= 80) return 'جيد جداً';
  if (percentage >= 70) return 'جيد';
  if (percentage >= 60) return 'متوسط';
  if (percentage >= 50) return 'مقبول';
  return 'ضعيف';
}

export function calculateGradeSummary(grades: GradeRecord[]): GradeSummary {
  if (grades.length === 0) {
    return {
      count: 0,
      averagePercentage: 0,
      label: 'لا توجد درجات',
      passedCount: 0,
      highestSubject: null,
      lowestSubject: null,
    };
  }

  let totalPct = 0;
  let passedCount = 0;
  let highestSubject = grades[0];
  let lowestSubject = grades[0];
  let highestPct = grades[0].maxScore > 0 ? (grades[0].score / grades[0].maxScore) * 100 : 0;
  let lowestPct = highestPct;

  for (const g of grades) {
    const pct = g.maxScore > 0 ? (g.score / g.maxScore) * 100 : 0;
    totalPct += pct;
    if (pct >= 50) {
      passedCount += 1;
    }
    if (pct > highestPct) {
      highestPct = pct;
      highestSubject = g;
    }
    if (pct < lowestPct) {
      lowestPct = pct;
      lowestSubject = g;
    }
  }

  const averagePercentage = Math.round((totalPct / grades.length) * 10) / 10;

  return {
    count: grades.length,
    averagePercentage,
    label: getGradeEvaluationLabel(averagePercentage),
    passedCount,
    highestSubject,
    lowestSubject,
  };
}

export function sortWeeklySchedule<
  T extends { dayOfWeek: DayOfWeek; periodOrder: number; startTime: string },
>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const dayDiff = DAYS_ORDER.indexOf(a.dayOfWeek) - DAYS_ORDER.indexOf(b.dayOfWeek);
    if (dayDiff !== 0) return dayDiff;
    if (a.periodOrder !== b.periodOrder) return a.periodOrder - b.periodOrder;
    return a.startTime.localeCompare(b.startTime);
  });
}

export function getDaysUntilExam(examDate: string, referenceDate: Date = new Date()): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(examDate)) return null;
  const [y, m, d] = examDate.split('-').map(Number);
  const examUtc = Date.UTC(y, m - 1, d);
  const refUtc = Date.UTC(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );
  return Math.round((examUtc - refUtc) / (1000 * 60 * 60 * 24));
}

export function sortExams(exams: ExamScheduleItem[]): ExamScheduleItem[] {
  return [...exams].sort((a, b) => {
    const dateDiff = a.examDate.localeCompare(b.examDate);
    if (dateDiff !== 0) return dateDiff;
    return a.examTime.localeCompare(b.examTime);
  });
}

export function filterVisibleStudentNotices(notices: NoticeItem[]): NoticeItem[] {
  return notices.filter((n) => !n.hiddenByStudent);
}

export function filterVisibleAdminNotices(notices: NoticeItem[]): NoticeItem[] {
  return notices.filter((n) => !n.hiddenByAdmin);
}

export function countUnreadNotices(notices: NoticeItem[]): number {
  return notices.filter((n) => !n.isRead && !n.hiddenByStudent).length;
}

export function sortNotices(notices: NoticeItem[]): NoticeItem[] {
  const priorityWeight: Record<NoticePriority, number> = {
    urgent: 3,
    important: 2,
    normal: 1,
  };
  return [...notices].sort((a, b) => {
    if (a.isRead !== b.isRead) return a.isRead ? 1 : -1;
    const pDiff = priorityWeight[b.priority] - priorityWeight[a.priority];
    if (pDiff !== 0) return pDiff;
    return b.createdAt.localeCompare(a.createdAt);
  });
}

const ARABIC_TO_LATIN_MAP: Record<string, string> = {
  ا: 'a',
  أ: 'a',
  إ: 'e',
  آ: 'a',
  ب: 'b',
  ت: 't',
  ث: 'th',
  ج: 'j',
  ح: 'h',
  خ: 'kh',
  د: 'd',
  ذ: 'th',
  ر: 'r',
  ز: 'z',
  س: 's',
  ش: 'sh',
  ص: 's',
  ض: 'd',
  ط: 't',
  ظ: 'z',
  ع: 'a',
  غ: 'gh',
  ف: 'f',
  ق: 'q',
  ك: 'k',
  ل: 'l',
  م: 'm',
  ن: 'n',
  ه: 'h',
  ة: 'a',
  و: 'w',
  ي: 'y',
  ى: 'a',
  ئ: 'y',
  ؤ: 'w',
  ء: '',
};

export function transliterateToUsernameBase(input: string): string {
  const trimmed = input.trim().toLowerCase();
  if (!trimmed) return 'user';

  let out = '';
  for (const ch of trimmed) {
    if (/[a-z0-9._-]/.test(ch)) {
      out += ch;
    } else if (ch === ' ') {
      out += '_';
    } else if (ARABIC_TO_LATIN_MAP[ch] !== undefined) {
      out += ARABIC_TO_LATIN_MAP[ch];
    }
  }

  out = out.replace(/_+/g, '_').replace(/^[._-]+|[._-]+$/g, '');
  if (out.length < 3) {
    out = out ? `${out}_2026` : 'student_2026';
  }
  return out.slice(0, 22);
}

export function generateUsernameSuggestions(
  preferredUsername: string,
  fullName: string,
  takenUsernames: Iterable<string>,
  count = 4
): string[] {
  const taken = new Set(Array.from(takenUsernames, (u) => u.trim().toLowerCase()));
  const rawBase = preferredUsername.trim()
    ? transliterateToUsernameBase(preferredUsername)
    : transliterateToUsernameBase(fullName);
  const base = rawBase.replace(/_\d+$/, '').slice(0, 20) || 'student';

  const candidates: string[] = [];
  if (!taken.has(base) && /^[a-zA-Z0-9._-]{3,32}$/.test(base)) {
    candidates.push(base);
  }

  const suffixes = ['_2026', '_1', '_2', '_3', '_01', '_02', '_iq', '_ed', '_10', '_22'];
  for (const suffix of suffixes) {
    if (candidates.length >= count) break;
    const candidate = `${base.slice(0, 32 - suffix.length)}${suffix}`;
    if (!taken.has(candidate) && !candidates.includes(candidate)) {
      candidates.push(candidate);
    }
  }

  let counter = 4;
  while (candidates.length < count && counter < 200) {
    const candidate = `${base.slice(0, 26)}_${counter}`;
    if (!taken.has(candidate) && !candidates.includes(candidate)) {
      candidates.push(candidate);
    }
    counter += 1;
  }

  return candidates.slice(0, count);
}

const SHORT_USERNAME_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

function nextRandomIndex(maxExclusive: number, randomIntFn?: (maxExclusive: number) => number): number {
  if (randomIntFn) {
    const val = Math.abs(Math.floor(randomIntFn(maxExclusive)));
    return val % maxExclusive;
  }
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    const arr = new Uint32Array(1);
    globalThis.crypto.getRandomValues(arr);
    return arr[0] % maxExclusive;
  }
  return Math.floor(Math.random() * maxExclusive);
}

export function generateShortRandomStudentUsername(
  takenUsernames: Iterable<string>,
  randomIntFn?: (maxExclusive: number) => number
): string {
  const taken = new Set(Array.from(takenUsernames, (u) => u.trim().toLowerCase()).filter(Boolean));
  const pick = (len: number) => {
    let part = '';
    for (let i = 0; i < len; i += 1) {
      part += SHORT_USERNAME_ALPHABET[nextRandomIndex(SHORT_USERNAME_ALPHABET.length, randomIntFn)];
    }
    return part;
  };

  // Strictly 2 alphanumeric segments joined by "_" with total length 6 (<= 6 chars/digits)
  for (let attempt = 0; attempt < 250; attempt += 1) {
    const seg1 = pick(2);
    const seg2 = pick(3);
    const candidate = `${seg1}_${seg2}`;
    if (!taken.has(candidate)) {
      return candidate;
    }
  }

  // Deterministic scan fallback if a deterministic/mock RNG collided repeatedly
  const len = SHORT_USERNAME_ALPHABET.length;
  for (let a = 0; a < len; a += 1) {
    for (let b = 0; b < len; b += 1) {
      for (let c = 0; c < len; c += 1) {
        for (let d = 0; d < len; d += 1) {
          const candidate = `${SHORT_USERNAME_ALPHABET[a]}${SHORT_USERNAME_ALPHABET[b]}_${SHORT_USERNAME_ALPHABET[c]}${SHORT_USERNAME_ALPHABET[d]}`;
          if (!taken.has(candidate)) {
            return candidate;
          }
        }
      }
    }
  }

  return `${pick(2)}_${pick(3)}`;
}

export function generateShortRandomUsernameSuggestions(
  takenUsernames: Iterable<string>,
  count = 4,
  randomIntFn?: (maxExclusive: number) => number
): string[] {
  const taken = new Set(Array.from(takenUsernames, (u) => u.trim().toLowerCase()).filter(Boolean));
  const results: string[] = [];
  const safeCount = Math.max(1, Math.min(12, Math.floor(count)));
  for (let i = 0; i < safeCount; i += 1) {
    const candidate = generateShortRandomStudentUsername(taken, randomIntFn);
    taken.add(candidate.toLowerCase());
    results.push(candidate);
  }
  return results;
}

export function validateStudentInput(input: {
  username: string;
  password?: string;
  fullName: string;
  gradeLevel: string;
  requirePassword?: boolean;
}): string | null {
  const username = input.username.trim();
  const fullName = input.fullName.trim();
  const gradeLevel = input.gradeLevel.trim();

  if (fullName.length < 2 || fullName.length > 80) {
    return 'يرجى إدخال اسم الطالب الكامل (حرفان على الأقل).';
  }
  if (!/^[a-zA-Z0-9._-]{3,32}$/.test(username)) {
    return 'اسم المستخدم يجب أن يتكون من 3 إلى 32 حرفاً بالإنكليزية أو أرقام أو (._-) بدون مسافات.';
  }
  if (input.requirePassword !== false) {
    const pw = input.password ?? '';
    if (pw.length < 4 || pw.length > 64) {
      return 'كلمة المرور يجب أن تكون 4 أحرف على الأقل.';
    }
  }
  if (gradeLevel.length < 2 || gradeLevel.length > 60) {
    return 'يرجى تحديد الصف الدراسي.';
  }
  return null;
}

export function validateAdminInput(input: {
  username: string;
  password?: string;
  displayName: string;
  schoolName: string;
  requirePassword?: boolean;
}): string | null {
  const username = input.username.trim();
  const displayName = input.displayName.trim();
  const schoolName = input.schoolName.trim();

  if (schoolName.length < 2 || schoolName.length > 100) {
    return 'يرجى إدخال اسم المدرسة (حرفان على الأقل).';
  }
  if (displayName.length < 2 || displayName.length > 80) {
    return 'يرجى إدخال اسم المشرف أو المدير.';
  }
  if (!/^[a-zA-Z0-9._-]{3,32}$/.test(username)) {
    return 'اسم مستخدم الإدارة يجب أن يتكون من 3 إلى 32 حرفاً بالإنكليزية أو أرقام أو (._-) بدون مسافات.';
  }
  if (input.requirePassword !== false) {
    const pw = input.password ?? '';
    if (pw.length < 6 || pw.length > 64) {
      return 'كلمة مرور الإدارة يجب أن تكون 6 أحرف على الأقل.';
    }
  }
  return null;
}

export function parseGradeNumber(value: unknown): number {
  if (typeof value === 'number') return value;
  if (typeof value !== 'string') return Number.NaN;
  const normalized = value
    .trim()
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٫,]/g, '.');
  if (!normalized) return Number.NaN;
  return Number(normalized);
}

export function validateGradeInput(input: {
  subject: string;
  score: number;
  maxScore: number;
  term: string;
}): string | null {
  if (input.subject.trim().length < 2) {
    return 'يرجى إدخال اسم المادة الدراسية.';
  }
  if (!Number.isFinite(input.maxScore) || input.maxScore <= 0 || input.maxScore > 1000) {
    return 'الدرجة العظمى يجب أن تكون رقماً موجباً.';
  }
  if (!Number.isFinite(input.score) || input.score < 0 || input.score > input.maxScore) {
    return 'الدرجة المكتسبة يجب أن تكون بين 0 والدرجة العظمى.';
  }
  if (input.term.trim().length < 2) {
    return 'يرجى تحديد الفصل أو نوع الامتحان.';
  }
  return null;
}

export const MAX_UPLOAD_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

export const ALLOWED_UPLOAD_MIME_TYPES = new Set<string>([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
  'text/plain',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
]);

export const ALLOWED_UPLOAD_EXTENSIONS = new Set<string>([
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.pdf',
  '.txt',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.ppt',
  '.pptx',
]);

export function getFileExtensionLower(fileName: string): string {
  const clean = fileName.trim();
  const lastDot = clean.lastIndexOf('.');
  if (lastDot <= 0) return '';
  return clean.slice(lastDot).toLowerCase();
}

const EXTENSION_MIME_MAP: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xls': 'application/vnd.ms-excel',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.ppt': 'application/vnd.ms-powerpoint',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};

export function normalizeUploadMimeType(fileName: string, mimeType: string): string {
  const lowerMime = mimeType.trim().toLowerCase().split(';')[0];
  if (lowerMime === 'image/jpg' || lowerMime === 'image/pjpeg') {
    return 'image/jpeg';
  }
  if (lowerMime && lowerMime !== 'application/octet-stream') {
    return lowerMime;
  }
  const ext = getFileExtensionLower(fileName);
  return EXTENSION_MIME_MAP[ext] ?? lowerMime;
}

export function isImageMimeType(mimeType: string): boolean {
  const lower = mimeType.trim().toLowerCase();
  return (
    lower === 'image/jpeg' ||
    lower === 'image/jpg' ||
    lower === 'image/png' ||
    lower === 'image/webp'
  );
}

export function isAllowedUploadFile(
  fileName: string,
  mimeType: string,
  sizeBytes: number
): { valid: boolean; reason?: string } {
  const ext = getFileExtensionLower(fileName);
  if (!ext || !ALLOWED_UPLOAD_EXTENSIONS.has(ext)) {
    return {
      valid: false,
      reason: 'صيغة الملف غير مدعومة. الصيغ المسموحة: الصور (JPG/PNG/WEBP) وPDF وWord وExcel وPowerPoint وTXT.',
    };
  }
  const normalizedMime = normalizeUploadMimeType(fileName, mimeType);
  if (!ALLOWED_UPLOAD_MIME_TYPES.has(normalizedMime)) {
    return {
      valid: false,
      reason: 'نوع الملف غير مسموح به أمنياً.',
    };
  }
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) {
    return { valid: false, reason: 'الملف فارغ أو غير صالح.' };
  }
  if (sizeBytes > MAX_UPLOAD_FILE_BYTES) {
    return { valid: false, reason: 'حجم الملف يتجاوز الحد الأقصى المسموح به (10 ميجابايت).' };
  }
  return { valid: true };
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 102.4) / 10} KB`;
  return `${Math.round(bytes / (1024 * 102.4)) / 10} MB`;
}

export function isAllowedScheduleImageFile(
  fileName: string,
  mimeType: string,
  sizeBytes: number
): { valid: boolean; reason?: string } {
  const ext = getFileExtensionLower(fileName);
  if (!ext || !new Set(['.jpg', '.jpeg', '.png', '.webp']).has(ext)) {
    return {
      valid: false,
      reason: 'صيغة صورة الجدول غير مدعومة. الصيغ المسموحة للصور: JPG وPNG وWEBP.',
    };
  }
  const normalizedMime = normalizeUploadMimeType(fileName, mimeType);
  if (!isImageMimeType(normalizedMime)) {
    return {
      valid: false,
      reason: 'يرجى اختيار ملف صورة صالح للجدول (JPG / PNG / WEBP).',
    };
  }
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) {
    return { valid: false, reason: 'ملف الصورة فارغ أو غير صالح.' };
  }
  if (sizeBytes > MAX_UPLOAD_FILE_BYTES) {
    return { valid: false, reason: 'حجم صورة الجدول يتجاوز الحد الأقصى المسموح به (10 ميجابايت).' };
  }
  return { valid: true };
}

export function doesFileApplyToStudent(
  file: Pick<
    SchoolFileItem,
    'schoolId' | 'targetScope' | 'targetGrade' | 'targetSection' | 'targetStudentId'
  >,
  student: Pick<StudentProfile, 'id' | 'schoolId' | 'gradeLevel' | 'section'>
): boolean {
  if (!student.schoolId || file.schoolId !== student.schoolId) {
    return false;
  }
  switch (file.targetScope) {
    case 'school':
      return true;
    case 'grade':
      return file.targetGrade.trim() === student.gradeLevel.trim();
    case 'section':
      return (
        file.targetGrade.trim() === student.gradeLevel.trim() &&
        file.targetSection.trim() === student.section.trim()
      );
    case 'student':
      return file.targetStudentId === student.id;
    default:
      return false;
  }
}

export const doesScheduleImageApplyToStudent = doesFileApplyToStudent;

export function getPerformanceLevelKey(averagePercentage: number | null): PerformanceLevelKey {
  if (averagePercentage === null || !Number.isFinite(averagePercentage)) return 'ungraded';
  if (averagePercentage >= 90) return 'excellent';
  if (averagePercentage >= 80) return 'very_good';
  if (averagePercentage >= 70) return 'good';
  if (averagePercentage >= 60) return 'medium';
  if (averagePercentage >= 50) return 'acceptable';
  return 'weak';
}

export function getPerformanceLevelLabel(level: PerformanceLevelKey): string {
  switch (level) {
    case 'excellent':
      return 'امتياز';
    case 'very_good':
      return 'جيد جداً';
    case 'good':
      return 'جيد';
    case 'medium':
      return 'متوسط';
    case 'acceptable':
      return 'مقبول';
    case 'weak':
      return 'ضعيف';
    case 'ungraded':
      return 'بدون درجات';
  }
}

export function summarizeStudentLevels(
  students: Array<Pick<StudentSummary, 'averagePercentage'>>
): Record<PerformanceLevelKey, number> {
  const counts: Record<PerformanceLevelKey, number> = {
    excellent: 0,
    very_good: 0,
    good: 0,
    medium: 0,
    acceptable: 0,
    weak: 0,
    ungraded: 0,
  };
  for (const s of students) {
    counts[getPerformanceLevelKey(s.averagePercentage)] += 1;
  }
  return counts;
}

export function classifyGradeTermCategory(term: string): GradeTermCategory {
  const t = term.trim().toLowerCase();
  if (
    t.includes('نهائي') ||
    t.includes('نهائية') ||
    t.includes('نصف السنة') ||
    t.includes('نصف السنه') ||
    t.includes('الدور') ||
    t.includes('وزاري') ||
    t.includes('final')
  ) {
    return 'final';
  }
  return 'term';
}

export function getGradeTermCategoryLabel(term: string): string {
  return classifyGradeTermCategory(term) === 'final' ? 'نهائي' : 'فصلي';
}

export function validateCredentialChangeInput(input: {
  currentPassword: string;
  newUsername?: string;
  newPassword?: string;
  minPasswordLength?: number;
  allowUsernameChange?: boolean;
}): string | null {
  if (!input.currentPassword) {
    return 'يرجى إدخال كلمة المرور الحالية للتأكيد.';
  }
  const nextUsername = (input.newUsername ?? '').trim();
  const nextPassword = input.newPassword ?? '';
  const minLen = input.minPasswordLength ?? 6;

  if (input.allowUsernameChange) {
    if (!nextUsername && !nextPassword) {
      return 'يرجى إدخال اسم مستخدم جديد أو كلمة مرور جديدة.';
    }
    if (nextUsername && !/^[a-zA-Z0-9._-]{3,32}$/.test(nextUsername)) {
      return 'اسم المستخدم الجديد يجب أن يكون بالإنكليزية (3-32 حرفاً: أحرف أو أرقام أو . _ -).';
    }
  } else if (!nextPassword) {
    return 'يرجى إدخال كلمة المرور الجديدة.';
  }

  if (nextPassword && nextPassword.length < minLen) {
    return `كلمة المرور الجديدة يجب أن تكون ${minLen} أحرف على الأقل.`;
  }
  return null;
}

export const MAX_DM_ATTACHMENT_RAW_BYTES = 450 * 1024; // 450 KB raw non-image file
export const MAX_DM_ATTACHMENT_IMAGE_INPUT_BYTES = 5 * 1024 * 1024; // 5 MB pre-compression

export function validateDirectMessageAttachment(
  fileName: string,
  mimeType: string,
  sizeBytes: number
): { valid: boolean; isImage: boolean; normalizedMime: string; reason?: string } {
  const baseCheck = isAllowedUploadFile(fileName, mimeType, sizeBytes);
  const normalizedMime = normalizeUploadMimeType(fileName, mimeType);
  const isImage = isImageMimeType(normalizedMime);
  if (!baseCheck.valid) {
    return { valid: false, isImage, normalizedMime, reason: baseCheck.reason };
  }
  if (isImage) {
    if (sizeBytes > MAX_DM_ATTACHMENT_IMAGE_INPUT_BYTES) {
      return {
        valid: false,
        isImage,
        normalizedMime,
        reason: 'حجم الصورة المرفقة يجب ألا يتجاوز 5 ميجابايت قبل الضغط.',
      };
    }
    return { valid: true, isImage: true, normalizedMime };
  }
  if (sizeBytes > MAX_DM_ATTACHMENT_RAW_BYTES) {
    return {
      valid: false,
      isImage: false,
      normalizedMime,
      reason: 'حجم الملف المرفق مع الرد يجب ألا يتجاوز 450 كيلوبايت (للملفات الكبيرة استخدمي قسم الملفات).',
    };
  }
  return { valid: true, isImage: false, normalizedMime };
}

export function validateDirectMessageInput(input: {
  recipientAdminId: string;
  subject?: string;
  body: string;
  hasAttachment?: boolean;
}): string | null {
  if (!input.recipientAdminId.trim()) {
    return 'يرجى اختيار المستلم (مشرف المادة أو المدير).';
  }
  const subject = (input.subject ?? '').trim();
  if (subject.length > 80) {
    return 'اسم المادة أو الموضوع يجب ألا يتجاوز 80 حرفاً.';
  }
  const body = input.body.trim();
  if (body.length > 2000) {
    return 'نص الرسالة يجب ألا يتجاوز 2000 حرف.';
  }
  if (!input.hasAttachment && body.length < 2) {
    return 'يرجى كتابة نص الرسالة (حرفين على الأقل) أو إرفاق ملف أو صورة.';
  }
  if (input.hasAttachment && body.length === 1) {
    return 'يرجى كتابة حرفين على الأقل أو ترك النص فارغاً عند إرسال المرفق.';
  }
  return null;
}

export function canViewerSeeDirectMessage(
  msg: Pick<DirectMessageItem, 'schoolId' | 'studentId' | 'recipientAdminId'>,
  viewer: {
    role: 'student' | 'admin';
    schoolId: string;
    studentId?: string;
    adminId?: string;
  }
): boolean {
  if (!viewer.schoolId || msg.schoolId !== viewer.schoolId) {
    return false;
  }
  if (viewer.role === 'student') {
    return Boolean(viewer.studentId && msg.studentId === viewer.studentId);
  }
  return Boolean(viewer.adminId && msg.recipientAdminId === viewer.adminId);
}

export const MAX_AVATAR_FILE_BYTES = 5 * 1024 * 1024; // 5 MB pre-compression

export function isAllowedAvatarImageFile(
  fileName: string,
  mimeType: string,
  sizeBytes: number
): { valid: boolean; reason?: string } {
  const ext = getFileExtensionLower(fileName);
  const normalizedMime = normalizeUploadMimeType(fileName, mimeType);
  if (!ext && !isImageMimeType(normalizedMime)) {
    return {
      valid: false,
      reason: 'صيغة الصورة الشخصية غير مدعومة. الصيغ المسموحة: JPG وPNG وWEBP.',
    };
  }
  if (ext && !new Set(['.jpg', '.jpeg', '.png', '.webp']).has(ext)) {
    return {
      valid: false,
      reason: 'صيغة الصورة الشخصية غير مدعومة. الصيغ المسموحة: JPG وPNG وWEBP.',
    };
  }
  if (!isImageMimeType(normalizedMime)) {
    return {
      valid: false,
      reason: 'يرجى اختيار ملف صورة صالح للحساب الشخصي (JPG / PNG / WEBP).',
    };
  }
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) {
    return { valid: false, reason: 'ملف الصورة فارغ أو غير صالح.' };
  }
  if (sizeBytes > MAX_AVATAR_FILE_BYTES) {
    return { valid: false, reason: 'حجم الصورة الشخصية يجب ألا يتجاوز 5 ميجابايت.' };
  }
  return { valid: true };
}

const READABLE_PASS_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';

export function generateReadableStudentPassword(
  length = 8,
  randomByteFn?: (maxExclusive: number) => number
): string {
  const safeLen = Math.max(6, Math.min(24, Math.floor(length)));
  let result = '';
  for (let i = 0; i < safeLen; i += 1) {
    const idx = randomByteFn
      ? randomByteFn(READABLE_PASS_CHARS.length)
      : Math.floor(Math.random() * READABLE_PASS_CHARS.length);
    result += READABLE_PASS_CHARS[idx % READABLE_PASS_CHARS.length];
  }
  return result;
}

const HEADER_KEYWORDS = new Set([
  'الاسم',
  'الاسم الكامل',
  'اسم الطالب',
  'اسم الطالبة',
  'اسم الطالب الكامل',
  'الطالب',
  'الطالبة',
  'name',
  'full name',
  'fullname',
  'student',
  'student name',
]);

export function isStudentImportHeaderName(cellValue: string): boolean {
  return HEADER_KEYWORDS.has(cellValue.trim().toLowerCase());
}

export function normalizeImportedGradeLevel(rawGrade: string, fallbackGrade: string): string {
  const safeFallback = normalizeImportedFallbackGrade(fallbackGrade);
  const cleaned = rawGrade.trim().replace(/\s+/g, ' ');
  if (!cleaned) return safeFallback;
  if (cleaned.length < 2) {
    return `الصف ${cleaned}`.slice(0, 60);
  }
  return cleaned.slice(0, 60);
}

function normalizeImportedFallbackGrade(fallbackGrade: string): string {
  const cleaned = fallbackGrade.trim().replace(/\s+/g, ' ');
  if (cleaned.length >= 2) return cleaned.slice(0, 60);
  if (cleaned.length === 1) return `الصف ${cleaned}`.slice(0, 60);
  return 'الثاني المتوسط';
}

export function normalizeImportedSection(rawSection: string, fallbackSection: string): string {
  const safeFallback = fallbackSection.trim().slice(0, 30) || 'شعبة أ';
  const cleaned = rawSection.trim().replace(/\s+/g, ' ');
  if (!cleaned) return safeFallback;
  return cleaned.slice(0, 30);
}

export function parseStudentImportRowsFromText(
  rawText: string,
  defaultGradeLevel: string,
  defaultSection: string
): BulkStudentImportRow[] {
  const fallbackGrade = normalizeImportedFallbackGrade(defaultGradeLevel);
  const fallbackSection = defaultSection.trim().slice(0, 30) || 'شعبة أ';
  const lines = rawText
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const rows: BulkStudentImportRow[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const rawLine = lines[i];
    // Support comma, Arabic comma (،), semicolon, tab, or pipe separated lines
    const parts = rawLine
      .split(/[\t,،;|]/)
      .map((cell) => cell.replace(/^["']|["']$/g, '').trim())
      .filter((_cell, idx) => idx < 3);

    const fullName = (parts[0] ?? '').trim();
    if (!fullName || fullName.length < 2) continue;
    if (i === 0 && isStudentImportHeaderName(fullName)) continue;

    rows.push({
      fullName: fullName.slice(0, 80),
      gradeLevel: normalizeImportedGradeLevel(parts[1] ?? '', fallbackGrade),
      section: normalizeImportedSection(parts[2] ?? '', fallbackSection),
    });
  }

  return rows;
}

export function normalizeArabicSortText(text: string): string {
  return text
    .trim()
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/\s+/g, ' ');
}

export function getGradeSortRank(gradeLevel: string): number {
  const norm = normalizeArabicSortText(gradeLevel).toLowerCase();
  if (!norm) return 9999;

  let stageOffset = 3000;
  if (norm.includes('ابتدائي')) {
    stageOffset = 0;
  } else if (norm.includes('متوسط')) {
    stageOffset = 1000;
  } else if (
    norm.includes('اعدادي') ||
    norm.includes('ثانوي') ||
    norm.includes('علمي') ||
    norm.includes('ادبي')
  ) {
    stageOffset = 2000;
  }

  let gradeNum = 90;
  if (/(^|\s)(الاول|اول)(\s|$)/.test(norm) || /\b1\b|[١]/.test(norm)) {
    gradeNum = 1;
  } else if (/(^|\s)(الثاني|ثاني)(\s|$)/.test(norm) || /\b2\b|[٢]/.test(norm)) {
    gradeNum = 2;
  } else if (/(^|\s)(الثالث|ثالث)(\s|$)/.test(norm) || /\b3\b|[٣]/.test(norm)) {
    gradeNum = 3;
  } else if (/(^|\s)(الرابع|رابع)(\s|$)/.test(norm) || /\b4\b|[٤]/.test(norm)) {
    gradeNum = 4;
  } else if (/(^|\s)(الخامس|خامس)(\s|$)/.test(norm) || /\b5\b|[٥]/.test(norm)) {
    gradeNum = 5;
  } else if (/(^|\s)(السادس|سادس)(\s|$)/.test(norm) || /\b6\b|[٦]/.test(norm)) {
    gradeNum = 6;
  }

  let branchOffset = 0;
  if (norm.includes('علمي')) {
    branchOffset = 1;
  } else if (norm.includes('ادبي')) {
    branchOffset = 2;
  }

  return stageOffset + gradeNum * 10 + branchOffset;
}

export function compareArabicText(a: string, b: string): number {
  const na = normalizeArabicSortText(a);
  const nb = normalizeArabicSortText(b);
  const cmp = na.localeCompare(nb, 'ar', { numeric: true, sensitivity: 'base' });
  if (cmp !== 0) return cmp;
  return a.trim().localeCompare(b.trim(), 'ar', { numeric: true });
}

export function compareGrades(a: string, b: string): number {
  const rankDiff = getGradeSortRank(a) - getGradeSortRank(b);
  if (rankDiff !== 0) return rankDiff;
  return compareArabicText(a, b);
}

export function compareStudentsByGradeSectionName(
  a: { gradeLevel: string; section: string; fullName: string },
  b: { gradeLevel: string; section: string; fullName: string }
): number {
  const gradeCmp = compareGrades(a.gradeLevel, b.gradeLevel);
  if (gradeCmp !== 0) return gradeCmp;
  const secCmp = compareArabicText(a.section || 'شعبة أ', b.section || 'شعبة أ');
  if (secCmp !== 0) return secCmp;
  return compareArabicText(a.fullName, b.fullName);
}

export function sortStudentsByGradeSectionName<
  T extends { gradeLevel: string; section: string; fullName: string },
>(items: T[]): T[] {
  return [...items].sort(compareStudentsByGradeSectionName);
}

export function groupStudentsByGradeAndSection<
  T extends { gradeLevel: string; section: string; fullName: string },
>(items: T[]): Array<{ gradeLevel: string; section: string; items: T[] }> {
  const map = new Map<string, { gradeLevel: string; section: string; items: T[] }>();
  for (const item of items) {
    const grade = item.gradeLevel.trim() || 'غير محدد';
    const sec = item.section.trim() || 'شعبة أ';
    const key = `${grade}::${sec}`;
    const existing = map.get(key);
    if (existing) {
      existing.items.push(item);
    } else {
      map.set(key, { gradeLevel: grade, section: sec, items: [item] });
    }
  }
  return Array.from(map.values())
    .map((group) => ({
      ...group,
      items: [...group.items].sort((a, b) => compareArabicText(a.fullName, b.fullName)),
    }))
    .sort((a, b) => {
      const gradeCmp = compareGrades(a.gradeLevel, b.gradeLevel);
      if (gradeCmp !== 0) return gradeCmp;
      return compareArabicText(a.section, b.section);
    });
}

export const APP_SEEN_BUILD_STORAGE_KEY = 'abu_edwad_baneen_seen_build_id';
export const APP_SEEN_ASSETS_STORAGE_KEY = 'abu_edwad_baneen_seen_assets_id';
export const APP_SEEN_ICON_STORAGE_KEY = 'abu_edwad_baneen_seen_icon_hash';

export interface ImmutableCredits {
  supervisorCredit: string;
  preparerCredit: string;
}

export function enforceImmutableCredits(): ImmutableCredits {
  return {
    supervisorCredit: APP_SUPERVISOR_EN,
    preparerCredit: APP_PREPARED_BY_STUDENT_EN,
  };
}

export function buildVersionedAssetUrl(assetPath: string, versionTag?: string | null): string {
  const cleanPath = assetPath.trim();
  const cleanTag = (versionTag ?? '').trim().replace(/[^a-zA-Z0-9_-]/g, '');
  if (!cleanTag) return cleanPath;
  const base = cleanPath.split('?')[0];
  return `${base}?v=${cleanTag}`;
}

export interface WebAppManifestPayload {
  id: string;
  name: string;
  short_name: string;
  description: string;
  lang: string;
  dir: 'rtl' | 'ltr';
  theme_color: string;
  background_color: string;
  display: 'standalone';
  display_override: string[];
  launch_handler: { client_mode: string[] };
  orientation: string;
  start_url: string;
  scope: string;
  categories: string[];
  prefer_related_applications: boolean;
  icons: Array<{ src: string; sizes: string; type: string; purpose: string }>;
  shortcuts: Array<{
    name: string;
    short_name: string;
    description: string;
    url: string;
    icons: Array<{ src: string; sizes: string; type: string }>;
  }>;
}

export function buildWebAppManifestPayload(iconVersion?: string | null): WebAppManifestPayload {
  const icon192 = buildVersionedAssetUrl('/pwa-192x192.png', iconVersion);
  const icon512 = buildVersionedAssetUrl('/pwa-512x512.png', iconVersion);
  const iconMaskable = buildVersionedAssetUrl('/pwa-maskable-512x512.png', iconVersion);

  return {
    id: '/',
    name: `${CANONICAL_BRAND_NAME} — ${CANONICAL_SCHOOL_NAME}`,
    short_name: 'المتفوقات',
    description:
      'البوابة الإلكترونية الرسمية لثانوية المتفوقات الثانية في تربية ميسان لإدارة الطلبة وسجل الدرجات الفصلية والنهائية والجداول والتبليغات.',
    lang: 'ar',
    dir: 'rtl',
    theme_color: '#0F4C81',
    background_color: '#F8FAFC',
    display: 'standalone',
    display_override: ['standalone'],
    launch_handler: {
      client_mode: ['focus-existing', 'auto'],
    },
    orientation: 'any',
    start_url: '/',
    scope: '/',
    categories: ['education', 'productivity'],
    prefer_related_applications: false,
    icons: [
      {
        src: icon192,
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: icon512,
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: iconMaskable,
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
    shortcuts: [
      {
        name: CANONICAL_BRAND_NAME,
        short_name: 'البوابة',
        description: 'فتح بوابة المتفوقات مباشرة',
        url: '/',
        icons: [{ src: icon192, sizes: '192x192', type: 'image/png' }],
      },
    ],
  };
}

export interface OnlineReleaseReconciliation {
  shouldNotifyUpdate: boolean;
  nextSeenBuildIdToPersist: string | null;
}

export function reconcileOnlineReleaseState(input: {
  seenBuildId: string | null | undefined;
  serverBuildId: string | null | undefined;
}): OnlineReleaseReconciliation {
  const server = (input.serverBuildId ?? '').trim();
  const seen = (input.seenBuildId ?? '').trim();
  if (!server) {
    return { shouldNotifyUpdate: false, nextSeenBuildIdToPersist: null };
  }
  if (!seen) {
    // Establish initial baseline silently on first run; future server updates will notify immediately.
    return { shouldNotifyUpdate: false, nextSeenBuildIdToPersist: server };
  }
  if (seen !== server) {
    return { shouldNotifyUpdate: true, nextSeenBuildIdToPersist: null };
  }
  return { shouldNotifyUpdate: false, nextSeenBuildIdToPersist: null };
}

export interface AutoSyncDecision {
  shouldReloadForAssets: boolean;
  shouldRefreshIcons: boolean;
  shouldSyncRelease: boolean;
  nextAssetsBuildIdToPersist: string | null;
  nextIconHashToPersist: string | null;
  nextReleaseBuildIdToPersist: string | null;
}

export function evaluateInstantAutoSync(input: {
  seenAssetsBuildId: string | null | undefined;
  serverAssetsBuildId: string | null | undefined;
  seenIconHash: string | null | undefined;
  serverIconHash: string | null | undefined;
  seenReleaseBuildId: string | null | undefined;
  serverReleaseBuildId: string | null | undefined;
}): AutoSyncDecision {
  const seenAssets = (input.seenAssetsBuildId ?? '').trim();
  const serverAssets = (input.serverAssetsBuildId ?? '').trim();
  const seenIcon = (input.seenIconHash ?? '').trim();
  const serverIcon = (input.serverIconHash ?? '').trim();
  const seenRel = (input.seenReleaseBuildId ?? '').trim();
  const serverRel = (input.serverReleaseBuildId ?? '').trim();

  const shouldReloadForAssets = Boolean(serverAssets && seenAssets && seenAssets !== serverAssets);
  const shouldRefreshIcons = Boolean(serverIcon && seenIcon !== serverIcon);
  const shouldSyncRelease = Boolean(serverRel && seenRel && seenRel !== serverRel);

  return {
    shouldReloadForAssets,
    shouldRefreshIcons,
    shouldSyncRelease,
    nextAssetsBuildIdToPersist: serverAssets && seenAssets !== serverAssets ? serverAssets : null,
    nextIconHashToPersist: serverIcon && seenIcon !== serverIcon ? serverIcon : null,
    nextReleaseBuildIdToPersist: serverRel && seenRel !== serverRel ? serverRel : null,
  };
}

export type AdminSyncCategory =
  | 'students'
  | 'grades'
  | 'credentials'
  | 'schedules'
  | 'files'
  | 'notices'
  | 'messages'
  | 'admins'
  | 'school';

export type RealtimeAudienceType = 'personal' | 'group' | 'general';

export interface RealtimeSyncPlan {
  audience: RealtimeAudienceType;
  notifyStudents: boolean;
  targetStudentIds: string[];
  adminScope: 'none' | 'single_admin' | 'school_admins';
  targetAdminId: string | null;
}

export function resolveRealtimeSyncPlan(input: {
  scope: 'student' | 'section' | 'grade' | 'school' | 'private_admin' | 'school_admins';
  affectedStudentIds?: string[];
  targetAdminId?: string | null;
}): RealtimeSyncPlan {
  const uniqueStudents = Array.from(
    new Set((input.affectedStudentIds ?? []).map((id) => id.trim()).filter(Boolean))
  );

  if (input.scope === 'private_admin') {
    const adminId = (input.targetAdminId ?? '').trim() || null;
    return {
      audience: 'personal',
      notifyStudents: false,
      targetStudentIds: [],
      adminScope: adminId ? 'single_admin' : 'none',
      targetAdminId: adminId,
    };
  }

  if (input.scope === 'student') {
    return {
      audience: 'personal',
      notifyStudents: uniqueStudents.length > 0,
      targetStudentIds: uniqueStudents,
      adminScope: 'school_admins',
      targetAdminId: null,
    };
  }

  if (input.scope === 'section' || input.scope === 'grade') {
    return {
      audience: 'group',
      notifyStudents: uniqueStudents.length > 0,
      targetStudentIds: uniqueStudents,
      adminScope: 'school_admins',
      targetAdminId: null,
    };
  }

  if (input.scope === 'school_admins') {
    return {
      audience: 'general',
      notifyStudents: uniqueStudents.length > 0,
      targetStudentIds: uniqueStudents,
      adminScope: 'school_admins',
      targetAdminId: null,
    };
  }

  return {
    audience: 'general',
    notifyStudents: uniqueStudents.length > 0,
    targetStudentIds: uniqueStudents,
    adminScope: 'school_admins',
    targetAdminId: null,
  };
}

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

export function sha256BytesSync(data: Uint8Array): Uint8Array {
  const bitLen = data.length * 8;
  const withOneLen = data.length + 1;
  const padZeroLen = (64 - ((withOneLen + 8) % 64)) % 64;
  const totalLen = withOneLen + padZeroLen + 8;
  const padded = new Uint8Array(totalLen);
  padded.set(data, 0);
  padded[data.length] = 0x80;
  const view = new DataView(padded.buffer);
  const highBits = Math.floor(bitLen / 0x100000000);
  const lowBits = bitLen >>> 0;
  view.setUint32(totalLen - 8, highBits, false);
  view.setUint32(totalLen - 4, lowBits, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);
  for (let offset = 0; offset < totalLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i += 1) {
      const s0 =
        ((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^
        ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^
        (w[i - 15] >>> 3);
      const s1 =
        ((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^
        ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^
        (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i += 1) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  const out = new Uint8Array(32);
  const outView = new DataView(out.buffer);
  outView.setUint32(0, h0, false);
  outView.setUint32(4, h1, false);
  outView.setUint32(8, h2, false);
  outView.setUint32(12, h3, false);
  outView.setUint32(16, h4, false);
  outView.setUint32(20, h5, false);
  outView.setUint32(24, h6, false);
  outView.setUint32(28, h7, false);
  return out;
}

const utf8Encoder = new TextEncoder();
const utf8Decoder = new TextDecoder();

function bytesToHex(bytes: Uint8Array): string {
  let hex = '';
  for (let i = 0; i < bytes.length; i += 1) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

function hexToBytes(hex: string): Uint8Array | null {
  if (!/^[0-9a-fA-F]+$/.test(hex) || hex.length % 2 !== 0) return null;
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function sha256HexSync(input: string): string {
  return bytesToHex(sha256BytesSync(utf8Encoder.encode(input)));
}

function randomNonceHex(byteCount = 8): string {
  const bytes = new Uint8Array(byteCount);
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < byteCount; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return bytesToHex(bytes);
}

function constantTimeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

const CANONICAL_SEAL_DOMAIN = `${CANONICAL_PACKAGE_NAME}::${CANONICAL_PACKAGE_ID}::${CANONICAL_PACKAGE_SHA256}`;

export function sealTransportEnvelope(
  plaintext: string,
  secretKey: string,
  nonceHex?: string
): string {
  const nonce = (nonceHex ?? randomNonceHex(8)).toLowerCase();
  const plainBytes = utf8Encoder.encode(plaintext);
  const cipher = new Uint8Array(plainBytes.length);
  for (let blockIdx = 0; blockIdx * 32 < plainBytes.length; blockIdx += 1) {
    const keyBlock = sha256BytesSync(
      utf8Encoder.encode(`${secretKey}::ks::${nonce}::${blockIdx}`)
    );
    const start = blockIdx * 32;
    const end = Math.min(start + 32, plainBytes.length);
    for (let i = start; i < end; i += 1) {
      cipher[i] = plainBytes[i] ^ keyBlock[i - start];
    }
  }
  const cipherHex = bytesToHex(cipher);
  const macHex = sha256HexSync(`${secretKey}::mac::${nonce}::${cipherHex}`).slice(0, 32);
  return `mtf1.${nonce}.${cipherHex}.${macHex}`;
}

export function unsealTransportEnvelope(
  sealedToken: string,
  secretKey: string
): string | null {
  if (!sealedToken || typeof sealedToken !== 'string') return null;
  const parts = sealedToken.trim().split('.');
  if (parts.length !== 4 || parts[0] !== 'mtf1') return null;
  const [, nonceRaw, cipherHexRaw, macHexRaw] = parts;
  const nonce = nonceRaw.toLowerCase();
  const cipherHex = cipherHexRaw.toLowerCase();
  const macHex = macHexRaw.toLowerCase();
  if (!/^[0-9a-f]{16,32}$/.test(nonce) || !/^[0-9a-f]{32}$/.test(macHex)) {
    return null;
  }
  const expectedMac = sha256HexSync(`${secretKey}::mac::${nonce}::${cipherHex}`).slice(0, 32);
  if (!constantTimeEqualStr(macHex, expectedMac)) {
    return null;
  }
  const cipherBytes = hexToBytes(cipherHex);
  if (!cipherBytes) return null;
  const plain = new Uint8Array(cipherBytes.length);
  for (let blockIdx = 0; blockIdx * 32 < cipherBytes.length; blockIdx += 1) {
    const keyBlock = sha256BytesSync(
      utf8Encoder.encode(`${secretKey}::ks::${nonce}::${blockIdx}`)
    );
    const start = blockIdx * 32;
    const end = Math.min(start + 32, cipherBytes.length);
    for (let i = start; i < end; i += 1) {
      plain[i] = cipherBytes[i] ^ keyBlock[i - start];
    }
  }
  try {
    return utf8Decoder.decode(plain);
  } catch {
    return null;
  }
}

export function normalizeEndpointOriginUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

export function sealEndpointUrl(rawUrl: string, nonceHex?: string): string {
  const normalized = normalizeEndpointOriginUrl(rawUrl);
  if (!normalized) {
    throw new Error('يرجى إدخال رابط استضافة صحيح يبدأ بـ https://');
  }
  return sealTransportEnvelope(normalized, CANONICAL_SEAL_DOMAIN, nonceHex);
}

export function unsealEndpointUrl(sealedToken: string): string | null {
  const raw = unsealTransportEnvelope(sealedToken, CANONICAL_SEAL_DOMAIN);
  if (!raw) return null;
  return normalizeEndpointOriginUrl(raw);
}

// ---------- Cross-Role Username Uniqueness & Similarity Helpers + Portal Tab Role Isolation ----------
export type AccountCredentialRole = 'student' | 'primary' | 'director' | 'supervisor';
export type LoginPortalTab = 'student' | 'admin';

export interface AccountCredentialIndexEntry {
  id: string;
  role: AccountCredentialRole;
  displayName: string;
  usernameLower: string;
  rawUsername: string;
}

export interface UsernameConflictResult {
  exactMatch: AccountCredentialIndexEntry | null;
  similarMatches: AccountCredentialIndexEntry[];
}

export function formatCredentialOwnerRoleLabel(role: AccountCredentialRole): string {
  switch (role) {
    case 'primary':
      return 'الأدمن الرئيسي';
    case 'director':
      return 'مدير / مديرة مدرسة';
    case 'supervisor':
      return 'مشرف / مشرفة مدرسة';
    case 'student':
    default:
      return 'طالبة';
  }
}

export function checkLoginRoleTabAccess(
  resolvedRole: 'student' | 'admin',
  selectedTab: LoginPortalTab
): { allowed: boolean; message?: string } {
  if (resolvedRole === 'admin' && selectedTab === 'student') {
    return {
      allowed: false,
      message:
        'هذا الحساب خاص بإدارة المدرسة أو المشرفين. يرجى تسجيل الدخول من خانة «دخول الإدارة» فقط.',
    };
  }
  if (resolvedRole === 'student' && selectedTab === 'admin') {
    return {
      allowed: false,
      message:
        'هذا الحساب خاص بالطالبات فقط. يرجى تسجيل الدخول من خانة «دخول الطالب» فقط.',
    };
  }
  return { allowed: true };
}

function stripUsernameSeparators(value: string): string {
  return value.trim().toLowerCase().replace(/[._-]+/g, '');
}

function stripUsernameStem(value: string): string {
  return stripUsernameSeparators(value).replace(/\d+$/, '');
}

function levenshteinWithinOne(a: string, b: string): boolean {
  if (a === b) return false;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  let j = 0;
  let diffs = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i += 1;
      j += 1;
    } else {
      diffs += 1;
      if (diffs > 1) return false;
      if (a.length > b.length) {
        i += 1;
      } else if (b.length > a.length) {
        j += 1;
      } else {
        i += 1;
        j += 1;
      }
    }
  }
  if (i < a.length || j < b.length) diffs += 1;
  return diffs === 1;
}

export function findUsernameConflicts(
  username: string,
  entries: Iterable<AccountCredentialIndexEntry>,
  excludeId?: string
): UsernameConflictResult {
  const cleanLower = username.trim().toLowerCase();
  if (!cleanLower) {
    return { exactMatch: null, similarMatches: [] };
  }

  const inputStripped = stripUsernameSeparators(cleanLower);
  const inputStem = stripUsernameStem(cleanLower);

  let exactMatch: AccountCredentialIndexEntry | null = null;
  const similarMatches: AccountCredentialIndexEntry[] = [];

  for (const entry of entries) {
    if (excludeId && entry.id === excludeId) continue;
    if (!entry.usernameLower) continue;

    if (entry.usernameLower === cleanLower) {
      if (!exactMatch) exactMatch = entry;
      continue;
    }

    if (similarMatches.length >= 3) continue;
    const entryStripped = stripUsernameSeparators(entry.usernameLower);
    const entryStem = stripUsernameStem(entry.usernameLower);

    const isPunctuationTwin = inputStripped.length >= 3 && entryStripped === inputStripped;
    const isStemTwin = inputStem.length >= 3 && entryStem === inputStem;
    const isTypoClose =
      inputStripped.length >= 4 &&
      entryStripped.length >= 4 &&
      levenshteinWithinOne(inputStripped, entryStripped);

    if (isPunctuationTwin || isStemTwin || isTypoClose) {
      similarMatches.push(entry);
    }
  }

  return { exactMatch, similarMatches };
}

export function buildUsernameConflictAlert(
  conflict: UsernameConflictResult
): { type: 'exact' | 'similar'; text: string } | null {
  if (conflict.exactMatch) {
    const owner = conflict.exactMatch;
    const roleLabel = formatCredentialOwnerRoleLabel(owner.role);
    const nameHint = owner.displayName ? ` (${owner.displayName})` : '';
    if (owner.role === 'student') {
      return {
        type: 'exact',
        text: `تنبيه: اسم المستخدم «${owner.rawUsername || owner.usernameLower}» مستخدم مسبقاً لحساب طالبة${nameHint}، يجب أن تختلف يوزرات الطالبات والإدارة والمشرفين ولا تتكرر.`,
      };
    }
    return {
      type: 'exact',
      text: `تنبيه: اسم المستخدم «${owner.rawUsername || owner.usernameLower}» مستخدم مسبقاً لحساب إداري (${roleLabel}${nameHint})، يجب أن تختلف يوزرات الإدارة والمشرفين عن الطالبات وعن بعضها.`,
    };
  }

  if (conflict.similarMatches.length > 0) {
    const summary = conflict.similarMatches
      .map((m) => `«${m.rawUsername || m.usernameLower}» (${formatCredentialOwnerRoleLabel(m.role)})`)
      .join('، ');
    return {
      type: 'similar',
      text: `تنبيه تشابه: يوجد يوزر مشابه مستخدم مسبقاً: ${summary}. يُرجى اختيار اسم مستخدم مختلف لتجنب التشابه.`,
    };
  }

  return null;
}

export interface StudentDirectMessageDeleteCapability {
  canUnsendForBoth: boolean;
  canDeleteForSelfOnly: boolean;
}

export function getStudentDirectMessageDeleteCapability(
  message: Pick<DirectMessageItem, 'senderRole' | 'isReadByAdmin'>
): StudentDirectMessageDeleteCapability {
  return {
    canUnsendForBoth: message.senderRole === 'student' && !message.isReadByAdmin,
    canDeleteForSelfOnly: true,
  };
}

export function filterVisibleStudentDirectMessages(
  messages: readonly DirectMessageItem[]
): DirectMessageItem[] {
  return messages.filter((m) => !m.hiddenByStudent);
}

export function countUnreadDirectMessagesForAdmin(
  messages: readonly DirectMessageItem[],
  optimisticReadIds?: ReadonlySet<string>
): number {
  let count = 0;
  for (const m of messages) {
    if (m.senderRole === 'student' && !m.isReadByAdmin && !optimisticReadIds?.has(m.id)) {
      count += 1;
    }
  }
  return count;
}

export function countUnreadDirectMessagesForStudent(
  messages: readonly DirectMessageItem[],
  optimisticReadIds?: ReadonlySet<string>
): number {
  let count = 0;
  for (const m of messages) {
    if (!m.hiddenByStudent && !m.isReadByStudent && !optimisticReadIds?.has(m.id)) {
      count += 1;
    }
  }
  return count;
}

const SENSITIVE_TECHNICAL_ERROR_PATTERN =
  /(firebase|firestore|firebaseapp|\.web\.app|total-research|sha-?1|sha-?256|iq\.edu|abu_edwad|\bapk\b|\bipa\b|capacitor|google\s*cloud|github|anonymous|مجهول|origin_mismatch|developer_error|nocredential|no\s+credentials|authinfo|operationtype|getauthorizationresult|reauth\s+failed|getcredential|credentialmanager|12500|28444|\[16\]|\boauth\b|client[ _-]?id|معرف\s+عميل|قاعدة\s+البيانات|هوية\s+الحزمة|package\s*name|studentAvatars\/|studentClaims\/|adminInvites\/|directMessages\/|schoolFiles\/|scheduleImages\/|sectionSchedules\/|studentSchedules\/|schoolContacts\/|users\/|students\/|admins\/|schools\/|grades\/|exams\/|notices\/|https?:\/\/|permission[-_ ]denied|missing or insufficient permissions|the client is offline|failed to get document)/i;

const CANCELLATION_ERROR_PATTERN =
  /(popup-closed-by-user|cancelled-popup-request|\bUSER_CANCELED\b|canceled by user|cancelled by user|user canceled|user cancelled|ASAuthorizationErrorCanceled)/i;

export function sanitizeUserFacingErrorMessage(
  error: unknown,
  fallback = 'تعذر إتمام العملية حالياً، يرجى المحاولة مرة أخرى.'
): string {
  let raw = '';
  if (error instanceof Error) {
    raw = error.message ?? '';
  } else if (typeof error === 'string') {
    raw = error;
  } else if (
    error &&
    typeof error === 'object' &&
    'message' in error &&
    typeof (error as { message?: unknown }).message === 'string'
  ) {
    raw = (error as { message: string }).message;
  }

  const trimmed = raw.trim();
  if (!trimmed) return fallback;

  let candidate = trimmed;
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed) as {
        error?: unknown;
        operationType?: unknown;
        path?: unknown;
        authInfo?: unknown;
      };
      if (parsed && typeof parsed === 'object') {
        const errField = typeof parsed.error === 'string' ? parsed.error : '';
        if (
          ('operationType' in parsed || 'path' in parsed || 'authInfo' in parsed) &&
          /permission|insufficient|denied/i.test(errField)
        ) {
          return 'تعذر إتمام العملية بسبب صلاحيات الحساب، يرجى التأكد من تسجيل الدخول الصحيح والمحاولة مرة أخرى.';
        }
        if (errField) {
          candidate = errField.trim();
        } else {
          return fallback;
        }
      }
    } catch {
      // Not valid JSON; continue sanitizing raw string
    }
  }

  if (SENSITIVE_TECHNICAL_ERROR_PATTERN.test(candidate)) {
    if (/permission|insufficient/i.test(candidate)) {
      return 'تعذر إتمام العملية بسبب صلاحيات الحساب، يرجى التأكد من تسجيل الدخول الصحيح والمحاولة مرة أخرى.';
    }
    if (/offline|failed to get document/i.test(candidate)) {
      return 'تعذر الاتصال بالسحابة حالياً، يرجى التحقق من اتصال الإنترنت والمحاولة مرة أخرى.';
    }
    return fallback;
  }

  if (CANCELLATION_ERROR_PATTERN.test(candidate)) {
    return 'تم إلغاء نافذة تسجيل الدخول قبل إتمامها.';
  }

  // Never surface raw non-Arabic technical exception strings to users
  if (!/[\u0600-\u06FF]/.test(candidate)) {
    return fallback;
  }

  return candidate;
}

// ---------- Student Birthdate, Age, Next Birthday, Zodiac Sign, Daily Horoscope & Public Birthday Wishes ----------

export interface BirthDateParts {
  year: number;
  month: number;
  day: number;
}

export interface AgeDetails {
  years: number;
  months: number;
  days: number;
  totalDays: number;
  formattedArabic: string;
}

export interface NextBirthdayInfo {
  isBirthdayToday: boolean;
  daysUntil: number;
  nextBirthdayIso: string;
  turningAge: number;
  formattedDateArabic: string;
}

export type ZodiacElementArabic = 'ناري' | 'ترابي' | 'هوائي' | 'مائي';

export type ZodiacSignKey =
  | 'capricorn'
  | 'aquarius'
  | 'pisces'
  | 'aries'
  | 'taurus'
  | 'gemini'
  | 'cancer'
  | 'leo'
  | 'virgo'
  | 'libra'
  | 'scorpio'
  | 'sagittarius';

export interface ZodiacSignInfo {
  key: ZodiacSignKey;
  arabicName: string;
  symbol: string;
  element: ZodiacElementArabic;
  dateRangeArabic: string;
  traitsArabic: string;
}

export interface DailyHoroscopeInfo {
  dateIso: string;
  signKey: ZodiacSignKey;
  signArabicName: string;
  overview: string;
  studyTip: string;
  luckyVibe: string;
}

export interface BirthdayCelebrationItem {
  id: string;
  studentId: string;
  schoolId: string;
  fullName: string;
  gradeLevel: string;
  section: string;
  birthMonth: number;
  birthDay: number;
  zodiacSign: string;
  isPublic: boolean;
  updatedAt: string;
}

export interface BirthdayGreetingItem {
  id: string;
  schoolId: string;
  targetStudentId: string;
  parentGreetingId?: string;
  replyToSenderName?: string;
  replyToMessage?: string;
  senderUid: string;
  senderRole: 'student' | 'admin';
  senderName: string;
  senderGradeInfo: string;
  message: string;
  celebrationYear: number;
  createdAt: string;
}

export const ARABIC_GREGORIAN_MONTHS = [
  'كانون الثاني',
  'شباط',
  'آذار',
  'نيسان',
  'أيار',
  'حزيران',
  'تموز',
  'آب',
  'أيلول',
  'تشرين الأول',
  'تشرين الثاني',
  'كانون الأول',
] as const;

export function getDaysInGregorianMonth(year: number, month: number): number {
  if (!Number.isInteger(month) || month < 1 || month > 12) return 31;
  const safeYear = Number.isInteger(year) && year >= 1900 && year <= 2100 ? year : 2004;
  return new Date(Date.UTC(safeYear, month, 0)).getUTCDate();
}

export function isValidBirthDateParts(
  year: number,
  month: number,
  day: number,
  referenceDate: Date = new Date()
): boolean {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return false;
  }
  const currentYear = referenceDate.getFullYear();
  if (year < 1970 || year > currentYear) return false;
  if (month < 1 || month > 12) return false;
  const maxDay = getDaysInGregorianMonth(year, month);
  if (day < 1 || day > maxDay) return false;

  const refUtc = Date.UTC(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );
  const birthUtc = Date.UTC(year, month - 1, day);
  return birthUtc <= refUtc;
}

export function formatBirthDateIso(year: number, month: number, day: number): string {
  const y = String(year).padStart(4, '0');
  const m = String(month).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseBirthDateParts(
  birthDateIso: string | null | undefined,
  referenceDate: Date = new Date()
): BirthDateParts | null {
  if (!birthDateIso || typeof birthDateIso !== 'string') return null;
  const trimmed = birthDateIso.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!isValidBirthDateParts(year, month, day, referenceDate)) {
    return null;
  }
  return { year, month, day };
}

function formatArabicCountUnit(value: number, singular: string, dual: string, plural3to10: string): string {
  if (value === 1) return singular;
  if (value === 2) return dual;
  if (value >= 3 && value <= 10) return `${value} ${plural3to10}`;
  return `${value} ${singular}`;
}

export function calculateAgeDetails(
  birthDateIso: string,
  referenceDate: Date = new Date()
): AgeDetails | null {
  const parts = parseBirthDateParts(birthDateIso, referenceDate);
  if (!parts) return null;

  const refYear = referenceDate.getFullYear();
  const refMonth = referenceDate.getMonth() + 1;
  const refDay = referenceDate.getDate();

  let years = refYear - parts.year;
  let months = refMonth - parts.month;
  let days = refDay - parts.day;

  if (days < 0) {
    months -= 1;
    const prevMonth = refMonth === 1 ? 12 : refMonth - 1;
    const prevYear = refMonth === 1 ? refYear - 1 : refYear;
    days += getDaysInGregorianMonth(prevYear, prevMonth);
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }

  const birthUtc = Date.UTC(parts.year, parts.month - 1, parts.day);
  const refUtc = Date.UTC(refYear, refMonth - 1, refDay);
  const totalDays = Math.max(0, Math.round((refUtc - birthUtc) / (1000 * 60 * 60 * 24)));

  const segments: string[] = [];
  if (years > 0) segments.push(formatArabicCountUnit(years, 'سنة', 'سنتان', 'سنوات'));
  if (months > 0) segments.push(formatArabicCountUnit(months, 'شهر', 'شهران', 'أشهر'));
  if (days > 0 || segments.length === 0) {
    segments.push(formatArabicCountUnit(days, 'يوم', 'يومان', 'أيام'));
  }

  return {
    years,
    months,
    days,
    totalDays,
    formattedArabic: segments.join(' و '),
  };
}

export function formatGregorianArabicDate(year: number, month: number, day: number): string {
  const monthName = ARABIC_GREGORIAN_MONTHS[month - 1] ?? String(month);
  return `${day} ${monthName} ${year}`;
}

function getEffectiveBirthdayDayForYear(year: number, month: number, day: number): number {
  const maxDay = getDaysInGregorianMonth(year, month);
  return Math.min(day, maxDay);
}

export function getNextBirthdayInfo(
  birthDateIso: string,
  referenceDate: Date = new Date()
): NextBirthdayInfo | null {
  const parts = parseBirthDateParts(birthDateIso, referenceDate);
  if (!parts) return null;

  const refYear = referenceDate.getFullYear();
  const refMonth = referenceDate.getMonth() + 1;
  const refDay = referenceDate.getDate();
  const refUtc = Date.UTC(refYear, refMonth - 1, refDay);

  const thisYearDay = getEffectiveBirthdayDayForYear(refYear, parts.month, parts.day);
  const isBirthdayToday = refMonth === parts.month && refDay === thisYearDay;

  if (isBirthdayToday) {
    return {
      isBirthdayToday: true,
      daysUntil: 0,
      nextBirthdayIso: formatBirthDateIso(refYear, parts.month, thisYearDay),
      turningAge: refYear - parts.year,
      formattedDateArabic: formatGregorianArabicDate(refYear, parts.month, thisYearDay),
    };
  }

  let targetYear = refYear;
  let targetDay = thisYearDay;
  let targetUtc = Date.UTC(targetYear, parts.month - 1, targetDay);
  if (targetUtc <= refUtc) {
    targetYear = refYear + 1;
    targetDay = getEffectiveBirthdayDayForYear(targetYear, parts.month, parts.day);
    targetUtc = Date.UTC(targetYear, parts.month - 1, targetDay);
  }

  const daysUntil = Math.max(1, Math.round((targetUtc - refUtc) / (1000 * 60 * 60 * 24)));
  return {
    isBirthdayToday: false,
    daysUntil,
    nextBirthdayIso: formatBirthDateIso(targetYear, parts.month, targetDay),
    turningAge: targetYear - parts.year,
    formattedDateArabic: formatGregorianArabicDate(targetYear, parts.month, targetDay),
  };
}

export function isBirthdayMatchingDate(
  birthMonth: number,
  birthDay: number,
  referenceDate: Date = new Date()
): boolean {
  if (!Number.isInteger(birthMonth) || !Number.isInteger(birthDay)) return false;
  const refYear = referenceDate.getFullYear();
  const refMonth = referenceDate.getMonth() + 1;
  const refDay = referenceDate.getDate();
  if (birthMonth !== refMonth) return false;
  const effectiveDay = getEffectiveBirthdayDayForYear(refYear, birthMonth, birthDay);
  return refDay === effectiveDay;
}

const ZODIAC_CATALOG: Record<ZodiacSignKey, ZodiacSignInfo> = {
  capricorn: {
    key: 'capricorn',
    arabicName: 'برج الجدي',
    symbol: '♑',
    element: 'ترابي',
    dateRangeArabic: '22 كانون الأول – 19 كانون الثاني',
    traitsArabic: 'مثابرة، تنظيم عالٍ، وطموح هادئ نحو التفوق.',
  },
  aquarius: {
    key: 'aquarius',
    arabicName: 'برج الدلو',
    symbol: '♒',
    element: 'هوائي',
    dateRangeArabic: '20 كانون الثاني – 18 شباط',
    traitsArabic: 'تفكير إبداعي، فضول معرفي، وروح تعاون جميلة.',
  },
  pisces: {
    key: 'pisces',
    arabicName: 'برج الحوت',
    symbol: '♓',
    element: 'مائي',
    dateRangeArabic: '19 شباط – 20 آذار',
    traitsArabic: 'حس فني مرهف، تعاطف صادق، وخيال واسع.',
  },
  aries: {
    key: 'aries',
    arabicName: 'برج الحمل',
    symbol: '♈',
    element: 'ناري',
    dateRangeArabic: '21 آذار – 19 نيسان',
    traitsArabic: 'حماس متجدد، مبادرة جريئة، وطاقة قيادية.',
  },
  taurus: {
    key: 'taurus',
    arabicName: 'برج الثور',
    symbol: '♉',
    element: 'ترابي',
    dateRangeArabic: '20 نيسان – 20 أيار',
    traitsArabic: 'ثبات وهدوء، صبر في المذاكرة، وإخلاص في الصداقة.',
  },
  gemini: {
    key: 'gemini',
    arabicName: 'برج الجوزاء',
    symbol: '♊',
    element: 'هوائي',
    dateRangeArabic: '21 أيار – 20 حزيران',
    traitsArabic: 'سرعة بديهة، حب القراءة، ومهارة عالية في التواصل.',
  },
  cancer: {
    key: 'cancer',
    arabicName: 'برج السرطان',
    symbol: '♋',
    element: 'مائي',
    dateRangeArabic: '21 حزيران – 22 تموز',
    traitsArabic: 'اهتمام بالآخرين، ذاكرة قوية، وإحساس بالمسؤولية.',
  },
  leo: {
    key: 'leo',
    arabicName: 'برج الأسد',
    symbol: '♌',
    element: 'ناري',
    dateRangeArabic: '23 تموز – 22 آب',
    traitsArabic: 'ثقة بالنفس، حضور مشرق، وسخاء في مساعدة الزميلات.',
  },
  virgo: {
    key: 'virgo',
    arabicName: 'برج العذراء',
    symbol: '♍',
    element: 'ترابي',
    dateRangeArabic: '23 آب – 22 أيلول',
    traitsArabic: 'دقة في التفاصيل، ترتيب الدفاتر، وحب الإتقان.',
  },
  libra: {
    key: 'libra',
    arabicName: 'برج الميزان',
    symbol: '♎',
    element: 'هوائي',
    dateRangeArabic: '23 أيلول – 22 تشرين الأول',
    traitsArabic: 'توازن واتزان، ذوق رفيع، وعدل في التعامل.',
  },
  scorpio: {
    key: 'scorpio',
    arabicName: 'برج العقرب',
    symbol: '♏',
    element: 'مائي',
    dateRangeArabic: '23 تشرين الأول – 21 تشرين الثاني',
    traitsArabic: 'تركيز عميق، عزيمة قوية، وشغف باكتشاف الحقائق.',
  },
  sagittarius: {
    key: 'sagittarius',
    arabicName: 'برج القوس',
    symbol: '♐',
    element: 'ناري',
    dateRangeArabic: '22 تشرين الثاني – 21 كانون الأول',
    traitsArabic: 'تفاؤل مشرق، حب الاستطلاع، ونظرة مستقبلية رحبة.',
  },
};

export const ZODIAC_SIGN_KEYS: readonly ZodiacSignKey[] = [
  'capricorn',
  'aquarius',
  'pisces',
  'aries',
  'taurus',
  'gemini',
  'cancer',
  'leo',
  'virgo',
  'libra',
  'scorpio',
  'sagittarius',
] as const;

export function getZodiacSignByKey(key: string): ZodiacSignInfo | null {
  if (!key || !(key in ZODIAC_CATALOG)) return null;
  return ZODIAC_CATALOG[key as ZodiacSignKey];
}

export function getZodiacSignFromDayMonth(month: number, day: number): ZodiacSignInfo | null {
  if (!Number.isInteger(month) || !Number.isInteger(day) || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  if ((month === 12 && day >= 22) || (month === 1 && day <= 19)) return ZODIAC_CATALOG.capricorn;
  if ((month === 1 && day >= 20) || (month === 2 && day <= 18)) return ZODIAC_CATALOG.aquarius;
  if ((month === 2 && day >= 19) || (month === 3 && day <= 20)) return ZODIAC_CATALOG.pisces;
  if ((month === 3 && day >= 21) || (month === 4 && day <= 19)) return ZODIAC_CATALOG.aries;
  if ((month === 4 && day >= 20) || (month === 5 && day <= 20)) return ZODIAC_CATALOG.taurus;
  if ((month === 5 && day >= 21) || (month === 6 && day <= 20)) return ZODIAC_CATALOG.gemini;
  if ((month === 6 && day >= 21) || (month === 7 && day <= 22)) return ZODIAC_CATALOG.cancer;
  if ((month === 7 && day >= 23) || (month === 8 && day <= 22)) return ZODIAC_CATALOG.leo;
  if ((month === 8 && day >= 23) || (month === 9 && day <= 22)) return ZODIAC_CATALOG.virgo;
  if ((month === 9 && day >= 23) || (month === 10 && day <= 22)) return ZODIAC_CATALOG.libra;
  if ((month === 10 && day >= 23) || (month === 11 && day <= 21)) return ZODIAC_CATALOG.scorpio;
  return ZODIAC_CATALOG.sagittarius;
}

const DAILY_OVERVIEWS_BY_ELEMENT: Record<ZodiacElementArabic, string[]> = {
  ناري: [
    'يوم مشرق لتحويل حماسكِ الجميل إلى إنجاز واضح في المواد العلمية والأدبية؛ ابدئي بخطوة واثقة صباحاً وستشعرين بفخر كبير.',
    'طاقتكِ الإيجابية تلفت الأنظار اليوم، ومشاركتكِ المشرقة في الصف تفتح لكِ أبواب التميز والتشجيع.',
    'فرصة رائعة لإنهاء واجباتكِ مبكراً والاستمتاع بوقت مريح ومبهج مع العائلة أو قراءة كتاب ملهم.',
    'خطوة منظمة بثبات وهدوء اليوم تمنحكِ نتائج باهرة؛ رتّبي أولوياتكِ وستجدين كل شيء يسير بسلاسة وفرح.',
    'يوم يحمل لكِ بشائر جميلة وأفكاراً مبدعة تساعدكِ على فهم جميع الدروس بيسر وإتقان.',
  ],
  ترابي: [
    'الهدوء والترتيب هما سر تألقكِ اليوم؛ مراجعة سريعة لملاحظات الدفتر تمنحكِ ثقة عالية وإشراقاً.',
    'ثباتكِ واجتهادكِ المستمران يظهران ثمارهما الطيبة اليوم في فهم المواد وتنظيم وقتكِ الدراسي بنجاح.',
    'يوم مثالي لإعداد خطة أسبوعية مريحة للمذاكرة والاهتمام بنشاطكِ وراحتكِ الجميلة.',
    'ستجدين اليوم فهماً واضحاً ولمعة ذكاء في مسائلكِ الدراسية، فاستمتعي بهدوئكِ الواثق.',
    'روحكِ المتعاونة تمنح زميلاتكِ طمأنينة، والالتزام الجميل يزيد يومكِ بركة وإنجازاً.',
  ],
  هوائي: [
    'صفاء ذهنكِ اليوم يساعدكِ على استيعاب المفاهيم الجديدة بسرعة وطرح أسئلة ذكية ومميزة في الصف.',
    'التواصل الإيجابي مع المدرسات والزميلات يضيف لنهاركِ بهجة ويجدد دافعيتكِ للتعلم والتفوق.',
    'ركّزي على هدف واحد جميل في كل فترة دراسة مع استراحات مريحة تجدد نشاطكِ وابتسامتكِ.',
    'أفكاركِ المبتكرة تلمع اليوم؛ دوّني ما يخطر ببالكِ من ملخصات وخرائط ذهنية مشرقة.',
    'يوم لطيف يجمع بين الحيوية الفكرية والاتزان والبهجة في جميع أنشطتكِ المدرسية والحياتية.',
  ],
  مائي: [
    'صفاؤكِ الذهني وتركيزكِ الهادئ يمنحانكِ قدرة جميلة على استيعاب أعمق التفاصيل في دروس اليوم.',
    'خصّصي دقائق للراحة والتأمل الجميل بعد المذاكرة، فالمزاج المشرق يضاعف جودة الحفظ والفهم.',
    'لطفكِ مع زميلاتكِ ينعكس سعادة على يومكِ الدراسي ويصنع لكِ أجواءً دافئة ومشجعة.',
    'يوم دافئ ومثمر؛ ثقي بقدراتكِ الرائعة واحتفلي بكل إنجاز جميل تحققينه اليوم.',
    'إبداعكِ في التعبير والكتابة يكون في أبهى حالاته اليوم، فاستمتعي بتطوير مواهبكِ بثقة.',
  ],
};

const DAILY_STUDY_TIPS = [
  'راجعي ملخص الدرس خلال 15 دقيقة بعد العودة من المدرسة لترسيخ المعلومات.',
  'استخدمي الألوان الهادئة لتمييز القوانين والتعاريف المهمة في دفتركِ.',
  'اشربي كمية كافية من الماء وخذي استراحة 5 دقائق كل 30 دقيقة دراسة.',
  'ابدئي بمادة تحتاج تركيزاً عالياً ثم انتقلي للمواد الأخف بالتدريج.',
  'اشرحي الفكرة التي فهمتِها لنفسكِ أو لإحدى زميلاتكِ بصوت مسموع لتثبيتها.',
  'جهّزي حقيبتكِ وكتب الغد قبل النوم لتبدئي صباحكِ الدراسي براحة ونشاط.',
];

const DAILY_LUCKY_VIBES = [
  'الهدوء والثقة بالنفس',
  'التنظيم والابتسامة الصباحية',
  'التركيز والعمل المتقن',
  'التفاؤل ومبادرة الخير',
  'التوازن بين الدراسة والراحة',
  'الإصرار على التفوق',
];

function hashDeterministicText(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function getDailyZodiacHoroscope(
  sign: ZodiacSignInfo,
  referenceDate: Date = new Date()
): DailyHoroscopeInfo {
  const dateIso = formatBirthDateIso(
    referenceDate.getFullYear(),
    referenceDate.getMonth() + 1,
    referenceDate.getDate()
  );
  const pool = DAILY_OVERVIEWS_BY_ELEMENT[sign.element];
  const seed = hashDeterministicText(`${dateIso}::${sign.key}`);
  const overview = pool[seed % pool.length];
  const studyTip = DAILY_STUDY_TIPS[(seed >>> 4) % DAILY_STUDY_TIPS.length];
  const luckyVibe = DAILY_LUCKY_VIBES[(seed >>> 8) % DAILY_LUCKY_VIBES.length];

  return {
    dateIso,
    signKey: sign.key,
    signArabicName: sign.arabicName,
    overview,
    studyTip,
    luckyVibe,
  };
}

export interface FullDailyZodiacBulletin {
  dateIso: string;
  signKey: ZodiacSignKey;
  language: 'ar' | 'en' | 'ku';
  title: string;
  paragraph: string;
  compatibility: string;
  studyAdvice: string;
  positiveFocus: string;
}

const ZODIAC_HARMONIC_MATCHES: Record<
  ZodiacSignKey,
  { best: readonly [ZodiacSignKey, ZodiacSignKey]; warm: readonly [ZodiacSignKey, ZodiacSignKey]; careful: ZodiacSignKey }
> = {
  aries: { best: ['leo', 'sagittarius'], warm: ['gemini', 'aquarius'], careful: 'cancer' },
  taurus: { best: ['virgo', 'capricorn'], warm: ['cancer', 'pisces'], careful: 'aquarius' },
  gemini: { best: ['libra', 'aquarius'], warm: ['aries', 'leo'], careful: 'pisces' },
  cancer: { best: ['scorpio', 'pisces'], warm: ['taurus', 'virgo'], careful: 'aries' },
  leo: { best: ['aries', 'sagittarius'], warm: ['gemini', 'libra'], careful: 'taurus' },
  virgo: { best: ['taurus', 'capricorn'], warm: ['cancer', 'scorpio'], careful: 'sagittarius' },
  libra: { best: ['gemini', 'aquarius'], warm: ['leo', 'sagittarius'], careful: 'capricorn' },
  scorpio: { best: ['cancer', 'pisces'], warm: ['virgo', 'capricorn'], careful: 'leo' },
  sagittarius: { best: ['aries', 'leo'], warm: ['libra', 'aquarius'], careful: 'virgo' },
  capricorn: { best: ['taurus', 'virgo'], warm: ['scorpio', 'pisces'], careful: 'libra' },
  aquarius: { best: ['gemini', 'libra'], warm: ['aries', 'sagittarius'], careful: 'scorpio' },
  pisces: { best: ['cancer', 'scorpio'], warm: ['taurus', 'capricorn'], careful: 'gemini' },
};

const SIGN_DISPLAY_BY_LANG: Record<'ar' | 'en' | 'ku', Record<ZodiacSignKey, string>> = {
  ar: {
    capricorn: 'الجدي',
    aquarius: 'الدلو',
    pisces: 'الحوت',
    aries: 'الحمل',
    taurus: 'الثور',
    gemini: 'الجوزاء',
    cancer: 'السرطان',
    leo: 'الأسد',
    virgo: 'العذراء',
    libra: 'الميزان',
    scorpio: 'العقرب',
    sagittarius: 'القوس',
  },
  en: {
    capricorn: 'Capricorn',
    aquarius: 'Aquarius',
    pisces: 'Pisces',
    aries: 'Aries',
    taurus: 'Taurus',
    gemini: 'Gemini',
    cancer: 'Cancer',
    leo: 'Leo',
    virgo: 'Virgo',
    libra: 'Libra',
    scorpio: 'Scorpio',
    sagittarius: 'Sagittarius',
  },
  ku: {
    capricorn: 'گیسک',
    aquarius: 'سەتڵ',
    pisces: 'ماسی',
    aries: 'کاوڕ',
    taurus: 'گا',
    gemini: 'دووانە',
    cancer: 'قرژاڵ',
    leo: 'شێر',
    virgo: 'فەریک',
    libra: 'تەرازوو',
    scorpio: 'دووپشک',
    sagittarius: 'کەوان',
  },
};

export function getFullDailyZodiacBulletin(
  signKey: ZodiacSignKey,
  lang: 'ar' | 'en' | 'ku',
  referenceDate: Date = new Date()
): FullDailyZodiacBulletin {
  const sign = getZodiacSignByKey(signKey) ?? ZODIAC_CATALOG.aries;
  const dateIso = formatBirthDateIso(
    referenceDate.getFullYear(),
    referenceDate.getMonth() + 1,
    referenceDate.getDate()
  );
  const seed = hashDeterministicText(`full::${dateIso}::${sign.key}::${lang}`);
  const match = ZODIAC_HARMONIC_MATCHES[sign.key];
  const names = SIGN_DISPLAY_BY_LANG[lang] ?? SIGN_DISPLAY_BY_LANG.ar;
  const best1 = names[match.best[0]];
  const best2 = names[match.best[1]];
  const warm1 = names[match.warm[0]];
  const warm2 = names[match.warm[1]];
  const careful = names[match.careful];
  const signName = names[sign.key];
  const luckyNumbers = [3, 7, 9, 11, 14, 18, 21, 24, 27];
  const luckyNum = luckyNumbers[(seed >>> 3) % luckyNumbers.length];

  if (lang === 'en') {
    const moodThemes = [
      `Today places ${signName} under dynamic, expressive skies. Emotionally, honest conversations clear up misunderstandings and bring warmth with friends and family, while your intuition picks up subtle details others miss.`,
      `A lively shift in energy makes today ideal for both personal expression and practical decisions for ${signName}. You may feel a strong desire to refresh your routine, share feelings openly, and pursue an idea that has been on your mind.`,
      `Confidence and emotional depth blend smoothly for ${signName} today. In social circles, your presence draws genuine trust, though pacing yourself during busy afternoon hours helps keep stress away and protects your focus.`,
    ];
    const luckyColors = ['Royal Blue', 'Emerald Green', 'Warm Gold', 'Pearl White', 'Soft Violet'];
    const color = luckyColors[seed % luckyColors.length];
    return {
      dateIso,
      signKey: sign.key,
      language: lang,
      title: `Daily Forecast & Compatibility for ${signName}`,
      paragraph: `${moodThemes[seed % moodThemes.length]} Financially and practically, avoid rushing into spontaneous choices and give important tasks a calm second look before evening.`,
      compatibility: `Highest harmony today: ${best1} & ${best2}. Warm friendships and easy understanding: ${warm1} & ${warm2}. Patience advised when dealing with strong viewpoints from ${careful}.`,
      studyAdvice: `Channel today’s mental momentum into your top priority subject first, then leave room in the evening for rest and meaningful conversation.`,
      positiveFocus: `Lucky color: ${color} · Lucky number: ${luckyNum}`,
    };
  }

  if (lang === 'ku') {
    const moodThemes = [
      `ئەمڕۆ ئاسۆی بورجی ${signName} پڕە لە جووڵە و گۆڕانکاری بەسوود لە لایەنی سۆزداری و کۆمەڵایەتیدا. گفتوگۆی ڕاستگۆیانە لەگەڵ هاوڕێ و کەسە نزیکەکان هەر ساردبوونەوەیەک لادەبات و دڵنیاییت پێدەبەخشێت.`,
      `وزەیەکی تازە و بیرۆکەی داهێنەرانە ڕۆژەکەت بۆ ${signName} ڕووناک دەکەنەوە. لە کاتە کۆمەڵایەتییەکاندا سەرنجڕاکێشیت بەهێزە، بەڵام باشترە بڕیارە گرنگەکان بە هێمنی بدەیت و پەلە نەکەیت.`,
      `ئەمڕۆ هەستی ناوەکی و متمانە بە خۆبوون لە ${signName} هاوسەنگ دەبن. کاتێکی گونجاوە بۆ ڕێکخستنی پلانە کەسی و داراییەکان و دوورکەوتنەوە لە فشارە بێهودەکان.`,
    ];
    const luckyColors = ['شینی شاهانە', 'سەوزی زمڕووت', 'زێڕینی گەرم', 'سپیی مرواری', 'بنەوشەیی نەرم'];
    const color = luckyColors[seed % luckyColors.length];
    return {
      dateIso,
      signKey: sign.key,
      language: lang,
      title: `پێشبینی تەواوی ئەمڕۆ و گونجانی بورجی ${signName}`,
      paragraph: `${moodThemes[seed % moodThemes.length]} لە بواری کار و خوێندن و ژیانی ڕۆژانەدا هەنگاوەکانت بە نەرمی و لەسەرخۆیی بنێ بۆ ئەوەی باشترین ئەنجام بەدەستبهێنیت.`,
      compatibility: `بەرزترین گونجان ئەمڕۆ لەگەڵ: ${best1} و ${best2}. پەیوەندی و هاوڕێتی گەرم لەگەڵ: ${warm1} و ${warm2}. لەگەڵ ${careful} ئارامگرتن و گوێگرتن پێویستە.`,
      studyAdvice: `سەرەتا کاتێکی تەرکیزکراو بدە بە گرنگترین ئەرکەکانت، پاشان کات بدە بە پشوو و پەیوەندییە دڵخۆشکەرەکان.`,
      positiveFocus: `ڕەنگی بەخت: ${color} · ژمارەی بەخت: ${luckyNum}`,
    };
  }

  const moodThemesAr = [
    `يحمل هذا اليوم لمواليد برج ${signName} طاقة حيوية واضحة على الصعيدين العاطفي والاجتماعي؛ الحوارات الصريحة تقرّب وجهات النظر وتمنحكِ دفئاً ملموساً في علاقاتكِ، مع فرصة لحسم أمر ظلّ معلقاً خلال الأيام الماضية.`,
    `تتحرك الكواكب اليوم لصالح برج ${signName} في التعبير عن المشاعر والأفكار الجريئة؛ قد تتلقين خبراً ساراً أو دعوة لطيفة من شخص قريب، مع نصيحة بعدم التسرع في القرارات العملية أو المالية قبل مراجعة التفاصيل بهدوء.`,
    `يوم يجمع بين الحدس القوي والواقعية لمواليد برج ${signName}؛ جاذبيتكِ الاجتماعية اليوم لافتة وتجذب لكِ الدعم والثقة، فاستثمري ساعات الصباح في المهام المهمة واتركي المساء للراحة وتجديد المزاج بعيداً عن الضغوط.`,
  ];
  const luckyColorsAr = ['الأزرق الملكي', 'الأخضر الزمردي', 'الذهبي الدافئ', 'الأبيض اللؤلؤي', 'البنفسجي الهادئ'];
  const colorAr = luckyColorsAr[seed % luckyColorsAr.length];

  return {
    dateIso,
    signKey: sign.key,
    language: lang,
    title: `التوقعات اليومية الكاملة وتوافقات برج ${signName}`,
    paragraph: `${moodThemesAr[seed % moodThemesAr.length]} عاطفياً وشخصياً: استمعي لصوت قلبكِ مع الحفاظ على توازنكِ المعهود، فالكلمة الطيبة اليوم تفتح لكِ أبواباً كثيرة من التفاهم والمودة.`,
    compatibility: `أعلى توافق عاطفي وودي اليوم مع: ${best1} و${best2}. انسجام جميل وتفاهم سريع مع: ${warm1} و${warm2}. يُنصح بالمرونة والصبر عند النقاش مع: ${careful}.`,
    studyAdvice: `ابدئي بأهم التزاماتكِ الدراسية واليومية في وقت مبكر، ثم امنحي نفسكِ مساحة مريحة للرفاهية والتواصل مع من تحبين.`,
    positiveFocus: `لون الحظ: ${colorAr} · رقم الحظ: ${luckyNum}`,
  };
}

export function validateBirthdayGreetingMessage(message: string): string | null {
  const trimmed = message.trim();
  if (trimmed.length < 2) {
    return 'يرجى كتابة تهنئة لطيفة من حرفين على الأقل.';
  }
  if (trimmed.length > 300) {
    return 'رسالة التهنئة يجب ألا تتجاوز 300 حرف.';
  }
  return null;
}

export interface BirthdayGreetingThread {
  root: BirthdayGreetingItem;
  replies: BirthdayGreetingItem[];
}

export function groupBirthdayGreetingsIntoThreads(
  items: readonly BirthdayGreetingItem[]
): BirthdayGreetingThread[] {
  const roots: BirthdayGreetingItem[] = [];
  const repliesByParent = new Map<string, BirthdayGreetingItem[]>();
  const knownIds = new Set(items.map((item) => item.id));

  for (const item of items) {
    const parentId = (item.parentGreetingId ?? '').trim();
    if (parentId && parentId !== item.id && knownIds.has(parentId)) {
      const bucket = repliesByParent.get(parentId);
      if (bucket) {
        bucket.push(item);
      } else {
        repliesByParent.set(parentId, [item]);
      }
    } else {
      roots.push(item);
    }
  }

  roots.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return roots.map((root) => {
    const replies = (repliesByParent.get(root.id) ?? []).slice().sort((a, b) =>
      a.createdAt.localeCompare(b.createdAt)
    );
    return { root, replies };
  });
}

export function decodeSpreadsheetTextBuffer(bytes: Uint8Array): string {
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    try {
      return new TextDecoder('utf-16le').decode(bytes);
    } catch {
      // fall through
    }
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    try {
      return new TextDecoder('utf-16be').decode(bytes);
    } catch {
      // fall through
    }
  }

  const utf8Text = new TextDecoder('utf-8').decode(bytes);
  if (utf8Text.includes('\uFFFD')) {
    try {
      return new TextDecoder('windows-1256').decode(bytes);
    } catch {
      return utf8Text;
    }
  }
  return utf8Text;
}

export type SocialContactPlatform =
  | 'whatsapp'
  | 'telegram'
  | 'facebook'
  | 'instagram'
  | 'website'
  | 'custom';

export interface SocialContactLink {
  id: string;
  platform: SocialContactPlatform;
  label: string;
  url: string;
}

export interface PublicSchoolConfig {
  id: string;
  supervisorCredit: string;
  preparerCredit: string;
  contactLinks: SocialContactLink[];
  releaseVersionCode: number;
  releaseVersionLabel: string;
  releaseTitle: string;
  releaseNotes: string;
  apkDownloadUrl: string;
  iosDownloadUrl: string;
  updatedAt: string;
}

export const PUBLIC_SCHOOL_CONFIG_DOC_ID = 'main_school';
export const PUBLIC_APP_ICON_DOC_ID = 'app_icon';

export interface AppIconConfig {
  id: 'app_icon';
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  dataBase64: string;
  iconHash: string;
  updatedByUid?: string;
  updatedAt: string;
}
export const APP_BUNDLED_RELEASE_CODE = 1;
export const APP_SEEN_RELEASE_CODE_STORAGE_KEY = 'abu_edwad_baneen_seen_release_code';

export const ALLOWED_SOCIAL_PLATFORMS: readonly SocialContactPlatform[] = [
  'whatsapp',
  'telegram',
  'facebook',
  'instagram',
  'website',
  'custom',
];

export const DEFAULT_SOCIAL_CONTACT_LINKS: readonly SocialContactLink[] = [
  {
    id: 'contact_whatsapp_default',
    platform: 'whatsapp',
    label: 'واتساب',
    url: 'https://api.whatsapp.com/send/?text&username=8hah6&type=username&app_absent=0',
  },
];

export function sanitizeHttpsSocialUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 400) return null;
  const lower = trimmed.toLowerCase();
  // Explicitly reject email/mailto and insecure protocols
  if (
    lower.startsWith('mailto:') ||
    lower.includes('/api/contact/gmail') ||
    lower.startsWith('javascript:') ||
    lower.startsWith('data:')
  ) {
    return null;
  }
  let normalized = trimmed;
  if (!/^https?:\/\//i.test(normalized)) {
    normalized = `https://${normalized}`;
  } else if (/^http:\/\//i.test(normalized)) {
    normalized = `https://${normalized.slice(7)}`;
  }
  try {
    const parsed = new URL(normalized);
    if (parsed.protocol !== 'https:' || !parsed.hostname || !parsed.hostname.includes('.')) {
      return null;
    }
    const href = parsed.toString();
    if (href.length < 10 || href.length > 400 || /\s/.test(href)) {
      return null;
    }
    return href;
  } catch {
    return null;
  }
}

export function sanitizeContactLinks(
  links: ReadonlyArray<Partial<SocialContactLink>> | null | undefined
): SocialContactLink[] {
  if (!Array.isArray(links)) return [];
  const sanitized: SocialContactLink[] = [];
  const seenIds = new Set<string>();

  for (let i = 0; i < links.length && sanitized.length < 8; i += 1) {
    const item = links[i];
    if (!item || typeof item !== 'object') continue;
    const rawPlatform = String(item.platform ?? 'custom').trim().toLowerCase() as SocialContactPlatform;
    const platform: SocialContactPlatform = ALLOWED_SOCIAL_PLATFORMS.includes(rawPlatform)
      ? rawPlatform
      : 'custom';
    const rawLabel = String(item.label ?? '').trim().slice(0, 60);
    if (!rawLabel || /email|gmail|بريد|ايميل|إيميل/i.test(rawLabel)) {
      continue;
    }
    const safeUrl = sanitizeHttpsSocialUrl(String(item.url ?? ''));
    if (!safeUrl) continue;

    let id = String(item.id ?? '')
      .trim()
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 64);
    if (!id) {
      id = `link_${platform}_${sanitized.length + 1}`;
    }
    if (seenIds.has(id)) {
      id = `${id}_${sanitized.length + 1}`;
    }
    seenIds.add(id);

    sanitized.push({
      id,
      platform,
      label: rawLabel,
      url: safeUrl,
    });
  }
  return sanitized;
}

export function getDefaultPublicSchoolConfig(): PublicSchoolConfig {
  return {
    id: PUBLIC_SCHOOL_CONFIG_DOC_ID,
    supervisorCredit: APP_SUPERVISOR_EN,
    preparerCredit: APP_PREPARED_BY_STUDENT_EN,
    contactLinks: DEFAULT_SOCIAL_CONTACT_LINKS.map((item) => ({ ...item })),
    releaseVersionCode: APP_BUNDLED_RELEASE_CODE,
    releaseVersionLabel: '1.0.0',
    releaseTitle: '',
    releaseNotes: '',
    apkDownloadUrl: '',
    iosDownloadUrl: '',
    updatedAt: '',
  };
}

export function hasValidDailyBulletinFields(
  value: unknown
): value is {
  title: string;
  paragraph: string;
  compatibility: string;
  studyAdvice: string;
  positiveFocus: string;
  dateIso: string;
  signKey: string;
  language: string;
} {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  if (typeof v.error === 'string' && v.error.trim().length > 0) return false;

  const paragraph = typeof v.paragraph === 'string' ? v.paragraph.trim() : '';
  const compatibility = typeof v.compatibility === 'string' ? v.compatibility.trim() : '';
  const studyAdvice = typeof v.studyAdvice === 'string' ? v.studyAdvice.trim() : '';
  const positiveFocus = typeof v.positiveFocus === 'string' ? v.positiveFocus.trim() : '';

  if (!paragraph || paragraph.includes('<!doctype') || paragraph.includes('<html')) return false;
  if (paragraph.length < 15 || compatibility.length < 8 || studyAdvice.length < 6 || positiveFocus.length < 3) {
    return false;
  }
  return true;
}

export interface PublicReleaseEvalInput {
  bundledReleaseCode: number;
  seenReleaseCode: number | null;
  remoteReleaseCode: number;
}

export interface PublicReleaseEvalResult {
  hasUpdate: boolean;
  nextBaselineCodeToPersist: number | null;
}

export function evaluatePublicReleaseUpdate(
  input: PublicReleaseEvalInput
): PublicReleaseEvalResult {
  const remote = Number.isFinite(input.remoteReleaseCode) ? Math.floor(input.remoteReleaseCode) : 1;
  const bundled = Number.isFinite(input.bundledReleaseCode) ? Math.floor(input.bundledReleaseCode) : 1;
  const seen =
    input.seenReleaseCode !== null && Number.isFinite(input.seenReleaseCode)
      ? Math.floor(input.seenReleaseCode)
      : null;

  const baseline = Math.max(bundled, seen ?? bundled);
  if (remote > baseline) {
    return {
      hasUpdate: true,
      nextBaselineCodeToPersist: null,
    };
  }

  return {
    hasUpdate: false,
    nextBaselineCodeToPersist: seen === null || seen < bundled ? bundled : null,
  };
}

export function formatStudentFacingContactLabel(
  contact: { subjects?: readonly string[] | null } | null | undefined,
  lang: 'ar' | 'en' | 'ku' = 'ar'
): string {
  const cleanSubjects = Array.isArray(contact?.subjects)
    ? contact.subjects.map((s) => String(s || '').trim()).filter(Boolean)
    : [];

  if (cleanSubjects.length > 0) {
    if (lang === 'en') {
      return `Subject Teacher — ${cleanSubjects.join(', ')}`;
    }
    if (lang === 'ku') {
      return `مامۆستای وانە — ${cleanSubjects.join('، ')}`;
    }
    return `مدرس المادة — ${cleanSubjects.join('، ')}`;
  }

  if (lang === 'en') return 'School Administration';
  if (lang === 'ku') return 'کارگێڕی قوتابخانە';
  return 'إدارة المدرسة';
}

export function formatStudentFacingThreadLabel(
  matchedContact: { subjects?: readonly string[] | null } | null | undefined,
  fallbackSubject: string | null | undefined,
  lang: 'ar' | 'en' | 'ku' = 'ar'
): string {
  if (matchedContact) {
    return formatStudentFacingContactLabel(matchedContact, lang);
  }
  const cleanFallbackSubject = String(fallbackSubject ?? '').trim();
  if (cleanFallbackSubject) {
    return formatStudentFacingContactLabel({ subjects: [cleanFallbackSubject] }, lang);
  }
  return formatStudentFacingContactLabel({ subjects: [] }, lang);
}

// ---------- Direct In-App APK / IPA & GitHub Releases OTA Helpers ----------

export const CANONICAL_GITHUB_REPO = '88hussein66-oss/bawabat-almutafaweqat';
export const CANONICAL_ANDROID_APK_ASSET = 'BawabatAlMutafaweqat-android.apk';
export const CANONICAL_IOS_IPA_ASSET = 'BawabatAlMutafaweqat-ios.ipa';
export const CANONICAL_RELEASE_MANIFEST_ASSET = 'app-release.json';
export const CANONICAL_IOS_PLIST_ASSET = 'ios-manifest.plist';

export interface GithubReleaseAssetUrls {
  repoSlug: string;
  apiLatestUrl: string;
  releaseJsonUrl: string;
  apkUrl: string;
  ipaUrl: string;
  iosPlistUrl: string;
  releasesPageUrl: string;
}

export interface GithubReleaseMetadata {
  versionCode: number;
  versionName: string;
  releaseTitle: string;
  releaseNotes: string;
  apkUrl: string;
  fallbackApkUrl?: string;
  apkSigningSha256?: string;
  ipaUrl: string;
  iosPlistUrl: string;
  iosSigned: boolean;
  publishedAt: string;
}

export function normalizeSha256Fingerprint(raw: string | null | undefined): string {
  if (!raw || typeof raw !== 'string') return '';
  const clean = raw.replace(/[^0-9a-f]/gi, '').toLowerCase();
  return /^[0-9a-f]{64}$/.test(clean) ? clean : '';
}

export function formatShortCertFingerprint(sha256: string | null | undefined): string {
  const clean = normalizeSha256Fingerprint(sha256);
  if (!clean) return '';
  return `${clean.slice(0, 8)}…${clean.slice(-8)}`.toUpperCase();
}

export interface ApkSignatureConflictInfo {
  hasConflict: boolean;
  installedShort: string;
  incomingShort: string;
}

export function detectApkSignatureConflict(input: {
  installedCertSha256?: string | null;
  incomingCertSha256?: string | null;
}): ApkSignatureConflictInfo {
  const installed = normalizeSha256Fingerprint(input.installedCertSha256);
  const incoming = normalizeSha256Fingerprint(input.incomingCertSha256);
  if (!installed || !incoming) {
    return {
      hasConflict: false,
      installedShort: installed ? formatShortCertFingerprint(installed) : '',
      incomingShort: incoming ? formatShortCertFingerprint(incoming) : '',
    };
  }
  return {
    hasConflict: installed !== incoming,
    installedShort: formatShortCertFingerprint(installed),
    incomingShort: formatShortCertFingerprint(incoming),
  };
}

export function normalizeGithubRepoSlug(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  let cleaned = raw.trim();
  if (!cleaned || cleaned.length > 240) return null;

  // Accept "https://github.com/owner/repo/..." or "git@github.com:owner/repo.git"
  const httpsMatch = /^https?:\/\/(?:api\.)?github\.com\/(?:repos\/)?([A-Za-z0-9._-]+)\/([A-Za-z0-9._-]+?)(?:\.git)?(?:[/?#].*)?$/i.exec(cleaned);
  if (httpsMatch) {
    cleaned = `${httpsMatch[1]}/${httpsMatch[2]}`;
  } else {
    const sshMatch = /^git@github\.com:([A-Za-z0-9._-]+)\/([A-Za-z0-9._-]+?)(?:\.git)?$/i.exec(cleaned);
    if (sshMatch) {
      cleaned = `${sshMatch[1]}/${sshMatch[2]}`;
    }
  }

  cleaned = cleaned.replace(/^\/+|\/+$/g, '').replace(/\.git$/i, '');
  const parts = cleaned.split('/');
  if (parts.length !== 2) return null;
  const [owner, repo] = parts;
  if (
    !/^[A-Za-z0-9._-]{1,100}$/.test(owner) ||
    !/^[A-Za-z0-9._-]{1,100}$/.test(repo) ||
    owner === '.' ||
    owner === '..' ||
    repo === '.' ||
    repo === '..'
  ) {
    return null;
  }
  return `${owner}/${repo}`;
}

export function buildGithubReleaseAssetUrls(
  rawRepoSlug: string | null | undefined
): GithubReleaseAssetUrls | null {
  const repoSlug = normalizeGithubRepoSlug(rawRepoSlug);
  if (!repoSlug) return null;
  const baseDownload = `https://github.com/${repoSlug}/releases/latest/download`;
  return {
    repoSlug,
    apiLatestUrl: `https://api.github.com/repos/${repoSlug}/releases/latest`,
    releaseJsonUrl: `${baseDownload}/${CANONICAL_RELEASE_MANIFEST_ASSET}`,
    apkUrl: `${baseDownload}/${CANONICAL_ANDROID_APK_ASSET}`,
    ipaUrl: `${baseDownload}/${CANONICAL_IOS_IPA_ASSET}`,
    iosPlistUrl: `${baseDownload}/${CANONICAL_IOS_PLIST_ASSET}`,
    releasesPageUrl: `https://github.com/${repoSlug}/releases/latest`,
  };
}

export function extractGithubRepoFromUrls(
  ...urls: Array<string | null | undefined>
): string | null {
  for (const candidate of urls) {
    if (!candidate || typeof candidate !== 'string') continue;
    const trimmed = candidate.trim();
    if (!trimmed) continue;
    if (/^(https?:\/\/(?:api\.)?github\.com\/|git@github\.com:)/i.test(trimmed) || /^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/.test(trimmed)) {
      const slug = normalizeGithubRepoSlug(trimmed);
      if (slug) return slug;
    }
  }
  return null;
}

export function parseVersionCodeFromString(raw: string | null | undefined): number | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const dotted = /(\d+)\.(\d+)\.(\d+)/.exec(trimmed);
  if (dotted) {
    const patch = Number(dotted[3]);
    if (Number.isInteger(patch) && patch >= 1) return patch;
  }
  const trailing = /(\d+)(?!.*\d)/.exec(trimmed);
  if (trailing) {
    const num = Number(trailing[1]);
    if (Number.isInteger(num) && num >= 1) return num;
  }
  return null;
}

export function parseGithubReleasePayload(raw: unknown): GithubReleaseMetadata | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;

  // Case 1: app-release.json manifest published by GitHub Actions
  if (typeof obj.versionCode === 'number' && Number.isFinite(obj.versionCode) && obj.versionCode >= 1) {
    const versionCode = Math.floor(obj.versionCode);
    const versionName =
      typeof obj.versionName === 'string' && obj.versionName.trim()
        ? obj.versionName.trim().slice(0, 40)
        : `1.0.${versionCode}`;
    const apkUrl =
      typeof obj.apkUrl === 'string' ? sanitizeHttpsSocialUrl(obj.apkUrl) ?? '' : '';
    const fallbackApkUrl =
      typeof obj.fallbackApkUrl === 'string' ? sanitizeHttpsSocialUrl(obj.fallbackApkUrl) ?? '' : '';
    const apkSigningSha256 =
      typeof obj.apkSigningSha256 === 'string'
        ? normalizeSha256Fingerprint(obj.apkSigningSha256)
        : '';
    const ipaUrl =
      typeof obj.ipaUrl === 'string' ? sanitizeHttpsSocialUrl(obj.ipaUrl) ?? '' : '';
    const iosPlistUrl =
      typeof obj.iosPlistUrl === 'string' ? sanitizeHttpsSocialUrl(obj.iosPlistUrl) ?? '' : '';
    return {
      versionCode,
      versionName,
      releaseTitle:
        typeof obj.releaseTitle === 'string' ? obj.releaseTitle.trim().slice(0, 120) : '',
      releaseNotes:
        typeof obj.releaseNotes === 'string' ? obj.releaseNotes.trim().slice(0, 600) : '',
      apkUrl,
      ...(fallbackApkUrl ? { fallbackApkUrl } : {}),
      ...(apkSigningSha256 ? { apkSigningSha256 } : {}),
      ipaUrl,
      iosPlistUrl,
      iosSigned: Boolean(obj.iosSigned),
      publishedAt: typeof obj.publishedAt === 'string' ? obj.publishedAt : '',
    };
  }

  // Case 2: GitHub REST API /releases/latest JSON
  const tagName = typeof obj.tag_name === 'string' ? obj.tag_name.trim() : '';
  const releaseName = typeof obj.name === 'string' ? obj.name.trim() : '';
  const assetsRaw = Array.isArray(obj.assets) ? obj.assets : [];
  let apkUrl = '';
  let ipaUrl = '';
  let iosPlistUrl = '';
  for (const item of assetsRaw) {
    if (!item || typeof item !== 'object') continue;
    const asset = item as Record<string, unknown>;
    const name = typeof asset.name === 'string' ? asset.name.toLowerCase() : '';
    const dlUrl =
      typeof asset.browser_download_url === 'string'
        ? sanitizeHttpsSocialUrl(asset.browser_download_url) ?? ''
        : '';
    if (!dlUrl) continue;
    if (name.endsWith('.apk') && !apkUrl) {
      apkUrl = dlUrl;
    } else if (name.endsWith('.ipa') && !ipaUrl) {
      ipaUrl = dlUrl;
    } else if (name.endsWith('.plist') && !iosPlistUrl) {
      iosPlistUrl = dlUrl;
    }
  }

  const parsedCode =
    parseVersionCodeFromString(tagName) ??
    parseVersionCodeFromString(releaseName) ??
    (apkUrl || ipaUrl ? 1 : null);

  if (!parsedCode || (!apkUrl && !ipaUrl)) return null;

  return {
    versionCode: parsedCode,
    versionName: releaseName || tagName.replace(/^v/i, '') || `1.0.${parsedCode}`,
    releaseTitle: releaseName.slice(0, 120),
    releaseNotes: typeof obj.body === 'string' ? obj.body.trim().slice(0, 600) : '',
    apkUrl,
    ipaUrl,
    iosPlistUrl,
    iosSigned: Boolean(iosPlistUrl),
    publishedAt: typeof obj.published_at === 'string' ? obj.published_at : '',
  };
}

export interface EffectiveReleaseResolutionInput {
  platform: 'android' | 'ios' | 'web';
  installedNativeVersionCode: number | null;
  nativeInfoReady?: boolean;
  bundledReleaseCode: number;
  seenReleaseCode: number | null;
  publicConfig: Pick<
    PublicSchoolConfig,
    | 'releaseVersionCode'
    | 'releaseVersionLabel'
    | 'releaseTitle'
    | 'releaseNotes'
    | 'apkDownloadUrl'
    | 'iosDownloadUrl'
  >;
  githubRelease: GithubReleaseMetadata | null;
  repoUrls: GithubReleaseAssetUrls | null;
}

export interface EffectiveReleaseResolution {
  hasUpdate: boolean;
  hasBinaryUpdate: boolean;
  hasDataUpdate: boolean;
  nextVersionLabel: string | null;
  releaseTitle: string | null;
  releaseNotes: string | null;
  apkUrl: string | null;
  apkSigningSha256: string | null;
  ipaUrl: string | null;
  iosPlistUrl: string | null;
  iosSigned: boolean;
  nextBaselineCodeToPersist: number | null;
  targetNativeVersionCode: number | null;
}

export function isAiStudioPreviewHostUrl(rawUrl: string | null | undefined): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl.trim());
    return /^ais-dev-[a-z0-9-]+\.(?:[a-z0-9-]+\.)*run\.app$/i.test(parsed.hostname);
  } catch {
    return false;
  }
}

export function resolveEffectiveReleaseUpdate(
  input: EffectiveReleaseResolutionInput
): EffectiveReleaseResolution {
  const cloudEval = evaluatePublicReleaseUpdate({
    bundledReleaseCode: input.bundledReleaseCode,
    seenReleaseCode: input.seenReleaseCode,
    remoteReleaseCode: input.publicConfig.releaseVersionCode,
  });

  const installedCode =
    input.installedNativeVersionCode !== null &&
    Number.isFinite(input.installedNativeVersionCode) &&
    input.installedNativeVersionCode >= 1
      ? Math.floor(input.installedNativeVersionCode)
      : input.bundledReleaseCode;

  // On native apps, wait until PackageManager reports the real installed versionCode
  // so we never flash the Update dialog on launch when the newest version is already installed.
  if (input.platform !== 'web' && input.nativeInfoReady === false) {
    return {
      hasUpdate: false,
      hasBinaryUpdate: false,
      hasDataUpdate: false,
      nextVersionLabel: null,
      releaseTitle: null,
      releaseNotes: null,
      apkUrl: null,
      apkSigningSha256: null,
      ipaUrl: null,
      iosPlistUrl: null,
      iosSigned: false,
      nextBaselineCodeToPersist: null,
      targetNativeVersionCode: null,
    };
  }

  const gh = input.githubRelease;
  const apkUrl =
    gh?.apkUrl ||
    sanitizeHttpsSocialUrl(input.publicConfig.apkDownloadUrl) ||
    input.repoUrls?.apkUrl ||
    null;
  const ipaUrl =
    gh?.ipaUrl ||
    sanitizeHttpsSocialUrl(input.publicConfig.iosDownloadUrl) ||
    input.repoUrls?.ipaUrl ||
    null;
  const iosPlistUrl = gh?.iosPlistUrl || input.repoUrls?.iosPlistUrl || null;
  const iosSigned = Boolean(gh?.iosSigned);

  const platformPkgUrl = input.platform === 'ios' ? ipaUrl || iosPlistUrl : apkUrl;

  const githubHasNewerBinary =
    input.platform !== 'web' &&
    Boolean(gh) &&
    (gh?.versionCode ?? 0) > installedCode &&
    Boolean(platformPkgUrl);

  const parsedCloudVersionCode = parseVersionCodeFromString(input.publicConfig.releaseVersionLabel);
  const cloudEffectiveCode = Math.max(
    Number.isFinite(input.publicConfig.releaseVersionCode)
      ? Math.floor(input.publicConfig.releaseVersionCode)
      : 0,
    parsedCloudVersionCode ?? 0
  );

  // Only treat cloud config as a native package update if NO newer/equal GitHub release
  // disagrees with it AND the target version code is strictly higher than the installed app.
  // Never suppress a pending native binary update using web localStorage seenReleaseCode.
  const cloudHasNewerPackage =
    input.platform !== 'web' &&
    !gh &&
    cloudEffectiveCode > installedCode &&
    Boolean(platformPkgUrl);

  const hasBinaryUpdate = githubHasNewerBinary || cloudHasNewerPackage;
  const hasDataUpdate = cloudEval.hasUpdate;
  // On native apps, ONLY show the app update dialog when a strictly newer binary package exists.
  // Never show an update prompt for the same version or when installed app is newer/equal.
  const hasUpdate = input.platform !== 'web' ? hasBinaryUpdate : cloudEval.hasUpdate;

  let nextVersionLabel: string | null = null;
  if (githubHasNewerBinary && gh?.versionName) {
    nextVersionLabel = gh.versionName;
  } else if (cloudHasNewerPackage && input.publicConfig.releaseVersionLabel) {
    nextVersionLabel = input.publicConfig.releaseVersionLabel;
  } else if (input.platform === 'web' && cloudEval.hasUpdate && input.publicConfig.releaseVersionLabel) {
    nextVersionLabel = input.publicConfig.releaseVersionLabel;
  }

  const releaseTitle =
    (cloudEval.hasUpdate ? input.publicConfig.releaseTitle : '') ||
    gh?.releaseTitle ||
    input.publicConfig.releaseTitle ||
    null;

  const releaseNotes =
    (cloudEval.hasUpdate ? input.publicConfig.releaseNotes : '') ||
    gh?.releaseNotes ||
    input.publicConfig.releaseNotes ||
    null;

  const targetNativeVersionCode = githubHasNewerBinary
    ? gh?.versionCode ?? null
    : cloudHasNewerPackage
    ? cloudEffectiveCode
    : null;

  // When native app is already up-to-date, persist installedCode so stale localStorage baselines never re-trigger prompts.
  const nextBaselineCodeToPersist =
    input.platform !== 'web' && !hasBinaryUpdate && (input.seenReleaseCode === null || input.seenReleaseCode < installedCode)
      ? Math.max(installedCode, input.bundledReleaseCode)
      : cloudEval.nextBaselineCodeToPersist;

  return {
    hasUpdate,
    hasBinaryUpdate,
    hasDataUpdate,
    nextVersionLabel,
    releaseTitle,
    releaseNotes,
    apkUrl,
    apkSigningSha256: gh?.apkSigningSha256 ? normalizeSha256Fingerprint(gh.apkSigningSha256) : null,
    ipaUrl,
    iosPlistUrl,
    iosSigned,
    nextBaselineCodeToPersist,
    targetNativeVersionCode,
  };
}

export interface ReleaseCandidateMeta {
  versionCode: number;
  versionName: string;
  releaseTitle: string;
  releaseNotes: string;
  apkUrl: string;
  fallbackApkUrl?: string;
  apkSigningSha256?: string;
  ipaUrl?: string;
  iosPlistUrl?: string;
  iosSigned?: boolean;
  publishedAt: string;
  source: 'uploaded' | 'github';
  sizeBytes?: number;
}

export function pickPreferredReleaseCandidate(
  uploaded: ReleaseCandidateMeta | null,
  github: ReleaseCandidateMeta | null
): ReleaseCandidateMeta | null {
  if (!uploaded && !github) return null;
  if (uploaded && !github) return uploaded;
  if (!uploaded && github) return github;
  const u = uploaded as ReleaseCandidateMeta;
  const g = github as ReleaseCandidateMeta;
  // Always choose the strictly higher versionCode; prefer direct uploaded package on tie
  if (u.versionCode >= g.versionCode) {
    return {
      ...u,
      fallbackApkUrl: u.fallbackApkUrl || g.apkUrl || undefined,
      ipaUrl: u.ipaUrl || g.ipaUrl || '',
      iosPlistUrl: u.iosPlistUrl || g.iosPlistUrl || '',
      iosSigned: Boolean(u.iosSigned || g.iosSigned),
    };
  }
  return {
    ...g,
    fallbackApkUrl: g.fallbackApkUrl || u.apkUrl || undefined,
  };
}

export function isValidZipApkHeaderBytes(bytes: Uint8Array | Buffer | number[]): boolean {
  return bytes.length >= 2 && bytes[0] === 0x50 && bytes[1] === 0x4b;
}

export type StudentTargetTab =
  | 'profile'
  | 'grades'
  | 'schedule'
  | 'exams'
  | 'notices'
  | 'files'
  | 'messages';

export type StudentNotificationAlertType =
  | 'notice'
  | 'grade'
  | 'schedule'
  | 'exam'
  | 'file'
  | 'message'
  | 'birthday'
  | 'update';

export const VALID_STUDENT_TARGET_TABS: readonly StudentTargetTab[] = [
  'profile',
  'grades',
  'schedule',
  'exams',
  'notices',
  'files',
  'messages',
];

export function isValidStudentTargetTab(value: unknown): value is StudentTargetTab {
  return typeof value === 'string' && VALID_STUDENT_TARGET_TABS.includes(value as StudentTargetTab);
}

export interface StudentNotificationAlert {
  id: string;
  type: StudentNotificationAlertType;
  title: string;
  message: string;
  targetTab: StudentTargetTab;
  createdAt: string;
}

export interface StudentNotificationSnapshot {
  studentId: string;
  unreadNoticeIds: string[];
  gradeSignatures: Record<string, string>;
  scheduleSignatures: Record<string, string>;
  scheduleImageIds: string[];
  examSignatures?: Record<string, string>;
  fileSignatures?: Record<string, string>;
  unreadMessageIds?: string[];
  birthdayGreetingIds?: string[];
}

export interface StudentNotificationInput {
  student: Pick<StudentProfile, 'id'> & { linkedUid?: string | null };
  grades: GradeRecord[];
  weeklySchedule: WeeklyScheduleItem[];
  scheduleImages?: ScheduleImageItem[];
  notices: NoticeItem[];
  examSchedule?: ExamScheduleItem[];
  files?: SchoolFileItem[];
  directMessages?: DirectMessageItem[];
  birthdayGreetings?: BirthdayGreetingItem[];
}

export function detectNewStudentNotifications(
  prevSnapshot: StudentNotificationSnapshot | null,
  nextPortal: StudentNotificationInput,
  nowIso: string = new Date().toISOString()
): { nextSnapshot: StudentNotificationSnapshot; alerts: StudentNotificationAlert[] } {
  const studentId = nextPortal.student.id;
  const studentUid = nextPortal.student.linkedUid ?? '';
  const unreadNotices = (nextPortal.notices ?? []).filter((n) => !n.isRead && !n.hiddenByStudent);
  const ownGrades = (nextPortal.grades ?? []).filter(
    (g) => !g.studentId || g.studentId === studentId
  );
  const scheduleItems = nextPortal.weeklySchedule ?? [];
  const scheduleImages = nextPortal.scheduleImages ?? [];
  const examItems = (nextPortal.examSchedule ?? []).filter(
    (e) => !e.studentId || e.studentId === studentId
  );
  const fileItems = nextPortal.files ?? [];
  const unreadAdminMessages = (nextPortal.directMessages ?? []).filter(
    (m) => m.senderRole === 'admin' && !m.isReadByStudent && !m.hiddenByStudent
  );
  const incomingBirthdayGreetings = (nextPortal.birthdayGreetings ?? []).filter(
    (g) =>
      (!g.targetStudentId || g.targetStudentId === studentId) &&
      (g.senderRole === 'admin' || !studentUid || g.senderUid !== studentUid)
  );

  const gradeSignatures: Record<string, string> = {};
  for (const g of ownGrades) {
    gradeSignatures[g.id] = [
      g.subject,
      String(g.score),
      String(g.maxScore),
      g.term,
      g.teacherNote,
      g.updatedAt,
    ].join('|');
  }

  const scheduleSignatures: Record<string, string> = {};
  for (const s of scheduleItems) {
    scheduleSignatures[s.id] = [
      s.dayOfWeek,
      String(s.periodOrder),
      s.startTime,
      s.endTime,
      s.subject,
      s.teacherName,
      s.room,
    ].join('|');
  }

  const examSignatures: Record<string, string> = {};
  for (const ex of examItems) {
    examSignatures[ex.id] = [
      ex.subject,
      ex.examDate,
      ex.examTime,
      ex.hall,
      ex.syllabus,
    ].join('|');
  }

  const fileSignatures: Record<string, string> = {};
  for (const f of fileItems) {
    fileSignatures[f.id] = [
      f.title,
      f.originalName,
      String(f.fileSize),
      f.createdAt,
    ].join('|');
  }

  const nextSnapshot: StudentNotificationSnapshot = {
    studentId,
    unreadNoticeIds: unreadNotices.map((n) => n.id),
    gradeSignatures,
    scheduleSignatures,
    scheduleImageIds: scheduleImages.map((img) => img.id),
    ...(nextPortal.examSchedule !== undefined
      ? { examSignatures }
      : prevSnapshot?.examSignatures !== undefined
      ? { examSignatures: prevSnapshot.examSignatures }
      : {}),
    ...(nextPortal.files !== undefined
      ? { fileSignatures }
      : prevSnapshot?.fileSignatures !== undefined
      ? { fileSignatures: prevSnapshot.fileSignatures }
      : {}),
    ...(nextPortal.directMessages !== undefined
      ? { unreadMessageIds: unreadAdminMessages.map((m) => m.id) }
      : prevSnapshot?.unreadMessageIds !== undefined
      ? { unreadMessageIds: prevSnapshot.unreadMessageIds }
      : {}),
    ...(nextPortal.birthdayGreetings !== undefined
      ? { birthdayGreetingIds: incomingBirthdayGreetings.map((g) => g.id) }
      : prevSnapshot?.birthdayGreetingIds !== undefined
      ? { birthdayGreetingIds: prevSnapshot.birthdayGreetingIds }
      : {}),
  };

  if (!prevSnapshot || prevSnapshot.studentId !== studentId) {
    return { nextSnapshot, alerts: [] };
  }

  const alerts: StudentNotificationAlert[] = [];
  const prevUnreadNoticeSet = new Set(prevSnapshot.unreadNoticeIds);
  const prevScheduleImageSet = new Set(prevSnapshot.scheduleImageIds);

  for (const n of unreadNotices) {
    if (!prevUnreadNoticeSet.has(n.id)) {
      alerts.push({
        id: `notice:${n.id}`,
        type: 'notice',
        title: 'تبليغ جديد من الإدارة',
        message: (n.title || n.body || 'وصل تبليغ جديد إلى حسابكِ').trim(),
        targetTab: 'notices',
        createdAt: n.createdAt || nowIso,
      });
    }
  }

  for (const g of ownGrades) {
    const prevSig = prevSnapshot.gradeSignatures[g.id];
    const nextSig = gradeSignatures[g.id];
    if (prevSig === undefined) {
      alerts.push({
        id: `grade:new:${g.id}:${nextSig}`,
        type: 'grade',
        title: 'تمت إضافة درجة جديدة',
        message: `${g.subject} — ${g.score}/${g.maxScore}`,
        targetTab: 'grades',
        createdAt: g.updatedAt || nowIso,
      });
    } else if (prevSig !== nextSig) {
      alerts.push({
        id: `grade:upd:${g.id}:${nextSig}`,
        type: 'grade',
        title: 'تم تحديث درجة دراسية',
        message: `${g.subject} — ${g.score}/${g.maxScore}`,
        targetTab: 'grades',
        createdAt: g.updatedAt || nowIso,
      });
    }
  }

  for (const s of scheduleItems) {
    const prevSig = prevSnapshot.scheduleSignatures[s.id];
    const nextSig = scheduleSignatures[s.id];
    if (prevSig === undefined) {
      alerts.push({
        id: `schedule:new:${s.id}:${nextSig}`,
        type: 'schedule',
        title: 'تمت إضافة حصة في الجدول',
        message: `${s.subject} · ${s.dayOfWeek}`,
        targetTab: 'schedule',
        createdAt: nowIso,
      });
    } else if (prevSig !== nextSig) {
      alerts.push({
        id: `schedule:upd:${s.id}:${nextSig}`,
        type: 'schedule',
        title: 'تم تحديث الجدول الدراسي',
        message: `${s.subject} · ${s.dayOfWeek}`,
        targetTab: 'schedule',
        createdAt: nowIso,
      });
    }
  }

  for (const img of scheduleImages) {
    if (!prevScheduleImageSet.has(img.id)) {
      alerts.push({
        id: `schedule-img:${img.id}`,
        type: 'schedule',
        title: 'تمت إضافة صورة جدول جديدة',
        message: (img.title || img.originalName || 'جدول دراسي جديد').trim(),
        targetTab: 'schedule',
        createdAt: img.createdAt || nowIso,
      });
    }
  }

  if (prevSnapshot.examSignatures) {
    for (const ex of examItems) {
      const prevSig = prevSnapshot.examSignatures[ex.id];
      const nextSig = examSignatures[ex.id];
      if (prevSig === undefined) {
        alerts.push({
          id: `exam:new:${ex.id}:${nextSig}`,
          type: 'exam',
          title: 'تمت إضافة موعد امتحان جديد',
          message: `${ex.subject} · ${ex.examDate}${ex.examTime ? ` (${ex.examTime})` : ''}`,
          targetTab: 'exams',
          createdAt: nowIso,
        });
      } else if (prevSig !== nextSig) {
        alerts.push({
          id: `exam:upd:${ex.id}:${nextSig}`,
          type: 'exam',
          title: 'تم تحديث موعد امتحان',
          message: `${ex.subject} · ${ex.examDate}${ex.examTime ? ` (${ex.examTime})` : ''}`,
          targetTab: 'exams',
          createdAt: nowIso,
        });
      }
    }
  }

  if (prevSnapshot.fileSignatures) {
    for (const f of fileItems) {
      const prevSig = prevSnapshot.fileSignatures[f.id];
      const nextSig = fileSignatures[f.id];
      if (prevSig === undefined || prevSig !== nextSig) {
        alerts.push({
          id: `file:${f.id}:${nextSig}`,
          type: 'file',
          title: 'تمت إضافة ملف تعليمي جديد',
          message: (f.title || f.originalName || 'ملف دراسي جديد').trim(),
          targetTab: 'files',
          createdAt: f.createdAt || nowIso,
        });
      }
    }
  }

  if (prevSnapshot.unreadMessageIds) {
    const prevMsgSet = new Set(prevSnapshot.unreadMessageIds);
    for (const m of unreadAdminMessages) {
      if (!prevMsgSet.has(m.id)) {
        const preview = m.body.trim().slice(0, 72);
        alerts.push({
          id: `message:${m.id}`,
          type: 'message',
          title: `رد جديد من ${m.recipientAdminName || 'الإدارة'}`,
          message: m.subject ? `${m.subject} — ${preview}` : preview || 'وصلت رسالة جديدة إليكِ',
          targetTab: 'messages',
          createdAt: m.createdAt || nowIso,
        });
      }
    }
  }

  if (prevSnapshot.birthdayGreetingIds) {
    const prevGreetingSet = new Set(prevSnapshot.birthdayGreetingIds);
    for (const g of incomingBirthdayGreetings) {
      if (!prevGreetingSet.has(g.id)) {
        alerts.push({
          id: `birthday:${g.id}`,
          type: 'birthday',
          title: 'تهنئة جديدة بمناسبة عيد ميلادكِ',
          message: `${g.senderName}: ${g.message.trim().slice(0, 72)}`,
          targetTab: 'profile',
          createdAt: g.createdAt || nowIso,
        });
      }
    }
  }

  return { nextSnapshot, alerts };
}

export function buildPendingAppUpdateNotification(input: {
  hasUpdate: boolean;
  targetVersionCode: number | null;
  nextVersionLabel: string | null;
  releaseTitle: string | null;
  releaseNotes: string | null;
  lastNotifiedKey: string | null;
}): {
  versionKey: string | null;
  shouldNotify: boolean;
  alert: StudentNotificationAlert | null;
} {
  if (!input.hasUpdate) {
    return { versionKey: null, shouldNotify: false, alert: null };
  }
  const codePart =
    typeof input.targetVersionCode === 'number' && input.targetVersionCode >= 1
      ? `vcode_${input.targetVersionCode}`
      : '';
  const labelPart = (input.nextVersionLabel || '').trim();
  const versionKey = codePart || labelPart || 'latest';
  if (input.lastNotifiedKey === versionKey) {
    return { versionKey, shouldNotify: false, alert: null };
  }
  const versionText = labelPart ? ` (${labelPart})` : '';
  return {
    versionKey,
    shouldNotify: true,
    alert: {
      id: `app_update:${versionKey}`,
      type: 'update',
      title: `${input.releaseTitle || 'يتوفر إصدار أحدث من بوابة المتفوقات'}${versionText}`,
      message:
        input.releaseNotes ||
        'اضغطي لتنزيل التحديث وتثبيته مباشرة داخل التطبيق دون الحاجة إلى المتصفح.',
      targetTab: 'profile',
      createdAt: new Date().toISOString(),
    },
  };
}

export const STUDENT_NOTIFICATION_SNAPSHOT_STORAGE_PREFIX =
  'mutafawiqat_student_notif_snapshot_v1:';

export function parseStudentNotificationSnapshot(
  raw: string | null | undefined,
  expectedStudentId: string
): StudentNotificationSnapshot | null {
  if (!raw || !expectedStudentId) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<StudentNotificationSnapshot>;
    if (!parsed || typeof parsed !== 'object') return null;
    if (parsed.studentId !== expectedStudentId) return null;
    const unreadNoticeIds = Array.isArray(parsed.unreadNoticeIds)
      ? parsed.unreadNoticeIds.filter((id): id is string => typeof id === 'string').slice(0, 300)
      : [];
    const scheduleImageIds = Array.isArray(parsed.scheduleImageIds)
      ? parsed.scheduleImageIds.filter((id): id is string => typeof id === 'string').slice(0, 200)
      : [];
    const normalizeRecord = (value: unknown): Record<string, string> => {
      if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
      const out: Record<string, string> = {};
      for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
        if (typeof k === 'string' && typeof v === 'string') {
          out[k] = v;
        }
      }
      return out;
    };
    const result: StudentNotificationSnapshot = {
      studentId: expectedStudentId,
      unreadNoticeIds,
      gradeSignatures: normalizeRecord(parsed.gradeSignatures),
      scheduleSignatures: normalizeRecord(parsed.scheduleSignatures),
      scheduleImageIds,
    };
    if (parsed.examSignatures !== undefined) {
      result.examSignatures = normalizeRecord(parsed.examSignatures);
    }
    if (parsed.fileSignatures !== undefined) {
      result.fileSignatures = normalizeRecord(parsed.fileSignatures);
    }
    if (Array.isArray(parsed.unreadMessageIds)) {
      result.unreadMessageIds = parsed.unreadMessageIds
        .filter((id): id is string => typeof id === 'string')
        .slice(0, 300);
    }
    if (Array.isArray(parsed.birthdayGreetingIds)) {
      result.birthdayGreetingIds = parsed.birthdayGreetingIds
        .filter((id): id is string => typeof id === 'string')
        .slice(0, 300);
    }
    return result;
  } catch {
    return null;
  }
}

export function serializeStudentNotificationSnapshot(
  snapshot: StudentNotificationSnapshot
): string {
  const payload: Record<string, unknown> = {
    studentId: snapshot.studentId,
    unreadNoticeIds: snapshot.unreadNoticeIds.slice(0, 300),
    gradeSignatures: snapshot.gradeSignatures,
    scheduleSignatures: snapshot.scheduleSignatures,
    scheduleImageIds: snapshot.scheduleImageIds.slice(0, 200),
  };
  if (snapshot.examSignatures !== undefined) {
    payload.examSignatures = snapshot.examSignatures;
  }
  if (snapshot.fileSignatures !== undefined) {
    payload.fileSignatures = snapshot.fileSignatures;
  }
  if (snapshot.unreadMessageIds !== undefined) {
    payload.unreadMessageIds = snapshot.unreadMessageIds.slice(0, 300);
  }
  if (snapshot.birthdayGreetingIds !== undefined) {
    payload.birthdayGreetingIds = snapshot.birthdayGreetingIds.slice(0, 300);
  }
  return JSON.stringify(payload);
}

export function formatDownloadBytesLabel(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  const kb = Math.max(1, Math.round(bytes / 1024));
  return `${kb} KB`;
}

export function formatDownloadProgressSummary(input: {
  bytesRead: number;
  totalBytes: number;
  percent: number;
}): string {
  const safeRead = Number.isFinite(input.bytesRead) && input.bytesRead > 0 ? input.bytesRead : 0;
  const safeTotal = Number.isFinite(input.totalBytes) && input.totalBytes > 0 ? input.totalBytes : -1;
  const safePct = Number.isFinite(input.percent)
    ? Math.max(0, Math.min(100, Math.round(input.percent)))
    : 0;

  if (safeTotal > 0) {
    const computedPct = safePct > 0 ? safePct : Math.min(99, Math.round((safeRead * 100) / safeTotal));
    return `${computedPct}% · ${formatDownloadBytesLabel(safeRead)} / ${formatDownloadBytesLabel(safeTotal)}`;
  }
  if (safeRead > 0) {
    return formatDownloadBytesLabel(safeRead);
  }
  if (safePct > 0) {
    return `${safePct}%`;
  }
  return '';
}

export function isNewerNativeVersionCode(
  installedVersionCode: number,
  candidateVersionCode: number
): boolean {
  const installed = Number.isFinite(installedVersionCode) ? Math.floor(installedVersionCode) : 0;
  const candidate = Number.isFinite(candidateVersionCode) ? Math.floor(candidateVersionCode) : 0;
  return candidate > installed && candidate >= 1;
}

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;
const VALID_STUDENT_USERNAME_REGEX = /^[a-zA-Z0-9._-]{3,32}$/;

const STUDENT_CREATE_REQUIRED_KEYS = [
  'id',
  'schoolId',
  'schoolName',
  'fullName',
  'gradeLevel',
  'section',
  'username',
  'accessCode',
  'claimId',
  'createdAt',
  'updatedAt',
] as const;

const STUDENT_CREATE_ALLOWED_KEYS = new Set<string>([
  'id',
  'schoolId',
  'schoolName',
  'adminId',
  'fullName',
  'gradeLevel',
  'section',
  'parentPhone',
  'notes',
  'username',
  'accessCode',
  'linkedEmail',
  'linkedUid',
  'claimId',
  'hasAvatar',
  'birthDate',
  'birthdayPublic',
  'messagingBlocked',
  'messagingBlockedReason',
  'createdByUid',
  'createdAt',
  'updatedAt',
]);

export function validateStudentCreatePayload(
  payload: Record<string, unknown>,
  expectedStudentId: string,
  expectedAuthUid: string
): string | null {
  for (const key of STUDENT_CREATE_REQUIRED_KEYS) {
    if (!(key in payload)) {
      return 'بيانات سجل الطالبة غير مكتملة. يرجى التحقق من الحقول المطلوبة والمحاولة مرة أخرى.';
    }
  }
  for (const key of Object.keys(payload)) {
    if (!STUDENT_CREATE_ALLOWED_KEYS.has(key)) {
      return 'تحتوي بيانات الطالبة على حقل غير مدعوم. يرجى تحديث التطبيق والمحاولة مرة أخرى.';
    }
  }
  const strLen = (val: unknown, min: number, max: number): boolean =>
    typeof val === 'string' && val.length >= min && val.length <= max;

  if (typeof payload.id !== 'string' || !VALID_ID_REGEX.test(payload.id) || payload.id !== expectedStudentId) {
    return 'معرّف سجل الطالبة غير صالح.';
  }
  if (typeof payload.schoolId !== 'string' || !VALID_ID_REGEX.test(payload.schoolId)) {
    return 'معرّف المدرسة غير صالح.';
  }
  if (!strLen(payload.schoolName, 2, 120)) {
    return 'اسم المدرسة غير صالح.';
  }
  if ('adminId' in payload && payload.adminId !== null && !strLen(payload.adminId, 0, 128)) {
    return 'معرّف حساب الإدارة غير صالح.';
  }
  if (!strLen(payload.fullName, 2, 80)) {
    return 'اسم الطالبة يجب أن يكون بين حرفين و80 حرفاً.';
  }
  if (!strLen(payload.gradeLevel, 1, 60)) {
    return 'الصف الدراسي غير صالح.';
  }
  if (!strLen(payload.section, 1, 30)) {
    return 'الشعبة الدراسية غير صالحة.';
  }
  if ('parentPhone' in payload && payload.parentPhone !== null && !strLen(payload.parentPhone, 0, 32)) {
    return 'رقم ولي الأمر يجب ألا يتجاوز 32 حرفاً.';
  }
  if ('notes' in payload && payload.notes !== null && !strLen(payload.notes, 0, 1000)) {
    return 'الملاحظات طويلة جداً.';
  }
  if (typeof payload.username !== 'string' || !VALID_STUDENT_USERNAME_REGEX.test(payload.username)) {
    return 'اسم المستخدم المولّد للطالبة غير صالح.';
  }
  if (!strLen(payload.accessCode, 4, 64)) {
    return 'كلمة مرور الطالبة يجب أن تكون بين 4 و64 حرفاً.';
  }
  if ('linkedEmail' in payload && payload.linkedEmail !== null && !strLen(payload.linkedEmail, 0, 160)) {
    return 'البريد الإلكتروني المرتبط غير صالح.';
  }
  if ('linkedUid' in payload && payload.linkedUid !== null && !strLen(payload.linkedUid, 0, 128)) {
    return 'بيانات ربط الحساب غير صالحة.';
  }
  if (!strLen(payload.claimId, 1, 128) || !VALID_ID_REGEX.test(payload.claimId as string)) {
    return 'رمز الدخول المولّد للطالبة غير صالح.';
  }
  if ('hasAvatar' in payload && payload.hasAvatar !== null && typeof payload.hasAvatar !== 'boolean') {
    return 'حالة الصورة الشخصية غير صالحة.';
  }
  if ('messagingBlocked' in payload && payload.messagingBlocked !== null && typeof payload.messagingBlocked !== 'boolean') {
    return 'حالة المراسلة غير صالحة.';
  }
  if (
    'messagingBlockedReason' in payload &&
    payload.messagingBlockedReason !== null &&
    !strLen(payload.messagingBlockedReason, 0, 300)
  ) {
    return 'سبب تقييد المراسلة طويل جداً.';
  }
  if (
    typeof payload.createdByUid !== 'string' ||
    !VALID_ID_REGEX.test(payload.createdByUid) ||
    payload.createdByUid !== expectedAuthUid
  ) {
    return 'معرّف منشئ السجل لا يطابق الجلسة الحالية.';
  }
  return null;
}

export function isValidPushTokenValue(rawToken: unknown): rawToken is string {
  if (typeof rawToken !== 'string') return false;
  const trimmed = rawToken.trim();
  return trimmed.length >= 16 && trimmed.length <= 4096 && !/\s/.test(trimmed);
}

export function buildPushTokenDocId(rawToken: string): string {
  const clean = rawToken.trim();
  return `pt_${sha256HexSync(`push:${clean}`).slice(0, 48)}`;
}

export interface AdminBackgroundMessageSnapshot {
  adminId: string;
  unreadStudentMessageIds: string[];
}

export function buildAdminBackgroundMessageSnapshot(
  adminId: string,
  messages: Array<Pick<DirectMessageItem, 'id' | 'recipientAdminId' | 'senderRole' | 'isReadByAdmin'>>
): AdminBackgroundMessageSnapshot {
  const cleanAdminId = adminId.trim();
  if (!cleanAdminId) {
    return { adminId: '', unreadStudentMessageIds: [] };
  }
  const seen = new Set<string>();
  const unreadIds: string[] = [];
  for (const msg of messages) {
    if (
      msg.id &&
      msg.recipientAdminId === cleanAdminId &&
      msg.senderRole === 'student' &&
      !msg.isReadByAdmin &&
      !seen.has(msg.id)
    ) {
      seen.add(msg.id);
      unreadIds.push(msg.id);
    }
  }
  unreadIds.sort();
  return { adminId: cleanAdminId, unreadStudentMessageIds: unreadIds };
}

export function serializeAdminBackgroundMessageSnapshot(
  adminId: string,
  messages: Array<Pick<DirectMessageItem, 'id' | 'recipientAdminId' | 'senderRole' | 'isReadByAdmin'>>
): string {
  return JSON.stringify(buildAdminBackgroundMessageSnapshot(adminId, messages));
}


