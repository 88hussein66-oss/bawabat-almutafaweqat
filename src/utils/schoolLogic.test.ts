import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  APP_PREPARED_BY_EN,
  APP_PREPARED_BY_STUDENT_EN,
  APP_SUPERVISOR_EN,
  buildAdminBackgroundMessageSnapshot,
  buildGithubReleaseAssetUrls,
  buildPendingAppUpdateNotification,
  buildPushTokenDocId,
  buildUsernameConflictAlert,
  buildVersionedAssetUrl,
  buildWebAppManifestPayload,
  calculateAgeDetails,
  calculateGradeSummary,
  canViewerSeeDirectMessage,
  checkLoginRoleTabAccess,
  classifyGradeTermCategory,
  countUnreadDirectMessagesForAdmin,
  countUnreadDirectMessagesForStudent,
  countUnreadNotices,
  decodeSpreadsheetTextBuffer,
  detectNewStudentNotifications,
  detectApkSignatureConflict,
  doesFileApplyToStudent,
  enforceImmutableCredits,
  evaluateInstantAutoSync,
  evaluatePublicReleaseUpdate,
  extractGithubRepoFromUrls,
  filterVisibleAdminNotices,
  filterVisibleStudentDirectMessages,
  filterVisibleStudentNotices,
  findUsernameConflicts,
  formatBirthDateIso,
  formatDownloadBytesLabel,
  formatDownloadProgressSummary,
  formatFileSize,
  formatStudentFacingContactLabel,
  formatStudentFacingThreadLabel,
  generateReadableStudentPassword,
  generateShortRandomStudentUsername,
  generateShortRandomUsernameSuggestions,
  generateUsernameSuggestions,
  getDailyZodiacHoroscope,
  getDaysUntilExam,
  getDefaultPublicSchoolConfig,
  getFullDailyZodiacBulletin,
  getGradeTermCategoryLabel,
  getNextBirthdayInfo,
  getPerformanceLevelKey,
  getPerformanceLevelLabel,
  getStudentDirectMessageDeleteCapability,
  getZodiacSignByKey,
  getZodiacSignFromDayMonth,
  groupBirthdayGreetingsIntoThreads,
  groupStudentsByGradeAndSection,
  hasValidDailyBulletinFields,
  isAiStudioPreviewHostUrl,
  isAllowedAvatarImageFile,
  isAllowedUploadFile,
  isBirthdayMatchingDate,
  isImageMimeType,
  isNewerNativeVersionCode,
  isValidBirthDateParts,
  isValidPushTokenValue,
  isValidZipApkHeaderBytes,
  normalizeGithubRepoSlug,
  normalizeImportedGradeLevel,
  normalizeSha256Fingerprint,
  normalizeUploadMimeType,
  parseBirthDateParts,
  parseGithubReleasePayload,
  parseGradeNumber,
  parseStudentImportRowsFromText,
  parseStudentNotificationSnapshot,
  pickPreferredReleaseCandidate,
  reconcileOnlineReleaseState,
  resolveEffectiveReleaseUpdate,
  resolveRealtimeSyncPlan,
  sanitizeContactLinks,
  sanitizeUserFacingErrorMessage,
  sealEndpointUrl,
  sealTransportEnvelope,
  serializeAdminBackgroundMessageSnapshot,
  serializeStudentNotificationSnapshot,
  sha256HexSync,
  sortExams,
  sortNotices,
  sortStudentsByGradeSectionName,
  sortWeeklySchedule,
  summarizeStudentLevels,
  unsealEndpointUrl,
  unsealTransportEnvelope,
  validateAdminInput,
  validateBirthdayGreetingMessage,
  validateCredentialChangeInput,
  validateDirectMessageAttachment,
  validateDirectMessageInput,
  validateGradeInput,
  validateStudentCreatePayload,
  validateStudentInput,
  ZODIAC_SIGN_KEYS,
  type AccountCredentialIndexEntry,
  type BirthdayGreetingItem,
  type DirectMessageItem,
  type ExamScheduleItem,
  type GradeRecord,
  type NoticeItem,
  type WeeklyScheduleItem,
} from './schoolLogic';
import {
  formatLocalizedDateParts,
  getHtmlLangCode,
  getLanguageDirection,
  getLocalizedZodiacDetails,
  getTranslations,
  localizeAdminRole,
} from './i18n';
import { verifyPackageIntegrityFromValues } from '../../server/integrity';
import { hashUsername } from '../../server/auth';
import { hasFullBulletinFields } from '../../server/geminiHoroscope';
import { readApkManifestMetadata } from '../../server/apkManifest';
import { getSeasonalThemeForDate } from './seasonalTheme';

test('calculateGradeSummary computes average, passed count, highest and lowest', () => {
  const grades: GradeRecord[] = [
    { id: '1', studentId: 's1', subject: 'الرياضيات', score: 95, maxScore: 100, term: 'الفصل الأول', teacherNote: '', updatedAt: '2026-11-01' },
    { id: '2', studentId: 's1', subject: 'الفيزياء', score: 45, maxScore: 100, term: 'الفصل الأول', teacherNote: '', updatedAt: '2026-11-01' },
    { id: '3', studentId: 's1', subject: 'الكيمياء', score: 40, maxScore: 50, term: 'الفصل الأول', teacherNote: '', updatedAt: '2026-11-01' },
  ];

  const summary = calculateGradeSummary(grades);
  assert.equal(summary.count, 3);
  assert.equal(summary.passedCount, 2);
  assert.equal(summary.averagePercentage, 73.3);
  assert.equal(summary.label, 'جيد');
  assert.equal(summary.highestSubject?.subject, 'الرياضيات');
  assert.equal(summary.lowestSubject?.subject, 'الفيزياء');
});

test('calculateGradeSummary handles empty list', () => {
  const summary = calculateGradeSummary([]);
  assert.equal(summary.count, 0);
  assert.equal(summary.averagePercentage, 0);
  assert.equal(summary.highestSubject, null);
});

test('sortWeeklySchedule orders by Arabic school week and period', () => {
  const items: WeeklyScheduleItem[] = [
    { id: '1', studentId: 's1', dayOfWeek: 'الثلاثاء', periodOrder: 1, startTime: '08:00', endTime: '08:45', subject: 'أحياء', teacherName: '', room: '' },
    { id: '2', studentId: 's1', dayOfWeek: 'الأحد', periodOrder: 2, startTime: '09:00', endTime: '09:45', subject: 'كيمياء', teacherName: '', room: '' },
    { id: '3', studentId: 's1', dayOfWeek: 'الأحد', periodOrder: 1, startTime: '08:00', endTime: '08:45', subject: 'رياضيات', teacherName: '', room: '' },
  ];
  const sorted = sortWeeklySchedule(items);
  assert.deepEqual(sorted.map((i) => i.id), ['3', '2', '1']);
});

test('sortExams and getDaysUntilExam compute chronological order and countdown', () => {
  const exams: ExamScheduleItem[] = [
    { id: 'e2', studentId: 's1', subject: 'فيزياء', examDate: '2026-12-10', examTime: '09:00', hall: 'قاعة 2', syllabus: '' },
    { id: 'e1', studentId: 's1', subject: 'رياضيات', examDate: '2026-12-03', examTime: '08:30', hall: 'قاعة 1', syllabus: '' },
  ];
  const sorted = sortExams(exams);
  assert.deepEqual(sorted.map((e) => e.id), ['e1', 'e2']);

  const ref = new Date(2026, 10, 30);
  assert.equal(getDaysUntilExam('2026-12-03', ref), 3);
  assert.equal(getDaysUntilExam('2026-11-30', ref), 0);
});

test('sortNotices and countUnreadNotices prioritize unread and urgent notices', () => {
  const notices: NoticeItem[] = [
    { id: 'n1', studentId: 's1', title: 'مقروء عاجل', body: '', priority: 'urgent', isRead: true, createdAt: '2026-11-30T10:00:00Z' },
    { id: 'n2', studentId: 's1', title: 'عادي غير مقروء', body: '', priority: 'normal', isRead: false, createdAt: '2026-11-30T11:00:00Z' },
    { id: 'n3', studentId: 's1', title: 'عاجل غير مقروء', body: '', priority: 'urgent', isRead: false, createdAt: '2026-11-29T09:00:00Z' },
  ];
  assert.equal(countUnreadNotices(notices), 2);
  const sorted = sortNotices(notices);
  assert.deepEqual(sorted.map((n) => n.id), ['n3', 'n2', 'n1']);
});

test('validateStudentInput, validateAdminInput, and validateGradeInput enforce strict constraints', () => {
  assert.notEqual(validateStudentInput({ username: 'bad user', password: '123', fullName: 'علي', gradeLevel: 'السادس' }), null);
  assert.equal(validateStudentInput({ username: 'ali_2026', password: 'secret', fullName: 'علي حسن', gradeLevel: 'السادس العلمي' }), null);

  assert.notEqual(validateAdminInput({ username: 'ad', password: '123', displayName: 'س', schoolName: 'م' }), null);
  assert.equal(
    validateAdminInput({
      username: 'school_admin1',
      password: 'password123',
      displayName: 'إدارة ثانوية المتفوقات',
      schoolName: 'ثانوية المتفوقات الثانية',
    }),
    null
  );

  assert.notEqual(validateGradeInput({ subject: 'رياضيات', score: 105, maxScore: 100, term: 'نهائي' }), null);
  assert.equal(validateGradeInput({ subject: 'رياضيات', score: 92, maxScore: 100, term: 'نصف السنة' }), null);
});

test('generateUsernameSuggestions avoids collisions and transliterates Arabic names', () => {
  const taken = ['sara_2026', 'sara_1', 'sara_2', 'zynb_2026'];
  const fromCollision = generateUsernameSuggestions('sara_2026', 'سارة علي', taken, 4);
  assert.equal(fromCollision.length, 4);
  for (const s of fromCollision) {
    assert.equal(taken.includes(s), false);
    assert.match(s, /^[a-zA-Z0-9._-]{3,32}$/);
  }

  const fromArabic = generateUsernameSuggestions('', 'فاطمة حسن', taken, 3);
  assert.equal(fromArabic.length, 3);
  for (const s of fromArabic) {
    assert.match(s, /^[a-zA-Z0-9._-]{3,32}$/);
  }
});

test('verifyPackageIntegrityFromValues locks app when package name abu_edwad_baneen changes', () => {
  const authentic = verifyPackageIntegrityFromValues('abu_edwad_baneen', 'iq.edu.abu_edwad_baneen');
  assert.equal(authentic.valid, true);

  const tamperedPkg = verifyPackageIntegrityFromValues('cloned-app-name');
  assert.equal(tamperedPkg.valid, false);

  const tamperedId = verifyPackageIntegrityFromValues('abu_edwad_baneen', 'com.other.app');
  assert.equal(tamperedId.valid, false);
});

test('isAllowedUploadFile validates extension, mime type, and file size', () => {
  assert.equal(isAllowedUploadFile('photo.png', 'image/png', 1024).valid, true);
  assert.equal(isAllowedUploadFile('summary.pdf', 'application/pdf', 2048).valid, true);
  assert.equal(isAllowedUploadFile('payload.exe', 'application/x-msdownload', 1024).valid, false);
  assert.equal(isAllowedUploadFile('script.html', 'text/html', 1024).valid, false);
  assert.equal(isAllowedUploadFile('huge.pdf', 'application/pdf', 15 * 1024 * 1024).valid, false);
  assert.equal(isAllowedUploadFile('empty.pdf', 'application/pdf', 0).valid, false);
  assert.equal(isImageMimeType('image/jpeg'), true);
  assert.equal(isImageMimeType('application/pdf'), false);
  assert.equal(formatFileSize(1536), '1.5 KB');
});

test('doesFileApplyToStudent enforces strict school isolation and target scopes', () => {
  const studentA = {
    id: 'st-1',
    schoolId: 'sch-1',
    gradeLevel: 'الثاني المتوسط',
    section: 'شعبة أ',
  };
  const studentOtherSchool = {
    id: 'st-2',
    schoolId: 'sch-2',
    gradeLevel: 'الثاني المتوسط',
    section: 'شعبة أ',
  };

  const schoolFile = {
    schoolId: 'sch-1',
    targetScope: 'school' as const,
    targetGrade: '',
    targetSection: '',
    targetStudentId: null,
  };
  assert.equal(doesFileApplyToStudent(schoolFile, studentA), true);
  assert.equal(doesFileApplyToStudent(schoolFile, studentOtherSchool), false);

  const sectionFile = {
    schoolId: 'sch-1',
    targetScope: 'section' as const,
    targetGrade: 'الثاني المتوسط',
    targetSection: 'شعبة ب',
    targetStudentId: null,
  };
  assert.equal(doesFileApplyToStudent(sectionFile, studentA), false);

  const studentFile = {
    schoolId: 'sch-1',
    targetScope: 'student' as const,
    targetGrade: '',
    targetSection: '',
    targetStudentId: 'st-1',
  };
  assert.equal(doesFileApplyToStudent(studentFile, studentA), true);
  assert.equal(doesFileApplyToStudent(studentFile, studentOtherSchool), false);
});

test('hashUsername produces deterministic irreversible 64-char hex digest normalized by case', () => {
  const h1 = hashUsername('Test_User1');
  const h2 = hashUsername('  test_user1  ');
  assert.equal(h1, h2);
  assert.equal(h1.length, 64);
  assert.equal(h1.includes('test_user1'), false);
});

test('getPerformanceLevelKey, getPerformanceLevelLabel, and summarizeStudentLevels classify all tiers', () => {
  assert.equal(getPerformanceLevelKey(null), 'ungraded');
  assert.equal(getPerformanceLevelKey(94), 'excellent');
  assert.equal(getPerformanceLevelKey(85), 'very_good');
  assert.equal(getPerformanceLevelKey(73), 'good');
  assert.equal(getPerformanceLevelKey(64), 'medium');
  assert.equal(getPerformanceLevelKey(52), 'acceptable');
  assert.equal(getPerformanceLevelKey(41), 'weak');

  assert.equal(getPerformanceLevelLabel('excellent'), 'امتياز');
  assert.equal(getPerformanceLevelLabel('very_good'), 'جيد جداً');
  assert.equal(getPerformanceLevelLabel('ungraded'), 'بدون درجات');

  const counts = summarizeStudentLevels([
    { averagePercentage: 95 },
    { averagePercentage: 91 },
    { averagePercentage: 82 },
    { averagePercentage: 45 },
    { averagePercentage: null },
  ]);
  assert.equal(counts.excellent, 2);
  assert.equal(counts.very_good, 1);
  assert.equal(counts.weak, 1);
  assert.equal(counts.ungraded, 1);
  assert.equal(counts.good, 0);
});

