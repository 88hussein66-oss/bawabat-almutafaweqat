import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import {
  decryptVaultValue,
  encryptVaultValue,
  generateServerPassword,
  hashPassword,
  hashUsername,
} from './auth';
import {
  doesFileApplyToStudent,
  doesScheduleImageApplyToStudent,
  enforceImmutableCredits,
  generateUsernameSuggestions,
  sortStudentsByGradeSectionName,
  type AdminAccount,
  type AdminRoleLevel,
  type AdminSummary,
  APP_PREPARED_BY_STUDENT_EN,
  type AppReleaseConfig,
  APP_SUPERVISOR_EN,
  type BulkStudentImportRow,
  type DayOfWeek,
  type DirectMessageItem,
  type DirectMessageSenderRole,
  type ExamScheduleItem,
  type FileTargetScope,
  type GradeRecord,
  type NoticeItem,
  type NoticePriority,
  type ScheduleImageItem,
  type SchoolContactAdmin,
  type SchoolFileItem,
  type SchoolGradebookItem,
  type SchoolInfo,
  type ScheduleScope,
  type SectionScheduleItem,
  type StudentCredentialDirectoryItem,
  type StudentPortalData,
  type StudentProfile,
  type StudentSummary,
  type WeeklyScheduleItem,
} from '../src/utils/schoolLogic';

const dataDir = path.resolve(process.cwd(), 'data');
fs.mkdirSync(dataDir, { recursive: true });
const dbPath = path.join(dataDir, 'madrasati.db');

const db = new DatabaseSync(dbPath);
try {
  db.exec(`PRAGMA wal_checkpoint(TRUNCATE);`);
} catch {
  // ignore if database is not in WAL mode
}
db.exec(`
  PRAGMA foreign_keys = ON;
  PRAGMA journal_mode = DELETE;
  PRAGMA synchronous = FULL;

  CREATE TABLE IF NOT EXISTS schools (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS admin_config (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    username TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS admins (
    id TEXT PRIMARY KEY,
    school_id TEXT REFERENCES schools(id) ON DELETE CASCADE,
    username TEXT UNIQUE NOT NULL,
    username_hash TEXT,
    password_hash TEXT NOT NULL,
    display_name TEXT NOT NULL,
    school_name TEXT NOT NULL,
    role_level TEXT NOT NULL DEFAULT 'director',
    is_primary INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS server_vault_keys (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    key_hex TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS students (
    id TEXT PRIMARY KEY,
    admin_id TEXT REFERENCES admins(id) ON DELETE SET NULL,
    school_id TEXT REFERENCES schools(id) ON DELETE CASCADE,
    school_name TEXT NOT NULL DEFAULT 'ثانوية المتفوقات الثانية في تربية ميسان',
    username TEXT UNIQUE NOT NULL,
    username_hash TEXT,
    password_hash TEXT NOT NULL,
    full_name TEXT NOT NULL,
    grade_level TEXT NOT NULL,
    section TEXT NOT NULL,
    parent_phone TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    avatar_stored_name TEXT NOT NULL DEFAULT '',
    avatar_mime TEXT NOT NULL DEFAULT '',
    messaging_blocked INTEGER NOT NULL DEFAULT 0,
    messaging_blocked_reason TEXT NOT NULL DEFAULT '',
    encrypted_username TEXT,
    encrypted_password TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS grades (
    id TEXT PRIMARY KEY,
    student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    subject TEXT NOT NULL,
    score REAL NOT NULL,
    max_score REAL NOT NULL,
    term TEXT NOT NULL,
    teacher_note TEXT NOT NULL DEFAULT '',
    created_by_admin_id TEXT REFERENCES admins(id) ON DELETE SET NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS weekly_schedule (
    id TEXT PRIMARY KEY,
    student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    day_of_week TEXT NOT NULL,
    period_order INTEGER NOT NULL,
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    subject TEXT NOT NULL,
    teacher_name TEXT NOT NULL DEFAULT '',
    room TEXT NOT NULL DEFAULT ''
  );

  CREATE TABLE IF NOT EXISTS section_schedules (
    id TEXT PRIMARY KEY,
    school_id TEXT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
    grade_level TEXT NOT NULL,
    section TEXT NOT NULL,
    day_of_week TEXT NOT NULL,
    period_order INTEGER NOT NULL,
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    subject TEXT NOT NULL,
    teacher_name TEXT NOT NULL DEFAULT '',
    room TEXT NOT NULL DEFAULT ''
  );

  CREATE TABLE IF NOT EXISTS exam_schedule (
    id TEXT PRIMARY KEY,
    student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    subject TEXT NOT NULL,
    exam_date TEXT NOT NULL,
    exam_time TEXT NOT NULL,
    hall TEXT NOT NULL DEFAULT '',
    syllabus TEXT NOT NULL DEFAULT ''
  );

  CREATE TABLE IF NOT EXISTS notices (
    id TEXT PRIMARY KEY,
    student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    priority TEXT NOT NULL,
    is_read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS school_files (
    id TEXT PRIMARY KEY,
    school_id TEXT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
    target_scope TEXT NOT NULL,
    target_grade TEXT NOT NULL DEFAULT '',
    target_section TEXT NOT NULL DEFAULT '',
    target_student_id TEXT REFERENCES students(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    original_name TEXT NOT NULL,
    stored_name TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    file_size INTEGER NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS schedule_images (
    id TEXT PRIMARY KEY,
    school_id TEXT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
    target_scope TEXT NOT NULL,
    target_grade TEXT NOT NULL DEFAULT '',
    target_section TEXT NOT NULL DEFAULT '',
    target_student_id TEXT REFERENCES students(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    original_name TEXT NOT NULL,
    stored_name TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    file_size INTEGER NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS direct_messages (
    id TEXT PRIMARY KEY,
    school_id TEXT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
    student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    recipient_admin_id TEXT NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
    sender_role TEXT NOT NULL CHECK (sender_role IN ('student', 'admin')),
    sender_admin_id TEXT REFERENCES admins(id) ON DELETE SET NULL,
    subject TEXT NOT NULL DEFAULT '',
    body TEXT NOT NULL,
    is_read_by_admin INTEGER NOT NULL DEFAULT 0,
    is_read_by_student INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS app_release_config (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    version_code INTEGER NOT NULL DEFAULT 1,
    version_label TEXT NOT NULL DEFAULT '1.0.0',
    release_title TEXT NOT NULL DEFAULT 'تحديث معلومات وبوابة المتفوقات',
    release_notes TEXT NOT NULL DEFAULT 'يتم تطبيق التحديثات أونلاين مع الحفاظ الكامل على جميع الحسابات والدرجات والبيانات.',
    supervisor_credit TEXT NOT NULL DEFAULT 'Supervised by: Ms. Shahrazad',
    preparer_credit TEXT NOT NULL DEFAULT 'Prepared by: Um Al-Baneen Hussein · 2nd Intermediate Grade (A)',
    updated_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_dm_student ON direct_messages(school_id, student_id, created_at);
  CREATE INDEX IF NOT EXISTS idx_dm_admin ON direct_messages(school_id, recipient_admin_id, created_at);
`);

const DEFAULT_PRIMARY_SCHOOL_NAME = 'ثانوية المتفوقات الثانية في تربية ميسان';
const LEGACY_PRIMARY_USERNAME_HASH =
  '044e0afb629f5a6a1af3947aa710e32019aa0ca841bb585cd6013893998a4a3e';
const PREVIOUS_PRIMARY_USERNAME_HASH =
  'ef9c09a3341d929b9466c3efb670ffd7dbe7d403f50a1099d8966d1e8b815b95';
const DEFAULT_PRIMARY_USERNAME_HASH = (process.env.PRIMARY_ADMIN_USERNAME ?? '').trim()
  ? hashUsername(process.env.PRIMARY_ADMIN_USERNAME!)
  : '626e9c6d6d185b4e00f11ba68f31419df7db8d8db309fd05badc3becf2d04bcf';
const DEFAULT_PRIMARY_SCRYPT_RECORD =
  '56fe1bcc007c66f625eee5d536b7d540:43740d85b08dc6b9bb72ffe42cdf54e4aa6c3e1cec209f1c2f3fb6188673026f547236f1552d73be9c423f66b5b92d14adce757c00d68834185b1c7ee787acd9';

function getOrCreateDefaultSchool(): { id: string; name: string } {
  const existing = db
    .prepare('SELECT id, name FROM schools ORDER BY created_at ASC LIMIT 1')
    .get() as { id: string; name: string } | undefined;
  if (existing) return existing;

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  db.prepare('INSERT INTO schools (id, name, created_at) VALUES (?, ?, ?)').run(
    id,
    DEFAULT_PRIMARY_SCHOOL_NAME,
    now
  );
  return { id, name: DEFAULT_PRIMARY_SCHOOL_NAME };
}