test('classifyGradeTermCategory and getGradeTermCategoryLabel distinguish term vs final grades', () => {
  assert.equal(classifyGradeTermCategory('الفصل الأول'), 'term');
  assert.equal(classifyGradeTermCategory('الفصل الثاني'), 'term');
  assert.equal(classifyGradeTermCategory('السعي السنوي'), 'term');
  assert.equal(classifyGradeTermCategory('الامتحان النهائي'), 'final');
  assert.equal(classifyGradeTermCategory('نصف السنة'), 'final');
  assert.equal(classifyGradeTermCategory('الدور الثاني'), 'final');

  assert.equal(getGradeTermCategoryLabel('الفصل الأول'), 'فصلي');
  assert.equal(getGradeTermCategoryLabel('الامتحان النهائي'), 'نهائي');
});

test('validateCredentialChangeInput enforces current password, username syntax, and min length', () => {
  assert.ok(
    validateCredentialChangeInput({
      currentPassword: '',
      newPassword: 'newpass123',
      allowUsernameChange: true,
    })
  );
  assert.ok(
    validateCredentialChangeInput({
      currentPassword: 'old',
      newUsername: '',
      newPassword: '',
      allowUsernameChange: true,
    })
  );
  assert.ok(
    validateCredentialChangeInput({
      currentPassword: 'old',
      newUsername: 'bad user!',
      allowUsernameChange: true,
    })
  );
  assert.equal(
    validateCredentialChangeInput({
      currentPassword: 'old',
      newUsername: 'Um_Al_Baneen',
      allowUsernameChange: true,
    }),
    null
  );
  assert.ok(
    validateCredentialChangeInput({
      currentPassword: 'old',
      newPassword: '123',
      minPasswordLength: 4,
      allowUsernameChange: false,
    })
  );
  assert.equal(
    validateCredentialChangeInput({
      currentPassword: 'old',
      newPassword: '1234',
      minPasswordLength: 4,
      allowUsernameChange: false,
    }),
    null
  );
});

import {
  doesScheduleImageApplyToStudent,
  isAllowedScheduleImageFile,
} from './schoolLogic';

test('isAllowedScheduleImageFile accepts valid images and rejects documents/empty/oversized files', () => {
  assert.equal(isAllowedScheduleImageFile('schedule.png', 'image/png', 2048).valid, true);
  assert.equal(isAllowedScheduleImageFile('schedule.jpg', 'image/jpeg', 4096).valid, true);
  assert.equal(isAllowedScheduleImageFile('schedule.webp', 'image/webp', 1024).valid, true);
  assert.equal(isAllowedScheduleImageFile('schedule.pdf', 'application/pdf', 2048).valid, false);
  assert.equal(isAllowedScheduleImageFile('empty.png', 'image/png', 0).valid, false);
  assert.equal(isAllowedScheduleImageFile('huge.png', 'image/png', 12 * 1024 * 1024).valid, false);
});

test('doesScheduleImageApplyToStudent isolates by school, grade, section, and student', () => {
  const st = { id: 's1', schoolId: 'sch-1', gradeLevel: 'الثاني المتوسط', section: 'شعبة أ' };
  assert.equal(
    doesScheduleImageApplyToStudent(
      { schoolId: 'sch-1', targetScope: 'section', targetGrade: 'الثاني المتوسط', targetSection: 'شعبة أ', targetStudentId: null },
      st
    ),
    true
  );
  assert.equal(
    doesScheduleImageApplyToStudent(
      { schoolId: 'sch-1', targetScope: 'section', targetGrade: 'الثاني المتوسط', targetSection: 'شعبة ب', targetStudentId: null },
      st
    ),
    false
  );
  assert.equal(
    doesScheduleImageApplyToStudent(
      { schoolId: 'sch-2', targetScope: 'school', targetGrade: '', targetSection: '', targetStudentId: null },
      st
    ),
    false
  );
});

test('editing a grade recalculates summary average and performance level tier accurately', () => {
  const initial: GradeRecord[] = [
    {
      id: 'g1',
      studentId: 'st1',
      subject: 'الرياضيات',
      score: 75,
      maxScore: 100,
      term: 'الفصل الأول',
      teacherNote: '',
      updatedAt: '2026-12-01',
    },
  ];
  const before = calculateGradeSummary(initial);
  assert.equal(before.averagePercentage, 75);
  assert.equal(getPerformanceLevelKey(before.averagePercentage), 'good');

  const edited: GradeRecord[] = [
    {
      ...initial[0],
      score: 96,
      teacherNote: 'تحسن ممتاز',
      updatedAt: '2026-12-03',
    },
  ];
  assert.equal(
    validateGradeInput({
      subject: edited[0].subject,
      score: edited[0].score,
      maxScore: edited[0].maxScore,
      term: edited[0].term,
    }),
    null
  );
  const after = calculateGradeSummary(edited);
  assert.equal(after.averagePercentage, 96);
  assert.equal(after.label, 'امتياز');
  assert.equal(getPerformanceLevelKey(after.averagePercentage), 'excellent');
});

test('parseGradeNumber parses English, Eastern Arabic, Persian digits, commas, and rejects invalid inputs', () => {
  assert.equal(parseGradeNumber(95), 95);
  assert.equal(parseGradeNumber('95.5'), 95.5);
  assert.equal(parseGradeNumber(' 88,5 '), 88.5);
  assert.equal(parseGradeNumber('٩٥'), 95);
  assert.equal(parseGradeNumber('٩٥٫٥'), 95.5);
  assert.equal(parseGradeNumber('۹۲'), 92);
  assert.equal(parseGradeNumber('۹۲٫۷۵'), 92.75);
  assert.equal(Number.isNaN(parseGradeNumber('')), true);
  assert.equal(Number.isNaN(parseGradeNumber('   ')), true);
  assert.equal(Number.isNaN(parseGradeNumber('abc')), true);
  assert.equal(Number.isNaN(parseGradeNumber(null)), true);
});

test('validateDirectMessageInput validates recipient, subject length, and body length', () => {
  assert.ok(validateDirectMessageInput({ recipientAdminId: '', subject: 'التربية الإسلامية', body: 'استفسار' }));
  assert.ok(validateDirectMessageInput({ recipientAdminId: 'adm-1', subject: 'التربية الإسلامية', body: 'أ' }));
  assert.ok(validateDirectMessageInput({ recipientAdminId: 'adm-1', subject: 'س'.repeat(81), body: 'مرحباً' }));
  assert.equal(
    validateDirectMessageInput({
      recipientAdminId: 'adm-1',
      subject: 'التربية الإسلامية',
      body: 'السلام عليكم، لدي استفسار عن درجة الشهر الأول.',
    }),
    null
  );
});

test('canViewerSeeDirectMessage enforces strict student and exact recipient admin privacy isolation', () => {
  const msgToIslamicSupervisor = {
    schoolId: 'sch-1',
    studentId: 'st-1',
    recipientAdminId: 'sup-islamic',
  };

  // Student owner & exact recipient supervisor can see it
  assert.equal(
    canViewerSeeDirectMessage(msgToIslamicSupervisor, {
      role: 'student',
      schoolId: 'sch-1',
      studentId: 'st-1',
    }),
    true
  );
  assert.equal(
    canViewerSeeDirectMessage(msgToIslamicSupervisor, {
      role: 'admin',
      schoolId: 'sch-1',
      adminId: 'sup-islamic',
    }),
    true
  );

  // Other students MUST NOT see it
  assert.equal(
    canViewerSeeDirectMessage(msgToIslamicSupervisor, {
      role: 'student',
      schoolId: 'sch-1',
      studentId: 'st-2',
    }),
    false
  );

  // Other supervisors, directors, or admins who are NOT the recipient MUST NOT see it
  assert.equal(
    canViewerSeeDirectMessage(msgToIslamicSupervisor, {
      role: 'admin',
      schoolId: 'sch-1',
      adminId: 'sup-math',
    }),
    false
  );
  assert.equal(
    canViewerSeeDirectMessage(msgToIslamicSupervisor, {
      role: 'admin',
      schoolId: 'sch-1',
      adminId: 'dir-1',
    }),
    false
  );

  // Cross-school viewer MUST NOT see it
  assert.equal(
    canViewerSeeDirectMessage(msgToIslamicSupervisor, {
      role: 'admin',
      schoolId: 'sch-2',
      adminId: 'sup-islamic',
    }),
    false
  );
});

test('isAllowedAvatarImageFile validates image extensions, mime types, and 5MB cap', () => {
  assert.equal(isAllowedAvatarImageFile('profile.jpg', 'image/jpeg', 500_000).valid, true);
  assert.equal(isAllowedAvatarImageFile('avatar.png', 'image/png', 1_500_000).valid, true);
  assert.equal(isAllowedAvatarImageFile('avatar.webp', 'image/webp', 250_000).valid, true);
  assert.equal(isAllowedAvatarImageFile('doc.pdf', 'application/pdf', 100_000).valid, false);
  assert.equal(isAllowedAvatarImageFile('huge.jpg', 'image/jpeg', 6 * 1024 * 1024).valid, false);
  assert.equal(isAllowedAvatarImageFile('empty.png', 'image/png', 0).valid, false);
});

test('parseStudentImportRowsFromText parses single-column and multi-column lines and skips header', () => {
  const raw = [
    'الاسم الكامل,الصف,الشعبة',
    'زهراء علي حسين',
    'مريم حسن كريم,الثالث المتوسط,شعبة ب',
    'نور الهدى عادل\tالأول المتوسط\tشعبة ج',
    'زينب عباس كريم، الثاني المتوسط، شعبة أ',
    '   ',
  ].join('\n');
  const rows = parseStudentImportRowsFromText(raw, 'الثاني المتوسط', 'شعبة أ');
  assert.equal(rows.length, 4);
  assert.deepEqual(rows[0], {
    fullName: 'زهراء علي حسين',
    gradeLevel: 'الثاني المتوسط',
    section: 'شعبة أ',
  });
  assert.deepEqual(rows[1], {
    fullName: 'مريم حسن كريم',
    gradeLevel: 'الثالث المتوسط',
    section: 'شعبة ب',
  });
  assert.deepEqual(rows[2], {
    fullName: 'نور الهدى عادل',
    gradeLevel: 'الأول المتوسط',
    section: 'شعبة ج',
  });
  assert.deepEqual(rows[3], {
    fullName: 'زينب عباس كريم',
    gradeLevel: 'الثاني المتوسط',
    section: 'شعبة أ',
  });
});

test('generateReadableStudentPassword produces alphanumeric strings of expected length', () => {
  const pw = generateReadableStudentPassword(8, (max) => 3 % max);
  assert.equal(pw.length, 8);
  assert.match(pw, /^[A-Za-z0-9]{8}$/);
});

test('groupStudentsByGradeAndSection groups and sorts students cleanly by grade and section', () => {
  const grouped = groupStudentsByGradeAndSection([
    { fullName: 'بنين', gradeLevel: 'الثاني المتوسط', section: 'شعبة ب' },
    { fullName: 'أمل', gradeLevel: 'الأول المتوسط', section: 'شعبة أ' },
    { fullName: 'زينب', gradeLevel: 'الثاني المتوسط', section: 'شعبة ب' },
  ]);
  assert.equal(grouped.length, 2);
  assert.equal(grouped[0].gradeLevel, 'الأول المتوسط');
  assert.equal(grouped[1].gradeLevel, 'الثاني المتوسط');
  assert.equal(grouped[1].items.length, 2);
});

import { createZipArchiveBuffer, collectDirectoryZipEntries } from '../../server/zipBuilder';
import {
  A4_CANVAS_HEIGHT,
  buildPdfFromJpegPages,
  getStickerLayoutSpec,
  STICKER_FOOTER_H,
  STICKER_HEADER_H,
  STICKER_MARGIN_TOP,
} from './credentialsPdf';

test('credit constants place Ms. Shahrazad supervisor above Um Al-Baneen Hussein', () => {
  assert.match(APP_SUPERVISOR_EN, /Ms\. Shahrazad/);
  assert.match(APP_PREPARED_BY_STUDENT_EN, /Um Al-Baneen Hussein/);
  assert.equal(
    APP_PREPARED_BY_EN.indexOf('Ms. Shahrazad') <
      APP_PREPARED_BY_EN.indexOf('Um Al-Baneen Hussein'),
    true
  );
});

test('createZipArchiveBuffer generates valid PKZIP archive with FlutterFlow entries', () => {
  const buf = createZipArchiveBuffer([
    { archivePath: 'sample/hello.txt', data: Buffer.from('بوابة المتفوقات - FlutterFlow', 'utf8') },
    { archivePath: 'sample/empty.txt', data: Buffer.alloc(0) },
  ]);
  // Local file header PK\x03\x04
  assert.equal(buf.readUInt32LE(0), 0x04034b50);
  // End of central directory signature PK\x05\x06 at the end (no comment)
  assert.equal(buf.readUInt32LE(buf.length - 22), 0x06054b50);
  assert.equal(buf.readUInt16LE(buf.length - 14), 2);

  const ffEntries = collectDirectoryZipEntries('flutterflow', 'mutafawiqat_flutterflow');
  assert.equal(ffEntries.some((e) => e.archivePath === 'mutafawiqat_flutterflow/pubspec.yaml'), true);
  assert.equal(ffEntries.some((e) => e.archivePath === 'mutafawiqat_flutterflow/lib/pages/auth_page.dart'), true);
  assert.equal(ffEntries.some((e) => e.archivePath === 'mutafawiqat_flutterflow/lib/flutterflow/ff_custom_actions.dart'), true);
});

test('buildPdfFromJpegPages generates valid multi-page PDF 1.4 structure with xref and EOF', () => {
  const fakeJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0xff, 0xd9]);
  const pdf = buildPdfFromJpegPages([
    { jpegBytes: fakeJpeg, widthPx: 1240, heightPx: 1754 },
    { jpegBytes: fakeJpeg, widthPx: 1240, heightPx: 1754 },
  ]);
  const text = new TextDecoder('latin1').decode(pdf);
  assert.equal(text.startsWith('%PDF-1.4\n'), true);
  assert.match(text, /\/Type \/Pages \/Kids \[3 0 R 6 0 R\] \/Count 2/);
  assert.match(text, /\/Subtype \/Image \/Width 1240 \/Height 1754/);
  assert.match(text, /xref\n0 9\n/);
  assert.equal(text.trimEnd().endsWith('%%EOF'), true);
});

test('reconcileOnlineReleaseState handles initial baseline, matching build, and pending online update', () => {
  assert.deepEqual(
    reconcileOnlineReleaseState({ seenBuildId: null, serverBuildId: 'build_v1' }),
    { shouldNotifyUpdate: false, nextSeenBuildIdToPersist: 'build_v1' }
  );

  assert.deepEqual(
    reconcileOnlineReleaseState({ seenBuildId: 'build_v1', serverBuildId: 'build_v1' }),
    { shouldNotifyUpdate: false, nextSeenBuildIdToPersist: null }
  );

  assert.deepEqual(
    reconcileOnlineReleaseState({ seenBuildId: 'build_v1', serverBuildId: 'build_v2' }),
    { shouldNotifyUpdate: true, nextSeenBuildIdToPersist: null }
  );
});

test('sortStudentsByGradeSectionName orders strictly by grade progression, section, and Arabic alphabetical name', () => {
  const input = [
    { gradeLevel: 'الثالث المتوسط', section: 'شعبة ب', fullName: 'نور الهدى' },
    { gradeLevel: 'الثاني المتوسط', section: 'شعبة ب', fullName: 'زينب عباس' },
    { gradeLevel: 'الثاني المتوسط', section: 'شعبة أ', fullName: 'مريم جاسم' },
    { gradeLevel: 'الثاني المتوسط', section: 'شعبة أ', fullName: 'أمل علي' },
    { gradeLevel: 'الأول المتوسط', section: 'شعبة أ', fullName: 'بنين صباح' },
    { gradeLevel: 'الرابع العلمي', section: 'شعبة أ', fullName: 'إيمان كريم' },
    { gradeLevel: 'الخامس العلمي', section: 'شعبة أ', fullName: 'حوراء محمد' },
  ];

  const sorted = sortStudentsByGradeSectionName(input);
  assert.deepEqual(
    sorted.map((s) => `${s.gradeLevel}|${s.section}|${s.fullName}`),
    [
      'الأول المتوسط|شعبة أ|بنين صباح',
      'الثاني المتوسط|شعبة أ|أمل علي',
      'الثاني المتوسط|شعبة أ|مريم جاسم',
      'الثاني المتوسط|شعبة ب|زينب عباس',
      'الثالث المتوسط|شعبة ب|نور الهدى',
      'الرابع العلمي|شعبة أ|إيمان كريم',
      'الخامس العلمي|شعبة أ|حوراء محمد',
    ]
  );

  const grouped = groupStudentsByGradeAndSection(input);
  assert.equal(grouped[0].gradeLevel, 'الأول المتوسط');
  assert.equal(grouped[1].gradeLevel, 'الثاني المتوسط');
  assert.equal(grouped[1].section, 'شعبة أ');
  assert.equal(grouped[1].items[0].fullName, 'أمل علي');
  assert.equal(grouped[1].items[1].fullName, 'مريم جاسم');
  assert.equal(grouped[2].section, 'شعبة ب');
  assert.equal(grouped[3].gradeLevel, 'الثالث المتوسط');
});

test('multi-sticker A4 layouts fit 12, 18, and 24 stickers per single A4 page within bounds', () => {
  for (const density of ['standard_12', 'compact_18', 'micro_24'] as const) {
    const spec = getStickerLayoutSpec(density);
    assert.equal(spec.columns * spec.rowsPerPage, spec.stickersPerPage);
    assert.ok(spec.stickersPerPage >= 12);
    const totalHeight =
      STICKER_MARGIN_TOP +
      STICKER_HEADER_H +
      spec.rowsPerPage * spec.cardHeightPx +
      (spec.rowsPerPage - 1) * spec.rowGapPx +
      STICKER_FOOTER_H;
    assert.ok(
      totalHeight <= A4_CANVAS_HEIGHT,
      `${density} totalHeight (${totalHeight}) must fit inside A4_CANVAS_HEIGHT (${A4_CANVAS_HEIGHT})`
    );
  }
});

test('enforceImmutableCredits locks supervisor and student preparer lines exactly', () => {
  const credits = enforceImmutableCredits();
  assert.equal(credits.supervisorCredit, 'Supervised by: Ms. Shahrazad');
  assert.equal(
    credits.preparerCredit,
    'Prepared by: Um Al-Baneen Hussein · 2nd Intermediate Grade (A)'
  );
});

test('buildVersionedAssetUrl and buildWebAppManifestPayload configure standalone WebAPK & dynamic versioned icons', () => {
  assert.equal(buildVersionedAssetUrl('/pwa-192x192.png', 'abc_123'), '/pwa-192x192.png?v=abc_123');
  assert.equal(buildVersionedAssetUrl('/pwa-192x192.png?v=old', 'new99'), '/pwa-192x192.png?v=new99');

  const manifest = buildWebAppManifestPayload('icon_v7');
  assert.equal(manifest.display, 'standalone');
  assert.deepEqual(manifest.display_override, ['standalone']);
  assert.equal(manifest.prefer_related_applications, false);
  assert.equal(manifest.icons[0].src, '/pwa-192x192.png?v=icon_v7');
  assert.equal(manifest.icons[0].purpose, 'any');
  assert.equal(manifest.icons[1].src, '/pwa-512x512.png?v=icon_v7');
  assert.equal(manifest.icons[2].src, '/pwa-maskable-512x512.png?v=icon_v7');
  assert.equal(manifest.icons[2].purpose, 'maskable');
});

test('evaluateInstantAutoSync distinguishes baseline setup vs live asset/icon/release auto-updates', () => {
  // Initial baseline silently persists versions without reload loop
  const initial = evaluateInstantAutoSync({
    seenAssetsBuildId: null,
    serverAssetsBuildId: 'assets_1',
    seenIconHash: null,
    serverIconHash: 'icon_1',
    seenReleaseBuildId: null,
    serverReleaseBuildId: 'rel_1',
  });
  assert.equal(initial.shouldReloadForAssets, false);
  assert.equal(initial.shouldRefreshIcons, true);
  assert.equal(initial.shouldSyncRelease, false);
  assert.equal(initial.nextAssetsBuildIdToPersist, 'assets_1');
  assert.equal(initial.nextIconHashToPersist, 'icon_1');
  assert.equal(initial.nextReleaseBuildIdToPersist, 'rel_1');

  // When code, UI, or icon changes later on server, installed clients auto-reload and refresh icons
  const changed = evaluateInstantAutoSync({
    seenAssetsBuildId: 'assets_1',
    serverAssetsBuildId: 'assets_2',
    seenIconHash: 'icon_1',
    serverIconHash: 'icon_2',
    seenReleaseBuildId: 'rel_1',
    serverReleaseBuildId: 'rel_2',
  });
  assert.equal(changed.shouldReloadForAssets, true);
  assert.equal(changed.shouldRefreshIcons, true);
  assert.equal(changed.shouldSyncRelease, true);
  assert.equal(changed.nextAssetsBuildIdToPersist, 'assets_2');
  assert.equal(changed.nextIconHashToPersist, 'icon_2');
  assert.equal(changed.nextReleaseBuildIdToPersist, 'rel_2');
});

test('primary admin username Um_Al_Baneen hashes deterministically to expected scrypt digest', () => {
  assert.equal(
    hashUsername('Um_Al_Baneen'),
    '626e9c6d6d185b4e00f11ba68f31419df7db8d8db309fd05badc3becf2d04bcf'
  );
  assert.equal(hashUsername('um_al_baneen'), hashUsername('Um_Al_Baneen'));
});

test('resolveRealtimeSyncPlan routes personal, group, general, and private admin updates accurately', () => {
  const personalStudent = resolveRealtimeSyncPlan({
    scope: 'student',
    affectedStudentIds: ['st-1', 'st-1'],
  });
  assert.deepEqual(personalStudent, {
    audience: 'personal',
    notifyStudents: true,
    targetStudentIds: ['st-1'],
    adminScope: 'school_admins',
    targetAdminId: null,
  });

  const groupSection = resolveRealtimeSyncPlan({
    scope: 'section',
    affectedStudentIds: ['st-2', 'st-3'],
  });
  assert.deepEqual(groupSection, {
    audience: 'group',
    notifyStudents: true,
    targetStudentIds: ['st-2', 'st-3'],
    adminScope: 'school_admins',
    targetAdminId: null,
  });

  const generalSchool = resolveRealtimeSyncPlan({
    scope: 'school',
    affectedStudentIds: ['st-1', 'st-2', 'st-3'],
  });
  assert.deepEqual(generalSchool, {
    audience: 'general',
    notifyStudents: true,
    targetStudentIds: ['st-1', 'st-2', 'st-3'],
    adminScope: 'school_admins',
    targetAdminId: null,
  });

  const privateAdminMsg = resolveRealtimeSyncPlan({
    scope: 'private_admin',
    targetAdminId: 'sup-islamic',
    affectedStudentIds: ['st-1'],
  });
  assert.deepEqual(privateAdminMsg, {
    audience: 'personal',
    notifyStudents: false,
    targetStudentIds: [],
    adminScope: 'single_admin',
    targetAdminId: 'sup-islamic',
  });
});

test('sha256HexSync matches Node crypto sha256 digest across ASCII and UTF-8 Arabic text', () => {
  const samples = ['', 'abc', 'بوابة المتفوقات — ثانوية المتفوقات الثانية في تربية ميسان', 'iq.edu.abu_edwad_baneen'];
  for (const s of samples) {
    const expected = crypto.createHash('sha256').update(s, 'utf8').digest('hex');
    assert.equal(sha256HexSync(s), expected);
  }
});

test('sealEndpointUrl and unsealEndpointUrl hide hosting URLs completely and reject tampering', () => {
  const sampleHost = 'https://service-19861.ai.studio';
  const sealed = sealEndpointUrl(`${sampleHost}/some/path?x=1`, '0123456789abcdef');
  assert.equal(sealed.startsWith('mtf1.0123456789abcdef.'), true);
  assert.equal(sealed.includes('service-19861'), false);
  assert.equal(sealed.includes('ai.studio'), false);
  assert.equal(sealed.includes('https'), false);
  assert.equal(unsealEndpointUrl(sealed), sampleHost);

  // Tampering with cipher or mac must fail cleanly
  const parts = sealed.split('.');
  const badMac = `${parts[0]}.${parts[1]}.${parts[2]}.ffffffffffffffffffffffffffffffff`;
  assert.equal(unsealEndpointUrl(badMac), null);
  assert.equal(unsealEndpointUrl(sampleHost), null);
  assert.throws(() => sealEndpointUrl('javascript:alert(1)'));
});

test('sealTransportEnvelope and unsealTransportEnvelope protect opaque API payloads', () => {
  const key = 'ab'.repeat(32);
  const payload = JSON.stringify({ method: 'POST', path: '/api/auth/login', body: { role: 'student' } });
  const sealed = sealTransportEnvelope(payload, key, 'fedcba9876543210');
  assert.equal(sealed.includes('/api/auth/login'), false);
  assert.equal(sealed.includes('student'), false);
  assert.equal(unsealTransportEnvelope(sealed, key), payload);
  assert.equal(unsealTransportEnvelope(sealed, 'cd'.repeat(32)), null);
});

test('collectDirectoryZipEntries packages full Android Studio project with zero plaintext hosting URLs', () => {
  const entries = collectDirectoryZipEntries('android-studio', 'mutafawiqat_android_studio');
  assert.equal(entries.some((e) => e.archivePath === 'mutafawiqat_android_studio/settings.gradle.kts'), true);
  assert.equal(entries.some((e) => e.archivePath === 'mutafawiqat_android_studio/app/build.gradle.kts'), true);
  assert.equal(entries.some((e) => e.archivePath === 'mutafawiqat_android_studio/gradle/wrapper/gradle-wrapper.properties'), true);
  assert.equal(entries.some((e) => e.archivePath === 'mutafawiqat_android_studio/app/src/main/AndroidManifest.xml'), true);
  assert.equal(
    entries.some((e) => e.archivePath === 'mutafawiqat_android_studio/app/src/main/java/iq/edu/abu_edwad_baneen/MainActivity.kt'),
    true
  );
  assert.equal(
    entries.some((e) => e.archivePath === 'mutafawiqat_android_studio/app/src/main/java/iq/edu/abu_edwad_baneen/EndpointVault.kt'),
    true
  );

  for (const entry of entries) {
    if (!/\.(kt|kts|xml|pro|properties|md)$/i.test(entry.archivePath)) continue;
    const content = entry.data.toString('utf8');
    assert.equal(content.includes('service-19861.ai.studio'), false);
    assert.equal(content.includes('europe-west2.run.app'), false);
  }
});

test('cross-role username uniqueness blocks student/admin overlap and warns on similar usernames with role labels', () => {
  const index: AccountCredentialIndexEntry[] = [
    {
      id: 'st_1',
      role: 'student',
      displayName: 'فاطمة علي',
      usernameLower: 'fatima.ali',
      rawUsername: 'fatima.ali',
    },
    {
      id: 'adm_1',
      role: 'supervisor',
      displayName: 'الأستاذة شهرزاد',
      usernameLower: 'shahrazad_sup',
      rawUsername: 'shahrazad_sup',
    },
    {
      id: 'adm_0',
      role: 'primary',
      displayName: 'أم البنين',
      usernameLower: 'um_al_baneen',
      rawUsername: 'Um_Al_Baneen',
    },
  ];

  // Exact match against student blocks & identifies student
  const studentExact = findUsernameConflicts('FATIMA.ALI', index);
  assert.equal(studentExact.exactMatch?.id, 'st_1');
  const studentAlert = buildUsernameConflictAlert(studentExact);
  assert.equal(studentAlert?.type, 'exact');
  assert.match(studentAlert?.text ?? '', /طالبة/);

  // Exact match against supervisor blocks & identifies admin/supervisor
  const adminExact = findUsernameConflicts('Shahrazad_Sup', index);
  assert.equal(adminExact.exactMatch?.id, 'adm_1');
  const adminAlert = buildUsernameConflictAlert(adminExact);
  assert.equal(adminAlert?.type, 'exact');
  assert.match(adminAlert?.text ?? '', /مشرف/);

  // Similar username (separator swap or typo/suffix) triggers similarity warning with role label
  const similarPunct = findUsernameConflicts('fatima_ali', index);
  assert.equal(similarPunct.exactMatch, null);
  assert.equal(similarPunct.similarMatches.length, 1);
  assert.equal(similarPunct.similarMatches[0].id, 'st_1');
  const simAlert = buildUsernameConflictAlert(similarPunct);
  assert.equal(simAlert?.type, 'similar');
  assert.match(simAlert?.text ?? '', /مشابه/);
  assert.match(simAlert?.text ?? '', /طالبة/);

  // Editing own record excludes self from collision
  const selfEdit = findUsernameConflicts('shahrazad_sup', index, 'adm_1');
  assert.equal(selfEdit.exactMatch, null);
});

test('login tab role isolation strictly separates student tab and admin tab', () => {
  assert.equal(checkLoginRoleTabAccess('student', 'student').allowed, true);
  assert.equal(checkLoginRoleTabAccess('admin', 'admin').allowed, true);

  const adminInStudentTab = checkLoginRoleTabAccess('admin', 'student');
  assert.equal(adminInStudentTab.allowed, false);
  assert.match(adminInStudentTab.message ?? '', /دخول الإدارة/);

  const studentInAdminTab = checkLoginRoleTabAccess('student', 'admin');
  assert.equal(studentInAdminTab.allowed, false);
  assert.match(studentInAdminTab.message ?? '', /دخول الطالب/);
});