function migrateSchemaIfNeeded(): void {
  const adminCols = db.prepare('PRAGMA table_info(admins)').all() as Array<{ name: string }>;
  const adminColNames = new Set(adminCols.map((c) => c.name));
  if (!adminColNames.has('school_id')) {
    db.exec('ALTER TABLE admins ADD COLUMN school_id TEXT REFERENCES schools(id) ON DELETE CASCADE');
  }
  if (!adminColNames.has('role_level')) {
    db.exec("ALTER TABLE admins ADD COLUMN role_level TEXT NOT NULL DEFAULT 'director'");
  }
  if (!adminColNames.has('username_hash')) {
    db.exec('ALTER TABLE admins ADD COLUMN username_hash TEXT');
  }

  const studentCols = db.prepare('PRAGMA table_info(students)').all() as Array<{ name: string }>;
  const studentColNames = new Set(studentCols.map((c) => c.name));
  if (!studentColNames.has('admin_id')) {
    db.exec('ALTER TABLE students ADD COLUMN admin_id TEXT REFERENCES admins(id) ON DELETE SET NULL');
  }
  if (!studentColNames.has('school_id')) {
    db.exec('ALTER TABLE students ADD COLUMN school_id TEXT REFERENCES schools(id) ON DELETE CASCADE');
  }
  if (!studentColNames.has('school_name')) {
    db.exec(
      `ALTER TABLE students ADD COLUMN school_name TEXT NOT NULL DEFAULT '${DEFAULT_PRIMARY_SCHOOL_NAME}'`
    );
  }
  if (!studentColNames.has('username_hash')) {
    db.exec('ALTER TABLE students ADD COLUMN username_hash TEXT');
  }
  if (!studentColNames.has('avatar_stored_name')) {
    db.exec("ALTER TABLE students ADD COLUMN avatar_stored_name TEXT NOT NULL DEFAULT ''");
  }
  if (!studentColNames.has('avatar_mime')) {
    db.exec("ALTER TABLE students ADD COLUMN avatar_mime TEXT NOT NULL DEFAULT ''");
  }
  if (!studentColNames.has('messaging_blocked')) {
    db.exec('ALTER TABLE students ADD COLUMN messaging_blocked INTEGER NOT NULL DEFAULT 0');
  }
  if (!studentColNames.has('messaging_blocked_reason')) {
    db.exec("ALTER TABLE students ADD COLUMN messaging_blocked_reason TEXT NOT NULL DEFAULT ''");
  }
  if (!studentColNames.has('encrypted_username')) {
    db.exec('ALTER TABLE students ADD COLUMN encrypted_username TEXT');
  }
  if (!studentColNames.has('encrypted_password')) {
    db.exec('ALTER TABLE students ADD COLUMN encrypted_password TEXT');
  }

  const gradeCols = db.prepare('PRAGMA table_info(grades)').all() as Array<{ name: string }>;
  const gradeColNames = new Set(gradeCols.map((c) => c.name));
  if (!gradeColNames.has('created_by_admin_id')) {
    db.exec('ALTER TABLE grades ADD COLUMN created_by_admin_id TEXT REFERENCES admins(id) ON DELETE SET NULL');
  }

  // Irreversibly hash and scrub any plaintext usernames in admins & students
  const allAdminsForHash = db
    .prepare('SELECT id, username, username_hash FROM admins')
    .all() as Array<{ id: string; username: string; username_hash: string | null }>;
  const updateAdminHashStmt = db.prepare(
    'UPDATE admins SET username_hash = ?, username = ? WHERE id = ?'
  );
  for (const row of allAdminsForHash) {
    if (!row.username_hash || !row.username.startsWith('h:')) {
      const uHash = row.username_hash || hashUsername(row.username);
      updateAdminHashStmt.run(uHash, `h:${uHash}`, row.id);
    }
  }

  const allStudentsForHash = db
    .prepare('SELECT id, username, username_hash FROM students')
    .all() as Array<{ id: string; username: string; username_hash: string | null }>;
  const updateStudentHashStmt = db.prepare(
    'UPDATE students SET username_hash = ?, username = ? WHERE id = ?'
  );
  for (const row of allStudentsForHash) {
    if (!row.username_hash || !row.username.startsWith('h:')) {
      const uHash = row.username_hash || hashUsername(row.username);
      updateStudentHashStmt.run(uHash, `h:${uHash}`, row.id);
    }
  }

  db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_admins_username_hash ON admins(username_hash);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_students_username_hash ON students(username_hash);
    DELETE FROM admin_config;
  `);

  const defaultSchool = getOrCreateDefaultSchool();

  // Backfill any admins missing school_id
  const orphanAdmins = db
    .prepare('SELECT id, school_name, is_primary FROM admins WHERE school_id IS NULL')
    .all() as Array<{ id: string; school_name: string; is_primary: number }>;
  for (const adm of orphanAdmins) {
    if (adm.is_primary) {
      db.prepare("UPDATE admins SET school_id = ?, role_level = 'primary' WHERE id = ?").run(
        defaultSchool.id,
        adm.id
      );
    } else {
      const existingSchool = db
        .prepare('SELECT id FROM schools WHERE name = ? LIMIT 1')
        .get(adm.school_name) as { id: string } | undefined;
      const targetSchoolId = existingSchool?.id ?? crypto.randomUUID();
      if (!existingSchool) {
        db.prepare('INSERT INTO schools (id, name, created_at) VALUES (?, ?, ?)').run(
          targetSchoolId,
          adm.school_name || DEFAULT_PRIMARY_SCHOOL_NAME,
          new Date().toISOString()
        );
      }
      db.prepare('UPDATE admins SET school_id = ? WHERE id = ?').run(targetSchoolId, adm.id);
    }
  }

  // Ensure primary admin role_level
  db.prepare("UPDATE admins SET role_level = 'primary' WHERE is_primary = 1").run();

  // Align canonical single school across all admins, students, schedules, files, and images
  db.prepare('UPDATE schools SET name = ? WHERE id = ?').run(
    DEFAULT_PRIMARY_SCHOOL_NAME,
    defaultSchool.id
  );
  db.prepare('UPDATE admins SET school_id = ?, school_name = ?').run(
    defaultSchool.id,
    DEFAULT_PRIMARY_SCHOOL_NAME
  );
  db.prepare('UPDATE students SET school_id = ?, school_name = ?').run(
    defaultSchool.id,
    DEFAULT_PRIMARY_SCHOOL_NAME
  );
  db.prepare('UPDATE section_schedules SET school_id = ?').run(defaultSchool.id);
  db.prepare('UPDATE school_files SET school_id = ?').run(defaultSchool.id);
  db.prepare('UPDATE schedule_images SET school_id = ?').run(defaultSchool.id);
  db.prepare('DELETE FROM schools WHERE id != ?').run(defaultSchool.id);

  // Ensure primary admin exists using irreversible hashes (no plaintext username or password stored)
  const primaryByUser = db
    .prepare(
      'SELECT id, school_id, username_hash FROM admins WHERE is_primary = 1 OR username_hash = ? LIMIT 1'
    )
    .get(DEFAULT_PRIMARY_USERNAME_HASH) as
    | { id: string; school_id: string | null; username_hash: string | null }
    | undefined;

  const envPrimaryPw = (process.env.PRIMARY_ADMIN_PASSWORD ?? '').trim();
  const primaryHash = envPrimaryPw ? hashPassword(envPrimaryPw) : DEFAULT_PRIMARY_SCRYPT_RECORD;

  let primaryAdminId: string;
  if (!primaryByUser) {
    primaryAdminId = crypto.randomUUID();
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO admins (id, school_id, username, username_hash, password_hash, display_name, school_name, role_level, is_primary, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'primary', 1, ?)`
    ).run(
      primaryAdminId,
      defaultSchool.id,
      `h:${DEFAULT_PRIMARY_USERNAME_HASH}`,
      DEFAULT_PRIMARY_USERNAME_HASH,
      primaryHash,
      'الأدمن الرئيسي',
      DEFAULT_PRIMARY_SCHOOL_NAME,
      now
    );
  } else {
    primaryAdminId = primaryByUser.id;
    const isLegacyDefault = primaryByUser.username_hash === LEGACY_PRIMARY_USERNAME_HASH;
    const isPreviousPrimary = primaryByUser.username_hash === PREVIOUS_PRIMARY_USERNAME_HASH;
    if (isLegacyDefault || envPrimaryPw) {
      db.prepare(
        "UPDATE admins SET username = ?, username_hash = ?, password_hash = ?, school_name = ?, is_primary = 1, role_level = 'primary' WHERE id = ?"
      ).run(
        `h:${DEFAULT_PRIMARY_USERNAME_HASH}`,
        DEFAULT_PRIMARY_USERNAME_HASH,
        primaryHash,
        DEFAULT_PRIMARY_SCHOOL_NAME,
        primaryAdminId
      );
    } else if (isPreviousPrimary) {
      db.prepare(
        "UPDATE admins SET username = ?, username_hash = ?, school_name = ?, is_primary = 1, role_level = 'primary' WHERE id = ?"
      ).run(
        `h:${DEFAULT_PRIMARY_USERNAME_HASH}`,
        DEFAULT_PRIMARY_USERNAME_HASH,
        DEFAULT_PRIMARY_SCHOOL_NAME,
        primaryAdminId
      );
    }
  }

  // Enforce immutable supervisor & preparer credit lines in existing release config
  db.prepare(
    'UPDATE app_release_config SET supervisor_credit = ?, preparer_credit = ? WHERE id = 1'
  ).run(APP_SUPERVISOR_EN, APP_PREPARED_BY_STUDENT_EN);

  // Backfill students missing school_id
  const orphanStudents = db
    .prepare('SELECT id, admin_id, school_name FROM students WHERE school_id IS NULL')
    .all() as Array<{ id: string; admin_id: string | null; school_name: string }>;
  for (const st of orphanStudents) {
    let targetSchoolId = defaultSchool.id;
    let targetSchoolName = defaultSchool.name;
    if (st.admin_id) {
      const adm = db
        .prepare('SELECT school_id, school_name FROM admins WHERE id = ?')
        .get(st.admin_id) as { school_id: string | null; school_name: string } | undefined;
      if (adm?.school_id) {
        targetSchoolId = adm.school_id;
        targetSchoolName = adm.school_name;
      }
    }
    db.prepare(
      'UPDATE students SET school_id = ?, school_name = ?, admin_id = COALESCE(admin_id, ?) WHERE id = ?'
    ).run(targetSchoolId, targetSchoolName, primaryAdminId, st.id);
  }
}

migrateSchemaIfNeeded();