test('normalizeImportedGradeLevel and parseStudentImportRowsFromText pad 1-char grades to satisfy >=2 char Firestore rule', () => {
  assert.equal(normalizeImportedGradeLevel('1', 'الثاني المتوسط'), 'الصف 1');
  assert.equal(normalizeImportedGradeLevel('', '2'), 'الصف 2');
  assert.equal(normalizeImportedGradeLevel('الثالث المتوسط', 'الثاني المتوسط'), 'الثالث المتوسط');

  const parsed = parseStudentImportRowsFromText(
    'الاسم الكامل,الصف,الشعبة\nمريم علي حسن,1,أ\nزهراء كريم جاسم,,ب',
    '1',
    'أ'
  );
  assert.equal(parsed.length, 2);
  assert.deepEqual(parsed[0], {
    fullName: 'مريم علي حسن',
    gradeLevel: 'الصف 1',
    section: 'أ',
  });
  assert.deepEqual(parsed[1], {
    fullName: 'زهراء كريم جاسم',
    gradeLevel: 'الصف 1',
    section: 'ب',
  });
});

test('Android WebView empty or alias MIME types pass avatar and upload checks cleanly', () => {
  assert.equal(normalizeUploadMimeType('photo.jpg', ''), 'image/jpeg');
  assert.equal(normalizeUploadMimeType('avatar.JPG', 'image/jpg'), 'image/jpeg');
  assert.equal(normalizeUploadMimeType('sheet.xlsx', ''), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');

  assert.equal(isAllowedAvatarImageFile('avatar.jpg', '', 120_000).valid, true);
  assert.equal(isAllowedAvatarImageFile('avatar.webp', 'image/webp', 4_500_000).valid, true);
  assert.equal(isAllowedAvatarImageFile('avatar.png', 'image/png', 5_500_000).valid, false);
  assert.equal(isAllowedUploadFile('notes.pdf', '', 250_000).valid, true);
});

test('validateDirectMessageAttachment and validateDirectMessageInput handle optional admin attachments', () => {
  const validImg = validateDirectMessageAttachment('reply.jpg', '', 2_000_000);
  assert.equal(validImg.valid, true);
  assert.equal(validImg.isImage, true);
  assert.equal(validImg.normalizedMime, 'image/jpeg');

  const tooBigImg = validateDirectMessageAttachment('huge.jpg', 'image/jpeg', 6_000_000);
  assert.equal(tooBigImg.valid, false);

  const validPdf = validateDirectMessageAttachment('worksheet.pdf', 'application/pdf', 300_000);
  assert.equal(validPdf.valid, true);
  assert.equal(validPdf.isImage, false);

  const tooBigPdf = validateDirectMessageAttachment('book.pdf', 'application/pdf', 600_000);
  assert.equal(tooBigPdf.valid, false);

  assert.equal(
    validateDirectMessageInput({ recipientAdminId: 'adm-1', body: '', hasAttachment: true }),
    null
  );
  assert.notEqual(
    validateDirectMessageInput({ recipientAdminId: 'adm-1', body: 'م', hasAttachment: true }),
    null
  );
  assert.notEqual(
    validateDirectMessageInput({ recipientAdminId: 'adm-1', body: '', hasAttachment: false }),
    null
  );
});

test('student message delete capability allows unsend only before admin reads it', () => {
  assert.deepEqual(
    getStudentDirectMessageDeleteCapability({ senderRole: 'student', isReadByAdmin: false }),
    { canUnsendForBoth: true, canDeleteForSelfOnly: true }
  );
  assert.deepEqual(
    getStudentDirectMessageDeleteCapability({ senderRole: 'student', isReadByAdmin: true }),
    { canUnsendForBoth: false, canDeleteForSelfOnly: true }
  );
  assert.deepEqual(
    getStudentDirectMessageDeleteCapability({ senderRole: 'admin', isReadByAdmin: true }),
    { canUnsendForBoth: false, canDeleteForSelfOnly: true }
  );
  assert.deepEqual(
    getStudentDirectMessageDeleteCapability({ senderRole: 'admin', isReadByAdmin: false }),
    { canUnsendForBoth: false, canDeleteForSelfOnly: true }
  );
});

test('hidden direct messages and optimistic read sets prevent unread badge blinking', () => {
  const baseMsg = (overrides: Partial<DirectMessageItem>): DirectMessageItem => ({
    id: 'm1',
    schoolId: 'sch1',
    studentId: 'st1',
    studentFullName: 'فاطمة',
    studentGradeLevel: 'الثاني المتوسط',
    studentSection: 'أ',
    recipientAdminId: 'adm1',
    recipientAdminName: 'المشرفة',
    recipientAdminRole: 'supervisor',
    senderRole: 'student',
    senderAdminId: null,
    senderDisplayName: 'فاطمة',
    subject: 'الرياضيات',
    body: 'سؤال حول الواجب',
    isReadByAdmin: false,
    isReadByStudent: true,
    createdAt: '2026-12-13T10:00:00Z',
    ...overrides,
  });

  const msgs: DirectMessageItem[] = [
    baseMsg({ id: 'm1', senderRole: 'student', isReadByAdmin: false, isReadByStudent: true }),
    baseMsg({ id: 'm2', senderRole: 'student', isReadByAdmin: true, isReadByStudent: true }),
    baseMsg({ id: 'm3', senderRole: 'admin', isReadByAdmin: true, isReadByStudent: false }),
    baseMsg({
      id: 'm4',
      senderRole: 'admin',
      isReadByAdmin: true,
      isReadByStudent: false,
      hiddenByStudent: true,
    }),
  ];

  // Admin sees m1 unread until optimistically read
  assert.equal(countUnreadDirectMessagesForAdmin(msgs), 1);
  assert.equal(countUnreadDirectMessagesForAdmin(msgs, new Set(['m1'])), 0);

  // Student visible list excludes m4 (hidden by student) and counts only m3 until optimistically read
  const visible = filterVisibleStudentDirectMessages(msgs);
  assert.deepEqual(
    visible.map((m) => m.id),
    ['m1', 'm2', 'm3']
  );
  assert.equal(countUnreadDirectMessagesForStudent(msgs), 1);
  assert.equal(countUnreadDirectMessagesForStudent(msgs, new Set(['m3'])), 0);
});

test('sanitizeUserFacingErrorMessage strips all Firebase, package ID, SHA-1, APK, anonymous, and raw JSON leaks', () => {
  const fallback = 'تعذر إتمام العملية حالياً، يرجى المحاولة مرة أخرى.';

  // Raw FirestoreErrorInfo JSON permission error
  const jsonPerm = JSON.stringify({
    error: 'Missing or insufficient permissions.',
    operationType: 'write',
    path: 'studentAvatars/st_mxd7pklh_e87a9fabc81a4a',
    authInfo: { userId: '8lkA7OORuSc27bSng5CDt3GkZPA3', isAnonymous: true },
  });
  const sanitizedPerm = sanitizeUserFacingErrorMessage(new Error(jsonPerm), fallback);
  assert.doesNotMatch(sanitizedPerm, /studentAvatars|authInfo|operationType|Anonymous|permissions|8lkA/i);
  assert.match(sanitizedPerm, /صلاحيات/);

  // Leaked SHA-1 / Firebase / APK / Package ID banner from screenshot
  const leakedBanner =
    'تم إغلاق نافذة تسجيل الدخول عبر Google قبل إتمامها. يرجى التأكد من تثبيت أحدث نسخة APK وإضافة بصمة SHA-1 للحزمة (iq.edu.abu_edwad_baneen) في Firebase.';
  const sanitizedBanner = sanitizeUserFacingErrorMessage(new Error(leakedBanner), fallback);
  assert.equal(sanitizedBanner, fallback);
  assert.doesNotMatch(sanitizedBanner, /APK|SHA-1|iq\.edu|abu_edwad|Firebase/i);

  // Anonymous auth / database / origin_mismatch / raw English errors
  assert.equal(
    sanitizeUserFacingErrorMessage('تفعيل خيار Anonymous / مجهول في قاعدة البيانات', fallback),
    fallback
  );
  assert.equal(
    sanitizeUserFacingErrorMessage('origin_mismatch total-research-291ww.firebaseapp.com', fallback),
    fallback
  );
  assert.equal(
    sanitizeUserFacingErrorMessage('TypeError: Cannot read properties of undefined', fallback),
    fallback
  );

  // Legitimate Arabic user-facing messages are preserved cleanly
  const friendly = 'هذا البريد الإلكتروني غير مسجل من قبل الإدارة أو المشرف.';
  assert.equal(sanitizeUserFacingErrorMessage(new Error(friendly), fallback), friendly);

  const sessionExpiredMsg =
    'انتهت صلاحية جلسة الإدارة أو تم تغيير بيانات الدخول. يرجى تسجيل الخروج والدخول مرة أخرى بحساب الإدارة.';
  assert.equal(
    sanitizeUserFacingErrorMessage(new Error(sessionExpiredMsg), fallback),
    sessionExpiredMsg
  );

  const offlineMsg = 'لا يوجد اتصال بالإنترنت حالياً، يرجى التحقق من الاتصال والمحاولة مرة أخرى.';
  assert.equal(sanitizeUserFacingErrorMessage(new Error(offlineMsg), fallback), offlineMsg);
});

test('birthdate validation, exact age, next birthday countdown, and leap-day handling', () => {
  const ref = new Date(2026, 11, 13); // 2026-12-13
  assert.equal(isValidBirthDateParts(2011, 5, 20, ref), true);
  assert.equal(isValidBirthDateParts(2008, 2, 29, ref), true);
  assert.equal(isValidBirthDateParts(2009, 2, 29, ref), false); // 2009 not leap year
  assert.equal(isValidBirthDateParts(2027, 1, 1, ref), false); // future date

  assert.equal(formatBirthDateIso(2011, 5, 4), '2011-05-04');
  assert.deepEqual(parseBirthDateParts('2011-05-04', ref), { year: 2011, month: 5, day: 4 });
  assert.equal(parseBirthDateParts('2009-02-29', ref), null);

  const age = calculateAgeDetails('2011-05-04', ref);
  assert.ok(age);
  assert.equal(age.years, 15);
  assert.equal(age.months, 7);
  assert.equal(age.days, 9);
  assert.match(age.formattedArabic, /15 سنة/);

  // Upcoming birthday next year (2027-05-04)
  const nextBday = getNextBirthdayInfo('2011-05-04', ref);
  assert.ok(nextBday);
  assert.equal(nextBday.isBirthdayToday, false);
  assert.equal(nextBday.turningAge, 16);
  assert.equal(nextBday.nextBirthdayIso, '2027-05-04');
  assert.ok(nextBday.daysUntil > 100 && nextBday.daysUntil < 200);

  // Exact birthday today
  const todayBday = getNextBirthdayInfo('2012-12-13', ref);
  assert.ok(todayBday);
  assert.equal(todayBday.isBirthdayToday, true);
  assert.equal(todayBday.daysUntil, 0);
  assert.equal(todayBday.turningAge, 14);
  assert.equal(isBirthdayMatchingDate(12, 13, ref), true);
  assert.equal(isBirthdayMatchingDate(12, 14, ref), false);
});

test('zodiac catalog boundaries, daily horoscope determinism, and birthday greeting validation', () => {
  assert.equal(getZodiacSignFromDayMonth(3, 21)?.key, 'aries');
  assert.equal(getZodiacSignFromDayMonth(4, 19)?.key, 'aries');
  assert.equal(getZodiacSignFromDayMonth(4, 20)?.key, 'taurus');
  assert.equal(getZodiacSignFromDayMonth(12, 22)?.key, 'capricorn');
  assert.equal(getZodiacSignFromDayMonth(1, 19)?.key, 'capricorn');
  assert.equal(getZodiacSignFromDayMonth(1, 20)?.key, 'aquarius');
  assert.equal(getZodiacSignFromDayMonth(13, 1), null);

  const leo = getZodiacSignFromDayMonth(8, 10)!;
  assert.equal(leo.arabicName, 'برج الأسد');
  const h1 = getDailyZodiacHoroscope(leo, new Date(2026, 11, 13));
  const h2 = getDailyZodiacHoroscope(leo, new Date(2026, 11, 13));
  const hNext = getDailyZodiacHoroscope(leo, new Date(2026, 11, 14));
  assert.deepEqual(h1, h2);
  assert.equal(h1.dateIso, '2026-12-13');
  assert.equal(hNext.dateIso, '2026-12-14');
  assert.ok(h1.overview.length > 10 && h1.studyTip.length > 10);

  assert.ok(validateBirthdayGreetingMessage(' ')) ;
  assert.ok(validateBirthdayGreetingMessage('أ'.repeat(301)));
  assert.equal(validateBirthdayGreetingMessage('كل عام وأنتِ بألف خير وتفوق دائم!'), null);
});

test('cross-role username uniqueness catches duplicates across student and admin accounts case-insensitively', () => {
  const index: AccountCredentialIndexEntry[] = [
    {
      id: 'adm_1',
      role: 'supervisor',
      displayName: 'الست شهرزاد',
      usernameLower: 'shahrazad_admin',
      rawUsername: 'Shahrazad_Admin',
    },
    {
      id: 'st_1',
      role: 'student',
      displayName: 'زينب علي',
      usernameLower: 'zainab_ali',
      rawUsername: 'zainab_ali',
    },
  ];

  // Student tries to take supervisor username with different casing -> exact match!
  const crossConflict = findUsernameConflicts('SHAHRAZAD_ADMIN', index);
  assert.equal(crossConflict.exactMatch?.id, 'adm_1');
  const crossAlert = buildUsernameConflictAlert(crossConflict);
  assert.equal(crossAlert?.type, 'exact');

  // Admin tries to take student username -> exact match!
  const adminVsStudent = findUsernameConflicts('Zainab_Ali', index);
  assert.equal(adminVsStudent.exactMatch?.id, 'st_1');

  // Editing own account ignores self ID
  assert.equal(findUsernameConflicts('zainab_ali', index, 'st_1').exactMatch, null);

  // Suggestions skip both student and admin usernames
  const suggestions = generateUsernameSuggestions('zainab_ali', 'زينب علي', [
    'shahrazad_admin',
    'zainab_ali',
  ]);
  assert.equal(suggestions.includes('zainab_ali'), false);
  assert.equal(suggestions.includes('shahrazad_admin'), false);
  assert.ok(suggestions.length >= 3);
});

test('trilingual i18n (ar/en/ku) resolves directions, HTML lang codes, zodiac traits, and date formatting', () => {
  assert.equal(getLanguageDirection('ar'), 'rtl');
  assert.equal(getLanguageDirection('en'), 'ltr');
  assert.equal(getLanguageDirection('ku'), 'rtl');

  assert.equal(getHtmlLangCode('ar'), 'ar');
  assert.equal(getHtmlLangCode('en'), 'en');
  assert.equal(getHtmlLangCode('ku'), 'ckb');

  assert.equal(ZODIAC_SIGN_KEYS.length, 12);
  assert.equal(getZodiacSignByKey('leo')?.arabicName, 'برج الأسد');
  assert.equal(getZodiacSignByKey('invalid'), null);

  assert.equal(getLocalizedZodiacDetails('leo', 'en').name, 'Leo');
  assert.equal(getLocalizedZodiacDetails('leo', 'ku').name, 'بورجی شێر');
  assert.equal(formatLocalizedDateParts(2026, 4, 15, 'en'), 'April 15, 2026');
  assert.equal(localizeAdminRole('supervisor', 'en', false), 'Supervisor / Teacher');
  assert.equal(localizeAdminRole('director', 'ku', false), 'بەڕێوەبەری قوتابخانە');
  assert.ok(getTranslations('ku').tabProfile.length > 0);

  const receivedFromAdminCap = getStudentDirectMessageDeleteCapability({
    senderRole: 'admin',
    isReadByAdmin: true,
  });
  assert.equal(receivedFromAdminCap.canUnsendForBoth, false);
  assert.equal(receivedFromAdminCap.canDeleteForSelfOnly, true);
});

test('generateShortRandomStudentUsername & generateShortRandomUsernameSuggestions enforce 2 segments <= 6 chars and avoid collisions', () => {
  const taken = new Set<string>();
  for (let i = 0; i < 60; i += 1) {
    const username = generateShortRandomStudentUsername(taken);
    assert.match(username, /^[a-z0-9]{2}_[a-z0-9]{2,3}$/, `Unexpected username shape: ${username}`);
    assert.ok(username.length <= 6, `Username exceeds 6 chars: ${username}`);
    assert.equal(taken.has(username), false);
    taken.add(username);
  }

  // Deterministic constant RNG collides on attempt loop and exercises the sequential fallback scan
  const fallbackUser1 = generateShortRandomStudentUsername([], () => 0);
  const fallbackUser2 = generateShortRandomStudentUsername([fallbackUser1], () => 0);
  assert.match(fallbackUser1, /^[a-z0-9]{2}_[a-z0-9]{2,3}$/);
  assert.match(fallbackUser2, /^[a-z0-9]{2}_[a-z0-9]{2,3}$/);
  assert.notEqual(fallbackUser1, fallbackUser2);
  assert.ok(fallbackUser2.length <= 6);

  const suggestions = generateShortRandomUsernameSuggestions(['ab_cde'], 6);
  assert.equal(suggestions.length, 6);
  assert.equal(new Set(suggestions).size, 6);
  for (const s of suggestions) {
    assert.match(s, /^[a-z0-9]{2}_[a-z0-9]{2,3}$/);
    assert.ok(s.length <= 6);
  }
});

test('getFullDailyZodiacBulletin & hasFullBulletinFields deliver complete unrestricted horoscopes with zodiac compatibility across all 12 signs & languages', () => {
  for (const signKey of ZODIAC_SIGN_KEYS) {
    for (const lang of ['ar', 'en', 'ku'] as const) {
      const bulletin = getFullDailyZodiacBulletin(signKey, lang, new Date(2026, 11, 16));
      assert.ok(bulletin.title.trim().length > 5);
      assert.ok(bulletin.paragraph.trim().length > 40);
      assert.ok(bulletin.compatibility.trim().length > 15);
      assert.ok(bulletin.studyAdvice.trim().length > 15);
      assert.ok(bulletin.positiveFocus.trim().length > 5);
      assert.equal(hasFullBulletinFields(bulletin), true);
    }
  }

  // Legacy bulletins without compatibility field must be rejected so fresh full bulletins are generated
  assert.equal(
    hasFullBulletinFields({
      dateIso: '2026-12-16',
      signKey: 'leo',
      language: 'ar',
      title: 'نشرة سابقة',
      paragraph: 'نص مختصر',
      studyAdvice: 'نصيحة',
      positiveFocus: 'تركيز',
    }),
    false
  );
});

test('getSeasonalThemeForDate maps all 12 months and 4 seasons across ar/en/ku with Light and Dark color tokens', () => {
  const expectedSeasons = [
    'winter', 'winter', 'spring', 'spring', 'spring', 'summer',
    'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter',
  ] as const;

  const uniqueHeroCards = new Set<string>();
  for (let m = 1; m <= 12; m += 1) {
    const d = new Date(2026, m - 1, 15);
    const themeAr = getSeasonalThemeForDate(d, 'ar');
    const themeEn = getSeasonalThemeForDate(d, 'en');
    const themeKu = getSeasonalThemeForDate(d, 'ku');

    assert.equal(themeAr.month, m);
    assert.equal(themeAr.season, expectedSeasons[m - 1]);
    assert.ok(themeAr.seasonLabel.length > 3 && themeAr.monthLabel.length > 3);
    assert.ok(themeEn.seasonLabel.length > 3 && themeEn.monthLabel.length > 3);
    assert.ok(themeKu.seasonLabel.length > 3 && themeKu.monthLabel.length > 3);
    assert.ok(themeAr.heroCard.includes('dark:'), `Month ${m} heroCard must include dark: variant`);
    assert.ok(themeAr.cardSurface.includes('dark:'), `Month ${m} cardSurface must include dark: variant`);
    assert.ok(themeAr.primaryBtn.includes('text-white'), `Month ${m} primaryBtn must ensure high contrast`);
    uniqueHeroCards.add(themeAr.monthLabel);
  }
  assert.equal(uniqueHeroCards.size, 12);
});

test('groupBirthdayGreetingsIntoThreads orders newest parent wishes first and groups replies chronologically', () => {
  const items: BirthdayGreetingItem[] = [
    {
      id: 'g_old',
      targetStudentId: 'st_1',
      schoolId: 'main_school',
      senderUid: 'u1',
      senderRole: 'student',
      senderName: 'مريم حسن',
      senderGradeInfo: 'الأول المتوسط · أ',
      message: 'عيد ميلاد سعيد!',
      celebrationYear: 2026,
      createdAt: '2026-12-16T08:00:00.000Z',
    },
    {
      id: 'g_new',
      targetStudentId: 'st_1',
      schoolId: 'main_school',
      senderUid: 'u2',
      senderRole: 'admin',
      senderName: 'إدارة المدرسة',
      senderGradeInfo: 'مديرة المدرسة',
      message: 'ألف مبروك التفوق وعيد ميلاد سعيد!',
      celebrationYear: 2026,
      createdAt: '2026-12-16T10:00:00.000Z',
    },
    {
      id: 'r_second',
      targetStudentId: 'st_1',
      schoolId: 'main_school',
      senderUid: 'u1',
      senderRole: 'student',
      senderName: 'مريم حسن',
      senderGradeInfo: 'الأول المتوسط · أ',
      message: 'تدللين تستاهلين!',
      celebrationYear: 2026,
      parentGreetingId: 'g_old',
      replyToSenderName: 'فاطمة علي',
      createdAt: '2026-12-16T09:15:00.000Z',
    },
    {
      id: 'r_first',
      targetStudentId: 'st_1',
      schoolId: 'main_school',
      senderUid: 'st_1',
      senderRole: 'student',
      senderName: 'فاطمة علي',
      senderGradeInfo: 'الأول المتوسط · أ',
      message: 'شكراً جزيلاً مريم!',
      celebrationYear: 2026,
      parentGreetingId: 'g_old',
      replyToSenderName: 'مريم حسن',
      createdAt: '2026-12-16T08:30:00.000Z',
    },
    {
      id: 'g_orphan_reply',
      targetStudentId: 'st_1',
      schoolId: 'main_school',
      senderUid: 'u3',
      senderRole: 'student',
      senderName: 'زهراء عادل',
      senderGradeInfo: 'الأول المتوسط · ب',
      message: 'كل عام وأنتِ بخير',
      celebrationYear: 2026,
      parentGreetingId: 'missing_parent',
      createdAt: '2026-12-16T07:00:00.000Z',
    },
  ];

  const threads = groupBirthdayGreetingsIntoThreads(items);
  assert.equal(threads.length, 3);
  assert.equal(threads[0].root.id, 'g_new');
  assert.equal(threads[0].replies.length, 0);

  assert.equal(threads[1].root.id, 'g_old');
  assert.deepEqual(
    threads[1].replies.map((r) => r.id),
    ['r_first', 'r_second']
  );

  // Orphaned reply becomes visible standalone card instead of silently disappearing
  assert.equal(threads[2].root.id, 'g_orphan_reply');
  assert.equal(threads[2].replies.length, 0);
});

test('decodeSpreadsheetTextBuffer decodes UTF-8, UTF-16LE BOM Excel CSV, and windows-1256 Arabic CSV', () => {
  const sampleCsv = 'الاسم,الصف,الشعبة\nفاطمة علي,الأول المتوسط,أ';

  // UTF-8 with BOM
  const utf8Bom = Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(sampleCsv, 'utf8')]);
  assert.equal(decodeSpreadsheetTextBuffer(utf8Bom), sampleCsv);

  // UTF-16LE with BOM (Excel "Unicode Text")
  const utf16Le = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(sampleCsv, 'utf16le')]);
  assert.equal(decodeSpreadsheetTextBuffer(utf16Le), sampleCsv);

  // Legacy Arabic Windows-1256 bytes (e.g. "فاطمة" = 0xDD 0xC7 0xD8 0xE3 0xC9)
  const win1256Sample = new Uint8Array([0xdd, 0xc7, 0xd8, 0xe3, 0xc9]);
  assert.equal(decodeSpreadsheetTextBuffer(win1256Sample), 'فاطمة');
});

test('sanitizeContactLinks preserves Telegram/Facebook/WhatsApp HTTPS links and strips all email/mailto/unsafe entries', () => {
  const sanitized = sanitizeContactLinks([
    { platform: 'telegram', label: 'تيليغرام', url: 'https://t.me/abu_edwad_school' },
    { platform: 'facebook', label: 'فيسبوك', url: 'http://www.facebook.com/schoolpage' },
    { platform: 'whatsapp', label: 'واتساب', url: 'https://wa.me/9647700000000' },
    { platform: 'custom', label: 'Gmail Email', url: 'mailto:test@gmail.com' },
    { platform: 'custom', label: 'البريد الإلكتروني', url: 'https://mail.google.com/mail' },
    { platform: 'website', label: 'Bad JS', url: 'javascript:alert(1)' },
  ]);

  assert.equal(sanitized.length, 3);
  assert.equal(sanitized[0].platform, 'telegram');
  assert.equal(sanitized[0].url, 'https://t.me/abu_edwad_school');
  assert.equal(sanitized[1].platform, 'facebook');
  assert.equal(sanitized[1].url, 'https://www.facebook.com/schoolpage');
  assert.equal(sanitized[2].platform, 'whatsapp');
  assert.equal(sanitized.some((l) => /email|gmail|بريد|mailto/i.test(`${l.label} ${l.url}`)), false);
});

test('hasValidDailyBulletinFields rejects HTML/error responses and empty fields while accepting valid daily bulletins', () => {
  assert.equal(hasValidDailyBulletinFields({ error: '<!doctype html><html></html>' }), false);
  assert.equal(hasValidDailyBulletinFields({ paragraph: '', compatibility: '' }), false);
  assert.equal(hasValidDailyBulletinFields(null), false);

  const valid = getFullDailyZodiacBulletin('scorpio', 'ar', new Date('2026-12-16T08:00:00Z'));
  assert.equal(hasValidDailyBulletinFields(valid), true);
});

test('evaluatePublicReleaseUpdate and getDefaultPublicSchoolConfig track OTA version upgrades cleanly', () => {
  const defaults = getDefaultPublicSchoolConfig();
  assert.equal(defaults.id, 'main_school');
  assert.equal(defaults.releaseVersionCode, 1);

  assert.deepEqual(
    evaluatePublicReleaseUpdate({ bundledReleaseCode: 1, seenReleaseCode: null, remoteReleaseCode: 1 }),
    { hasUpdate: false, nextBaselineCodeToPersist: 1 }
  );
  assert.deepEqual(
    evaluatePublicReleaseUpdate({ bundledReleaseCode: 1, seenReleaseCode: 1, remoteReleaseCode: 2 }),
    { hasUpdate: true, nextBaselineCodeToPersist: null }
  );
  assert.deepEqual(
    evaluatePublicReleaseUpdate({ bundledReleaseCode: 1, seenReleaseCode: 2, remoteReleaseCode: 2 }),
    { hasUpdate: false, nextBaselineCodeToPersist: null }
  );
});

test('formatStudentFacingContactLabel and formatStudentFacingThreadLabel hide admin names and role titles', () => {
  assert.equal(
    formatStudentFacingContactLabel({ subjects: ['التربية الإسلامية'] }, 'ar'),
    'مدرس المادة — التربية الإسلامية'
  );
  assert.equal(
    formatStudentFacingContactLabel({ subjects: [] }, 'ar'),
    'إدارة المدرسة'
  );
  assert.equal(
    formatStudentFacingContactLabel({ subjects: ['Mathematics'] }, 'en'),
    'Subject Teacher — Mathematics'
  );
  assert.equal(
    formatStudentFacingContactLabel({ subjects: [] }, 'en'),
    'School Administration'
  );
  assert.equal(
    formatStudentFacingThreadLabel(undefined, 'التربية الإسلامية', 'ar'),
    'مدرس المادة — التربية الإسلامية'
  );
  assert.equal(
    formatStudentFacingThreadLabel(undefined, '', 'ar'),
    'إدارة المدرسة'
  );
  const arLabel = formatStudentFacingContactLabel({ subjects: [] }, 'ar');
  assert.equal(/مشرف رئيسي|الأدمن الرئيسي/.test(arLabel), false);
});

test('normalizeGithubRepoSlug, buildGithubReleaseAssetUrls & extractGithubRepoFromUrls resolve direct APK/IPA GitHub URLs', () => {
  assert.equal(normalizeGithubRepoSlug('school/mutafawiqat-app'), 'school/mutafawiqat-app');
  assert.equal(
    normalizeGithubRepoSlug('https://github.com/school/mutafawiqat-app/releases/latest/download/BawabatAlMutafaweqat-android.apk'),
    'school/mutafawiqat-app'
  );
  assert.equal(
    normalizeGithubRepoSlug('git@github.com:school/mutafawiqat-app.git'),
    'school/mutafawiqat-app'
  );
  assert.equal(normalizeGithubRepoSlug('https://evil.com/owner/repo'), null);
  assert.equal(normalizeGithubRepoSlug('../bad'), null);

  const urls = buildGithubReleaseAssetUrls('https://github.com/school/mutafawiqat-app');
  assert.ok(urls);
  assert.equal(
    urls.apkUrl,
    'https://github.com/school/mutafawiqat-app/releases/latest/download/BawabatAlMutafaweqat-android.apk'
  );
  assert.equal(
    urls.ipaUrl,
    'https://github.com/school/mutafawiqat-app/releases/latest/download/BawabatAlMutafaweqat-ios.ipa'
  );
  assert.equal(
    urls.iosPlistUrl,
    'https://github.com/school/mutafawiqat-app/releases/latest/download/ios-manifest.plist'
  );
  assert.equal(
    extractGithubRepoFromUrls('', urls.apkUrl, null),
    'school/mutafawiqat-app'
  );
});