// Backfill section_schedules from existing weekly_schedule if empty
function backfillSectionSchedulesIfNeeded(): void {
  const secCount = db.prepare('SELECT COUNT(*) as cnt FROM section_schedules').get() as { cnt: number };
  if (secCount.cnt > 0) return;

  const rows = db
    .prepare(
      `SELECT DISTINCT s.school_id, s.grade_level, s.section, w.day_of_week, w.period_order, w.start_time, w.end_time, w.subject, w.teacher_name, w.room
       FROM weekly_schedule w
       JOIN students s ON s.id = w.student_id
       WHERE s.school_id IS NOT NULL`
    )
    .all() as Array<{
    school_id: string;
    grade_level: string;
    section: string;
    day_of_week: DayOfWeek;
    period_order: number;
    start_time: string;
    end_time: string;
    subject: string;
    teacher_name: string;
    room: string;
  }>;

  const insert = db.prepare(
    `INSERT INTO section_schedules (id, school_id, grade_level, section, day_of_week, period_order, start_time, end_time, subject, teacher_name, room)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const r of rows) {
    insert.run(
      crypto.randomUUID(),
      r.school_id,
      r.grade_level,
      r.section,
      r.day_of_week,
      r.period_order,
      r.start_time,
      r.end_time,
      r.subject,
      r.teacher_name,
      r.room
    );
  }
}

backfillSectionSchedulesIfNeeded();

// ==================== USERNAME AVAILABILITY & SUGGESTIONS (IRREVERSIBLE HASH LOOKUPS) ====================

export function isUsernameTaken(username: string): boolean {
  const normalized = username.trim().toLowerCase();
  if (!normalized) return false;
  const uHash = hashUsername(normalized);
  const st = db.prepare('SELECT id FROM students WHERE username_hash = ?').get(uHash);
  if (st) return true;
  const ad = db.prepare('SELECT id FROM admins WHERE username_hash = ?').get(uHash);
  return Boolean(ad);
}

export function checkUsernameAvailability(
  username: string,
  fullName = ''
): { available: boolean; normalized: string; suggestions: string[] } {
  const clean = username.trim().toLowerCase();
  const available =
    Boolean(clean) && /^[a-zA-Z0-9._-]{3,32}$/.test(clean) && !isUsernameTaken(clean);

  const candidatePool = generateUsernameSuggestions(clean, fullName, [], 16);
  const suggestions = candidatePool.filter((c) => !isUsernameTaken(c)).slice(0, 4);
  return { available, normalized: clean, suggestions };
}

// ==================== MULTI-SCHOOL & MULTI-SUPERVISOR FUNCTIONS ====================

export function countAdmins(): number {
  const row = db.prepare('SELECT COUNT(*) as cnt FROM admins').get() as { cnt: number };
  return row.cnt;
}

function mapAdminRow(row: {
  id: string;
  school_id: string | null;
  password_hash: string;
  display_name: string;
  school_name: string;
  role_level: string;
  is_primary: number;
  created_at: string;
}): AdminAccount & { passwordHash: string } {
  const roleLevel: AdminRoleLevel =
    row.is_primary === 1 || row.role_level === 'primary'
      ? 'primary'
      : row.role_level === 'supervisor'
      ? 'supervisor'
      : 'director';

  return {
    id: row.id,
    schoolId: row.school_id ?? '',
    passwordHash: row.password_hash,
    displayName: row.display_name,
    schoolName: row.school_name,
    roleLevel,
    isPrimary: Boolean(row.is_primary),
    createdAt: row.created_at,
  };
}

export function getAdminById(id: string): (AdminAccount & { passwordHash: string }) | null {
  const row = db
    .prepare(
      `SELECT id, school_id, password_hash, display_name, school_name, role_level, is_primary, created_at
       FROM admins WHERE id = ?`
    )
    .get(id) as
    | {
        id: string;
        school_id: string | null;
        password_hash: string;
        display_name: string;
        school_name: string;
        role_level: string;
        is_primary: number;
        created_at: string;
      }
    | undefined;
  return row ? mapAdminRow(row) : null;
}

export function getAdminByUsername(username: string): (AdminAccount & { passwordHash: string }) | null {
  const uHash = hashUsername(username);
  const row = db
    .prepare(
      `SELECT id, school_id, password_hash, display_name, school_name, role_level, is_primary, created_at
       FROM admins WHERE username_hash = ?`
    )
    .get(uHash) as
    | {
        id: string;
        school_id: string | null;
        password_hash: string;
        display_name: string;
        school_name: string;
        role_level: string;
        is_primary: number;
        created_at: string;
      }
    | undefined;
  return row ? mapAdminRow(row) : null;
}

export function claimPrimaryAdmin(input: {
  username: string;
  password: string;
  displayName: string;
  schoolName: string;
}): AdminAccount | null {
  if (countAdmins() > 0) return null;

  const school = getOrCreateDefaultSchool();
  const id = crypto.randomUUID();
  const uHash = hashUsername(input.username);
  const hash = hashPassword(input.password);
  const now = new Date().toISOString();
  const schoolName = input.schoolName.trim() || DEFAULT_PRIMARY_SCHOOL_NAME;
  const displayName = input.displayName.trim() || 'الأدمن الرئيسي';

  try {
    db.prepare('UPDATE schools SET name = ? WHERE id = ?').run(schoolName, school.id);
    db.prepare(
      `INSERT INTO admins (id, school_id, username, username_hash, password_hash, display_name, school_name, role_level, is_primary, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'primary', 1, ?)`
    ).run(id, school.id, `h:${uHash}`, uHash, hash, displayName, schoolName, now);

    db.prepare('UPDATE students SET admin_id = ?, school_id = ?, school_name = ? WHERE school_id IS NULL').run(
      id,
      school.id,
      schoolName
    );

    const created = getAdminById(id)!;
    const { passwordHash: _pw, ...pub } = created;
    return pub;
  } catch {
    return null;
  }
}

export function listSchools(): SchoolInfo[] {
  const rows = db
    .prepare(
      `SELECT
        sc.id, sc.name, sc.created_at,
        (SELECT COUNT(*) FROM admins a WHERE a.school_id = sc.id) as admins_count,
        (SELECT COUNT(*) FROM students s WHERE s.school_id = sc.id) as students_count
       FROM schools sc
       ORDER BY sc.created_at ASC`
    )
    .all() as Array<{
    id: string;
    name: string;
    created_at: string;
    admins_count: number;
    students_count: number;
  }>;

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    createdAt: r.created_at,
    adminsCount: r.admins_count,
    studentsCount: r.students_count,
  }));
}

export function getSchoolById(schoolId: string): SchoolInfo | null {
  const row = db
    .prepare('SELECT id, name, created_at FROM schools WHERE id = ?')
    .get(schoolId) as { id: string; name: string; created_at: string } | undefined;
  return row ? { id: row.id, name: row.name, createdAt: row.created_at } : null;
}

export function createSchoolAdminAccount(input: {
  username: string;
  password: string;
  displayName: string;
  schoolName?: string;
  targetSchoolId?: string;
  roleLevel: 'director' | 'supervisor';
}): AdminAccount {
  const id = crypto.randomUUID();
  const uHash = hashUsername(input.username);
  const hash = hashPassword(input.password);
  const now = new Date().toISOString();

  let schoolId = (input.targetSchoolId ?? '').trim();
  let schoolName = (input.schoolName ?? '').trim();

  if (schoolId) {
    const existingSchool = getSchoolById(schoolId);
    if (!existingSchool) {
      throw new Error('المدرسة المحددة غير موجودة.');
    }
    schoolName = existingSchool.name;
  } else {
    schoolId = crypto.randomUUID();
    db.prepare('INSERT INTO schools (id, name, created_at) VALUES (?, ?, ?)').run(
      schoolId,
      schoolName,
      now
    );
  }

  db.prepare(
    `INSERT INTO admins (id, school_id, username, username_hash, password_hash, display_name, school_name, role_level, is_primary, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`
  ).run(
    id,
    schoolId,
    `h:${uHash}`,
    uHash,
    hash,
    input.displayName.trim(),
    schoolName,
    input.roleLevel,
    now
  );

  const created = getAdminById(id)!;
  const { passwordHash: _pw, ...pub } = created;
  return pub;
}

export function listAdminsSummary(schoolIdFilter?: string): AdminSummary[] {
  const whereClause = schoolIdFilter ? 'WHERE a.school_id = ?' : '';
  const stmt = db.prepare(
    `SELECT
      a.id, a.school_id, a.display_name, a.school_name, a.role_level, a.is_primary, a.created_at,
      (SELECT COUNT(*) FROM students s WHERE s.school_id = a.school_id) as students_count
    FROM admins a
    ${whereClause}
    ORDER BY a.is_primary DESC, a.created_at ASC`
  );

  const rows = (schoolIdFilter ? stmt.all(schoolIdFilter) : stmt.all()) as Array<{
    id: string;
    school_id: string | null;
    display_name: string;
    school_name: string;
    role_level: string;
    is_primary: number;
    created_at: string;
    students_count: number;
  }>;

  return rows.map((r) => ({
    id: r.id,
    schoolId: r.school_id ?? '',
    displayName: r.display_name,
    schoolName: r.school_name,
    roleLevel:
      r.is_primary === 1 || r.role_level === 'primary'
        ? 'primary'
        : r.role_level === 'supervisor'
        ? 'supervisor'
        : 'director',
    isPrimary: Boolean(r.is_primary),
    createdAt: r.created_at,
    studentsCount: r.students_count,
  }));
}

export function updateAdminSchoolSettings(
  adminId: string,
  input: { schoolName?: string; displayName?: string; newPassword?: string }
): { admin: AdminAccount; affectedStudentIds: string[] } | null {
  const existing = getAdminById(adminId);
  if (!existing) return null;

  const nextSchool = (input.schoolName ?? existing.schoolName).trim();
  const nextDisplay = (input.displayName ?? existing.displayName).trim();

  if (input.newPassword && input.newPassword.length >= 6) {
    const newHash = hashPassword(input.newPassword);
    db.prepare('UPDATE admins SET password_hash = ? WHERE id = ?').run(newHash, adminId);
  }

  db.prepare('UPDATE admins SET display_name = ? WHERE id = ?').run(nextDisplay, adminId);

  if (input.schoolName && existing.schoolId) {
    db.prepare('UPDATE schools SET name = ? WHERE id = ?').run(nextSchool, existing.schoolId);
    db.prepare('UPDATE admins SET school_name = ? WHERE school_id = ?').run(
      nextSchool,
      existing.schoolId
    );
    db.prepare('UPDATE students SET school_name = ? WHERE school_id = ?').run(
      nextSchool,
      existing.schoolId
    );
  }

  const studentRows = db
    .prepare('SELECT id FROM students WHERE school_id = ?')
    .all(existing.schoolId) as Array<{ id: string }>;

  const updated = getAdminById(adminId)!;
  const { passwordHash: _pw, ...pub } = updated;
  return {
    admin: pub,
    affectedStudentIds: studentRows.map((r) => r.id),
  };
}

export function updateAdminCredentials(
  adminId: string,
  input: { newUsername?: string; newPassword?: string }
):
  | { ok: true; admin: AdminAccount }
  | { ok: false; code: 'NOT_FOUND' | 'USERNAME_TAKEN'; error: string; suggestions?: string[] } {
  const existing = getAdminById(adminId);
  if (!existing) {
    return { ok: false, code: 'NOT_FOUND', error: 'حساب الإدارة غير موجود.' };
  }

  const nextUsername = (input.newUsername ?? '').trim().toLowerCase();
  if (nextUsername) {
    const uHash = hashUsername(nextUsername);
    const otherAdmin = db
      .prepare('SELECT id FROM admins WHERE username_hash = ? AND id != ? LIMIT 1')
      .get(uHash, adminId);
    const anyStudent = db
      .prepare('SELECT id FROM students WHERE username_hash = ? LIMIT 1')
      .get(uHash);
    if (otherAdmin || anyStudent) {
      const { suggestions } = checkUsernameAvailability(nextUsername, existing.displayName);
      return {
        ok: false,
        code: 'USERNAME_TAKEN',
        error: 'اسم المستخدم الجديد مستخدم مسبقاً لحساب آخر. يمكنك اختيار اسم مقترح.',
        suggestions,
      };
    }
    db.prepare('UPDATE admins SET username = ?, username_hash = ? WHERE id = ?').run(
      `h:${uHash}`,
      uHash,
      adminId
    );
  }

  if (input.newPassword && input.newPassword.length >= 6) {
    const pwHash = hashPassword(input.newPassword);
    db.prepare('UPDATE admins SET password_hash = ? WHERE id = ?').run(pwHash, adminId);
  }

  const updated = getAdminById(adminId)!;
  const { passwordHash: _pw, ...pub } = updated;
  return { ok: true, admin: pub };
}

export function resetAdminPasswordOnly(
  targetAdminId: string,
  newPassword: string,
  scopedSchoolId?: string
): boolean {
  const existing = getAdminById(targetAdminId);
  if (!existing) return false;
  if (scopedSchoolId && existing.schoolId !== scopedSchoolId) return false;
  const newHash = hashPassword(newPassword);
  const res = db
    .prepare('UPDATE admins SET password_hash = ? WHERE id = ?')
    .run(newHash, targetAdminId);
  return Number(res.changes) > 0;
}

export function deleteSchoolAdmin(adminId: string, scopedSchoolId?: string): boolean {
  const existing = getAdminById(adminId);
  if (!existing || existing.isPrimary) return false;
  if (scopedSchoolId && existing.schoolId !== scopedSchoolId) return false;
  const res = db.prepare('DELETE FROM admins WHERE id = ? AND is_primary = 0').run(adminId);
  return Number(res.changes) > 0;
}

// ==================== STUDENT FUNCTIONS (STRICTLY SCHOOL-ISOLATED) ====================

let cachedVaultKey: Buffer | null = null;

function getVaultAesKey(): Buffer {
  if (cachedVaultKey) return cachedVaultKey;
  const envSecret =
    process.env.CREDENTIAL_VAULT_SECRET && process.env.CREDENTIAL_VAULT_SECRET.length >= 16
      ? process.env.CREDENTIAL_VAULT_SECRET
      : process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
      ? process.env.SESSION_SECRET
      : '';
  if (envSecret) {
    cachedVaultKey = crypto
      .createHash('sha256')
      .update(`abu_edwad_baneen::vault::${envSecret}`, 'utf8')
      .digest();
    return cachedVaultKey;
  }

  const row = db.prepare('SELECT key_hex FROM server_vault_keys WHERE id = 1').get() as
    | { key_hex: string }
    | undefined;
  if (row?.key_hex && /^[0-9a-f]{64}$/i.test(row.key_hex)) {
    cachedVaultKey = Buffer.from(row.key_hex, 'hex');
    return cachedVaultKey;
  }

  const freshKey = crypto.randomBytes(32);
  db.prepare(
    'INSERT OR REPLACE INTO server_vault_keys (id, key_hex, created_at) VALUES (1, ?, ?)'
  ).run(freshKey.toString('hex'), new Date().toISOString());
  cachedVaultKey = freshKey;
  return cachedVaultKey;
}

function mapStudentRow(row: {
  id: string;
  admin_id: string | null;
  school_id: string | null;
  school_name: string;
  full_name: string;
  grade_level: string;
  section: string;
  parent_phone: string;
  notes: string;
  avatar_stored_name?: string;
  messaging_blocked?: number;
  messaging_blocked_reason?: string;
  created_at: string;
  updated_at: string;
}): StudentProfile {
  const hasAvatar = Boolean(row.avatar_stored_name && row.avatar_stored_name.trim());
  return {
    id: row.id,
    adminId: row.admin_id,
    schoolId: row.school_id,
    schoolName: row.school_name,
    fullName: row.full_name,
    gradeLevel: row.grade_level,
    section: row.section,
    parentPhone: row.parent_phone,
    notes: row.notes,
    avatarUrl: hasAvatar
      ? `/api/students/${encodeURIComponent(row.id)}/avatar?v=${encodeURIComponent(row.updated_at)}`
      : null,
    messagingBlocked: Boolean(row.messaging_blocked),
    messagingBlockedReason: row.messaging_blocked_reason ?? '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function findStudentAuthByUsername(username: string): {
  id: string;
  passwordHash: string;
  profile: StudentProfile;
} | null {
  const uHash = hashUsername(username);
  const row = db
    .prepare(
      `SELECT id, admin_id, school_id, school_name, password_hash, full_name, grade_level, section, parent_phone, notes,
              avatar_stored_name, messaging_blocked, messaging_blocked_reason, created_at, updated_at
       FROM students WHERE username_hash = ?`
    )
    .get(uHash) as
    | {
        id: string;
        admin_id: string | null;
        school_id: string | null;
        school_name: string;
        password_hash: string;
        full_name: string;
        grade_level: string;
        section: string;
        parent_phone: string;
        notes: string;
        avatar_stored_name: string;
        messaging_blocked: number;
        messaging_blocked_reason: string;
        created_at: string;
        updated_at: string;
      }
    | undefined;

  if (!row) return null;
  return {
    id: row.id,
    passwordHash: row.password_hash,
    profile: mapStudentRow(row),
  };
}

export function getStudentProfileById(studentId: string): StudentProfile | null {
  const row = db
    .prepare(
      `SELECT id, admin_id, school_id, school_name, full_name, grade_level, section, parent_phone, notes,
              avatar_stored_name, messaging_blocked, messaging_blocked_reason, created_at, updated_at
       FROM students WHERE id = ?`
    )
    .get(studentId) as
    | {
        id: string;
        admin_id: string | null;
        school_id: string | null;
        school_name: string;
        full_name: string;
        grade_level: string;
        section: string;
        parent_phone: string;
        notes: string;
        avatar_stored_name: string;
        messaging_blocked: number;
        messaging_blocked_reason: string;
        created_at: string;
        updated_at: string;
      }
    | undefined;

  return row ? mapStudentRow(row) : null;
}

export function isStudentOwnedBySchool(studentId: string, schoolId: string): boolean {
  const row = db
    .prepare('SELECT id FROM students WHERE id = ? AND school_id = ?')
    .get(studentId, schoolId);
  return Boolean(row);
}

export function listStudentsSummary(schoolId: string): StudentSummary[] {
  const rows = db
    .prepare(
      `SELECT
        s.id, s.admin_id, s.school_id, s.school_name, s.full_name, s.grade_level, s.section, s.parent_phone, s.notes,
        s.avatar_stored_name, s.messaging_blocked, s.messaging_blocked_reason, s.created_at, s.updated_at,
        (SELECT COUNT(*) FROM grades g WHERE g.student_id = s.id) as grades_count,
        (SELECT COUNT(*) FROM weekly_schedule w WHERE w.student_id = s.id) as schedule_count,
        (SELECT COUNT(*) FROM exam_schedule e WHERE e.student_id = s.id) as exams_count,
        (SELECT COUNT(*) FROM notices n WHERE n.student_id = s.id AND n.is_read = 0) as unread_notices_count,
        (SELECT AVG(CASE WHEN max_score > 0 THEN (score * 100.0 / max_score) ELSE NULL END) FROM grades g WHERE g.student_id = s.id) as avg_pct
      FROM students s
      WHERE s.school_id = ?
      ORDER BY s.created_at DESC`
    )
    .all(schoolId) as Array<{
    id: string;
    admin_id: string | null;
    school_id: string | null;
    school_name: string;
    full_name: string;
    grade_level: string;
    section: string;
    parent_phone: string;
    notes: string;
    avatar_stored_name: string;
    messaging_blocked: number;
    messaging_blocked_reason: string;
    created_at: string;
    updated_at: string;
    grades_count: number;
    schedule_count: number;
    exams_count: number;
    unread_notices_count: number;
    avg_pct: number | null;
  }>;

  return sortStudentsByGradeSectionName(
    rows.map((r) => ({
      ...mapStudentRow(r),
      gradesCount: r.grades_count,
      scheduleCount: r.schedule_count,
      examsCount: r.exams_count,
      unreadNoticesCount: r.unread_notices_count,
      averagePercentage: r.avg_pct !== null ? Math.round(r.avg_pct * 10) / 10 : null,
    }))
  );
}

function syncStudentScheduleFromSectionTemplate(
  studentId: string,
  schoolId: string,
  gradeLevel: string,
  section: string
): void {
  const templateRows = db
    .prepare(
      `SELECT day_of_week, period_order, start_time, end_time, subject, teacher_name, room
       FROM section_schedules
       WHERE school_id = ? AND grade_level = ? AND section = ?`
    )
    .all(schoolId, gradeLevel, section) as Array<{
    day_of_week: DayOfWeek;
    period_order: number;
    start_time: string;
    end_time: string;
    subject: string;
    teacher_name: string;
    room: string;
  }>;

  if (templateRows.length === 0) return;

  const insert = db.prepare(
    `INSERT INTO weekly_schedule (id, student_id, day_of_week, period_order, start_time, end_time, subject, teacher_name, room)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const t of templateRows) {
    insert.run(
      crypto.randomUUID(),
      studentId,
      t.day_of_week,
      t.period_order,
      t.start_time,
      t.end_time,
      t.subject,
      t.teacher_name,
      t.room
    );
  }
}

export function createStudent(
  adminId: string | null,
  schoolId: string,
  schoolName: string,
  input: {
    username: string;
    password: string;
    fullName: string;
    gradeLevel: string;
    section: string;
    parentPhone?: string;
    notes?: string;
  }
): StudentProfile {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const cleanUsername = input.username.trim();
  const uHash = hashUsername(cleanUsername);
  const passwordHash = hashPassword(input.password);
  const vaultKey = getVaultAesKey();
  const encUser = encryptVaultValue(cleanUsername, vaultKey);
  const encPass = encryptVaultValue(input.password, vaultKey);
  const gradeLevel = input.gradeLevel.trim();
  const section = input.section.trim() || 'شعبة أ';

  db.prepare(
    `INSERT INTO students (
      id, admin_id, school_id, school_name, username, username_hash, password_hash,
      full_name, grade_level, section, parent_phone, notes,
      encrypted_username, encrypted_password, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    adminId === 'env_admin' ? null : adminId,
    schoolId,
    schoolName.trim(),
    `h:${uHash}`,
    uHash,
    passwordHash,
    input.fullName.trim(),
    gradeLevel,
    section,
    (input.parentPhone ?? '').trim(),
    (input.notes ?? '').trim(),
    encUser,
    encPass,
    now,
    now
  );

  // Automatically inherit the section's unified weekly schedule
  syncStudentScheduleFromSectionTemplate(id, schoolId, gradeLevel, section);

  return getStudentProfileById(id)!;
}

export function updateStudentForSchool(
  studentId: string,
  schoolId: string,
  input: {
    fullName?: string;
    gradeLevel?: string;
    section?: string;
    parentPhone?: string;
    notes?: string;
    newUsername?: string;
    newPassword?: string;
  }
):
  | { ok: true; student: StudentProfile }
  | { ok: false; code: 'NOT_FOUND' | 'USERNAME_TAKEN'; error: string; suggestions?: string[] } {
  if (!isStudentOwnedBySchool(studentId, schoolId)) {
    return { ok: false, code: 'NOT_FOUND', error: 'حساب الطالبة غير موجود ضمن مدرستك.' };
  }
  const existing = getStudentProfileById(studentId);
  if (!existing) {
    return { ok: false, code: 'NOT_FOUND', error: 'حساب الطالبة غير موجود.' };
  }

  const now = new Date().toISOString();
  const vaultKey = getVaultAesKey();
  const nextUsername = (input.newUsername ?? '').trim().toLowerCase();
  if (nextUsername) {
    const uHash = hashUsername(nextUsername);
    const otherStudent = db
      .prepare('SELECT id FROM students WHERE username_hash = ? AND id != ? LIMIT 1')
      .get(uHash, studentId);
    const anyAdmin = db
      .prepare('SELECT id FROM admins WHERE username_hash = ? LIMIT 1')
      .get(uHash);
    if (otherStudent || anyAdmin) {
      const { suggestions } = checkUsernameAvailability(
        nextUsername,
        input.fullName ?? existing.fullName
      );
      return {
        ok: false,
        code: 'USERNAME_TAKEN',
        error: 'اسم المستخدم الجديد مستخدم مسبقاً لحساب آخر. يمكنك اختيار اسم مقترح.',
        suggestions,
      };
    }
    const encUser = encryptVaultValue(input.newUsername!.trim(), vaultKey);
    db.prepare(
      'UPDATE students SET username = ?, username_hash = ?, encrypted_username = ?, updated_at = ? WHERE id = ?'
    ).run(`h:${uHash}`, uHash, encUser, now, studentId);
  }

  if (input.newPassword && input.newPassword.length >= 4) {
    const newHash = hashPassword(input.newPassword);
    const encPass = encryptVaultValue(input.newPassword, vaultKey);
    db.prepare(
      'UPDATE students SET password_hash = ?, encrypted_password = ?, updated_at = ? WHERE id = ?'
    ).run(newHash, encPass, now, studentId);
  }

  const nextFullName = (input.fullName ?? existing.fullName).trim() || existing.fullName;
  const nextGrade = (input.gradeLevel ?? existing.gradeLevel).trim() || existing.gradeLevel;
  const nextSection = (input.section ?? existing.section).trim() || existing.section;

  db.prepare(
    `UPDATE students
     SET full_name = ?, grade_level = ?, section = ?, parent_phone = ?, notes = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    nextFullName,
    nextGrade,
    nextSection,
    (input.parentPhone ?? existing.parentPhone).trim(),
    (input.notes ?? existing.notes).trim(),
    now,
    studentId
  );

  if (nextGrade !== existing.gradeLevel || nextSection !== existing.section) {
    db.prepare('DELETE FROM weekly_schedule WHERE student_id = ?').run(studentId);
    syncStudentScheduleFromSectionTemplate(studentId, schoolId, nextGrade, nextSection);
  }

  const updated = getStudentProfileById(studentId);
  if (!updated) {
    return { ok: false, code: 'NOT_FOUND', error: 'حساب الطالبة غير موجود.' };
  }
  return { ok: true, student: updated };
}

export function findStudentAuthById(studentId: string): {
  id: string;
  schoolId: string | null;
  passwordHash: string;
} | null {
  const row = db
    .prepare('SELECT id, school_id, password_hash FROM students WHERE id = ?')
    .get(studentId) as
    | { id: string; school_id: string | null; password_hash: string }
    | undefined;
  if (!row) return null;
  return { id: row.id, schoolId: row.school_id, passwordHash: row.password_hash };
}

export function resetStudentPasswordOnly(
  studentId: string,
  newPassword: string,
  scopedSchoolId?: string
): boolean {
  if (scopedSchoolId && !isStudentOwnedBySchool(studentId, scopedSchoolId)) {
    return false;
  }
  const now = new Date().toISOString();
  const newHash = hashPassword(newPassword);
  const encPass = encryptVaultValue(newPassword, getVaultAesKey());
  const res = db
    .prepare(
      'UPDATE students SET password_hash = ?, encrypted_password = ?, updated_at = ? WHERE id = ?'
    )
    .run(newHash, encPass, now, studentId);
  return Number(res.changes) > 0;
}

export function deleteStudentForSchool(
  studentId: string,
  schoolId: string
): { deleted: boolean; avatarStoredName: string | null } {
  if (!isStudentOwnedBySchool(studentId, schoolId)) {
    return { deleted: false, avatarStoredName: null };
  }
  const row = db
    .prepare('SELECT avatar_stored_name FROM students WHERE id = ?')
    .get(studentId) as { avatar_stored_name: string } | undefined;
  const result = db.prepare('DELETE FROM students WHERE id = ?').run(studentId);
  return {
    deleted: Number(result.changes) > 0,
    avatarStoredName: row?.avatar_stored_name ? row.avatar_stored_name : null,
  };
}

function normalizeRoleLevel(raw: string | null | undefined, isPrimary?: number): AdminRoleLevel {
  if (isPrimary === 1 || raw === 'primary') return 'primary';
  if (raw === 'supervisor') return 'supervisor';
  return 'director';
}

export function resolveEffectiveAdminId(adminId: string | null | undefined, schoolId: string): string | null {
  if (!adminId || adminId === 'env_admin') {
    if (!schoolId) return null;
    const primary = db
      .prepare('SELECT id FROM admins WHERE school_id = ? ORDER BY is_primary DESC, created_at ASC LIMIT 1')
      .get(schoolId) as { id: string } | undefined;
    return primary?.id ?? null;
  }
  const exists = db
    .prepare('SELECT id FROM admins WHERE id = ? AND school_id = ? LIMIT 1')
    .get(adminId, schoolId) as { id: string } | undefined;
  return exists?.id ?? null;
}

export function listSchoolContactsForStudent(student: StudentProfile): SchoolContactAdmin[] {
  if (!student.schoolId) return [];
  const admins = db
    .prepare(
      `SELECT id, display_name, role_level, is_primary
       FROM admins
       WHERE school_id = ?
       ORDER BY is_primary DESC, CASE WHEN role_level = 'director' THEN 1 ELSE 2 END, created_at ASC`
    )
    .all(student.schoolId) as Array<{
    id: string;
    display_name: string;
    role_level: string;
    is_primary: number;
  }>;

  const subjectRows = db
    .prepare(
      `SELECT DISTINCT created_by_admin_id, subject
       FROM grades
       WHERE student_id = ? AND created_by_admin_id IS NOT NULL`
    )
    .all(student.id) as Array<{ created_by_admin_id: string; subject: string }>;

  const subjectsByAdmin = new Map<string, string[]>();
  for (const row of subjectRows) {
    const list = subjectsByAdmin.get(row.created_by_admin_id) ?? [];
    if (row.subject && !list.includes(row.subject)) {
      list.push(row.subject);
    }
    subjectsByAdmin.set(row.created_by_admin_id, list);
  }

  return admins.map((a) => ({
    id: a.id,
    displayName: a.display_name,
    roleLevel: normalizeRoleLevel(a.role_level, a.is_primary),
    isPrimary: Boolean(a.is_primary),
    subjects: subjectsByAdmin.get(a.id) ?? [],
  }));
}

export function listDirectMessagesForStudent(schoolId: string, studentId: string): DirectMessageItem[] {
  const rows = db
    .prepare(
      `SELECT
        dm.id, dm.school_id, dm.student_id,
        s.full_name AS student_full_name, s.grade_level AS student_grade_level, s.section AS student_section,
        dm.recipient_admin_id,
        ra.display_name AS recipient_admin_name, ra.role_level AS recipient_admin_role, ra.is_primary AS recipient_admin_primary,
        dm.sender_role, dm.sender_admin_id,
        sa.display_name AS sender_admin_name,
        dm.subject, dm.body, dm.is_read_by_admin, dm.is_read_by_student, dm.created_at
       FROM direct_messages dm
       JOIN students s ON s.id = dm.student_id
       JOIN admins ra ON ra.id = dm.recipient_admin_id
       LEFT JOIN admins sa ON sa.id = dm.sender_admin_id
       WHERE dm.school_id = ? AND dm.student_id = ?
       ORDER BY dm.created_at ASC`
    )
    .all(schoolId, studentId) as Array<{
    id: string;
    school_id: string;
    student_id: string;
    student_full_name: string;
    student_grade_level: string;
    student_section: string;
    recipient_admin_id: string;
    recipient_admin_name: string;
    recipient_admin_role: string;
    recipient_admin_primary: number;
    sender_role: DirectMessageSenderRole;
    sender_admin_id: string | null;
    sender_admin_name: string | null;
    subject: string;
    body: string;
    is_read_by_admin: number;
    is_read_by_student: number;
    created_at: string;
  }>;

  return rows.map((r) => ({
    id: r.id,
    schoolId: r.school_id,
    studentId: r.student_id,
    studentFullName: r.student_full_name,
    studentGradeLevel: r.student_grade_level,
    studentSection: r.student_section,
    recipientAdminId: r.recipient_admin_id,
    recipientAdminName: r.recipient_admin_name,
    recipientAdminRole: normalizeRoleLevel(r.recipient_admin_role, r.recipient_admin_primary),
    senderRole: r.sender_role,
    senderAdminId: r.sender_admin_id,
    senderDisplayName:
      r.sender_role === 'student'
        ? r.student_full_name
        : r.sender_admin_name ?? r.recipient_admin_name,
    subject: r.subject,
    body: r.body,
    isReadByAdmin: Boolean(r.is_read_by_admin),
    isReadByStudent: Boolean(r.is_read_by_student),
    createdAt: r.created_at,
  }));
}

export function getStudentPortalData(studentId: string): StudentPortalData | null {
  const student = getStudentProfileById(studentId);
  if (!student) return null;

  const gradesRows = db
    .prepare(
      `SELECT
        g.id, g.student_id, g.subject, g.score, g.max_score, g.term, g.teacher_note, g.updated_at,
        g.created_by_admin_id,
        a.display_name AS created_by_admin_name,
        a.role_level AS created_by_admin_role,
        a.is_primary AS created_by_admin_primary
       FROM grades g
       LEFT JOIN admins a ON a.id = g.created_by_admin_id
       WHERE g.student_id = ?
       ORDER BY g.updated_at DESC`
    )
    .all(studentId) as Array<{
    id: string;
    student_id: string;
    subject: string;
    score: number;
    max_score: number;
    term: string;
    teacher_note: string;
    updated_at: string;
    created_by_admin_id: string | null;
    created_by_admin_name: string | null;
    created_by_admin_role: string | null;
    created_by_admin_primary: number | null;
  }>;

  const schedRows = db
    .prepare(
      `SELECT id, student_id, day_of_week, period_order, start_time, end_time, subject, teacher_name, room
       FROM weekly_schedule WHERE student_id = ?`
    )
    .all(studentId) as Array<{
    id: string;
    student_id: string;
    day_of_week: DayOfWeek;
    period_order: number;
    start_time: string;
    end_time: string;
    subject: string;
    teacher_name: string;
    room: string;
  }>;

  const examRows = db
    .prepare(
      `SELECT id, student_id, subject, exam_date, exam_time, hall, syllabus
       FROM exam_schedule WHERE student_id = ? ORDER BY exam_date ASC, exam_time ASC`
    )
    .all(studentId) as Array<{
    id: string;
    student_id: string;
    subject: string;
    exam_date: string;
    exam_time: string;
    hall: string;
    syllabus: string;
  }>;

  const noticeRows = db
    .prepare(
      `SELECT id, student_id, title, body, priority, is_read, created_at
       FROM notices WHERE student_id = ? ORDER BY created_at DESC`
    )
    .all(studentId) as Array<{
    id: string;
    student_id: string;
    title: string;
    body: string;
    priority: NoticePriority;
    is_read: number;
    created_at: string;
  }>;

  const directMessages = student.schoolId
    ? listDirectMessagesForStudent(student.schoolId, student.id)
    : [];
  const unreadDirectMessagesCount = directMessages.filter(
    (m) => m.senderRole === 'admin' && !m.isReadByStudent
  ).length;

  return {
    student,
    grades: gradesRows.map((g) => ({
      id: g.id,
      studentId: g.student_id,
      subject: g.subject,
      score: g.score,
      maxScore: g.max_score,
      term: g.term,
      teacherNote: g.teacher_note,
      updatedAt: g.updated_at,
      createdByAdminId: g.created_by_admin_id,
      createdByAdminName: g.created_by_admin_name ?? undefined,
      createdByAdminRole: g.created_by_admin_id
        ? normalizeRoleLevel(g.created_by_admin_role, g.created_by_admin_primary ?? 0)
        : undefined,
    })),
    weeklySchedule: schedRows.map((w) => ({
      id: w.id,
      studentId: w.student_id,
      dayOfWeek: w.day_of_week,
      periodOrder: w.period_order,
      startTime: w.start_time,
      endTime: w.end_time,
      subject: w.subject,
      teacherName: w.teacher_name,
      room: w.room,
    })),
    examSchedule: examRows.map((e) => ({
      id: e.id,
      studentId: e.student_id,
      subject: e.subject,
      examDate: e.exam_date,
      examTime: e.exam_time,
      hall: e.hall,
      syllabus: e.syllabus,
    })),
    notices: noticeRows.map((n) => ({
      id: n.id,
      studentId: n.student_id,
      title: n.title,
      body: n.body,
      priority: n.priority,
      isRead: Boolean(n.is_read),
      createdAt: n.created_at,
    })),
    files: listFilesForStudent(student),
    scheduleImages: listScheduleImagesForStudent(student),
    adminContacts: listSchoolContactsForStudent(student),
    directMessages,
    unreadDirectMessagesCount,
  };
}

export function addGrade(
  studentId: string,
  input: {
    subject: string;
    score: number;
    maxScore: number;
    term: string;
    teacherNote?: string;
    createdByAdminId?: string | null;
  }
): GradeRecord {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const student = getStudentProfileById(studentId);
  const effectiveAdminId = student?.schoolId
    ? resolveEffectiveAdminId(input.createdByAdminId, student.schoolId)
    : null;

  db.prepare(
    `INSERT INTO grades (id, student_id, subject, score, max_score, term, teacher_note, created_by_admin_id, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    studentId,
    input.subject.trim(),
    input.score,
    input.maxScore,
    input.term.trim(),
    (input.teacherNote ?? '').trim(),
    effectiveAdminId,
    now
  );

  const creator = effectiveAdminId ? getAdminById(effectiveAdminId) : null;

  return {
    id,
    studentId,
    subject: input.subject.trim(),
    score: input.score,
    maxScore: input.maxScore,
    term: input.term.trim(),
    teacherNote: (input.teacherNote ?? '').trim(),
    updatedAt: now,
    createdByAdminId: effectiveAdminId,
    createdByAdminName: creator?.displayName,
    createdByAdminRole: creator?.roleLevel,
  };
}

export function updateGradeForSchool(
  gradeId: string,
  schoolId: string,
  input: {
    subject: string;
    score: number;
    maxScore: number;
    term: string;
    teacherNote?: string;
    updatedByAdminId?: string | null;
  }
): { grade: GradeRecord; studentId: string } | null {
  const row = db
    .prepare('SELECT id, student_id, created_by_admin_id FROM grades WHERE id = ?')
    .get(gradeId) as
    | { id: string; student_id: string; created_by_admin_id: string | null }
    | undefined;
  if (!row || !isStudentOwnedBySchool(row.student_id, schoolId)) return null;

  const now = new Date().toISOString();
  const subject = input.subject.trim();
  const term = input.term.trim();
  const teacherNote = (input.teacherNote ?? '').trim();
  const resolvedUpdater =
    input.updatedByAdminId && input.updatedByAdminId !== 'env_admin'
      ? resolveEffectiveAdminId(input.updatedByAdminId, schoolId)
      : null;
  const nextCreatorId = resolvedUpdater ?? row.created_by_admin_id ?? resolveEffectiveAdminId(null, schoolId);

  db.prepare(
    `UPDATE grades
     SET subject = ?, score = ?, max_score = ?, term = ?, teacher_note = ?, created_by_admin_id = ?, updated_at = ?
     WHERE id = ?`
  ).run(subject, input.score, input.maxScore, term, teacherNote, nextCreatorId, now, gradeId);

  const creator = nextCreatorId ? getAdminById(nextCreatorId) : null;

  return {
    studentId: row.student_id,
    grade: {
      id: gradeId,
      studentId: row.student_id,
      subject,
      score: input.score,
      maxScore: input.maxScore,
      term,
      teacherNote,
      updatedAt: now,
      createdByAdminId: nextCreatorId,
      createdByAdminName: creator?.displayName,
      createdByAdminRole: creator?.roleLevel,
    },
  };
}

export function deleteGradeForSchool(gradeId: string, schoolId: string): string | null {
  const row = db.prepare('SELECT student_id FROM grades WHERE id = ?').get(gradeId) as
    | { student_id: string }
    | undefined;
  if (!row || !isStudentOwnedBySchool(row.student_id, schoolId)) return null;
  db.prepare('DELETE FROM grades WHERE id = ?').run(gradeId);
  return row.student_id;
}

// ==================== SECTION & GRADE UNIFIED WEEKLY SCHEDULES ====================

export function listSectionSchedules(
  schoolId: string,
  gradeLevel?: string,
  section?: string
): SectionScheduleItem[] {
  let sql = `SELECT id, school_id, grade_level, section, day_of_week, period_order, start_time, end_time, subject, teacher_name, room
             FROM section_schedules WHERE school_id = ?`;
  const params: string[] = [schoolId];

  if (gradeLevel && gradeLevel.trim() && gradeLevel !== 'all') {
    sql += ' AND grade_level = ?';
    params.push(gradeLevel.trim());
  }
  if (section && section.trim() && section !== 'all') {
    sql += ' AND section = ?';
    params.push(section.trim());
  }

  const rows = db.prepare(sql).all(...params) as Array<{
    id: string;
    school_id: string;
    grade_level: string;
    section: string;
    day_of_week: DayOfWeek;
    period_order: number;
    start_time: string;
    end_time: string;
    subject: string;
    teacher_name: string;
    room: string;
  }>;

  return rows.map((r) => ({
    id: r.id,
    schoolId: r.school_id,
    gradeLevel: r.grade_level,
    section: r.section,
    dayOfWeek: r.day_of_week,
    periodOrder: r.period_order,
    startTime: r.start_time,
    endTime: r.end_time,
    subject: r.subject,
    teacherName: r.teacher_name,
    room: r.room,
  }));
}

export function addSectionScheduleForSchool(
  schoolId: string,
  input: {
    gradeLevel: string;
    section: string;
    generalizeToAllSectionsInGrade: boolean;
    dayOfWeek: DayOfWeek;
    periodOrder: number;
    startTime: string;
    endTime: string;
    subject: string;
    teacherName?: string;
    room?: string;
  }
): { items: SectionScheduleItem[]; affectedStudentIds: string[]; targetSections: string[] } {
  const grade = input.gradeLevel.trim();
  const baseSection = input.section.trim() || 'شعبة أ';
  const startTime = input.startTime.trim();
  const endTime = input.endTime.trim();
  const subject = input.subject.trim();
  const teacherName = (input.teacherName ?? '').trim();
  const room = (input.room ?? '').trim();
  const periodOrder =
    Number.isFinite(input.periodOrder) && input.periodOrder >= 1
      ? Math.floor(input.periodOrder)
      : 1;

  const targetSectionsSet = new Set<string>([baseSection]);

  if (input.generalizeToAllSectionsInGrade) {
    const studentSections = db
      .prepare('SELECT DISTINCT section FROM students WHERE school_id = ? AND grade_level = ?')
      .all(schoolId, grade) as Array<{ section: string }>;
    for (const r of studentSections) {
      if (r.section) targetSectionsSet.add(r.section);
    }
    const templateSections = db
      .prepare('SELECT DISTINCT section FROM section_schedules WHERE school_id = ? AND grade_level = ?')
      .all(schoolId, grade) as Array<{ section: string }>;
    for (const r of templateSections) {
      if (r.section) targetSectionsSet.add(r.section);
    }
  }

  const targetSections = Array.from(targetSectionsSet);
  const createdItems: SectionScheduleItem[] = [];
  const affectedStudentsSet = new Set<string>();

  const checkExistingTemplate = db.prepare(
    `SELECT id FROM section_schedules
     WHERE school_id = ? AND grade_level = ? AND section = ? AND day_of_week = ? AND period_order = ? AND subject = ?`
  );
  const insertTemplate = db.prepare(
    `INSERT INTO section_schedules (id, school_id, grade_level, section, day_of_week, period_order, start_time, end_time, subject, teacher_name, room)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const findStudents = db.prepare(
    'SELECT id FROM students WHERE school_id = ? AND grade_level = ? AND section = ?'
  );
  const checkStudentPeriod = db.prepare(
    `SELECT id FROM weekly_schedule
     WHERE student_id = ? AND day_of_week = ? AND period_order = ? AND subject = ?`
  );
  const insertStudentSched = db.prepare(
    `INSERT INTO weekly_schedule (id, student_id, day_of_week, period_order, start_time, end_time, subject, teacher_name, room)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  for (const sec of targetSections) {
    const existingTemplate = checkExistingTemplate.get(
      schoolId,
      grade,
      sec,
      input.dayOfWeek,
      periodOrder,
      subject
    ) as { id: string } | undefined;

    if (!existingTemplate) {
      const id = crypto.randomUUID();
      insertTemplate.run(
        id,
        schoolId,
        grade,
        sec,
        input.dayOfWeek,
        periodOrder,
        startTime,
        endTime,
        subject,
        teacherName,
        room
      );
      createdItems.push({
        id,
        schoolId,
        gradeLevel: grade,
        section: sec,
        dayOfWeek: input.dayOfWeek,
        periodOrder,
        startTime,
        endTime,
        subject,
        teacherName,
        room,
      });
    }

    const studentsInSection = findStudents.all(schoolId, grade, sec) as Array<{ id: string }>;
    for (const st of studentsInSection) {
      const hasRow = checkStudentPeriod.get(st.id, input.dayOfWeek, periodOrder, subject);
      if (!hasRow) {
        insertStudentSched.run(
          crypto.randomUUID(),
          st.id,
          input.dayOfWeek,
          periodOrder,
          startTime,
          endTime,
          subject,
          teacherName,
          room
        );
      }
      affectedStudentsSet.add(st.id);
    }
  }

  return {
    items: createdItems,
    affectedStudentIds: Array.from(affectedStudentsSet),
    targetSections,
  };
}

export function deleteSectionScheduleForSchool(
  itemId: string,
  schoolId: string,
  applyToAllSectionsInGrade = false
): { deleted: boolean; affectedStudentIds: string[] } {
  const row = db
    .prepare(
      `SELECT id, school_id, grade_level, section, day_of_week, period_order, subject
       FROM section_schedules WHERE id = ? AND school_id = ?`
    )
    .get(itemId, schoolId) as
    | {
        id: string;
        school_id: string;
        grade_level: string;
        section: string;
        day_of_week: DayOfWeek;
        period_order: number;
        subject: string;
      }
    | undefined;

  if (!row) return { deleted: false, affectedStudentIds: [] };

  let students: Array<{ id: string }>;
  if (applyToAllSectionsInGrade) {
    db.prepare(
      `DELETE FROM section_schedules
       WHERE school_id = ? AND grade_level = ? AND day_of_week = ? AND period_order = ? AND subject = ?`
    ).run(schoolId, row.grade_level, row.day_of_week, row.period_order, row.subject);

    students = db
      .prepare('SELECT id FROM students WHERE school_id = ? AND grade_level = ?')
      .all(schoolId, row.grade_level) as Array<{ id: string }>;
  } else {
    db.prepare('DELETE FROM section_schedules WHERE id = ?').run(itemId);
    students = db
      .prepare('SELECT id FROM students WHERE school_id = ? AND grade_level = ? AND section = ?')
      .all(schoolId, row.grade_level, row.section) as Array<{ id: string }>;
  }

  const delStudentPeriod = db.prepare(
    `DELETE FROM weekly_schedule
     WHERE student_id = ? AND day_of_week = ? AND period_order = ? AND subject = ?`
  );
  for (const st of students) {
    delStudentPeriod.run(st.id, row.day_of_week, row.period_order, row.subject);
  }

  return {
    deleted: true,
    affectedStudentIds: students.map((s) => s.id),
  };
}

export function addScheduleItemWithScope(
  studentId: string,
  schoolId: string,
  scope: ScheduleScope,
  input: {
    dayOfWeek: DayOfWeek;
    periodOrder: number;
    startTime: string;
    endTime: string;
    subject: string;
    teacherName?: string;
    room?: string;
  }
): { item: WeeklyScheduleItem; affectedStudentIds: string[] } {
  const student = getStudentProfileById(studentId);
  if (!student || student.schoolId !== schoolId) {
    throw new Error('حساب الطالب غير موجود ضمن مدرستك.');
  }

  if (scope === 'section' || scope === 'grade') {
    const res = addSectionScheduleForSchool(schoolId, {
      gradeLevel: student.gradeLevel,
      section: student.section,
      generalizeToAllSectionsInGrade: scope === 'grade',
      dayOfWeek: input.dayOfWeek,
      periodOrder: input.periodOrder,
      startTime: input.startTime,
      endTime: input.endTime,
      subject: input.subject,
      teacherName: input.teacherName,
      room: input.room,
    });
    const firstRow = db
      .prepare(
        `SELECT id, student_id, day_of_week, period_order, start_time, end_time, subject, teacher_name, room
         FROM weekly_schedule WHERE student_id = ? AND day_of_week = ? AND period_order = ? AND subject = ? LIMIT 1`
      )
      .get(studentId, input.dayOfWeek, input.periodOrder, input.subject.trim()) as {
      id: string;
      student_id: string;
      day_of_week: DayOfWeek;
      period_order: number;
      start_time: string;
      end_time: string;
      subject: string;
      teacher_name: string;
      room: string;
    };

    return {
      item: {
        id: firstRow.id,
        studentId: firstRow.student_id,
        dayOfWeek: firstRow.day_of_week,
        periodOrder: firstRow.period_order,
        startTime: firstRow.start_time,
        endTime: firstRow.end_time,
        subject: firstRow.subject,
        teacherName: firstRow.teacher_name,
        room: firstRow.room,
      },
      affectedStudentIds: res.affectedStudentIds,
    };
  }

  // Individual student-only addition
  const id = crypto.randomUUID();
  db.prepare(
    `INSERT INTO weekly_schedule (id, student_id, day_of_week, period_order, start_time, end_time, subject, teacher_name, room)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    studentId,
    input.dayOfWeek,
    input.periodOrder,
    input.startTime.trim(),
    input.endTime.trim(),
    input.subject.trim(),
    (input.teacherName ?? '').trim(),
    (input.room ?? '').trim()
  );

  return {
    item: {
      id,
      studentId,
      dayOfWeek: input.dayOfWeek,
      periodOrder: input.periodOrder,
      startTime: input.startTime.trim(),
      endTime: input.endTime.trim(),
      subject: input.subject.trim(),
      teacherName: (input.teacherName ?? '').trim(),
      room: (input.room ?? '').trim(),
    },
    affectedStudentIds: [studentId],
  };
}

export function deleteScheduleItemForSchool(
  scheduleId: string,
  schoolId: string,
  scope: ScheduleScope = 'section'
): string[] | null {
  const row = db
    .prepare(
      `SELECT w.id, w.student_id, w.day_of_week, w.period_order, w.subject, s.school_id, s.grade_level, s.section
       FROM weekly_schedule w
       JOIN students s ON s.id = w.student_id
       WHERE w.id = ? AND s.school_id = ?`
    )
    .get(scheduleId, schoolId) as
    | {
        id: string;
        student_id: string;
        day_of_week: DayOfWeek;
        period_order: number;
        subject: string;
        school_id: string;
        grade_level: string;
        section: string;
      }
    | undefined;

  if (!row) return null;

  if (scope === 'student') {
    db.prepare('DELETE FROM weekly_schedule WHERE id = ?').run(scheduleId);
    return [row.student_id];
  }

  if (scope === 'grade') {
    db.prepare(
      `DELETE FROM section_schedules
       WHERE school_id = ? AND grade_level = ? AND day_of_week = ? AND period_order = ? AND subject = ?`
    ).run(schoolId, row.grade_level, row.day_of_week, row.period_order, row.subject);

    const students = db
      .prepare('SELECT id FROM students WHERE school_id = ? AND grade_level = ?')
      .all(schoolId, row.grade_level) as Array<{ id: string }>;
    const delStmt = db.prepare(
      'DELETE FROM weekly_schedule WHERE student_id = ? AND day_of_week = ? AND period_order = ? AND subject = ?'
    );
    for (const st of students) {
      delStmt.run(st.id, row.day_of_week, row.period_order, row.subject);
    }
    return students.map((s) => s.id);
  }

  // Default: section scope
  db.prepare(
    `DELETE FROM section_schedules
     WHERE school_id = ? AND grade_level = ? AND section = ? AND day_of_week = ? AND period_order = ? AND subject = ?`
  ).run(schoolId, row.grade_level, row.section, row.day_of_week, row.period_order, row.subject);

  const students = db
    .prepare('SELECT id FROM students WHERE school_id = ? AND grade_level = ? AND section = ?')
    .all(schoolId, row.grade_level, row.section) as Array<{ id: string }>;
  const delStmt = db.prepare(
    'DELETE FROM weekly_schedule WHERE student_id = ? AND day_of_week = ? AND period_order = ? AND subject = ?'
  );
  for (const st of students) {
    delStmt.run(st.id, row.day_of_week, row.period_order, row.subject);
  }
  return students.map((s) => s.id);
}

// ==================== EXAMS & NOTICES (SCHOOL-SCOPED) ====================

export function addExamItem(
  studentId: string,
  input: { subject: string; examDate: string; examTime: string; hall?: string; syllabus?: string }
): ExamScheduleItem {
  const id = crypto.randomUUID();
  db.prepare(
    `INSERT INTO exam_schedule (id, student_id, subject, exam_date, exam_time, hall, syllabus)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    studentId,
    input.subject.trim(),
    input.examDate.trim(),
    input.examTime.trim(),
    (input.hall ?? '').trim(),
    (input.syllabus ?? '').trim()
  );

  return {
    id,
    studentId,
    subject: input.subject.trim(),
    examDate: input.examDate.trim(),
    examTime: input.examTime.trim(),
    hall: (input.hall ?? '').trim(),
    syllabus: (input.syllabus ?? '').trim(),
  };
}

export function deleteExamItemForSchool(examId: string, schoolId: string): string | null {
  const row = db.prepare('SELECT student_id FROM exam_schedule WHERE id = ?').get(examId) as
    | { student_id: string }
    | undefined;
  if (!row || !isStudentOwnedBySchool(row.student_id, schoolId)) return null;
  db.prepare('DELETE FROM exam_schedule WHERE id = ?').run(examId);
  return row.student_id;
}

export function addNoticeItem(
  studentId: string,
  input: { title: string; body: string; priority: NoticePriority }
): NoticeItem {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO notices (id, student_id, title, body, priority, is_read, created_at)
     VALUES (?, ?, ?, ?, ?, 0, ?)`
  ).run(id, studentId, input.title.trim(), input.body.trim(), input.priority, now);

  return {
    id,
    studentId,
    title: input.title.trim(),
    body: input.body.trim(),
    priority: input.priority,
    isRead: false,
    createdAt: now,
  };
}

export function deleteNoticeItemForSchool(noticeId: string, schoolId: string): string | null {
  const row = db.prepare('SELECT student_id FROM notices WHERE id = ?').get(noticeId) as
    | { student_id: string }
    | undefined;
  if (!row || !isStudentOwnedBySchool(row.student_id, schoolId)) return null;
  db.prepare('DELETE FROM notices WHERE id = ?').run(noticeId);
  return row.student_id;
}

export function markNoticeAsRead(noticeId: string, studentId: string): boolean {
  const result = db
    .prepare('UPDATE notices SET is_read = 1 WHERE id = ? AND student_id = ?')
    .run(noticeId, studentId);
  return Number(result.changes) > 0;
}

export function broadcastNoticeToSchoolStudents(
  schoolId: string,
  input: {
    gradeLevel?: string;
    section?: string;
    title: string;
    body: string;
    priority: NoticePriority;
  }
): string[] {
  const targetGrade = (input.gradeLevel ?? '').trim();
  const targetSection = (input.section ?? '').trim();

  let sql = 'SELECT id FROM students WHERE school_id = ?';
  const params: string[] = [schoolId];

  if (targetGrade && targetGrade !== 'all') {
    sql += ' AND grade_level = ?';
    params.push(targetGrade);
  }
  if (targetSection && targetSection !== 'all') {
    sql += ' AND section = ?';
    params.push(targetSection);
  }

  const rows = db.prepare(sql).all(...params) as Array<{ id: string }>;

  const now = new Date().toISOString();
  const insert = db.prepare(
    `INSERT INTO notices (id, student_id, title, body, priority, is_read, created_at)
     VALUES (?, ?, ?, ?, ?, 0, ?)`
  );

  const ids: string[] = [];
  for (const row of rows) {
    insert.run(
      crypto.randomUUID(),
      row.id,
      input.title.trim(),
      input.body.trim(),
      input.priority,
      now
    );
    ids.push(row.id);
  }
  return ids;
}

// ==================== SCHOOL FILES & IMAGES (SCHOOL-ISOLATED) ====================

interface RawSchoolFileRow {
  id: string;
  school_id: string;
  target_scope: FileTargetScope;
  target_grade: string;
  target_section: string;
  target_student_id: string | null;
  title: string;
  description: string;
  original_name: string;
  stored_name: string;
  mime_type: string;
  file_size: number;
  created_at: string;
}

function mapSchoolFileRow(r: RawSchoolFileRow): SchoolFileItem {
  return {
    id: r.id,
    schoolId: r.school_id,
    targetScope: r.target_scope,
    targetGrade: r.target_grade,
    targetSection: r.target_section,
    targetStudentId: r.target_student_id,
    title: r.title,
    description: r.description,
    originalName: r.original_name,
    mimeType: r.mime_type,
    fileSize: r.file_size,
    createdAt: r.created_at,
  };
}

function findAffectedStudentsForFileScope(
  schoolId: string,
  targetScope: FileTargetScope,
  targetGrade: string,
  targetSection: string,
  targetStudentId: string | null
): string[] {
  if (targetScope === 'student' && targetStudentId) {
    return isStudentOwnedBySchool(targetStudentId, schoolId) ? [targetStudentId] : [];
  }
  if (targetScope === 'section') {
    const rows = db
      .prepare('SELECT id FROM students WHERE school_id = ? AND grade_level = ? AND section = ?')
      .all(schoolId, targetGrade, targetSection) as Array<{ id: string }>;
    return rows.map((r) => r.id);
  }
  if (targetScope === 'grade') {
    const rows = db
      .prepare('SELECT id FROM students WHERE school_id = ? AND grade_level = ?')
      .all(schoolId, targetGrade) as Array<{ id: string }>;
    return rows.map((r) => r.id);
  }
  const rows = db
    .prepare('SELECT id FROM students WHERE school_id = ?')
    .all(schoolId) as Array<{ id: string }>;
  return rows.map((r) => r.id);
}

export function createSchoolFile(input: {
  schoolId: string;
  targetScope: FileTargetScope;
  targetGrade?: string;
  targetSection?: string;
  targetStudentId?: string | null;
  title: string;
  description?: string;
  originalName: string;
  storedName: string;
  mimeType: string;
  fileSize: number;
}): { file: SchoolFileItem; affectedStudentIds: string[] } {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const targetGrade = (input.targetGrade ?? '').trim();
  const targetSection = (input.targetSection ?? '').trim();
  const targetStudentId = input.targetStudentId ? input.targetStudentId.trim() : null;

  db.prepare(
    `INSERT INTO school_files (id, school_id, target_scope, target_grade, target_section, target_student_id, title, description, original_name, stored_name, mime_type, file_size, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    input.schoolId,
    input.targetScope,
    targetGrade,
    targetSection,
    targetStudentId,
    input.title.trim(),
    (input.description ?? '').trim(),
    input.originalName,
    input.storedName,
    input.mimeType,
    input.fileSize,
    now
  );

  const affectedStudentIds = findAffectedStudentsForFileScope(
    input.schoolId,
    input.targetScope,
    targetGrade,
    targetSection,
    targetStudentId
  );

  return {
    file: {
      id,
      schoolId: input.schoolId,
      targetScope: input.targetScope,
      targetGrade,
      targetSection,
      targetStudentId,
      title: input.title.trim(),
      description: (input.description ?? '').trim(),
      originalName: input.originalName,
      mimeType: input.mimeType,
      fileSize: input.fileSize,
      createdAt: now,
    },
    affectedStudentIds,
  };
}

export function listFilesForSchool(schoolId: string): SchoolFileItem[] {
  const rows = db
    .prepare(
      `SELECT id, school_id, target_scope, target_grade, target_section, target_student_id, title, description, original_name, stored_name, mime_type, file_size, created_at
       FROM school_files WHERE school_id = ? ORDER BY created_at DESC`
    )
    .all(schoolId) as unknown as RawSchoolFileRow[];
  return rows.map(mapSchoolFileRow);
}

export function listFilesForStudent(student: StudentProfile): SchoolFileItem[] {
  if (!student.schoolId) return [];
  const allSchoolFiles = listFilesForSchool(student.schoolId);
  return allSchoolFiles.filter((file) => doesFileApplyToStudent(file, student));
}

export function getFileRecordById(
  fileId: string
): (SchoolFileItem & { storedName: string }) | null {
  const row = db
    .prepare(
      `SELECT id, school_id, target_scope, target_grade, target_section, target_student_id, title, description, original_name, stored_name, mime_type, file_size, created_at
       FROM school_files WHERE id = ?`
    )
    .get(fileId) as unknown as RawSchoolFileRow | undefined;
  if (!row) return null;
  return {
    ...mapSchoolFileRow(row),
    storedName: row.stored_name,
  };
}

export function deleteSchoolFileForSchool(
  fileId: string,
  schoolId: string
): { storedName: string; affectedStudentIds: string[] } | null {
  const row = db
    .prepare(
      `SELECT id, school_id, target_scope, target_grade, target_section, target_student_id, stored_name
       FROM school_files WHERE id = ? AND school_id = ?`
    )
    .get(fileId, schoolId) as
    | {
        id: string;
        school_id: string;
        target_scope: FileTargetScope;
        target_grade: string;
        target_section: string;
        target_student_id: string | null;
        stored_name: string;
      }
    | undefined;
  if (!row) return null;

  db.prepare('DELETE FROM school_files WHERE id = ? AND school_id = ?').run(fileId, schoolId);
  const affectedStudentIds = findAffectedStudentsForFileScope(
    schoolId,
    row.target_scope,
    row.target_grade,
    row.target_section,
    row.target_student_id
  );
  return { storedName: row.stored_name, affectedStudentIds };
}

export function listGradebookForSchool(schoolId: string): SchoolGradebookItem[] {
  const rows = db
    .prepare(
      `SELECT
        g.id,
        g.student_id,
        s.full_name AS student_full_name,
        s.grade_level,
        s.section,
        g.subject,
        g.score,
        g.max_score,
        g.term,
        g.teacher_note,
        g.updated_at,
        g.created_by_admin_id,
        a.display_name AS created_by_admin_name,
        a.role_level AS created_by_admin_role,
        a.is_primary AS created_by_admin_primary
       FROM grades g
       JOIN students s ON s.id = g.student_id
       LEFT JOIN admins a ON a.id = g.created_by_admin_id
       WHERE s.school_id = ?
       ORDER BY g.updated_at DESC, s.full_name ASC, g.subject ASC`
    )
    .all(schoolId) as unknown as Array<{
    id: string;
    student_id: string;
    student_full_name: string;
    grade_level: string;
    section: string;
    subject: string;
    score: number;
    max_score: number;
    term: string;
    teacher_note: string;
    updated_at: string;
    created_by_admin_id: string | null;
    created_by_admin_name: string | null;
    created_by_admin_role: string | null;
    created_by_admin_primary: number | null;
  }>;

  return rows.map((r) => ({
    id: r.id,
    studentId: r.student_id,
    studentFullName: r.student_full_name,
    gradeLevel: r.grade_level,
    section: r.section,
    subject: r.subject,
    score: r.score,
    maxScore: r.max_score,
    term: r.term,
    teacherNote: r.teacher_note,
    updatedAt: r.updated_at,
    createdByAdminId: r.created_by_admin_id,
    createdByAdminName: r.created_by_admin_name ?? undefined,
    createdByAdminRole: r.created_by_admin_id
      ? normalizeRoleLevel(r.created_by_admin_role, r.created_by_admin_primary ?? 0)
      : undefined,
  }));
}

// ==================== SCHEDULE IMAGES (SCHOOL-ISOLATED) ====================

interface RawScheduleImageRow {
  id: string;
  school_id: string;
  target_scope: FileTargetScope;
  target_grade: string;
  target_section: string;
  target_student_id: string | null;
  title: string;
  original_name: string;
  stored_name: string;
  mime_type: string;
  file_size: number;
  created_at: string;
}

function mapScheduleImageRow(r: RawScheduleImageRow): ScheduleImageItem {
  return {
    id: r.id,
    schoolId: r.school_id,
    targetScope: r.target_scope,
    targetGrade: r.target_grade,
    targetSection: r.target_section,
    targetStudentId: r.target_student_id,
    title: r.title,
    originalName: r.original_name,
    mimeType: r.mime_type,
    fileSize: r.file_size,
    createdAt: r.created_at,
  };
}

export function createScheduleImage(input: {
  schoolId: string;
  targetScope: FileTargetScope;
  targetGrade?: string;
  targetSection?: string;
  targetStudentId?: string | null;
  title: string;
  originalName: string;
  storedName: string;
  mimeType: string;
  fileSize: number;
}): { image: ScheduleImageItem; affectedStudentIds: string[] } {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const targetGrade = (input.targetGrade ?? '').trim();
  const targetSection = (input.targetSection ?? '').trim();
  const targetStudentId = input.targetStudentId ? input.targetStudentId.trim() : null;

  db.prepare(
    `INSERT INTO schedule_images (id, school_id, target_scope, target_grade, target_section, target_student_id, title, original_name, stored_name, mime_type, file_size, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    input.schoolId,
    input.targetScope,
    targetGrade,
    targetSection,
    targetStudentId,
    input.title.trim(),
    input.originalName,
    input.storedName,
    input.mimeType,
    input.fileSize,
    now
  );

  const affectedStudentIds = findAffectedStudentsForFileScope(
    input.schoolId,
    input.targetScope,
    targetGrade,
    targetSection,
    targetStudentId
  );

  return {
    image: {
      id,
      schoolId: input.schoolId,
      targetScope: input.targetScope,
      targetGrade,
      targetSection,
      targetStudentId,
      title: input.title.trim(),
      originalName: input.originalName,
      mimeType: input.mimeType,
      fileSize: input.fileSize,
      createdAt: now,
    },
    affectedStudentIds,
  };
}

export function listScheduleImagesForSchool(schoolId: string): ScheduleImageItem[] {
  const rows = db
    .prepare(
      `SELECT id, school_id, target_scope, target_grade, target_section, target_student_id, title, original_name, stored_name, mime_type, file_size, created_at
       FROM schedule_images WHERE school_id = ? ORDER BY created_at DESC`
    )
    .all(schoolId) as unknown as RawScheduleImageRow[];
  return rows.map(mapScheduleImageRow);
}

export function listScheduleImagesForStudent(student: StudentProfile): ScheduleImageItem[] {
  if (!student.schoolId) return [];
  const all = listScheduleImagesForSchool(student.schoolId);
  return all.filter((img) => doesScheduleImageApplyToStudent(img, student));
}

export function getScheduleImageById(
  imageId: string
): (ScheduleImageItem & { storedName: string }) | null {
  const row = db
    .prepare(
      `SELECT id, school_id, target_scope, target_grade, target_section, target_student_id, title, original_name, stored_name, mime_type, file_size, created_at
       FROM schedule_images WHERE id = ?`
    )
    .get(imageId) as unknown as RawScheduleImageRow | undefined;
  if (!row) return null;
  return {
    ...mapScheduleImageRow(row),
    storedName: row.stored_name,
  };
}

export function deleteScheduleImageForSchool(
  imageId: string,
  schoolId: string
): { storedName: string; affectedStudentIds: string[] } | null {
  const row = db
    .prepare(
      `SELECT id, school_id, target_scope, target_grade, target_section, target_student_id, stored_name
       FROM schedule_images WHERE id = ? AND school_id = ?`
    )
    .get(imageId, schoolId) as
    | {
        id: string;
        school_id: string;
        target_scope: FileTargetScope;
        target_grade: string;
        target_section: string;
        target_student_id: string | null;
        stored_name: string;
      }
    | undefined;
  if (!row) return null;

  db.prepare('DELETE FROM schedule_images WHERE id = ? AND school_id = ?').run(imageId, schoolId);
  const affectedStudentIds = findAffectedStudentsForFileScope(
    schoolId,
    row.target_scope,
    row.target_grade,
    row.target_section,
    row.target_student_id
  );
  return { storedName: row.stored_name, affectedStudentIds };
}

// ==================== PRIVATE DIRECT MESSAGING (STRICT PRIVACY ISOLATION) ====================

export function sendStudentDirectMessage(input: {
  schoolId: string;
  studentId: string;
  recipientAdminId: string;
  subject?: string;
  body: string;
}): DirectMessageItem | null {
  if (!isStudentOwnedBySchool(input.studentId, input.schoolId)) {
    return null;
  }
  const recipient = db
    .prepare(
      'SELECT id, display_name, role_level, is_primary FROM admins WHERE id = ? AND school_id = ? LIMIT 1'
    )
    .get(input.recipientAdminId.trim(), input.schoolId) as
    | { id: string; display_name: string; role_level: string; is_primary: number }
    | undefined;
  if (!recipient) {
    return null;
  }

  const student = getStudentProfileById(input.studentId);
  if (!student || student.messagingBlocked) return null;

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const subject = (input.subject ?? '').trim();
  const body = input.body.trim();

  db.prepare(
    `INSERT INTO direct_messages
      (id, school_id, student_id, recipient_admin_id, sender_role, sender_admin_id, subject, body, is_read_by_admin, is_read_by_student, created_at)
     VALUES (?, ?, ?, ?, 'student', NULL, ?, ?, 0, 1, ?)`
  ).run(id, input.schoolId, input.studentId, recipient.id, subject, body, now);

  return {
    id,
    schoolId: input.schoolId,
    studentId: input.studentId,
    studentFullName: student.fullName,
    studentGradeLevel: student.gradeLevel,
    studentSection: student.section,
    recipientAdminId: recipient.id,
    recipientAdminName: recipient.display_name,
    recipientAdminRole: normalizeRoleLevel(recipient.role_level, recipient.is_primary),
    senderRole: 'student',
    senderAdminId: null,
    senderDisplayName: student.fullName,
    subject,
    body,
    isReadByAdmin: false,
    isReadByStudent: true,
    createdAt: now,
  };
}

export function listDirectMessagesForAdmin(schoolId: string, adminId: string): DirectMessageItem[] {
  const effectiveAdminId = resolveEffectiveAdminId(adminId, schoolId);
  if (!effectiveAdminId) return [];

  const rows = db
    .prepare(
      `SELECT
        dm.id, dm.school_id, dm.student_id,
        s.full_name AS student_full_name, s.grade_level AS student_grade_level, s.section AS student_section,
        dm.recipient_admin_id,
        ra.display_name AS recipient_admin_name, ra.role_level AS recipient_admin_role, ra.is_primary AS recipient_admin_primary,
        dm.sender_role, dm.sender_admin_id,
        sa.display_name AS sender_admin_name,
        dm.subject, dm.body, dm.is_read_by_admin, dm.is_read_by_student, dm.created_at
       FROM direct_messages dm
       JOIN students s ON s.id = dm.student_id
       JOIN admins ra ON ra.id = dm.recipient_admin_id
       LEFT JOIN admins sa ON sa.id = dm.sender_admin_id
       WHERE dm.school_id = ? AND dm.recipient_admin_id = ?
       ORDER BY dm.created_at ASC`
    )
    .all(schoolId, effectiveAdminId) as Array<{
    id: string;
    school_id: string;
    student_id: string;
    student_full_name: string;
    student_grade_level: string;
    student_section: string;
    recipient_admin_id: string;
    recipient_admin_name: string;
    recipient_admin_role: string;
    recipient_admin_primary: number;
    sender_role: DirectMessageSenderRole;
    sender_admin_id: string | null;
    sender_admin_name: string | null;
    subject: string;
    body: string;
    is_read_by_admin: number;
    is_read_by_student: number;
    created_at: string;
  }>;

  return rows.map((r) => ({
    id: r.id,
    schoolId: r.school_id,
    studentId: r.student_id,
    studentFullName: r.student_full_name,
    studentGradeLevel: r.student_grade_level,
    studentSection: r.student_section,
    recipientAdminId: r.recipient_admin_id,
    recipientAdminName: r.recipient_admin_name,
    recipientAdminRole: normalizeRoleLevel(r.recipient_admin_role, r.recipient_admin_primary),
    senderRole: r.sender_role,
    senderAdminId: r.sender_admin_id,
    senderDisplayName:
      r.sender_role === 'student'
        ? r.student_full_name
        : r.sender_admin_name ?? r.recipient_admin_name,
    subject: r.subject,
    body: r.body,
    isReadByAdmin: Boolean(r.is_read_by_admin),
    isReadByStudent: Boolean(r.is_read_by_student),
    createdAt: r.created_at,
  }));
}

export function replyDirectMessageFromAdmin(input: {
  schoolId: string;
  adminId: string;
  studentId: string;
  subject?: string;
  body: string;
}): DirectMessageItem | null {
  if (!isStudentOwnedBySchool(input.studentId, input.schoolId)) {
    return null;
  }
  const effectiveAdminId = resolveEffectiveAdminId(input.adminId, input.schoolId);
  if (!effectiveAdminId) return null;

  const admin = getAdminById(effectiveAdminId);
  const student = getStudentProfileById(input.studentId);
  if (!admin || !student) return null;

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const subject = (input.subject ?? '').trim();
  const body = input.body.trim();

  db.prepare(
    `INSERT INTO direct_messages
      (id, school_id, student_id, recipient_admin_id, sender_role, sender_admin_id, subject, body, is_read_by_admin, is_read_by_student, created_at)
     VALUES (?, ?, ?, ?, 'admin', ?, ?, ?, 1, 0, ?)`
  ).run(id, input.schoolId, input.studentId, effectiveAdminId, effectiveAdminId, subject, body, now);

  // Also mark student messages to this admin as read when replying
  db.prepare(
    `UPDATE direct_messages
     SET is_read_by_admin = 1
     WHERE school_id = ? AND recipient_admin_id = ? AND student_id = ? AND sender_role = 'student'`
  ).run(input.schoolId, effectiveAdminId, input.studentId);

  return {
    id,
    schoolId: input.schoolId,
    studentId: input.studentId,
    studentFullName: student.fullName,
    studentGradeLevel: student.gradeLevel,
    studentSection: student.section,
    recipientAdminId: effectiveAdminId,
    recipientAdminName: admin.displayName,
    recipientAdminRole: admin.roleLevel,
    senderRole: 'admin',
    senderAdminId: effectiveAdminId,
    senderDisplayName: admin.displayName,
    subject,
    body,
    isReadByAdmin: true,
    isReadByStudent: false,
    createdAt: now,
  };
}

export function markDirectMessagesReadForAdmin(
  schoolId: string,
  adminId: string,
  studentId: string
): number {
  const effectiveAdminId = resolveEffectiveAdminId(adminId, schoolId);
  if (!effectiveAdminId) return 0;
  const res = db
    .prepare(
      `UPDATE direct_messages
       SET is_read_by_admin = 1
       WHERE school_id = ? AND recipient_admin_id = ? AND student_id = ? AND sender_role = 'student' AND is_read_by_admin = 0`
    )
    .run(schoolId, effectiveAdminId, studentId);
  return Number(res.changes);
}

export function markDirectMessagesReadForStudent(schoolId: string, studentId: string): number {
  const res = db
    .prepare(
      `UPDATE direct_messages
       SET is_read_by_student = 1
       WHERE school_id = ? AND student_id = ? AND sender_role = 'admin' AND is_read_by_student = 0`
    )
    .run(schoolId, studentId);
  return Number(res.changes);
}

// ==================== STUDENT AVATAR, MESSAGING BAN & ENCRYPTED CREDENTIALS VAULT ====================

export function getStudentAvatarInfo(studentId: string): {
  studentId: string;
  schoolId: string | null;
  storedName: string;
  mimeType: string;
} | null {
  const row = db
    .prepare('SELECT id, school_id, avatar_stored_name, avatar_mime FROM students WHERE id = ?')
    .get(studentId) as
    | {
        id: string;
        school_id: string | null;
        avatar_stored_name: string;
        avatar_mime: string;
      }
    | undefined;
  if (!row) return null;
  return {
    studentId: row.id,
    schoolId: row.school_id,
    storedName: row.avatar_stored_name || '',
    mimeType: row.avatar_mime || '',
  };
}

export function updateStudentAvatar(
  studentId: string,
  storedName: string,
  mimeType: string
): { previousStoredName: string | null; student: StudentProfile | null } {
  const prev = getStudentAvatarInfo(studentId);
  const now = new Date().toISOString();
  db.prepare(
    'UPDATE students SET avatar_stored_name = ?, avatar_mime = ?, updated_at = ? WHERE id = ?'
  ).run(storedName, mimeType, now, studentId);
  return {
    previousStoredName: prev?.storedName ? prev.storedName : null,
    student: getStudentProfileById(studentId),
  };
}

export function setStudentMessagingBlock(
  studentId: string,
  schoolId: string,
  blocked: boolean,
  reason = ''
): StudentProfile | null {
  if (!isStudentOwnedBySchool(studentId, schoolId)) return null;
  const now = new Date().toISOString();
  db.prepare(
    'UPDATE students SET messaging_blocked = ?, messaging_blocked_reason = ?, updated_at = ? WHERE id = ?'
  ).run(blocked ? 1 : 0, blocked ? reason.trim() : '', now, studentId);
  return getStudentProfileById(studentId);
}

export function isStudentMessagingBlocked(studentId: string): boolean {
  const row = db
    .prepare('SELECT messaging_blocked FROM students WHERE id = ?')
    .get(studentId) as { messaging_blocked: number } | undefined;
  return Boolean(row?.messaging_blocked);
}

export function generateUniqueUsername(fullName: string, preferredUsername = ''): string {
  const preferredClean = preferredUsername
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '');
  if (preferredClean.length >= 3 && !isUsernameTaken(preferredClean)) {
    return preferredClean.slice(0, 32);
  }

  const candidates = generateUsernameSuggestions(preferredClean, fullName, [], 24);
  for (const candidate of candidates) {
    if (/^[a-zA-Z0-9._-]{3,32}$/.test(candidate) && !isUsernameTaken(candidate)) {
      return candidate;
    }
  }

  for (let i = 0; i < 40; i += 1) {
    const fallback = `std_${crypto.randomBytes(3).toString('hex')}`;
    if (!isUsernameTaken(fallback)) {
      return fallback;
    }
  }
  return `std_${Date.now().toString(36)}`;
}

export function listStudentCredentialsDirectory(
  schoolId: string
): StudentCredentialDirectoryItem[] {
  const vaultKey = getVaultAesKey();
  const rows = db
    .prepare(
      `SELECT id, full_name, grade_level, section, avatar_stored_name, encrypted_username, encrypted_password,
              messaging_blocked, updated_at
       FROM students
       WHERE school_id = ?
       ORDER BY grade_level ASC, section ASC, full_name ASC`
    )
    .all(schoolId) as Array<{
    id: string;
    full_name: string;
    grade_level: string;
    section: string;
    avatar_stored_name: string | null;
    encrypted_username: string | null;
    encrypted_password: string | null;
    messaging_blocked: number;
    updated_at: string;
  }>;

  return sortStudentsByGradeSectionName(
    rows.map((r) => {
      const username = decryptVaultValue(r.encrypted_username, vaultKey);
      const password = decryptVaultValue(r.encrypted_password, vaultKey);
      return {
        studentId: r.id,
        fullName: r.full_name,
        gradeLevel: r.grade_level,
        section: r.section,
        username,
        password,
        vaultStatus: (username && password ? 'available' : 'needs_reset') as
          | 'available'
          | 'needs_reset',
        messagingBlocked: Boolean(r.messaging_blocked),
        avatarUrl: r.avatar_stored_name ? `/api/students/${r.id}/avatar` : null,
        updatedAt: r.updated_at,
      };
    })
  );
}

export function bulkImportStudentsWithGeneratedCredentials(
  adminId: string | null,
  schoolId: string,
  schoolName: string,
  rows: BulkStudentImportRow[]
): {
  createdCount: number;
  items: Array<StudentCredentialDirectoryItem & { username: string; password: string }>;
} {
  // Normalize and sort strictly by Grade -> Section -> Alphabetical Student Name before creating credentials
  const sortedRows = sortStudentsByGradeSectionName(
    rows
      .map((row) => ({
        fullName: row.fullName.trim(),
        gradeLevel: (row.gradeLevel ?? '').trim() || 'الصف الأول متوسط',
        section: (row.section ?? '').trim() || 'شعبة أ',
      }))
      .filter((row) => row.fullName.length >= 2)
  );

  const items: Array<StudentCredentialDirectoryItem & { username: string; password: string }> = [];
  for (const row of sortedRows) {
    const username = generateUniqueUsername(row.fullName);
    const password = generateServerPassword(8);
    const created = createStudent(adminId, schoolId, schoolName, {
      username,
      password,
      fullName: row.fullName,
      gradeLevel: row.gradeLevel,
      section: row.section,
    });
    items.push({
      studentId: created.id,
      fullName: created.fullName,
      gradeLevel: created.gradeLevel,
      section: created.section,
      username,
      password,
      vaultStatus: 'available',
      messagingBlocked: Boolean(created.messagingBlocked),
      avatarUrl: created.avatarUrl ?? null,
      updatedAt: created.updatedAt,
    });
  }

  return { createdCount: items.length, items: sortStudentsByGradeSectionName(items) };
}

export function regenerateStudentCredentials(
  studentId: string,
  schoolId: string
): StudentCredentialDirectoryItem | null {
  if (!isStudentOwnedBySchool(studentId, schoolId)) return null;
  const vaultKey = getVaultAesKey();
  const row = db
    .prepare(
      `SELECT id, full_name, grade_level, section, avatar_stored_name, encrypted_username, messaging_blocked
       FROM students WHERE id = ?`
    )
    .get(studentId) as
    | {
        id: string;
        full_name: string;
        grade_level: string;
        section: string;
        avatar_stored_name: string | null;
        encrypted_username: string | null;
        messaging_blocked: number;
      }
    | undefined;
  if (!row) return null;

  let username = decryptVaultValue(row.encrypted_username, vaultKey);
  const newPassword = generateServerPassword(8);
  const passwordHash = hashPassword(newPassword);
  const encPass = encryptVaultValue(newPassword, vaultKey);
  const now = new Date().toISOString();

  if (!username) {
    username = generateUniqueUsername(row.full_name);
    const uHash = hashUsername(username);
    const encUser = encryptVaultValue(username, vaultKey);
    db.prepare(
      `UPDATE students
       SET username = ?, username_hash = ?, password_hash = ?, encrypted_username = ?, encrypted_password = ?, updated_at = ?
       WHERE id = ?`
    ).run(`h:${uHash}`, uHash, passwordHash, encUser, encPass, now, studentId);
  } else {
    db.prepare(
      `UPDATE students
       SET password_hash = ?, encrypted_password = ?, updated_at = ?
       WHERE id = ?`
    ).run(passwordHash, encPass, now, studentId);
  }

  return {
    studentId: row.id,
    fullName: row.full_name,
    gradeLevel: row.grade_level,
    section: row.section,
    username,
    password: newPassword,
    vaultStatus: 'available',
    messagingBlocked: Boolean(row.messaging_blocked),
    avatarUrl: row.avatar_stored_name ? `/api/students/${row.id}/avatar` : null,
    updatedAt: now,
  };
}

export function getAppReleaseConfig(): AppReleaseConfig {
  const existing = db
    .prepare(
      `SELECT version_code, version_label, release_title, release_notes,
              supervisor_credit, preparer_credit, updated_at
       FROM app_release_config WHERE id = 1`
    )
    .get() as
    | {
        version_code: number;
        version_label: string;
        release_title: string;
        release_notes: string;
        supervisor_credit: string;
        preparer_credit: string;
        updated_at: string;
      }
    | undefined;

  const immutable = enforceImmutableCredits();

  if (existing) {
    if (
      existing.supervisor_credit !== immutable.supervisorCredit ||
      existing.preparer_credit !== immutable.preparerCredit
    ) {
      db.prepare(
        'UPDATE app_release_config SET supervisor_credit = ?, preparer_credit = ? WHERE id = 1'
      ).run(immutable.supervisorCredit, immutable.preparerCredit);
    }
    return {
      versionCode: existing.version_code,
      versionLabel: existing.version_label,
      releaseTitle: existing.release_title,
      releaseNotes: existing.release_notes,
      supervisorCredit: immutable.supervisorCredit,
      preparerCredit: immutable.preparerCredit,
      updatedAt: existing.updated_at,
    };
  }

  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO app_release_config (
       id, version_code, version_label, release_title, release_notes,
       supervisor_credit, preparer_credit, updated_at
     ) VALUES (1, 1, '1.0.0', ?, ?, ?, ?, ?)`
  ).run(
    'بوابة المتفوقات — الإصدار المعتمد',
    'يتم مزامنة أي تعديلات أو تحديثات أونلاين تلقائياً دون حذف أي بيانات من المستخدمين.',
    immutable.supervisorCredit,
    immutable.preparerCredit,
    now
  );

  return {
    versionCode: 1,
    versionLabel: '1.0.0',
    releaseTitle: 'بوابة المتفوقات — الإصدار المعتمد',
    releaseNotes:
      'يتم مزامنة أي تعديلات أو تحديثات أونلاين تلقائياً دون حذف أي بيانات من المستخدمين.',
    supervisorCredit: immutable.supervisorCredit,
    preparerCredit: immutable.preparerCredit,
    updatedAt: now,
  };
}

export function publishAppReleaseUpdate(input: {
  versionLabel?: string;
  releaseTitle?: string;
  releaseNotes?: string;
}): AppReleaseConfig {
  const current = getAppReleaseConfig();
  const immutable = enforceImmutableCredits();
  const nextCode = current.versionCode + 1;
  const now = new Date().toISOString();
  const nextLabel =
    input.versionLabel && input.versionLabel.trim()
      ? input.versionLabel.trim().slice(0, 32)
      : `1.0.${nextCode - 1}`;
  const nextTitle =
    input.releaseTitle && input.releaseTitle.trim()
      ? input.releaseTitle.trim().slice(0, 120)
      : current.releaseTitle;
  const nextNotes =
    input.releaseNotes && input.releaseNotes.trim()
      ? input.releaseNotes.trim().slice(0, 500)
      : current.releaseNotes;

  db.prepare(
    `UPDATE app_release_config
     SET version_code = ?, version_label = ?, release_title = ?, release_notes = ?,
         supervisor_credit = ?, preparer_credit = ?, updated_at = ?
     WHERE id = 1`
  ).run(
    nextCode,
    nextLabel,
    nextTitle,
    nextNotes,
    immutable.supervisorCredit,
    immutable.preparerCredit,
    now
  );

  return {
    versionCode: nextCode,
    versionLabel: nextLabel,
    releaseTitle: nextTitle,
    releaseNotes: nextNotes,
    supervisorCredit: immutable.supervisorCredit,
    preparerCredit: immutable.preparerCredit,
    updatedAt: now,
  };
}

export function getSchoolStudentIds(schoolId: string): string[] {
  if (!schoolId) return [];
  const rows = db
    .prepare('SELECT id FROM students WHERE school_id = ?')
    .all(schoolId) as Array<{ id: string }>;
  return rows.map((r) => r.id);
}