test('parseGithubReleasePayload supports app-release.json and GitHub REST API releases/latest payloads', () => {
  const manifest = parseGithubReleasePayload({
    versionCode: 14,
    versionName: '1.0.14',
    releaseTitle: 'إصدار جديد',
    releaseNotes: 'تحسينات الأداء',
    apkUrl: 'https://github.com/org/app/releases/latest/download/BawabatAlMutafaweqat-android.apk',
    ipaUrl: 'https://github.com/org/app/releases/latest/download/BawabatAlMutafaweqat-ios.ipa',
    iosPlistUrl: 'https://github.com/org/app/releases/latest/download/ios-manifest.plist',
    iosSigned: true,
  });
  assert.ok(manifest);
  assert.equal(manifest.versionCode, 14);
  assert.equal(manifest.versionName, '1.0.14');
  assert.equal(manifest.iosSigned, true);

  const apiRelease = parseGithubReleasePayload({
    tag_name: 'v1.0.18',
    name: 'Release 1.0.18',
    body: 'إصلاح شامل للتحديث',
    published_at: '2026-12-17T08:00:00Z',
    assets: [
      {
        name: 'BawabatAlMutafaweqat-android.apk',
        browser_download_url: 'https://github.com/org/app/releases/download/v1.0.18/BawabatAlMutafaweqat-android.apk',
      },
      {
        name: 'BawabatAlMutafaweqat-ios.ipa',
        browser_download_url: 'https://github.com/org/app/releases/download/v1.0.18/BawabatAlMutafaweqat-ios.ipa',
      },
    ],
  });
  assert.ok(apiRelease);
  assert.equal(apiRelease.versionCode, 18);
  assert.match(apiRelease.apkUrl, /\.apk$/);
  assert.match(apiRelease.ipaUrl, /\.ipa$/);
  assert.equal(apiRelease.iosSigned, false);
});

test('resolveEffectiveReleaseUpdate detects newer GitHub APK/IPA builds on native even without manual Firestore bump', () => {
  const repoUrls = buildGithubReleaseAssetUrls('school/portal')!;
  const resolution = resolveEffectiveReleaseUpdate({
    platform: 'android',
    installedNativeVersionCode: 5,
    bundledReleaseCode: 1,
    seenReleaseCode: 1,
    publicConfig: {
      releaseVersionCode: 1,
      releaseVersionLabel: '1.0.0',
      releaseTitle: '',
      releaseNotes: '',
      apkDownloadUrl: '',
      iosDownloadUrl: '',
    },
    githubRelease: {
      versionCode: 6,
      versionName: '1.0.6',
      releaseTitle: 'تحديث مباشر للأندرويد',
      releaseNotes: 'ميزات جديدة',
      apkUrl: repoUrls.apkUrl,
      ipaUrl: repoUrls.ipaUrl,
      iosPlistUrl: repoUrls.iosPlistUrl,
      iosSigned: false,
      publishedAt: '2026-12-17T08:00:00Z',
    },
    repoUrls,
  });

  assert.equal(resolution.hasUpdate, true);
  assert.equal(resolution.hasBinaryUpdate, true);
  assert.equal(resolution.hasDataUpdate, false);
  assert.equal(resolution.nextVersionLabel, '1.0.6');
  assert.equal(resolution.apkUrl, repoUrls.apkUrl);
  assert.equal(resolution.targetNativeVersionCode, 6);

  // Once the APK v6 is installed on device, the prompt disappears cleanly
  const upToDate = resolveEffectiveReleaseUpdate({
    platform: 'android',
    installedNativeVersionCode: 6,
    bundledReleaseCode: 1,
    seenReleaseCode: 1,
    publicConfig: {
      releaseVersionCode: 1,
      releaseVersionLabel: '1.0.0',
      releaseTitle: '',
      releaseNotes: '',
      apkDownloadUrl: '',
      iosDownloadUrl: '',
    },
    githubRelease: {
      versionCode: 6,
      versionName: '1.0.6',
      releaseTitle: 'تحديث مباشر للأندرويد',
      releaseNotes: 'ميزات جديدة',
      apkUrl: repoUrls.apkUrl,
      ipaUrl: repoUrls.ipaUrl,
      iosPlistUrl: repoUrls.iosPlistUrl,
      iosSigned: false,
      publishedAt: '2026-12-17T08:00:00Z',
    },
    repoUrls,
  });
  assert.equal(upToDate.hasUpdate, false);
  assert.equal(upToDate.hasBinaryUpdate, false);
});

test('detectNewStudentNotifications stays silent on initial baseline and detects notices, own grades, and schedule updates without duplicates', () => {
  const baseStudent = {
    id: 'student-1',
    adminId: 'admin-1',
    schoolId: 'school-1',
    schoolName: 'ثانوية المتفوقات الثانية',
    fullName: 'نور الهدى علي',
    gradeLevel: 'الثاني المتوسط',
    section: 'شعبة أ',
    parentPhone: '',
    notes: '',
    createdAt: '2026-09-01T08:00:00Z',
    updatedAt: '2026-09-01T08:00:00Z',
  };

  const basePortal = {
    student: baseStudent,
    grades: [
      {
        id: 'g-1',
        studentId: 'student-1',
        subject: 'الرياضيات',
        score: 90,
        maxScore: 100,
        term: 'الفصل الأول',
        teacherNote: 'ممتاز',
        updatedAt: '2026-10-01T08:00:00Z',
      },
    ],
    weeklySchedule: [
      {
        id: 'sch-1',
        studentId: 'student-1',
        dayOfWeek: 'الأحد' as const,
        periodOrder: 1,
        startTime: '08:00',
        endTime: '08:45',
        subject: 'الفيزياء',
        teacherName: 'الإدارة',
        room: '1',
      },
    ],
    scheduleImages: [
      {
        id: 'img-1',
        schoolId: 'school-1',
        targetScope: 'section' as const,
        targetGrade: 'الثاني المتوسط',
        targetSection: 'شعبة أ',
        targetStudentId: null,
        title: 'جدول الأحد',
        originalName: 'sun.png',
        mimeType: 'image/png',
        fileSize: 1024,
        createdAt: '2026-10-01T08:00:00Z',
      },
    ],
    notices: [
      {
        id: 'n-1',
        studentId: 'student-1',
        title: 'تبليغ سابق',
        body: 'نص',
        priority: 'normal' as const,
        isRead: false,
        createdAt: '2026-10-01T08:00:00Z',
      },
    ],
  };

  const initial = detectNewStudentNotifications(null, basePortal, '2026-10-02T08:00:00Z');
  assert.equal(initial.alerts.length, 0);

  const same = detectNewStudentNotifications(
    initial.nextSnapshot,
    basePortal,
    '2026-10-02T08:01:00Z'
  );
  assert.equal(same.alerts.length, 0);

  const withNewNotice = detectNewStudentNotifications(
    same.nextSnapshot,
    {
      ...basePortal,
      notices: [
        ...basePortal.notices,
        {
          id: 'n-2',
          studentId: 'student-1',
          title: 'عطلة رسمية غداً',
          body: 'بمناسبة اليوم الوطني',
          priority: 'important' as const,
          isRead: false,
          createdAt: '2026-10-02T09:00:00Z',
        },
      ],
    },
    '2026-10-02T09:00:00Z'
  );
  assert.equal(withNewNotice.alerts.length, 1);
  assert.equal(withNewNotice.alerts[0].type, 'notice');
  assert.equal(withNewNotice.alerts[0].targetTab, 'notices');
  assert.equal(withNewNotice.alerts[0].message, 'عطلة رسمية غداً');

  const withGradeUpdate = detectNewStudentNotifications(
    withNewNotice.nextSnapshot,
    {
      ...basePortal,
      notices: [
        ...basePortal.notices,
        {
          id: 'n-2',
          studentId: 'student-1',
          title: 'عطلة رسمية غداً',
          body: 'بمناسبة اليوم الوطني',
          priority: 'important' as const,
          isRead: false,
          createdAt: '2026-10-02T09:00:00Z',
        },
      ],
      grades: [
        { ...basePortal.grades[0], score: 98, updatedAt: '2026-10-02T10:00:00Z' },
        {
          id: 'g-other',
          studentId: 'student-2',
          subject: 'الكيمياء',
          score: 77,
          maxScore: 100,
          term: 'الفصل الأول',
          teacherNote: '',
          updatedAt: '2026-10-02T10:00:00Z',
        },
      ],
    },
    '2026-10-02T10:00:00Z'
  );
  assert.equal(withGradeUpdate.alerts.length, 1);
  assert.equal(withGradeUpdate.alerts[0].type, 'grade');
  assert.equal(withGradeUpdate.alerts[0].targetTab, 'grades');
  assert.equal(withGradeUpdate.alerts[0].message, 'الرياضيات — 98/100');

  const withScheduleUpdates = detectNewStudentNotifications(
    withGradeUpdate.nextSnapshot,
    {
      ...basePortal,
      notices: [
        ...basePortal.notices,
        {
          id: 'n-2',
          studentId: 'student-1',
          title: 'عطلة رسمية غداً',
          body: 'بمناسبة اليوم الوطني',
          priority: 'important' as const,
          isRead: false,
          createdAt: '2026-10-02T09:00:00Z',
        },
      ],
      grades: [{ ...basePortal.grades[0], score: 98, updatedAt: '2026-10-02T10:00:00Z' }],
      weeklySchedule: [{ ...basePortal.weeklySchedule[0], subject: 'الأحياء' }],
      scheduleImages: [
        ...basePortal.scheduleImages,
        {
          id: 'img-2',
          schoolId: 'school-1',
          targetScope: 'section' as const,
          targetGrade: 'الثاني المتوسط',
          targetSection: 'شعبة أ',
          targetStudentId: null,
          title: 'جدول الامتحانات الشهري',
          originalName: 'monthly.png',
          mimeType: 'image/png',
          fileSize: 2048,
          createdAt: '2026-10-02T11:00:00Z',
        },
      ],
    },
    '2026-10-02T11:00:00Z'
  );
  assert.equal(withScheduleUpdates.alerts.length, 2);
  assert.ok(withScheduleUpdates.alerts.every((a) => a.type === 'schedule'));
  assert.ok(withScheduleUpdates.alerts.every((a) => a.targetTab === 'schedule'));

  const switchedAccount = detectNewStudentNotifications(
    withScheduleUpdates.nextSnapshot,
    {
      ...basePortal,
      student: { ...baseStudent, id: 'student-99' },
    },
    '2026-10-02T12:00:00Z'
  );
  assert.equal(switchedAccount.alerts.length, 0);
});

test('resolveEffectiveReleaseUpdate prefers server-side proxied release URLs over raw GitHub URLs', () => {
  const repoUrls = buildGithubReleaseAssetUrls('private-org/school-app')!;
  const proxiedApk = 'https://portal.example.org/api/app/release/download/android?repo=private-org%2Fschool-app';
  const proxiedIpa = 'https://portal.example.org/api/app/release/download/ios?repo=private-org%2Fschool-app';

  const resolution = resolveEffectiveReleaseUpdate({
    platform: 'android',
    installedNativeVersionCode: 18,
    bundledReleaseCode: 1,
    seenReleaseCode: 1,
    publicConfig: {
      releaseVersionCode: 2,
      releaseVersionLabel: '1.0.19',
      releaseTitle: 'تحديث جديد',
      releaseNotes: 'مظهر جديد',
      apkDownloadUrl: repoUrls.apkUrl,
      iosDownloadUrl: repoUrls.ipaUrl,
    },
    githubRelease: {
      versionCode: 19,
      versionName: '1.0.19',
      releaseTitle: 'تحديث مباشر',
      releaseNotes: 'دون مسح البيانات',
      apkUrl: proxiedApk,
      ipaUrl: proxiedIpa,
      iosPlistUrl: 'https://portal.example.org/api/app/release/ios-manifest.plist?repo=private-org%2Fschool-app',
      iosSigned: false,
      publishedAt: '2026-12-19T08:00:00Z',
    },
    repoUrls,
  });

  assert.equal(resolution.apkUrl, proxiedApk);
  assert.equal(resolution.ipaUrl, proxiedIpa);
  assert.equal(resolution.hasBinaryUpdate, true);
  assert.equal(resolution.targetNativeVersionCode, 19);
});

test('persisted notification snapshot helpers survive restart and reject wrong student or invalid JSON', () => {
  const snap = {
    studentId: 'student-1',
    unreadNoticeIds: ['n-1'],
    gradeSignatures: { 'g-1': 'الرياضيات|90|100|الفصل الأول||2026-10-01' },
    scheduleSignatures: { 's-1': 'الأحد|1|08:00|08:45|فيزياء|الإدارة|1' },
    scheduleImageIds: ['img-1'],
  };
  const serialized = serializeStudentNotificationSnapshot(snap);
  const restored = parseStudentNotificationSnapshot(serialized, 'student-1');
  assert.deepEqual(restored, snap);
  assert.equal(parseStudentNotificationSnapshot(serialized, 'student-2'), null);
  assert.equal(parseStudentNotificationSnapshot('{bad json', 'student-1'), null);
  assert.equal(parseStudentNotificationSnapshot(null, 'student-1'), null);
});

test('download progress formatters and monotonic native version comparison work accurately', () => {
  assert.equal(formatDownloadBytesLabel(512 * 1024), '512 KB');
  assert.equal(formatDownloadBytesLabel(12.5 * 1024 * 1024), '12.5 MB');
  assert.equal(
    formatDownloadProgressSummary({
      bytesRead: 10 * 1024 * 1024,
      totalBytes: 25 * 1024 * 1024,
      percent: 40,
    }),
    '40% · 10.0 MB / 25.0 MB'
  );
  assert.equal(
    formatDownloadProgressSummary({
      bytesRead: 3.2 * 1024 * 1024,
      totalBytes: -1,
      percent: 0,
    }),
    '3.2 MB'
  );
  assert.equal(isNewerNativeVersionCode(18, 19), true);
  assert.equal(isNewerNativeVersionCode(18, 18), false);
  assert.equal(isNewerNativeVersionCode(18, 12), false);
});

test('sanitizeUserFacingErrorMessage keeps actionable admin re-login message intact', () => {
  const msg =
    'تعذر إتمام الحفظ بسبب صلاحيات الجلسة الحالية. يرجى تسجيل الخروج والدخول مرة أخرى بحساب الإدارة المعتمد.';
  assert.equal(sanitizeUserFacingErrorMessage(new Error(msg), 'خطأ عام'), msg);
});

test('resolveEffectiveReleaseUpdate strictly hides native update banner when installed version is equal or newer even if cloud releaseVersionCode is bumped', () => {
  const baseCfg = {
    releaseVersionCode: 5,
    releaseVersionLabel: '1.0.5',
    releaseTitle: 'تحديث',
    releaseNotes: 'ملاحظات',
    apkDownloadUrl: 'https://example.com/app.apk',
    iosDownloadUrl: 'https://example.com/app.ipa',
  };

  const equalGh = resolveEffectiveReleaseUpdate({
    platform: 'android',
    installedNativeVersionCode: 18,
    bundledReleaseCode: 1,
    seenReleaseCode: 1,
    publicConfig: baseCfg,
    githubRelease: {
      versionCode: 18,
      versionName: '1.0.18',
      releaseTitle: 'Same',
      releaseNotes: '',
      apkUrl: 'https://example.com/release18.apk',
      ipaUrl: '',
      iosPlistUrl: '',
      iosSigned: false,
      publishedAt: '',
    },
    repoUrls: null,
  });
  assert.equal(equalGh.hasBinaryUpdate, false);
  assert.equal(equalGh.hasUpdate, false);

  const installedNewer = resolveEffectiveReleaseUpdate({
    platform: 'android',
    installedNativeVersionCode: 20,
    bundledReleaseCode: 1,
    seenReleaseCode: 1,
    publicConfig: baseCfg,
    githubRelease: {
      versionCode: 18,
      versionName: '1.0.18',
      releaseTitle: 'Old',
      releaseNotes: '',
      apkUrl: 'https://example.com/release18.apk',
      ipaUrl: '',
      iosPlistUrl: '',
      iosSigned: false,
      publishedAt: '',
    },
    repoUrls: null,
  });
  assert.equal(installedNewer.hasBinaryUpdate, false);
  assert.equal(installedNewer.hasUpdate, false);

  const remoteNewer = resolveEffectiveReleaseUpdate({
    platform: 'android',
    installedNativeVersionCode: 18,
    bundledReleaseCode: 1,
    seenReleaseCode: 18,
    publicConfig: baseCfg,
    githubRelease: {
      versionCode: 19,
      versionName: '1.0.19',
      releaseTitle: 'New',
      releaseNotes: '',
      apkUrl: 'https://example.com/release19.apk',
      ipaUrl: '',
      iosPlistUrl: '',
      iosSigned: false,
      publishedAt: '',
    },
    repoUrls: null,
  });
  assert.equal(remoteNewer.hasBinaryUpdate, true);
  assert.equal(remoteNewer.hasUpdate, true);

  const cloudOlderThanInstalled = resolveEffectiveReleaseUpdate({
    platform: 'android',
    installedNativeVersionCode: 18,
    bundledReleaseCode: 1,
    seenReleaseCode: 1,
    publicConfig: baseCfg,
    githubRelease: null,
    repoUrls: null,
  });
  assert.equal(cloudOlderThanInstalled.hasBinaryUpdate, false);
  assert.equal(cloudOlderThanInstalled.hasUpdate, false);
});

test('notice self-hide filters isolate student vs admin deletion and exclude hidden notices from unread counts and alerts', () => {
  const notices = [
    {
      id: 'n1',
      studentId: 'st1',
      title: 'تبليغ 1',
      body: 'محتوى',
      priority: 'normal' as const,
      isRead: false,
      hiddenByStudent: true,
      hiddenByAdmin: false,
      createdAt: '2026-12-01T00:00:00Z',
    },
    {
      id: 'n2',
      studentId: 'st1',
      title: 'تبليغ 2',
      body: 'محتوى',
      priority: 'important' as const,
      isRead: false,
      hiddenByStudent: false,
      hiddenByAdmin: true,
      createdAt: '2026-12-02T00:00:00Z',
    },
  ];
  assert.deepEqual(filterVisibleStudentNotices(notices).map((n) => n.id), ['n2']);
  assert.deepEqual(filterVisibleAdminNotices(notices).map((n) => n.id), ['n1']);
  assert.equal(countUnreadNotices(notices), 1);

  const student = {
    id: 'st1',
    adminId: 'a1',
    schoolId: 'main_school',
    schoolName: 'ثانوية المتفوقات الثانية',
    fullName: 'نور',
    gradeLevel: 'الثاني المتوسط',
    section: 'شعبة أ',
    parentPhone: '',
    notes: '',
    createdAt: '2026-09-01T00:00:00Z',
    updatedAt: '2026-09-01T00:00:00Z',
  };
  const baseline = detectNewStudentNotifications(
    null,
    { student, grades: [], weeklySchedule: [], notices: [] },
    '2026-12-01T00:00:00Z'
  );
  const after = detectNewStudentNotifications(
    baseline.nextSnapshot,
    { student, grades: [], weeklySchedule: [], notices },
    '2026-12-03T00:00:00Z'
  );
  assert.deepEqual(after.alerts.map((a) => a.id), ['notice:n2']);
});

test('validateStudentCreatePayload enforces all Firestore student create invariants', () => {
  const username = generateShortRandomStudentUsername([]);
  const accessCode = generateReadableStudentPassword(8);
  const studentId = 'st_test_123456';
  const authUid = '5qY2DgId9AUU5YWphOhj3hcUhT62';
  const claimId = sha256HexSync(`code:${username.toLowerCase()}:${accessCode}`);

  const validPayload: Record<string, unknown> = {
    id: studentId,
    schoolId: 'main_school',
    schoolName: 'ثانوية المتفوقات الثانية في تربية ميسان',
    adminId: 'adm_primary',
    fullName: 'زينب علي حسن',
    gradeLevel: 'الثاني المتوسط',
    section: 'شعبة أ',
    parentPhone: '',
    notes: '',
    username,
    accessCode,
    linkedEmail: '',
    linkedUid: '',
    claimId,
    hasAvatar: false,
    messagingBlocked: false,
    messagingBlockedReason: '',
    createdByUid: authUid,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  assert.equal(validateStudentCreatePayload(validPayload, studentId, authUid), null);
  assert.notEqual(
    validateStudentCreatePayload({ ...validPayload, extraField: true }, studentId, authUid),
    null
  );
  assert.notEqual(
    validateStudentCreatePayload({ ...validPayload, createdByUid: 'other_uid' }, studentId, authUid),
    null
  );
  assert.notEqual(
    validateStudentCreatePayload({ ...validPayload, username: 'اسم' }, studentId, authUid),
    null
  );
  assert.notEqual(
    validateStudentCreatePayload({ ...validPayload, accessCode: '12' }, studentId, authUid),
    null
  );
});

test('push token validation and deterministic safe document ID generation', () => {
  assert.equal(isValidPushTokenValue(''), false);
  assert.equal(isValidPushTokenValue('short'), false);
  assert.equal(isValidPushTokenValue('invalid token with spaces'), false);
  const sampleToken = 'fcm_token_example_1234567890_abcdefghijklmnopqrstuvwxyz';
  assert.equal(isValidPushTokenValue(sampleToken), true);
  const docId1 = buildPushTokenDocId(sampleToken);
  const docId2 = buildPushTokenDocId(`  ${sampleToken}  `);
  assert.equal(docId1, docId2);
  assert.match(docId1, /^pt_[a-f0-9]{48}$/);
});

test('detectNewStudentNotifications alerts on new/updated exams, files, unread admin messages, and incoming birthdays without false alerts on v1 snapshot migration', () => {
  const student = {
    id: 'st-full',
    linkedUid: 'uid-student-1',
  };

  // Legacy v1 snapshot stored before exam/file/message/birthday tracking existed
  const legacyV1Snapshot = parseStudentNotificationSnapshot(
    JSON.stringify({
      studentId: 'st-full',
      unreadNoticeIds: [],
      gradeSignatures: {},
      scheduleSignatures: {},
      scheduleImageIds: [],
    }),
    'st-full'
  );
  assert.ok(legacyV1Snapshot);

  // First open after upgrading must silently populate missing exam/file/message buckets without spurious alerts
  const hydrated = detectNewStudentNotifications(
    legacyV1Snapshot,
    {
      student,
      grades: [],
      weeklySchedule: [],
      notices: [],
      examSchedule: [
        {
          id: 'ex-1',
          studentId: 'st-full',
          subject: 'الكيمياء',
          examDate: '2026-12-22',
          examTime: '08:30',
          hall: 'قاعة 1',
          syllabus: 'الفصل الأول',
        },
      ],
      files: [
        {
          id: 'f-1',
          schoolId: 'main_school',
          targetScope: 'school',
          targetGrade: '',
          targetSection: '',
          targetStudentId: null,
          title: 'ملخص الكيمياء',
          description: '',
          originalName: 'chem.pdf',
          mimeType: 'application/pdf',
          fileSize: 2048,
          createdAt: '2026-12-10T08:00:00.000Z',
        },
      ],
      directMessages: [
        {
          id: 'dm-old',
          schoolId: 'main_school',
          studentId: 'st-full',
          studentFullName: 'زهراء',
          studentGradeLevel: 'الثاني المتوسط',
          studentSection: 'أ',
          recipientAdminId: 'adm-1',
          recipientAdminName: 'إدارة المدرسة',
          recipientAdminRole: 'primary',
          senderRole: 'admin',
          senderAdminId: 'adm-1',
          senderDisplayName: 'إدارة المدرسة',
          subject: 'تنويه سابق',
          body: 'رسالة قديمة',
          isReadByAdmin: true,
          isReadByStudent: false,
          createdAt: '2026-12-10T08:00:00.000Z',
        },
      ],
      // Undefined birthdayGreetings simulates async stream still loading
    },
    '2026-12-20T09:00:00.000Z'
  );
  assert.equal(hydrated.alerts.length, 0);
  assert.equal(hydrated.nextSnapshot.birthdayGreetingIds, undefined);

  // Subsequent birthday baseline loads silently
  const bdayLoaded = detectNewStudentNotifications(
    hydrated.nextSnapshot,
    {
      student,
      grades: [],
      weeklySchedule: [],
      notices: [],
      examSchedule: [
        {
          id: 'ex-1',
          studentId: 'st-full',
          subject: 'الكيمياء',
          examDate: '2026-12-22',
          examTime: '08:30',
          hall: 'قاعة 1',
          syllabus: 'الفصل الأول',
        },
      ],
      files: [
        {
          id: 'f-1',
          schoolId: 'main_school',
          targetScope: 'school',
          targetGrade: '',
          targetSection: '',
          targetStudentId: null,
          title: 'ملخص الكيمياء',
          description: '',
          originalName: 'chem.pdf',
          mimeType: 'application/pdf',
          fileSize: 2048,
          createdAt: '2026-12-10T08:00:00.000Z',
        },
      ],
      directMessages: [],
      birthdayGreetings: [
        {
          id: 'bg-old',
          targetStudentId: 'st-full',
          schoolId: 'main_school',
          senderUid: 'uid-peer-1',
          senderRole: 'student',
          senderName: 'مريم',
          senderGradeInfo: 'الثاني المتوسط',
          message: 'كل عام وأنتِ بخير',
          celebrationYear: 2026,
          createdAt: '2026-12-19T08:00:00.000Z',
        },
      ],
    },
    '2026-12-20T09:01:00.000Z'
  );
  // Old birthday wish stays silent, but unreadMessageIds initialized now without false alert
  assert.equal(bdayLoaded.alerts.length, 0);
  assert.deepEqual(bdayLoaded.nextSnapshot.birthdayGreetingIds, ['bg-old']);

  // New exam, new file, new unread admin reply, new incoming birthday wish (while ignoring own birthday reply & student-sent msg)
  const withEvents = detectNewStudentNotifications(
    bdayLoaded.nextSnapshot,
    {
      student,
      grades: [],
      weeklySchedule: [],
      notices: [],
      examSchedule: [
        {
          id: 'ex-1',
          studentId: 'st-full',
          subject: 'الكيمياء',
          examDate: '2026-12-23',
          examTime: '09:00',
          hall: 'قاعة 2',
          syllabus: 'الفصل الأول والثاني',
        },
      ],
      files: [
        {
          id: 'f-1',
          schoolId: 'main_school',
          targetScope: 'school',
          targetGrade: '',
          targetSection: '',
          targetStudentId: null,
          title: 'ملخص الكيمياء',
          description: '',
          originalName: 'chem.pdf',
          mimeType: 'application/pdf',
          fileSize: 2048,
          createdAt: '2026-12-10T08:00:00.000Z',
        },
        {
          id: 'f-2',
          schoolId: 'main_school',
          targetScope: 'school',
          targetGrade: '',
          targetSection: '',
          targetStudentId: null,
          title: 'أسئلة الرياضيات',
          description: '',
          originalName: 'math.pdf',
          mimeType: 'application/pdf',
          fileSize: 4096,
          createdAt: '2026-12-20T10:00:00.000Z',
        },
      ],
      directMessages: [
        {
          id: 'dm-self',
          schoolId: 'main_school',
          studentId: 'st-full',
          studentFullName: 'زهراء',
          studentGradeLevel: 'الثاني المتوسط',
          studentSection: 'أ',
          recipientAdminId: 'adm-1',
          recipientAdminName: 'إدارة المدرسة',
          recipientAdminRole: 'primary',
          senderRole: 'student',
          senderAdminId: null,
          senderDisplayName: 'زهراء',
          subject: 'سؤال',
          body: 'سؤالي',
          isReadByAdmin: false,
          isReadByStudent: true,
          createdAt: '2026-12-20T10:00:00.000Z',
        },
        {
          id: 'dm-new',
          schoolId: 'main_school',
          studentId: 'st-full',
          studentFullName: 'زهراء',
          studentGradeLevel: 'الثاني المتوسط',
          studentSection: 'أ',
          recipientAdminId: 'adm-1',
          recipientAdminName: 'المشرفة شهرزاد',
          recipientAdminRole: 'supervisor',
          senderRole: 'admin',
          senderAdminId: 'adm-1',
          senderDisplayName: 'المشرفة شهرزاد',
          subject: 'الدرجات',
          body: 'تمت مراجعة درجتكِ',
          isReadByAdmin: true,
          isReadByStudent: false,
          createdAt: '2026-12-20T10:05:00.000Z',
        },
      ],
      birthdayGreetings: [
        {
          id: 'bg-old',
          targetStudentId: 'st-full',
          schoolId: 'main_school',
          senderUid: 'uid-peer-1',
          senderRole: 'student',
          senderName: 'مريم',
          senderGradeInfo: 'الثاني المتوسط',
          message: 'كل عام وأنتِ بخير',
          celebrationYear: 2026,
          createdAt: '2026-12-19T08:00:00.000Z',
        },
        {
          id: 'bg-self',
          targetStudentId: 'st-full',
          schoolId: 'main_school',
          senderUid: 'uid-student-1',
          senderRole: 'student',
          senderName: 'زهراء',
          senderGradeInfo: 'الثاني المتوسط',
          message: 'شكراً جزيلاً',
          celebrationYear: 2026,
          createdAt: '2026-12-20T10:06:00.000Z',
        },
        {
          id: 'bg-admin',
          targetStudentId: 'st-full',
          schoolId: 'main_school',
          senderUid: 'uid-admin-1',
          senderRole: 'admin',
          senderName: 'إدارة المدرسة',
          senderGradeInfo: 'الإدارة',
          message: 'عيد ميلاد سعيد ومبارك التفوق',
          celebrationYear: 2026,
          createdAt: '2026-12-20T10:07:00.000Z',
        },
      ],
    },
    '2026-12-20T10:10:00.000Z'
  );

  assert.deepEqual(
    withEvents.alerts.map((a) => `${a.type}:${a.targetTab}`),
    ['exam:exams', 'file:files', 'message:messages', 'birthday:profile']
  );

  const restored = parseStudentNotificationSnapshot(
    serializeStudentNotificationSnapshot(withEvents.nextSnapshot),
    'st-full'
  );
  assert.deepEqual(restored, withEvents.nextSnapshot);
});

test('buildPendingAppUpdateNotification emits once per new GitHub version, repeats on reopen if not yet installed, and clears once installed', () => {
  const firstOpen = buildPendingAppUpdateNotification({
    hasUpdate: true,
    targetVersionCode: 22,
    nextVersionLabel: '1.0.22',
    releaseTitle: 'تحديث جديد من GitHub',
    releaseNotes: 'تحسين التنبيهات المباشرة',
    lastNotifiedKey: null,
  });
  assert.equal(firstOpen.shouldNotify, true);
  assert.equal(firstOpen.versionKey, 'vcode_22');
  assert.equal(firstOpen.alert?.type, 'update');
  assert.match(firstOpen.alert?.title ?? '', /1\.0\.22/);

  // Same open session does not spam duplicate OS popups
  const sameOpen = buildPendingAppUpdateNotification({
    hasUpdate: true,
    targetVersionCode: 22,
    nextVersionLabel: '1.0.22',
    releaseTitle: 'تحديث جديد من GitHub',
    releaseNotes: 'تحسين التنبيهات المباشرة',
    lastNotifiedKey: firstOpen.versionKey,
  });
  assert.equal(sameOpen.shouldNotify, false);

  // Next cold app launch (lastNotifiedKey: null) alerts again until installed, then clears cleanly
  const afterInstalled = buildPendingAppUpdateNotification({
    hasUpdate: false,
    targetVersionCode: 22,
    nextVersionLabel: '1.0.22',
    releaseTitle: null,
    releaseNotes: null,
    lastNotifiedKey: 'vcode_22',
  });
  assert.equal(afterInstalled.shouldNotify, false);
  assert.equal(afterInstalled.alert, null);
});

test('parseGithubReleasePayload preserves proxy fallbackApkUrl when present', () => {
  const parsed = parseGithubReleasePayload({
    versionCode: 25,
    versionName: '1.0.25',
    releaseTitle: 'إصدار جديد',
    apkUrl: 'https://portal.example.org/api/app/release/download/android?repo=88hussein66-oss%2Fbawabat-almutafaweqat',
    fallbackApkUrl: 'https://github.com/88hussein66-oss/bawabat-almutafaweqat/releases/latest/download/BawabatAlMutafaweqat-android.apk',
  });
  assert.ok(parsed);
  assert.equal(parsed.versionCode, 25);
  assert.match(parsed.fallbackApkUrl ?? '', /github\.com\/88hussein66-oss\/bawabat-almutafaweqat/);
});

test('buildAdminBackgroundMessageSnapshot filters strictly unread student messages for the target admin and sorts IDs stably', () => {
  const messages = [
    { id: 'm_z', recipientAdminId: 'adm_1', senderRole: 'student' as const, isReadByAdmin: false },
    { id: 'm_a', recipientAdminId: 'adm_1', senderRole: 'student' as const, isReadByAdmin: false },
    { id: 'm_a', recipientAdminId: 'adm_1', senderRole: 'student' as const, isReadByAdmin: false },
    { id: 'm_read', recipientAdminId: 'adm_1', senderRole: 'student' as const, isReadByAdmin: true },
    { id: 'm_admin', recipientAdminId: 'adm_1', senderRole: 'admin' as const, isReadByAdmin: false },
    { id: 'm_other', recipientAdminId: 'adm_2', senderRole: 'student' as const, isReadByAdmin: false },
  ];

  const snapshot = buildAdminBackgroundMessageSnapshot(' adm_1 ', messages);
  assert.deepEqual(snapshot, {
    adminId: 'adm_1',
    unreadStudentMessageIds: ['m_a', 'm_z'],
  });
  assert.equal(
    serializeAdminBackgroundMessageSnapshot('adm_1', messages),
    JSON.stringify({ adminId: 'adm_1', unreadStudentMessageIds: ['m_a', 'm_z'] })
  );
  assert.deepEqual(buildAdminBackgroundMessageSnapshot('', messages), {
    adminId: '',
    unreadStudentMessageIds: [],
  });
});

test('resolveEffectiveReleaseUpdate keeps native cloud binary update visible even when seenReleaseCode is already equal or newer', () => {
  const resolution = resolveEffectiveReleaseUpdate({
    platform: 'android',
    installedNativeVersionCode: 18,
    bundledReleaseCode: 1,
    seenReleaseCode: 25,
    publicConfig: {
      releaseVersionCode: 25,
      releaseVersionLabel: '1.0.25',
      releaseTitle: 'تحديث جديد',
      releaseNotes: 'نسخة أحدث',
      apkDownloadUrl: 'https://example.com/app-v25.apk',
      iosDownloadUrl: 'https://example.com/app-v25.ipa',
    },
    githubRelease: null,
    repoUrls: null,
  });
  assert.equal(resolution.hasBinaryUpdate, true);
  assert.equal(resolution.hasUpdate, true);
  assert.equal(resolution.nextVersionLabel, '1.0.25');
});

test('pickPreferredReleaseCandidate always selects strictly higher versionCode and prefers uploaded APK on tie', () => {
  const uploadedV25 = {
    versionCode: 25,
    versionName: '1.0.25',
    releaseTitle: 'Uploaded 25',
    releaseNotes: 'Direct package',
    apkUrl: 'https://portal.example.org/api/app/release/download/uploaded?v=25',
    publishedAt: '2026-12-21T00:00:00.000Z',
    source: 'uploaded' as const,
    sizeBytes: 12_345_678,
  };
  const githubV24 = {
    versionCode: 24,
    versionName: '1.0.24',
    releaseTitle: 'GitHub 24',
    releaseNotes: 'Older GH release',
    apkUrl: 'https://github.com/owner/repo/releases/download/v24/app.apk',
    ipaUrl: 'https://github.com/owner/repo/releases/download/v24/app.ipa',
    publishedAt: '2026-12-20T00:00:00.000Z',
    source: 'github' as const,
  };
  const githubV30 = {
    ...githubV24,
    versionCode: 30,
    versionName: '1.0.30',
    releaseTitle: 'GitHub 30',
  };

  assert.equal(pickPreferredReleaseCandidate(null, null), null);
  assert.equal(pickPreferredReleaseCandidate(uploadedV25, null)?.source, 'uploaded');
  assert.equal(pickPreferredReleaseCandidate(null, githubV24)?.source, 'github');

  // Uploaded higher -> uploaded primary, GitHub APK fallback, preserves iOS IPA URL
  const pickUploaded = pickPreferredReleaseCandidate(uploadedV25, githubV24);
  assert.equal(pickUploaded?.source, 'uploaded');
  assert.equal(pickUploaded?.versionCode, 25);
  assert.equal(pickUploaded?.fallbackApkUrl, githubV24.apkUrl);
  assert.equal(pickUploaded?.ipaUrl, githubV24.ipaUrl);

  // Tie -> uploaded preferred
  const pickTie = pickPreferredReleaseCandidate(uploadedV25, { ...githubV24, versionCode: 25 });
  assert.equal(pickTie?.source, 'uploaded');

  // GitHub higher -> GitHub primary, uploaded APK fallback
  const pickGithub = pickPreferredReleaseCandidate(uploadedV25, githubV30);
  assert.equal(pickGithub?.source, 'github');
  assert.equal(pickGithub?.versionCode, 30);
  assert.equal(pickGithub?.fallbackApkUrl, uploadedV25.apkUrl);
});

test('isValidZipApkHeaderBytes validates PK ZIP/APK magic header strictly', () => {
  assert.equal(isValidZipApkHeaderBytes(new Uint8Array([0x50, 0x4b, 0x03, 0x04])), true);
  assert.equal(isValidZipApkHeaderBytes(Buffer.from('PK\x03\x04')), true);
  assert.equal(isValidZipApkHeaderBytes(new Uint8Array([0x3c, 0x21, 0x44, 0x4f])), false); // <!DO (HTML)
  assert.equal(isValidZipApkHeaderBytes(new Uint8Array([0x50])), false);
  assert.equal(isValidZipApkHeaderBytes(new Uint8Array([])), false);
});

test('resolveEffectiveReleaseUpdate suppresses update prompt before native info loads and persists installed version once up to date', () => {
  const basePublic = {
    releaseVersionCode: 41,
    releaseVersionLabel: '1.0.41',
    releaseTitle: 'تحديث جديد',
    releaseNotes: '',
    apkDownloadUrl: 'https://example.com/BawabatAlMutafaweqat-android.apk',
    iosDownloadUrl: '',
  };

  // Before PackageManager resolves, never flash the Update dialog
  const loadingRes = resolveEffectiveReleaseUpdate({
    platform: 'android',
    installedNativeVersionCode: 1,
    nativeInfoReady: false,
    bundledReleaseCode: 1,
    seenReleaseCode: null,
    publicConfig: basePublic,
    githubRelease: null,
    repoUrls: null,
  });
  assert.equal(loadingRes.hasUpdate, false);
  assert.equal(loadingRes.hasBinaryUpdate, false);

  // Older native build sees cloud update WITH populated targetNativeVersionCode
  const olderRes = resolveEffectiveReleaseUpdate({
    platform: 'android',
    installedNativeVersionCode: 20,
    nativeInfoReady: true,
    bundledReleaseCode: 1,
    seenReleaseCode: null,
    publicConfig: basePublic,
    githubRelease: null,
    repoUrls: null,
  });
  assert.equal(olderRes.hasUpdate, true);
  assert.equal(olderRes.targetNativeVersionCode, 41);

  // Installed build equal to latest hides prompt completely and persists 41 as baseline
  const sameRes = resolveEffectiveReleaseUpdate({
    platform: 'android',
    installedNativeVersionCode: 41,
    nativeInfoReady: true,
    bundledReleaseCode: 1,
    seenReleaseCode: 20,
    publicConfig: basePublic,
    githubRelease: null,
    repoUrls: null,
  });
  assert.equal(sameRes.hasUpdate, false);
  assert.equal(sameRes.hasBinaryUpdate, false);
  assert.equal(sameRes.nextBaselineCodeToPersist, 41);
});

test('isAiStudioPreviewHostUrl detects auth-gated ais-dev hosts only', () => {
  assert.equal(
    isAiStudioPreviewHostUrl('https://ais-dev-2xh4tf62ehb3revme6yaj6-929854898543.europe-west2.run.app/api/app/release/download/uploaded?v=41'),
    true
  );
  assert.equal(
    isAiStudioPreviewHostUrl('https://github.com/88hussein66-oss/bawabat-almutafaweqat/releases/latest/download/BawabatAlMutafaweqat-android.apk'),
    false
  );
  assert.equal(
    isAiStudioPreviewHostUrl('https://ais-pre-2xh4tf62ehb3revme6yaj6-929854898543.europe-west2.run.app/api/app/release/download/uploaded?v=41'),
    false
  );
  assert.equal(isAiStudioPreviewHostUrl('not-a-url'), false);
});

test('readApkManifestMetadata extracts real packageName, versionCode, versionName, and signingCertSha256 from uploaded APK', async () => {
  const fs = await import('node:fs');
  if (!fs.existsSync('data/releases/app-release.apk')) {
    return;
  }
  const meta = readApkManifestMetadata('data/releases/app-release.apk');
  assert.ok(meta);
  assert.equal(meta.packageName, 'iq.edu.abu_edwad_baneen');
  assert.equal(meta.versionCode, 41);
  assert.equal(meta.versionName, '1.0.41');
  assert.equal(
    meta.signingCertSha256,
    '3ef66a9bb856afac48269e23cb08495e2f4f985f146f39d49ccc632e23f0934f'
  );
});

test('detectApkSignatureConflict catches mismatched APK certificates before download and skips when equal or missing', () => {
  const certA = '0A:27:C2:E7:BA:6D:B5:0E:B1:46:9C:F2:C4:20:F8:E3:DA:54:F3:92:11:22:33:44:55:66:77:88:99:AA:BB:CC';
  const certB = '3ef66a9bb856afac48269e23cb08495e2f4f985f146f39d49ccc632e23f0934f';
  assert.equal(
    normalizeSha256Fingerprint(certA),
    '0a27c2e7ba6db50eb1469cf2c420f8e3da54f392112233445566778899aabbcc'
  );

  const same = detectApkSignatureConflict({
    installedCertSha256: certA,
    incomingCertSha256: certA.toLowerCase().replace(/:/g, ''),
  });
  assert.equal(same.hasConflict, false);

  const mismatch = detectApkSignatureConflict({
    installedCertSha256: certA,
    incomingCertSha256: certB,
  });
  assert.equal(mismatch.hasConflict, true);
  assert.equal(mismatch.installedShort, '0A27C2E7…99AABBCC');
  assert.equal(mismatch.incomingShort, '3EF66A9B…23F0934F');

  const unknown = detectApkSignatureConflict({
    installedCertSha256: certA,
    incomingCertSha256: '',
  });
  assert.equal(unknown.hasConflict, false);
});

test('parseGithubReleasePayload and resolveEffectiveReleaseUpdate preserve apkSigningSha256 metadata', () => {
  const sha = '3E:F6:6A:9B:B8:56:AF:AC:48:26:9E:23:CB:08:49:5E:2F:4F:98:5F:14:6F:39:D4:9C:CC:63:2E:23:F0:93:4F';
  const parsed = parseGithubReleasePayload({
    versionCode: 44,
    versionName: '1.0.44',
    apkUrl: 'https://github.com/88hussein66-oss/bawabat-almutafaweqat/releases/latest/download/BawabatAlMutafaweqat-android.apk',
    apkSigningSha256: sha,
  });
  assert.ok(parsed);
  assert.equal(
    parsed.apkSigningSha256,
    '3ef66a9bb856afac48269e23cb08495e2f4f985f146f39d49ccc632e23f0934f'
  );
  const resolved = resolveEffectiveReleaseUpdate({
    platform: 'android',
    installedNativeVersionCode: 40,
    nativeInfoReady: true,
    bundledReleaseCode: 40,
    seenReleaseCode: 40,
    publicConfig: {
      releaseVersionCode: 1,
      releaseVersionLabel: '1.0.0',
      releaseTitle: '',
      releaseNotes: '',
      apkDownloadUrl: '',
      iosDownloadUrl: '',
    },
    githubRelease: parsed,
    repoUrls: null,
  });
  assert.equal(resolved.hasBinaryUpdate, true);
  assert.equal(
    resolved.apkSigningSha256,
    '3ef66a9bb856afac48269e23cb08495e2f4f985f146f39d49ccc632e23f0934f'
  );
});







