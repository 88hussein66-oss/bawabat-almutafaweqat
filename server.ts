import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { Readable } from 'node:stream';
import type { ReadableStream as NodeReadableStream } from 'node:stream/web';
import express, { type NextFunction, type Request, type Response } from 'express';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import ExcelJS from 'exceljs';
import {
  type AuthTokenPayload,
  generateServerPassword,
  hashUsername,
  PERSISTENT_TOKEN_TTL_MS,
  SESSION_COOKIE_NAME,
  signAuthToken,
  timingSafeEqualText,
  verifyAuthToken,
  verifyPassword,
} from './server/auth';
import {
  addExamItem,
  addGrade,
  addNoticeItem,
  addScheduleItemWithScope,
  addSectionScheduleForSchool,
  broadcastNoticeToSchoolStudents,
  bulkImportStudentsWithGeneratedCredentials,
  checkUsernameAvailability,
  claimPrimaryAdmin,
  countAdmins,
  createScheduleImage,
  createSchoolAdminAccount,
  createSchoolFile,
  createStudent,
  deleteExamItemForSchool,
  deleteGradeForSchool,
  deleteNoticeItemForSchool,
  deleteScheduleImageForSchool,
  deleteScheduleItemForSchool,
  deleteSchoolAdmin,
  deleteSchoolFileForSchool,
  deleteSectionScheduleForSchool,
  deleteStudentForSchool,
  findStudentAuthByUsername,
  generateUniqueUsername,
  getAdminById,
  getAdminByUsername,
  getAppReleaseConfig,
  getFileRecordById,
  getScheduleImageById,
  getSchoolStudentIds,
  getStudentAvatarInfo,
  getStudentPortalData,
  getStudentProfileById,
  isStudentOwnedBySchool,
  isUsernameTaken,
  listAdminsSummary,
  listDirectMessagesForAdmin,
  listFilesForSchool,
  listGradebookForSchool,
  listScheduleImagesForSchool,
  listSchools,
  listSectionSchedules,
  listStudentCredentialsDirectory,
  listStudentsSummary,
  markDirectMessagesReadForAdmin,
  markDirectMessagesReadForStudent,
  markNoticeAsRead,
  publishAppReleaseUpdate,
  regenerateStudentCredentials,
  replyDirectMessageFromAdmin,
  resetAdminPasswordOnly,
  resetStudentPasswordOnly,
  sendStudentDirectMessage,
  setStudentMessagingBlock,
  updateAdminCredentials,
  updateAdminSchoolSettings,
  updateGradeForSchool,
  updateStudentAvatar,
  updateStudentForSchool,
} from './server/db';
import { createEncryptedIntegritySeal, verifyServerPackageIntegrity } from './server/integrity';
import {
  addAdminStream,
  addAppReleaseStream,
  addStudentStream,
  broadcastAppReleaseUpdate,
  notifyAdminAccountUpdate,
  notifyMultipleStudents,
  notifySchoolAdmins,
  notifyStudentUpdate,
} from './server/sse';
import { collectDirectoryZipEntries, createZipArchiveBuffer } from './server/zipBuilder';
import { readApkManifestMetadata } from './server/apkManifest';
import {
  type AdminRoleLevel,
  buildWebAppManifestPayload,
  type BulkStudentImportRow,
  CANONICAL_ANDROID_APK_ASSET,
  CANONICAL_GITHUB_REPO,
  CANONICAL_IOS_IPA_ASSET,
  CANONICAL_PACKAGE_ID,
  CANONICAL_PACKAGE_NAME,
  CANONICAL_RELEASE_MANIFEST_ASSET,
  CANONICAL_SCHOOL_NAME,
  DAYS_ORDER,
  type DayOfWeek,
  doesFileApplyToStudent,
  doesScheduleImageApplyToStudent,
  type FileTargetScope,
  getFileExtensionLower,
  isAllowedAvatarImageFile,
  isAllowedScheduleImageFile,
  isAllowedUploadFile,
  isAiStudioPreviewHostUrl,
  isImageMimeType,
  isValidZipApkHeaderBytes,
  MAX_AVATAR_FILE_BYTES,
  MAX_UPLOAD_FILE_BYTES,
  type NoticePriority,
  normalizeGithubRepoSlug,
  parseGithubReleasePayload,
  parseVersionCodeFromString,
  pickPreferredReleaseCandidate,
  type ReleaseCandidateMeta,
  parseGradeNumber,
  parseStudentImportRowsFromText,
  type ScheduleScope,
  sealTransportEnvelope,
  unsealTransportEnvelope,
  validateAdminInput,
  validateCredentialChangeInput,
  validateDirectMessageInput,
  validateGradeInput,
  validateStudentInput,
} from './src/utils/schoolLogic';
import {
  GeminiHoroscopeError,
  generateDailyZodiacBulletin,
  validateHoroscopeRequestParams,
} from './server/geminiHoroscope';

interface AdminContext {
  id: string;
  schoolId: string;
  displayName: string;
  schoolName: string;
  roleLevel: AdminRoleLevel;
  isPrimary: boolean;
}

const uploadsDir = path.resolve(process.cwd(), 'data', 'uploads');
fs.mkdirSync(uploadsDir, { recursive: true });

function resolveConfinedUploadPath(storedName: string): string | null {
  if (!/^[a-zA-Z0-9._-]+$/.test(storedName)) return null;
  const resolved = path.resolve(uploadsDir, storedName);
  if (!resolved.startsWith(uploadsDir + path.sep)) return null;
  return resolved;
}

function extractExcelCellText(cell: ExcelJS.Cell): string {
  const val = cell.value;
  if (val === null || val === undefined) return '';
  if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') {
    return String(val).trim();
  }
  if (typeof val === 'object' && 'richText' in val && Array.isArray(val.richText)) {
    return val.richText.map((part) => part.text ?? '').join('').trim();
  }
  if (typeof val === 'object' && 'result' in val && val.result !== undefined && val.result !== null) {
    return String(val.result).trim();
  }
  if (typeof val === 'object' && 'text' in val && typeof val.text === 'string') {
    return val.text.trim();
  }
  return (cell.text ?? '').trim();
}

async function parseStudentRowsFromXlsxBuffer(
  buf: Buffer,
  defaultGrade: string,
  defaultSection: string
): Promise<BulkStudentImportRow[]> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buf as unknown as ArrayBuffer);
  const sheet = workbook.worksheets[0];
  if (!sheet) return [];

  const rawMatrix: string[][] = [];
  sheet.eachRow({ includeEmpty: false }, (row) => {
    const cells: string[] = [];
    const maxCol = Math.min(8, Math.max(3, row.cellCount));
    for (let c = 1; c <= maxCol; c += 1) {
      cells.push(extractExcelCellText(row.getCell(c)));
    }
    if (cells.some((c) => c.length > 0)) {
      rawMatrix.push(cells);
    }
  });

  if (rawMatrix.length === 0) return [];

  const firstRow = rawMatrix[0].map((c) => c.toLowerCase());
  const looksLikeHeader = firstRow.some(
    (c) =>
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

  const results: BulkStudentImportRow[] = [];
  for (let i = startRowIdx; i < rawMatrix.length; i += 1) {
    const row = rawMatrix[i];
    const fullName = (row[nameCol] ?? '').trim();
    if (fullName.length < 2) continue;
    const gradeLevel = (gradeCol !== nameCol ? (row[gradeCol] ?? '') : '').trim() || defaultGrade;
    const section = (sectionCol !== nameCol && sectionCol !== gradeCol ? (row[sectionCol] ?? '') : '').trim() || defaultSection;
    results.push({ fullName, gradeLevel, section });
  }
  return results;
}

function verifyFileMagicBytes(buf: Buffer, mimeType: string, ext: string): boolean {
  if (buf.length < 4) return mimeType === 'text/plain';
  if (mimeType === 'image/png') {
    return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  }
  if (mimeType === 'image/jpeg') {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mimeType === 'image/webp') {
    return (
      buf.length >= 12 &&
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  if (mimeType === 'application/pdf') {
    return buf.subarray(0, 5).toString('ascii') === '%PDF-';
  }
  if (ext === '.docx' || ext === '.xlsx' || ext === '.pptx') {
    return buf[0] === 0x50 && buf[1] === 0x4b;
  }
  if (ext === '.doc' || ext === '.xls' || ext === '.ppt') {
    return buf[0] === 0xd0 && buf[1] === 0xcf && buf[2] === 0x11 && buf[3] === 0xe0;
  }
  if (mimeType === 'text/plain') {
    return !buf.subarray(0, 512).includes(0);
  }
  return false;
}

const ICON_ASSET_PATHS = [
  'public/favicon.ico',
  'public/apple-touch-icon.png',
  'public/pwa-192x192.png',
  'public/pwa-512x512.png',
  'public/pwa-maskable-512x512.png',
  'public/assets/aistudio/image_9ad1f249_1ea90514.jpg',
];

function computeIconFingerprint(): string {
  const hash = crypto.createHash('sha256');
  for (const rel of ICON_ASSET_PATHS) {
    const abs = path.resolve(process.cwd(), rel);
    if (fs.existsSync(abs)) {
      try {
        hash.update(rel);
        hash.update(fs.readFileSync(abs));
      } catch {
        // ignore
      }
    }
  }
  return hash.digest('hex').slice(0, 12);
}

function collectStatFingerprints(dirRel: string, parts: string[]): void {
  const absDir = path.resolve(process.cwd(), dirRel);
  if (!fs.existsSync(absDir)) return;
  const entries = fs.readdirSync(absDir, { withFileTypes: true }).sort((a, b) =>
    a.name.localeCompare(b.name)
  );
  for (const entry of entries) {
    const rel = path.join(dirRel, entry.name);
    if (entry.isDirectory()) {
      collectStatFingerprints(rel, parts);
    } else if (entry.isFile() && !entry.name.endsWith('.test.ts')) {
      try {
        const st = fs.statSync(path.resolve(process.cwd(), rel));
        parts.push(`${rel}:${Math.floor(st.mtimeMs)}:${st.size}`);
      } catch {
        // ignore
      }
    }
  }
}

function computeAppBuildInfo(): {
  version: string;
  assetsBuildId: string;
  iconHash: string;
} {
  let version = '1.0.0';
  try {
    const pkg = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8')
    ) as { version?: string };
    if (pkg.version) version = pkg.version;
  } catch {
    // ignore
  }

  const iconHash = computeIconFingerprint();
  let buildSeed = `${version}:${iconHash}:${process.env.NODE_ENV ?? 'development'}`;
  const distIndex = path.resolve(process.cwd(), 'dist', 'index.html');
  if (process.env.NODE_ENV === 'production' && fs.existsSync(distIndex)) {
    try {
      const content = fs.readFileSync(distIndex);
      buildSeed = `${version}:${iconHash}:${crypto.createHash('sha256').update(content).digest('hex').slice(0, 16)}`;
    } catch {
      // ignore
    }
  } else {
    const bootFingerprintParts: string[] = [version, iconHash];
    collectStatFingerprints('src', bootFingerprintParts);
    for (const rel of ['index.html', 'vite.config.ts', 'server.ts']) {
      try {
        const st = fs.statSync(path.resolve(process.cwd(), rel));
        bootFingerprintParts.push(`${rel}:${Math.floor(st.mtimeMs)}:${st.size}`);
      } catch {
        // ignore
      }
    }
    buildSeed = bootFingerprintParts.join('|');
  }

  const assetsBuildId = crypto
    .createHash('sha256')
    .update(buildSeed)
    .digest('hex')
    .slice(0, 16);

  return { version, assetsBuildId, iconHash };
}

function buildEffectiveAppVersionPayload() {
  const buildInfo = computeAppBuildInfo();
  const releaseConfig = getAppReleaseConfig();
  const effectiveBuildId = crypto
    .createHash('sha256')
    .update(`${buildInfo.assetsBuildId}:${releaseConfig.versionCode}:${releaseConfig.updatedAt}`)
    .digest('hex')
    .slice(0, 16);

  return {
    version: releaseConfig.versionLabel || buildInfo.version,
    buildId: effectiveBuildId,
    assetsBuildId: buildInfo.assetsBuildId,
    iconHash: buildInfo.iconHash,
    packageName: CANONICAL_PACKAGE_NAME,
    schoolName: CANONICAL_SCHOOL_NAME,
    releaseConfig,
    android: {
      latestVersionCode: Math.max(
        Number(process.env.ANDROID_VERSION_CODE ?? '2') || 2,
        releaseConfig.versionCode
      ),
      latestVersionName:
        (process.env.ANDROID_VERSION_NAME ?? '').trim() ||
        releaseConfig.versionLabel ||
        buildInfo.version,
      apkUrl: (process.env.ANDROID_APK_URL ?? '').trim(),
      releaseNotes: releaseConfig.releaseNotes,
    },
  };
}

const DEFAULT_ENV_ADMIN_USERNAME_HASH =
  '626e9c6d6d185b4e00f11ba68f31419df7db8d8db309fd05badc3becf2d04bcf';

interface AuthenticatedRequest extends Request {
  auth?: AuthTokenPayload;
  admin?: AdminContext;
  authViaCookie?: boolean;
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}

function extractBearerOrCookieToken(req: Request): { token: string | null; viaCookie: boolean } {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    const bearer = header.slice('Bearer '.length).trim();
    if (bearer) return { token: bearer, viaCookie: false };
  }
  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  if (cookieToken) {
    return { token: cookieToken, viaCookie: true };
  }
  return { token: null, viaCookie: false };
}

function verifyCsrfIfCookieMutating(req: Request, viaCookie: boolean): boolean {
  if (!viaCookie) return true;
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return true;
  if (req.headers['x-requested-with']) return true;
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] as string | undefined) ?? req.headers.host;
  if (origin && host) {
    try {
      return new URL(origin).host === host;
    } catch {
      return false;
    }
  }
  return false;
}

function setSessionCookie(res: Response, token: string, rememberMe: boolean): void {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'Secure',
    'SameSite=None',
    'Partitioned',
  ];
  if (rememberMe) {
    parts.push(`Max-Age=${Math.floor(PERSISTENT_TOKEN_TTL_MS / 1000)}`);
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(res: Response): void {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

function requireIntegrity(_req: Request, res: Response, next: NextFunction): void {
  const check = verifyServerPackageIntegrity();
  if (!check.valid) {
    res.status(503).json({
      error: 'INTEGRITY_LOCKED',
      message: check.reason ?? 'تم إيقاف البرنامج لتغيير هوية الحزمة.',
    });
    return;
  }
  next();
}

function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const { token, viaCookie } = extractBearerOrCookieToken(req);
  if (!token) {
    res.status(401).json({ error: 'يرجى تسجيل الدخول كإدارة أولاً.' });
    return;
  }
  if (!verifyCsrfIfCookieMutating(req, viaCookie)) {
    res.status(403).json({ error: 'تعذر التحقق من مصدر الطلب.' });
    return;
  }
  const payload = verifyAuthToken(token);
  if (!payload || payload.role !== 'admin') {
    res.status(403).json({ error: 'صلاحية الإدارة مطلوبة للوصول إلى هذا المسار.' });
    return;
  }

  if (payload.sub === 'env_admin') {
    const envPasscode = (process.env.ADMIN_PASSCODE ?? '').trim();
    if (!envPasscode) {
      res.status(401).json({ error: 'انتهت صلاحية الجلسة.' });
      return;
    }
    const schools = listSchools();
    req.auth = payload;
    req.authViaCookie = viaCookie;
    req.admin = {
      id: 'env_admin',
      schoolId: schools[0]?.id ?? '',
      displayName: 'الإدارة الرئيسية',
      schoolName: schools[0]?.name ?? 'ثانوية المتفوقات الثانية',
      roleLevel: 'primary',
      isPrimary: true,
    };
    next();
    return;
  }

  const admin = getAdminById(payload.sub);
  if (!admin) {
    res.status(401).json({ error: 'حساب الإدارة غير موجود أو تم إيقافه.' });
    return;
  }

  req.auth = payload;
  req.authViaCookie = viaCookie;
  req.admin = {
    id: admin.id,
    schoolId: admin.schoolId,
    displayName: admin.displayName,
    schoolName: admin.schoolName,
    roleLevel: admin.roleLevel,
    isPrimary: admin.isPrimary,
  };
  next();
}

function requirePrimaryAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  requireAdmin(req, res, () => {
    if (!req.admin?.isPrimary) {
      res.status(403).json({ error: 'هذه الصلاحية مخصصة لحساب الأدمن الرئيسي فقط.' });
      return;
    }
    next();
  });
}

function requireDirectorOrPrimary(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  requireAdmin(req, res, () => {
    if (!req.admin?.isPrimary && req.admin?.roleLevel !== 'director') {
      res.status(403).json({ error: 'هذه الصلاحية مخصصة لمدير المدرسة أو الأدمن الرئيسي فقط.' });
      return;
    }
    next();
  });
}

function requireStudent(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const { token, viaCookie } = extractBearerOrCookieToken(req);
  if (!token) {
    res.status(401).json({ error: 'يرجى تسجيل الدخول بحساب الطالب.' });
    return;
  }
  if (!verifyCsrfIfCookieMutating(req, viaCookie)) {
    res.status(403).json({ error: 'تعذر التحقق من مصدر الطلب.' });
    return;
  }
  const payload = verifyAuthToken(token);
  if (!payload || payload.role !== 'student') {
    res.status(403).json({ error: 'هذا المسار مخصص لحسابات الطلبة فقط.' });
    return;
  }
  const student = getStudentProfileById(payload.sub);
  if (!student) {
    res.status(401).json({ error: 'الحساب غير موجود أو تم إيقافه.' });
    return;
  }
  req.auth = payload;
  req.authViaCookie = viaCookie;
  next();
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', true);

  const runtimeGatewayKey = crypto.randomBytes(32).toString('hex');
  const defaultPort = Number(process.env.PORT) || 3000;
  let boundPort = defaultPort;

  let upstreamAuthHost = '';
  try {
    const fbCfg = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'firebase-applet-config.json'), 'utf8')
    ) as { authDomain?: string };
    if (fbCfg.authDomain && /^[a-z0-9.-]+$/i.test(fbCfg.authDomain)) {
      upstreamAuthHost = fbCfg.authDomain;
    }
  } catch {
    // ignore missing config
  }

  // Hide hosting origin from Referer headers and allow Capacitor native WebView CORS cleanly
  const nativeAllowedOrigins = new Set([
    'https://localhost',
    'http://localhost',
    'capacitor://localhost',
    'ionic://localhost',
  ]);
  app.use((req, res, next) => {
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');

    const reqOrigin = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
    if (reqOrigin && nativeAllowedOrigins.has(reqOrigin)) {
      res.setHeader('Access-Control-Allow-Origin', reqOrigin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Content-Type, Authorization, X-Requested-With'
      );
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
    }
    next();
  });

  // Same-origin reverse proxy for /__/auth/* & /__/firebase/* (supports GET & Apple form_post POST without exposing upstream domain)
  app.use(
    ['/__/auth', '/__/firebase'],
    express.raw({ type: '*/*', limit: '2mb' }),
    async (req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
      if (!upstreamAuthHost) {
        res.status(503).send('Auth service unavailable');
        return;
      }
      const rawUrl = req.originalUrl || '';
      if (
        !/^\/__\/(auth|firebase)(\/|$)/.test(rawUrl) ||
        rawUrl.includes('..') ||
        rawUrl.includes('//') ||
        rawUrl.includes('\\')
      ) {
        res.status(400).send('Invalid auth path');
        return;
      }

      try {
        const targetUrl = new URL(rawUrl, `https://${upstreamAuthHost}`);
        if (targetUrl.hostname !== upstreamAuthHost) {
          res.status(400).send('Invalid auth host');
          return;
        }

        const forwardHeaders: Record<string, string> = {};
        if (typeof req.headers.accept === 'string') forwardHeaders.accept = req.headers.accept;
        if (typeof req.headers['accept-language'] === 'string') {
          forwardHeaders['accept-language'] = req.headers['accept-language'];
        }
        if (typeof req.headers['content-type'] === 'string') {
          forwardHeaders['content-type'] = req.headers['content-type'];
        }
        if (typeof req.headers.cookie === 'string') forwardHeaders.cookie = req.headers.cookie;

        const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
        const bodyBuf =
          hasBody && Buffer.isBuffer(req.body) && req.body.length > 0 ? req.body : undefined;

        const upstreamRes = await fetch(targetUrl.toString(), {
          method: req.method,
          headers: forwardHeaders,
          body: bodyBuf ? new Uint8Array(bodyBuf) : undefined,
          redirect: 'manual',
        });

        const reqProto =
          (typeof req.headers['x-forwarded-proto'] === 'string'
            ? req.headers['x-forwarded-proto'].split(',')[0].trim()
            : req.protocol) || 'https';
        const reqHost =
          (typeof req.headers['x-forwarded-host'] === 'string'
            ? req.headers['x-forwarded-host'].split(',')[0].trim()
            : req.headers.host) || '';

        upstreamRes.headers.forEach((value, key) => {
          const lower = key.toLowerCase();
          if (
            lower === 'transfer-encoding' ||
            lower === 'connection' ||
            lower === 'content-encoding' ||
            lower === 'content-length' ||
            lower === 'x-frame-options'
          ) {
            return;
          }
          if (lower === 'location' && reqHost) {
            const rewritten = value.replaceAll(
              `https://${upstreamAuthHost}`,
              `${reqProto}://${reqHost}`
            );
            res.setHeader('Location', rewritten);
            return;
          }
          if (lower !== 'set-cookie') {
            res.setHeader(key, value);
          }
        });

        const setCookies =
          typeof upstreamRes.headers.getSetCookie === 'function'
            ? upstreamRes.headers.getSetCookie()
            : [];
        if (setCookies.length > 0) {
          res.setHeader(
            'Set-Cookie',
            setCookies.map((c) =>
              c.replace(new RegExp(`;\\s*Domain=${upstreamAuthHost.replace(/\./g, '\\.')}`, 'gi'), '')
            )
          );
        }

        const payload = Buffer.from(await upstreamRes.arrayBuffer());
        res.status(upstreamRes.status).send(payload);
      } catch {
        res.status(502).send('Auth proxy error');
      }
    }
  );

  const standardJson = express.json({ limit: '1mb' });
  const uploadJson = express.json({ limit: '16mb' });
  const gatewayJson = express.json({ limit: '36mb' });
  app.use((req, res, next) => {
    if (req.path === '/api/app/release/upload' && req.method === 'POST') {
      return next();
    }
    if (req.path === '/api/gw' && req.method === 'POST') {
      return gatewayJson(req, res, next);
    }
    if (
      (req.path === '/api/admin/files' ||
        req.path === '/api/admin/schedule-images' ||
        req.path === '/api/student/avatar' ||
        req.path === '/api/admin/credentials/import') &&
      req.method === 'POST'
    ) {
      return uploadJson(req, res, next);
    }
    return standardJson(req, res, next);
  });

  // Never cache authenticated credentials, auth, or student portal payloads on client/SW/proxies
  app.use((req, res, next) => {
    if (
      req.path.startsWith('/api/auth') ||
      req.path.startsWith('/api/admin/credentials') ||
      req.path.startsWith('/api/student')
    ) {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
      res.setHeader('Pragma', 'no-cache');
    }
    next();
  });

  // Google Play Digital Asset Links & Apple App Site Association for Store readiness
  app.get('/.well-known/assetlinks.json', (_req, res) => {
    const fingerprint =
      (process.env.ANDROID_SHA256_FINGERPRINT ?? '').trim() ||
      'REPLACE_WITH_PLAY_CONSOLE_APP_SIGNING_SHA256';
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.json([
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: {
          namespace: 'android_app',
          package_name: CANONICAL_PACKAGE_ID,
          sha256_cert_fingerprints: [fingerprint],
        },
      },
    ]);
  });

  app.get('/.well-known/apple-app-site-association', (_req, res) => {
    const teamId = (process.env.APPLE_TEAM_ID ?? '').trim() || 'TEAM_ID';
    const appID = `${teamId}.${CANONICAL_PACKAGE_ID}`;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.json({
      applinks: {
        apps: [],
        details: [
          {
            appIDs: [appID],
            components: [{ '/': '/*', comment: 'Universal Links for Mutafawiqat Portal' }],
          },
        ],
      },
      webcredentials: { apps: [appID] },
    });
  });

  // Package integrity endpoint (always accessible so client shows lock screen if tampered)
  app.get('/api/integrity/status', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    const check = verifyServerPackageIntegrity();
    const nonce = crypto.randomBytes(12).toString('hex');
    if (!check.valid) {
      res.status(503).json({
        valid: false,
        packageName: check.packageName,
        packageId: check.packageId,
        brandName: check.brandName,
        reason: check.reason,
      });
      return;
    }
    res.json({
      valid: true,
      packageName: check.packageName,
      packageId: check.packageId,
      brandName: check.brandName,
      seal: createEncryptedIntegritySeal(nonce),
      gwKey: runtimeGatewayKey,
    });
  });

  // Sealed opaque API gateway hiding endpoint paths & user payloads in Web/Android/iOS network traffic
  app.post('/api/gw', requireIntegrity, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    const { viaCookie } = extractBearerOrCookieToken(req);
    if (!verifyCsrfIfCookieMutating(req, viaCookie)) {
      res.status(403).json({ error: 'تعذر التحقق من مصدر الطلب.' });
      return;
    }

    const rawEnvelope = typeof req.body?.envelope === 'string' ? req.body.envelope : '';
    const unsealed = unsealTransportEnvelope(rawEnvelope, runtimeGatewayKey);
    if (!unsealed) {
      res.status(426).json({
        code: 'REKEY_REQUIRED',
        error: 'تم تحديث قناة الاتصال المشفرة، يرجى المحاولة مجدداً.',
      });
      return;
    }

    let inner: { method?: unknown; path?: unknown; body?: unknown };
    try {
      inner = JSON.parse(unsealed) as { method?: unknown; path?: unknown; body?: unknown };
    } catch {
      res.status(400).json({ error: 'تنسيق الطلب المشفر غير صالح.' });
      return;
    }

    const innerMethod = typeof inner.method === 'string' ? inner.method.toUpperCase() : '';
    const innerPath = typeof inner.path === 'string' ? inner.path.trim() : '';

    if (
      innerMethod !== 'GET' &&
      innerMethod !== 'POST' &&
      innerMethod !== 'PATCH' &&
      innerMethod !== 'DELETE'
    ) {
      res.status(400).json({ error: 'طريقة الطلب غير مدعومة.' });
      return;
    }

    const forbiddenDirectRoutes = new Set([
      '/api/gw',
      '/api/app/events',
      '/api/student/stream',
      '/api/admin/stream',
    ]);
    if (
      !innerPath.startsWith('/api/') ||
      innerPath.includes('..') ||
      innerPath.includes('//') ||
      innerPath.includes('\\') ||
      !/^\/api\/[a-zA-Z0-9/_-]+(\?[a-zA-Z0-9_=&%.-]*)?$/.test(innerPath) ||
      forbiddenDirectRoutes.has(innerPath.split('?')[0])
    ) {
      res.status(400).json({ error: 'المسار المطلوب غير مسموح.' });
      return;
    }

    try {
      const headers: Record<string, string> = {
        'x-requested-with': 'AbuEdwadBaneen-Client',
      };
      if (typeof req.headers.authorization === 'string' && req.headers.authorization) {
        headers.authorization = req.headers.authorization;
      }
      if (typeof req.headers.cookie === 'string' && req.headers.cookie) {
        headers.cookie = req.headers.cookie;
      }
      let encodedBody: string | undefined;
      if (innerMethod !== 'GET' && inner.body !== undefined) {
        headers['content-type'] = 'application/json';
        encodedBody = typeof inner.body === 'string' ? inner.body : JSON.stringify(inner.body);
      }

      const innerRes = await fetch(`http://127.0.0.1:${boundPort}${innerPath}`, {
        method: innerMethod,
        headers,
        body: encodedBody,
      });

      const setCookies =
        typeof innerRes.headers.getSetCookie === 'function' ? innerRes.headers.getSetCookie() : [];
      if (setCookies.length > 0) {
        res.setHeader('Set-Cookie', setCookies);
      }

      const innerText = await innerRes.text();
      let innerData: unknown = {};
      if (innerText) {
        try {
          innerData = JSON.parse(innerText);
        } catch {
          innerData = { error: innerText };
        }
      }

      const sealedResponse = sealTransportEnvelope(
        JSON.stringify(innerData),
        runtimeGatewayKey
      );
      res.status(innerRes.status).json({ envelope: sealedResponse });
    } catch {
      res.status(502).json({ error: 'تعذر إتمام الطلب المشفر عبر الخادم.' });
    }
  });

  // Online live app version & update detection endpoint (Web PWA + Android APK + FlutterFlow)
  app.get('/api/app/version', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.json(buildEffectiveAppVersionPayload());
  });

  // Global live SSE push stream notifying all installed devices immediately when app info/release updates
  app.get('/api/app/events', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-store, no-transform, must-revalidate');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const payload = buildEffectiveAppVersionPayload();
    res.write(
      `event: connected\ndata: ${JSON.stringify({
        buildId: payload.buildId,
        assetsBuildId: payload.assetsBuildId,
        iconHash: payload.iconHash,
        version: payload.version,
        versionCode: payload.releaseConfig.versionCode,
      })}\n\n`
    );

    const remove = addAppReleaseStream(res);
    const heartbeat = setInterval(() => {
      try {
        res.write(': heartbeat\n\n');
      } catch {
        clearInterval(heartbeat);
        remove();
      }
    }, 25_000);

    req.on('close', () => {
      clearInterval(heartbeat);
      remove();
    });
  });

  // Server-side private/public GitHub Releases proxy (keeps GITHUB_TOKEN strictly server-side)
  const resolveGithubProxyTarget = (req: Request): { repoSlug: string; token: string } | null => {
    const token = (process.env.GITHUB_TOKEN ?? '').trim();
    const configuredRepo = normalizeGithubRepoSlug(process.env.GITHUB_REPO ?? '');
    const queryRepoRaw = typeof req.query.repo === 'string' ? req.query.repo : '';
    const requestedRepo = normalizeGithubRepoSlug(queryRepoRaw);

    if (configuredRepo) {
      // Never forward a server GITHUB_TOKEN to an arbitrary user-supplied repo
      if (requestedRepo && requestedRepo !== configuredRepo && token) {
        return { repoSlug: configuredRepo, token };
      }
      if (requestedRepo && !token) {
        return { repoSlug: requestedRepo, token: '' };
      }
      return { repoSlug: configuredRepo, token };
    }

    if (requestedRepo) {
      // Without GITHUB_REPO locked in env, never attach server GITHUB_TOKEN to arbitrary query repo
      return { repoSlug: requestedRepo, token: '' };
    }

    return { repoSlug: CANONICAL_GITHUB_REPO, token: '' };
  };

  const buildPublicRequestOrigin = (req: Request): string => {
    const forwardedProto =
      typeof req.headers['x-forwarded-proto'] === 'string'
        ? req.headers['x-forwarded-proto'].split(',')[0].trim()
        : '';
    const forwardedHost =
      typeof req.headers['x-forwarded-host'] === 'string'
        ? req.headers['x-forwarded-host'].split(',')[0].trim()
        : '';
    const host = forwardedHost || (typeof req.headers.host === 'string' ? req.headers.host.trim() : '');
    const proto = forwardedProto === 'http' || forwardedProto === 'https'
      ? forwardedProto
      : req.protocol === 'http' && /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host)
      ? 'http'
      : 'https';
    return host ? `${proto}://${host}` : '';
  };

  const fetchLatestGithubReleaseJson = async (
    repoSlug: string,
    token: string
  ): Promise<Record<string, unknown> | null> => {
    const headers: Record<string, string> = {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'BawabatAlMutafaweqat-ReleaseProxy/1.0',
      'X-GitHub-Api-Version': '2022-11-28',
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    try {
      const apiRes = await fetch(`https://api.github.com/repos/${repoSlug}/releases/latest`, {
        headers,
        cache: 'no-store',
      });
      if (apiRes.ok) {
        return (await apiRes.json()) as Record<string, unknown>;
      }
    } catch {
      // fall through to public CDN release manifest
    }

    // For public repos (or when GitHub REST API hits 403 rate limit), fetch CDN-served app-release.json
    if (!token) {
      try {
        const directManifest = await fetch(
          `https://github.com/${repoSlug}/releases/latest/download/${CANONICAL_RELEASE_MANIFEST_ASSET}`,
          {
            headers: {
              Accept: 'application/json',
              'User-Agent': 'BawabatAlMutafaweqat-ReleaseProxy/1.0',
            },
            redirect: 'follow',
            cache: 'no-store',
          }
        );
        if (directManifest.ok) {
          return (await directManifest.json()) as Record<string, unknown>;
        }
      } catch {
        // no public release manifest published yet
      }
    }
    return null;
  };

  const fetchGithubAssetWithRedirect = async (
    assetApiUrl: string,
    token: string
  ): Promise<globalThis.Response | null> => {
    const initialHeaders: Record<string, string> = {
      Accept: 'application/octet-stream',
      'User-Agent': 'BawabatAlMutafaweqat-ReleaseProxy/1.0',
      'X-GitHub-Api-Version': '2022-11-28',
    };
    if (token) {
      initialHeaders.Authorization = `Bearer ${token}`;
    }
    let res = await fetch(assetApiUrl, {
      headers: initialHeaders,
      redirect: 'manual',
    });
    let redirects = 0;
    while (
      (res.status === 301 || res.status === 302 || res.status === 303 || res.status === 307 || res.status === 308) &&
      redirects < 6
    ) {
      const location = res.headers.get('location');
      if (!location) return null;
      let nextUrl: URL;
      try {
        nextUrl = new URL(location, assetApiUrl);
      } catch {
        return null;
      }
      if (nextUrl.protocol !== 'https:') return null;
      // Strip Authorization header before following signed CDN redirects
      res = await fetch(nextUrl.toString(), {
        headers: {
          Accept: 'application/octet-stream',
          'User-Agent': 'BawabatAlMutafaweqat-ReleaseProxy/1.0',
        },
        redirect: 'manual',
      });
      redirects += 1;
    }
    return res.ok ? res : null;
  };

  // Direct uploaded APK bundle hosting (allows admin to send the actual APK package directly inside the app)
  const DIRECT_RELEASES_DIR = path.resolve(process.cwd(), 'data', 'releases');
  const DIRECT_APK_PATH = path.join(DIRECT_RELEASES_DIR, 'app-release.apk');
  const DIRECT_MANIFEST_PATH = path.join(DIRECT_RELEASES_DIR, 'app-release.json');
  const MAX_DIRECT_APK_BYTES = 150 * 1024 * 1024;
  const MIN_DIRECT_APK_BYTES = 100 * 1024;

  interface DirectReleaseManifest {
    versionCode: number;
    versionName: string;
    releaseTitle: string;
    releaseNotes: string;
    sizeBytes: number;
    sha256: string;
    apkSigningSha256?: string;
    publishedAt: string;
  }

  let cachedFirebaseAppletConfig: {
    apiKey: string;
    projectId: string;
    firestoreDatabaseId: string;
  } | null = null;

  const getFirebaseAppletConfig = () => {
    if (cachedFirebaseAppletConfig) return cachedFirebaseAppletConfig;
    try {
      const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
      if (fs.existsSync(cfgPath)) {
        const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as Record<string, unknown>;
        const apiKey = typeof parsed.apiKey === 'string' ? parsed.apiKey.trim() : '';
        const projectId = typeof parsed.projectId === 'string' ? parsed.projectId.trim() : '';
        const firestoreDatabaseId =
          typeof parsed.firestoreDatabaseId === 'string' && parsed.firestoreDatabaseId.trim()
            ? parsed.firestoreDatabaseId.trim()
            : '(default)';
        if (apiKey && projectId) {
          cachedFirebaseAppletConfig = { apiKey, projectId, firestoreDatabaseId };
          return cachedFirebaseAppletConfig;
        }
      }
    } catch {
      // ignore missing/invalid config
    }
    return null;
  };

  const readFirestoreDocRest = async (
    docPath: string,
    idToken: string
  ): Promise<Record<string, { stringValue?: string; booleanValue?: boolean }> | null> => {
    const fbCfg = getFirebaseAppletConfig();
    if (!fbCfg) return null;
    try {
      const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        fbCfg.projectId
      )}/databases/${encodeURIComponent(fbCfg.firestoreDatabaseId)}/documents/${docPath}`;
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${idToken}` },
        cache: 'no-store',
      });
      if (!res.ok) return null;
      const data = (await res.json()) as {
        fields?: Record<string, { stringValue?: string; booleanValue?: boolean }>;
      };
      return data.fields ?? null;
    } catch {
      return null;
    }
  };

  const verifyAdminForReleaseUpload = async (req: Request): Promise<{ ok: boolean; error?: string }> => {
    // 1. Accept valid Express admin session token (cookie or Bearer)
    const { token, viaCookie } = extractBearerOrCookieToken(req);
    if (token && verifyCsrfIfCookieMutating(req, viaCookie)) {
      const payload = verifyAuthToken(token);
      if (payload && payload.role === 'admin') {
        if (payload.sub === 'env_admin' && (process.env.ADMIN_PASSCODE ?? '').trim()) {
          return { ok: true };
        }
        if (getAdminById(payload.sub)) {
          return { ok: true };
        }
      }
    }

    // 2. Accept Firebase ID token verified directly via Google Identity Toolkit + Firestore REST
    const authHeader = typeof req.headers.authorization === 'string' ? req.headers.authorization.trim() : '';
    const firebaseToken = authHeader.toLowerCase().startsWith('bearer ')
      ? authHeader.slice(7).trim()
      : '';
    if (!firebaseToken) {
      return { ok: false, error: 'صلاحية الإدارة مطلوبة لرفع حزمة التحديث.' };
    }
    const fbCfg = getFirebaseAppletConfig();
    if (!fbCfg) {
      return { ok: false, error: 'تعذر التحقق من جلسة الإدارة حالياً.' };
    }
    try {
      const lookupRes = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(
          fbCfg.apiKey
        )}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken: firebaseToken }),
          cache: 'no-store',
        }
      );
      if (!lookupRes.ok) {
        return { ok: false, error: 'انتهت صلاحية جلسة الإدارة، يرجى إعادة تسجيل الدخول.' };
      }
      const lookupData = (await lookupRes.json()) as {
        users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
      };
      const fbUser = lookupData.users?.[0];
      const uid = typeof fbUser?.localId === 'string' ? fbUser.localId.trim() : '';
      if (!uid) {
        return { ok: false, error: 'تعذر التحقق من هوية حساب الإدارة.' };
      }
      const userEmail = typeof fbUser?.email === 'string' ? fbUser.email.trim().toLowerCase() : '';
      const isEmailVerified = fbUser?.emailVerified === true;

      if (isEmailVerified && userEmail) {
        const schoolFields = await readFirestoreDocRest('schools/main_school', firebaseToken);
        const primaryEmail = (schoolFields?.primaryAdminEmail?.stringValue || '88hussein66@gmail.com')
          .trim()
          .toLowerCase();
        if (userEmail === primaryEmail) {
          return { ok: true };
        }
      }

      const directAdmin = await readFirestoreDocRest(`admins/${encodeURIComponent(uid)}`, firebaseToken);
      if (directAdmin?.active?.booleanValue === true) {
        return { ok: true };
      }

      const userFields = await readFirestoreDocRest(`users/${encodeURIComponent(uid)}`, firebaseToken);
      const userRole = userFields?.role?.stringValue || '';
      const linkedAdminId = userFields?.linkedAdminId?.stringValue || '';
      if (userRole === 'admin' && /^[a-zA-Z0-9_-]{1,128}$/.test(linkedAdminId)) {
        const linkedAdmin = await readFirestoreDocRest(
          `admins/${encodeURIComponent(linkedAdminId)}`,
          firebaseToken
        );
        if (linkedAdmin?.active?.booleanValue === true) {
          if (isEmailVerified) {
            return { ok: true };
          }
          const userClaim = (userFields?.claimId?.stringValue || '').trim();
          const adminClaim = (linkedAdmin?.claimId?.stringValue || '').trim();
          if (userClaim && adminClaim && timingSafeEqualText(userClaim, adminClaim)) {
            return { ok: true };
          }
        }
      }

      return { ok: false, error: 'الحساب الحالي لا يملك صلاحية الإدارة لرفع الحزمة.' };
    } catch {
      return { ok: false, error: 'تعذر التحقق من صلاحية الإدارة حالياً.' };
    }
  };

  const readDirectReleaseManifest = (): DirectReleaseManifest | null => {
    try {
      if (!fs.existsSync(DIRECT_MANIFEST_PATH) || !fs.existsSync(DIRECT_APK_PATH)) {
        return null;
      }
      const stat = fs.statSync(DIRECT_APK_PATH);
      if (!stat.isFile() || stat.size < MIN_DIRECT_APK_BYTES) return null;
      const raw = JSON.parse(fs.readFileSync(DIRECT_MANIFEST_PATH, 'utf8')) as Partial<DirectReleaseManifest>;
      if (
        typeof raw.versionCode !== 'number' ||
        !Number.isFinite(raw.versionCode) ||
        raw.versionCode < 1
      ) {
        return null;
      }
      const directSigningCert =
        typeof raw.apkSigningSha256 === 'string' && /^[0-9a-f]{64}$/i.test(raw.apkSigningSha256.trim())
          ? raw.apkSigningSha256.trim().toLowerCase()
          : readApkManifestMetadata(DIRECT_APK_PATH)?.signingCertSha256 || '';
      return {
        versionCode: Math.floor(raw.versionCode),
        versionName: typeof raw.versionName === 'string' && raw.versionName.trim() ? raw.versionName.trim() : `1.0.${Math.floor(raw.versionCode)}`,
        releaseTitle: typeof raw.releaseTitle === 'string' ? raw.releaseTitle.trim() : 'تحديث جديد متاح للبوابة',
        releaseNotes: typeof raw.releaseNotes === 'string' ? raw.releaseNotes.trim() : '',
        sizeBytes: stat.size,
        sha256: typeof raw.sha256 === 'string' ? raw.sha256 : '',
        ...(directSigningCert ? { apkSigningSha256: directSigningCert } : {}),
        publishedAt: typeof raw.publishedAt === 'string' ? raw.publishedAt : new Date(stat.mtimeMs).toISOString(),
      };
    } catch {
      return null;
    }
  };

  const decodeHeaderValue = (raw: unknown, maxLen: number): string => {
    if (typeof raw !== 'string') return '';
    try {
      return decodeURIComponent(raw).trim().slice(0, maxLen);
    } catch {
      return raw.trim().slice(0, maxLen);
    }
  };

  app.get('/api/app/release/uploaded-meta', (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    const manifest = readDirectReleaseManifest();
    if (!manifest) {
      res.json({ available: false });
      return;
    }
    const origin = buildPublicRequestOrigin(req);
    const apkUrl = origin
      ? `${origin}/api/app/release/download/uploaded?v=${manifest.versionCode}`
      : `/api/app/release/download/uploaded?v=${manifest.versionCode}`;
    res.json({
      available: true,
      ...manifest,
      apkUrl,
    });
  });

  app.post('/api/app/release/upload', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    const authResult = await verifyAdminForReleaseUpload(req);
    if (!authResult.ok) {
      res.status(403).json({ error: authResult.error || 'صلاحية الإدارة مطلوبة.' });
      return;
    }

    const declaredLenRaw = req.headers['content-length'];
    const declaredLen = typeof declaredLenRaw === 'string' ? Number.parseInt(declaredLenRaw, 10) : 0;
    if (Number.isFinite(declaredLen) && declaredLen > MAX_DIRECT_APK_BYTES) {
      res.status(413).json({ error: 'حجم ملف الحزمة يتجاوز الحد المسموح (150 ميجابايت).' });
      return;
    }

    const rawVersionName = decodeHeaderValue(
      req.headers['x-release-version-name'] ?? req.query.versionName,
      32
    );
    const rawVersionCode = decodeHeaderValue(
      req.headers['x-release-version-code'] ?? req.query.versionCode,
      16
    );
    const releaseTitle =
      decodeHeaderValue(req.headers['x-release-title'] ?? req.query.releaseTitle, 120) ||
      'تحديث جديد متاح للبوابة';
    const releaseNotes = decodeHeaderValue(
      req.headers['x-release-notes'] ?? req.query.releaseNotes,
      600
    );

    const parsedCode =
      Number.parseInt(rawVersionCode, 10) || parseVersionCodeFromString(rawVersionName) || 0;
    const prevManifest = readDirectReleaseManifest();
    const versionCode = Math.min(
      1_000_000,
      parsedCode >= 1 ? parsedCode : (prevManifest?.versionCode ?? 20) + 1
    );
    const versionName = rawVersionName || `1.0.${versionCode}`;

    fs.mkdirSync(DIRECT_RELEASES_DIR, { recursive: true });
    const tmpApkPath = path.join(DIRECT_RELEASES_DIR, `app-release-${crypto.randomUUID()}.tmp`);
    const writeStream = fs.createWriteStream(tmpApkPath);
    const hash = crypto.createHash('sha256');
    let totalBytes = 0;
    let firstBytes = Buffer.alloc(0);
    let aborted = false;

    const cleanupTmp = () => {
      try {
        if (fs.existsSync(tmpApkPath)) fs.unlinkSync(tmpApkPath);
      } catch {
        // ignore cleanup error
      }
    };

    const failUpload = (status: number, message: string) => {
      if (aborted) return;
      aborted = true;
      writeStream.destroy();
      cleanupTmp();
      if (!res.headersSent) {
        res.status(status).json({ error: message });
      }
    };

    req.on('aborted', () => {
      if (!aborted) {
        aborted = true;
        writeStream.destroy();
        cleanupTmp();
      }
    });

    req.on('data', (chunk: Buffer) => {
      if (aborted) return;
      totalBytes += chunk.length;
      if (totalBytes > MAX_DIRECT_APK_BYTES) {
        failUpload(413, 'حجم ملف الحزمة يتجاوز الحد المسموح (150 ميجابايت).');
        return;
      }
      if (firstBytes.length < 4) {
        const needed = 4 - firstBytes.length;
        firstBytes = Buffer.concat([firstBytes, chunk.subarray(0, needed)]);
        if (firstBytes.length >= 2 && !isValidZipApkHeaderBytes(firstBytes)) {
          failUpload(400, 'الملف المرفوع ليس حزمة Android APK صالحة.');
          return;
        }
      }
      hash.update(chunk);
      if (!writeStream.write(chunk)) {
        req.pause();
        writeStream.once('drain', () => {
          if (!aborted) req.resume();
        });
      }
    });

    req.on('end', () => {
      if (aborted) return;
      writeStream.end(() => {
        if (aborted) return;
        if (totalBytes < MIN_DIRECT_APK_BYTES || !isValidZipApkHeaderBytes(firstBytes)) {
          failUpload(400, 'الملف المرفوع غير مكتمل أو ليس حزمة APK صالحة.');
          return;
        }
        try {
          const parsedManifest = readApkManifestMetadata(tmpApkPath);
          if (parsedManifest?.packageName && parsedManifest.packageName !== CANONICAL_PACKAGE_ID) {
            failUpload(
              400,
              `حزمة APK المرفوعة تخص تطبيقاً مختلفاً (${parsedManifest.packageName}). يجب رفع حزمة ${CANONICAL_PACKAGE_ID} فقط لمنع تعارض الحزم.`
            );
            return;
          }

          // Prefer the exact versionCode/versionName compiled inside the APK so installedCode === remoteCode after upgrade
          const effectiveVersionCode =
            parsedManifest?.versionCode && parsedManifest.versionCode >= 1
              ? Math.floor(parsedManifest.versionCode)
              : versionCode;
          const effectiveVersionName =
            parsedManifest?.versionName && parsedManifest.versionName.trim()
              ? parsedManifest.versionName.trim().slice(0, 32)
              : versionName;

          fs.renameSync(tmpApkPath, DIRECT_APK_PATH);
          const manifest: DirectReleaseManifest = {
            versionCode: effectiveVersionCode,
            versionName: effectiveVersionName,
            releaseTitle,
            releaseNotes,
            sizeBytes: totalBytes,
            sha256: hash.digest('hex'),
            ...(parsedManifest?.signingCertSha256
              ? { apkSigningSha256: parsedManifest.signingCertSha256 }
              : {}),
            publishedAt: new Date().toISOString(),
          };
          const tmpManifestPath = `${DIRECT_MANIFEST_PATH}.tmp`;
          fs.writeFileSync(tmpManifestPath, JSON.stringify(manifest, null, 2), 'utf8');
          fs.renameSync(tmpManifestPath, DIRECT_MANIFEST_PATH);

          const origin = buildPublicRequestOrigin(req);
          const apkUrl = origin
            ? `${origin}/api/app/release/download/uploaded?v=${effectiveVersionCode}`
            : `/api/app/release/download/uploaded?v=${effectiveVersionCode}`;
          const publicReachable = Boolean(
            origin &&
              origin.startsWith('https://') &&
              !isAiStudioPreviewHostUrl(origin) &&
              !/localhost|127\.0\.0\.1/i.test(origin)
          );

          const versionPayload = buildEffectiveAppVersionPayload();
          broadcastAppReleaseUpdate({
            version: effectiveVersionName,
            buildId: versionPayload.buildId,
            assetsBuildId: versionPayload.assetsBuildId,
            iconHash: versionPayload.iconHash,
            versionCode: effectiveVersionCode,
            releaseTitle,
            releaseNotes,
            supervisorCredit: versionPayload.releaseConfig.supervisorCredit,
            preparerCredit: versionPayload.releaseConfig.preparerCredit,
            updatedAt: manifest.publishedAt,
          });

          res.json({
            ok: true,
            ...manifest,
            apkUrl,
            publicReachable,
          });
        } catch {
          failUpload(500, 'تعذر حفظ حزمة التحديث على الخادم.');
        }
      });
    });

    req.on('error', () => {
      failUpload(500, 'انقطع رفع الحزمة قبل الاكتمال، يرجى المحاولة مرة أخرى.');
    });
  });

  app.get('/api/app/release/download/uploaded', (req, res) => {
    const manifest = readDirectReleaseManifest();
    if (!manifest || !fs.existsSync(DIRECT_APK_PATH)) {
      res.status(404).json({ error: 'لا توجد حزمة تحديث مرفوعة حالياً.' });
      return;
    }

    const totalSize = manifest.sizeBytes;
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Content-Type', 'application/vnd.android.package-archive');
    res.setHeader('Content-Disposition', `attachment; filename="${CANONICAL_ANDROID_APK_ASSET}"`);

    const rangeHeader = typeof req.headers.range === 'string' ? req.headers.range : '';
    const rangeMatch = rangeHeader ? /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim()) : null;
    if (rangeMatch) {
      const start = rangeMatch[1] ? Number.parseInt(rangeMatch[1], 10) : 0;
      const end = rangeMatch[2] ? Math.min(totalSize - 1, Number.parseInt(rangeMatch[2], 10)) : totalSize - 1;
      if (Number.isFinite(start) && Number.isFinite(end) && start >= 0 && start <= end && start < totalSize) {
        res.status(206);
        res.setHeader('Content-Range', `bytes ${start}-${end}/${totalSize}`);
        res.setHeader('Content-Length', String(end - start + 1));
        const stream = fs.createReadStream(DIRECT_APK_PATH, { start, end });
        req.on('close', () => stream.destroy());
        stream.pipe(res);
        return;
      }
      res.status(416).setHeader('Content-Range', `bytes */${totalSize}`).end();
      return;
    }

    res.setHeader('Content-Length', String(totalSize));
    const stream = fs.createReadStream(DIRECT_APK_PATH);
    req.on('close', () => stream.destroy());
    stream.pipe(res);
  });

  app.get('/api/app/release/latest', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    const origin = buildPublicRequestOrigin(req);
    const directManifest = readDirectReleaseManifest();
    const uploadedCandidate: ReleaseCandidateMeta | null =
      directManifest && origin
        ? {
            versionCode: directManifest.versionCode,
            versionName: directManifest.versionName,
            releaseTitle: directManifest.releaseTitle,
            releaseNotes: directManifest.releaseNotes,
            apkUrl: `${origin}/api/app/release/download/uploaded?v=${directManifest.versionCode}`,
            ...(directManifest.apkSigningSha256
              ? { apkSigningSha256: directManifest.apkSigningSha256 }
              : {}),
            publishedAt: directManifest.publishedAt,
            source: 'uploaded',
            sizeBytes: directManifest.sizeBytes,
          }
        : null;

    let githubCandidate: ReleaseCandidateMeta | null = null;
    let usedGithubProxyToken = false;
    const target = resolveGithubProxyTarget(req);
    if (target) {
      usedGithubProxyToken = Boolean(target.token);
      try {
        const releaseJson = await fetchLatestGithubReleaseJson(target.repoSlug, target.token);
        if (releaseJson) {
          const assets = Array.isArray(releaseJson.assets)
            ? (releaseJson.assets as Array<Record<string, unknown>>)
            : [];
          let manifestData: Record<string, unknown> | null = null;
          const manifestAsset = assets.find(
            (a) =>
              typeof a?.name === 'string' &&
              a.name.toLowerCase() === CANONICAL_RELEASE_MANIFEST_ASSET.toLowerCase() &&
              typeof a?.url === 'string'
          );
          if (manifestAsset && typeof manifestAsset.url === 'string') {
            const assetRes = await fetchGithubAssetWithRedirect(manifestAsset.url, target.token);
            if (assetRes) {
              try {
                manifestData = (await assetRes.json()) as Record<string, unknown>;
              } catch {
                manifestData = null;
              }
            }
          }

          const parsed =
            parseGithubReleasePayload(manifestData) ?? parseGithubReleasePayload(releaseJson);
          if (parsed) {
            const hasApkAsset =
              Boolean(parsed.apkUrl) ||
              assets.some((a) => typeof a?.name === 'string' && a.name.toLowerCase().endsWith('.apk'));
            const hasIpaAsset =
              Boolean(parsed.ipaUrl) ||
              assets.some((a) => typeof a?.name === 'string' && a.name.toLowerCase().endsWith('.ipa'));

            const repoParam = encodeURIComponent(target.repoSlug);
            const proxyApkUrl = hasApkAsset && origin
              ? `${origin}/api/app/release/download/android?repo=${repoParam}`
              : '';
            const proxyIpaUrl = hasIpaAsset && origin
              ? `${origin}/api/app/release/download/ios?repo=${repoParam}`
              : '';
            const proxyPlistUrl = hasIpaAsset && origin
              ? `${origin}/api/app/release/ios-manifest.plist?repo=${repoParam}`
              : '';

            const useProxyPrimary = Boolean(target.token) && Boolean(origin);
            githubCandidate = {
              versionCode: parsed.versionCode,
              versionName: parsed.versionName,
              releaseTitle: parsed.releaseTitle,
              releaseNotes: parsed.releaseNotes,
              apkUrl: useProxyPrimary ? proxyApkUrl || parsed.apkUrl : parsed.apkUrl || proxyApkUrl,
              fallbackApkUrl: useProxyPrimary ? parsed.apkUrl : proxyApkUrl,
              ...(parsed.apkSigningSha256 ? { apkSigningSha256: parsed.apkSigningSha256 } : {}),
              ipaUrl: useProxyPrimary ? proxyIpaUrl || parsed.ipaUrl : parsed.ipaUrl || proxyIpaUrl,
              iosPlistUrl: useProxyPrimary
                ? proxyPlistUrl || parsed.iosPlistUrl
                : parsed.iosPlistUrl || proxyPlistUrl,
              iosSigned: parsed.iosSigned,
              publishedAt: parsed.publishedAt,
              source: 'github',
            };
          }
        }
      } catch {
        // Fall through so direct uploaded package is still served even if GitHub is unreachable
      }
    }

    const best = pickPreferredReleaseCandidate(uploadedCandidate, githubCandidate);
    if (!best) {
      res.status(200).json({ available: false, error: 'RELEASE_NOT_FOUND' });
      return;
    }

    res.json({
      available: true,
      versionCode: best.versionCode,
      versionName: best.versionName,
      releaseTitle: best.releaseTitle,
      releaseNotes: best.releaseNotes,
      apkUrl: best.apkUrl,
      fallbackApkUrl: best.fallbackApkUrl || '',
      apkSigningSha256: best.apkSigningSha256 || '',
      ipaUrl: best.ipaUrl || '',
      iosPlistUrl: best.iosPlistUrl || '',
      iosSigned: Boolean(best.iosSigned),
      publishedAt: best.publishedAt,
      sizeBytes: best.sizeBytes || 0,
      source: best.source,
      proxied: best.source === 'uploaded' || usedGithubProxyToken,
    });
  });

  app.get('/api/app/release/ios-manifest.plist', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    const target = resolveGithubProxyTarget(req);
    if (!target) {
      res.status(404).send('Not configured');
      return;
    }
    try {
      const releaseJson = await fetchLatestGithubReleaseJson(target.repoSlug, target.token);
      const parsed = parseGithubReleasePayload(releaseJson);
      const versionName = (parsed?.versionName || '1.0.0').replace(/[<>&"']/g, '');
      const origin = buildPublicRequestOrigin(req);
      const ipaUrl = `${origin}/api/app/release/download/ios?repo=${encodeURIComponent(target.repoSlug)}`;
      const plist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>items</key>
  <array>
    <dict>
      <key>assets</key>
      <array>
        <dict>
          <key>kind</key>
          <string>software-package</string>
          <key>url</key>
          <string>${ipaUrl.replace(/&/g, '&amp;')}</string>
        </dict>
      </array>
      <key>metadata</key>
      <dict>
        <key>bundle-identifier</key>
        <string>${CANONICAL_PACKAGE_ID}</string>
        <key>bundle-version</key>
        <string>${versionName}</string>
        <key>kind</key>
        <string>software</string>
        <key>title</key>
        <string>بوابة المتفوقات</string>
      </dict>
    </dict>
  </array>
</dict>
</plist>
`;
      res.setHeader('Content-Type', 'application/xml; charset=utf-8');
      res.send(plist);
    } catch {
      res.status(502).send('Manifest proxy error');
    }
  });

  app.get('/api/app/release/download/:platform', async (req, res) => {
    const platform = req.params.platform === 'ios' ? 'ios' : req.params.platform === 'android' ? 'android' : null;
    if (!platform) {
      res.status(400).json({ error: 'Invalid platform' });
      return;
    }
    const target = resolveGithubProxyTarget(req);
    if (!target) {
      res.status(404).json({ error: 'Release repo not configured' });
      return;
    }
    try {
      const releaseJson = await fetchLatestGithubReleaseJson(target.repoSlug, target.token);
      if (!releaseJson) {
        res.status(404).json({ error: 'Latest release not found' });
        return;
      }
      const assets = Array.isArray(releaseJson.assets)
        ? (releaseJson.assets as Array<Record<string, unknown>>)
        : [];
      const ext = platform === 'android' ? '.apk' : '.ipa';
      const preferredName = platform === 'android' ? CANONICAL_ANDROID_APK_ASSET : CANONICAL_IOS_IPA_ASSET;
      const asset =
        assets.find((a) => typeof a?.name === 'string' && a.name.toLowerCase() === preferredName.toLowerCase()) ||
        assets.find((a) => typeof a?.name === 'string' && a.name.toLowerCase().endsWith(ext));

      if (!asset || typeof asset.url !== 'string') {
        res.status(404).json({ error: 'Release package not found' });
        return;
      }

      const upstreamRes = await fetchGithubAssetWithRedirect(asset.url, target.token);
      if (!upstreamRes || !upstreamRes.body) {
        res.status(502).json({ error: 'Failed to stream release package' });
        return;
      }

      const upstreamType = (upstreamRes.headers.get('content-type') || '').toLowerCase();
      if (upstreamType.includes('text/html')) {
        res.status(502).json({ error: 'Upstream returned an HTML page instead of a package' });
        return;
      }

      const contentLength = upstreamRes.headers.get('content-length');
      const assetSize = typeof asset.size === 'number' && asset.size > 0 ? String(asset.size) : '';
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Accept-Ranges', upstreamRes.headers.get('accept-ranges') || 'bytes');
      res.setHeader(
        'Content-Type',
        platform === 'android' ? 'application/vnd.android.package-archive' : 'application/octet-stream'
      );
      res.setHeader('Content-Disposition', `attachment; filename="${preferredName}"`);
      if (contentLength || assetSize) {
        res.setHeader('Content-Length', contentLength || assetSize);
      }

      const nodeStream = Readable.fromWeb(upstreamRes.body as unknown as NodeReadableStream);
      nodeStream.on('error', () => {
        if (!res.headersSent) {
          res.status(502).end();
        } else {
          res.end();
        }
      });
      req.on('close', () => {
        nodeStream.destroy();
      });
      nodeStream.pipe(res);
    } catch {
      if (!res.headersSent) {
        res.status(502).json({ error: 'Release download proxy error' });
      }
    }
  });

  // Hidden developer Gmail redirect (email is never rendered in visible DOM)
  app.get('/api/contact/gmail', (_req, res) => {
    const devEmail =
      (process.env.DEVELOPER_GMAIL ?? '').trim() ||
      Buffer.from('aHVzc2Vpbi5oYWxpMkBnbWFpbC5jb20=', 'base64').toString('utf8');
    const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(devEmail)}`;
    res.redirect(302, gmailUrl);
  });

  // Protect all API routes with package-name tamper verification & disable HTTP API response caching
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    next();
  });
  app.use('/api', requireIntegrity);

  // Auth status endpoint (never exposes admin usernames)
  app.get('/api/auth/status', (_req, res) => {
    const envPasscode = (process.env.ADMIN_PASSCODE ?? '').trim();
    const totalAdmins = countAdmins();

    res.json({
      adminConfigured: Boolean(envPasscode) || totalAdmins > 0,
      hasEnvOverride: Boolean(envPasscode),
      adminCount: totalAdmins,
    });
  });

  // Daily AI Zodiac Horoscope Bulletin via server-side Gemini API
  app.post('/api/horoscope/daily', async (req, res) => {
    try {
      const params = validateHoroscopeRequestParams(req.body);
      const bulletin = await generateDailyZodiacBulletin(params);
      res.json(bulletin);
    } catch (err) {
      if (err instanceof GeminiHoroscopeError) {
        res.status(err.status).json({ error: err.message });
        return;
      }
      res.status(502).json({ error: 'تعذر توليد نشرة البرج اليومية في الوقت الحالي.' });
    }
  });

  // Fallback atomic first-run admin setup if database has zero admins
  app.post('/api/auth/admin/claim', (req, res) => {
    const envPasscode = (process.env.ADMIN_PASSCODE ?? '').trim();
    if (envPasscode) {
      res.status(403).json({ error: 'حساب الإدارة مهيأ مسبقاً عبر إعدادات الخادم.' });
      return;
    }

    const username = typeof req.body?.username === 'string' ? req.body.username : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const rememberMe = Boolean(req.body?.rememberMe);
    const displayName =
      typeof req.body?.displayName === 'string' && req.body.displayName.trim()
        ? req.body.displayName
        : 'الأدمن الرئيسي';
    const schoolName = CANONICAL_SCHOOL_NAME;

    const err = validateAdminInput({
      username,
      password,
      displayName,
      schoolName,
      requirePassword: true,
    });
    if (err) {
      res.status(400).json({ error: err });
      return;
    }

    const claimed = claimPrimaryAdmin({ username, password, displayName, schoolName });
    if (!claimed) {
      res.status(409).json({ error: 'تم إعداد حساب الإدارة الرئيسي مسبقاً.' });
      return;
    }

    const token = signAuthToken({
      sub: claimed.id,
      role: 'admin',
      rememberMe,
    });
    if (rememberMe) {
      setSessionCookie(res, token, true);
    }

    res.status(201).json({
      token,
      user: {
        role: 'admin',
        id: claimed.id,
        schoolId: claimed.schoolId,
        fullName: claimed.displayName,
        schoolName: claimed.schoolName,
        roleLevel: claimed.roleLevel,
        isPrimary: claimed.isPrimary,
      },
    });
  });

  // Multi-admin & student login (with persistent stay-signed-in HttpOnly cookie support)
  app.post('/api/auth/login', (req, res) => {
    const role = req.body?.role === 'admin' ? 'admin' : 'student';
    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const rememberMe = Boolean(req.body?.rememberMe);

    if (!username || !password) {
      res.status(400).json({ error: 'يرجى إدخال اسم المستخدم وكلمة المرور.' });
      return;
    }

    if (role === 'admin') {
      const foundAdmin = getAdminByUsername(username);
      if (foundAdmin && verifyPassword(password, foundAdmin.passwordHash)) {
        const token = signAuthToken({
          sub: foundAdmin.id,
          role: 'admin',
          rememberMe,
        });
        if (rememberMe) {
          setSessionCookie(res, token, true);
        } else {
          clearSessionCookie(res);
        }
        res.json({
          token,
          user: {
            role: 'admin',
            id: foundAdmin.id,
            schoolId: foundAdmin.schoolId,
            fullName: foundAdmin.displayName,
            schoolName: foundAdmin.schoolName,
            roleLevel: foundAdmin.roleLevel,
            isPrimary: foundAdmin.isPrimary,
          },
        });
        return;
      }

      const envPasscode = (process.env.ADMIN_PASSCODE ?? '').trim();
      const envUsername = (process.env.ADMIN_USERNAME ?? '').trim().toLowerCase();
      const expectedEnvHash = envUsername
        ? hashUsername(envUsername)
        : DEFAULT_ENV_ADMIN_USERNAME_HASH;
      if (envPasscode) {
        const validUser = timingSafeEqualText(hashUsername(username), expectedEnvHash);
        const validPass = timingSafeEqualText(password, envPasscode);
        if (validUser && validPass) {
          const schools = listSchools();
          const token = signAuthToken({
            sub: 'env_admin',
            role: 'admin',
            rememberMe,
          });
          if (rememberMe) {
            setSessionCookie(res, token, true);
          } else {
            clearSessionCookie(res);
          }
          res.json({
            token,
            user: {
              role: 'admin',
              id: 'env_admin',
              schoolId: schools[0]?.id ?? '',
              fullName: 'الأدمن الرئيسي',
              schoolName: schools[0]?.name ?? 'ثانوية المتفوقات الثانية',
              roleLevel: 'primary',
              isPrimary: true,
            },
          });
          return;
        }
      }

      if (!envPasscode && countAdmins() === 0) {
        res.status(409).json({ error: 'لم يتم تفعيل حساب الإدارة بعد. يرجى إعداده أولاً.' });
        return;
      }

      res.status(401).json({ error: 'اسم المستخدم أو كلمة المرور غير صحيحة.' });
      return;
    }

    // Student login
    const found = findStudentAuthByUsername(username);
    if (!found || !verifyPassword(password, found.passwordHash)) {
      res.status(401).json({ error: 'اسم المستخدم أو كلمة المرور غير صحيحة.' });
      return;
    }

    const token = signAuthToken({
      sub: found.id,
      role: 'student',
      rememberMe,
    });
    if (rememberMe) {
      setSessionCookie(res, token, true);
    } else {
      clearSessionCookie(res);
    }
    res.json({
      token,
      user: {
        role: 'student',
        id: found.profile.id,
        schoolId: found.profile.schoolId,
        fullName: found.profile.fullName,
        schoolName: found.profile.schoolName,
        gradeLevel: found.profile.gradeLevel,
        section: found.profile.section,
      },
    });
  });

  app.post('/api/auth/logout', (_req, res) => {
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', (req, res) => {
    const { token } = extractBearerOrCookieToken(req);
    if (!token) {
      res.json({ authenticated: false, token: null, user: null });
      return;
    }
    const payload = verifyAuthToken(token);
    if (!payload) {
      clearSessionCookie(res);
      res.json({ authenticated: false, token: null, user: null });
      return;
    }

    if (payload.role === 'admin') {
      if (payload.sub === 'env_admin') {
        const schools = listSchools();
        res.json({
          authenticated: true,
          token,
          user: {
            role: 'admin',
            id: 'env_admin',
            schoolId: schools[0]?.id ?? '',
            fullName: 'الأدمن الرئيسي',
            schoolName: schools[0]?.name ?? 'ثانوية المتفوقات الثانية',
            roleLevel: 'primary',
            isPrimary: true,
          },
        });
        return;
      }
      const admin = getAdminById(payload.sub);
      if (!admin) {
        clearSessionCookie(res);
        res.json({ authenticated: false, token: null, user: null });
        return;
      }
      res.json({
        authenticated: true,
        token,
        user: {
          role: 'admin',
          id: admin.id,
          schoolId: admin.schoolId,
          fullName: admin.displayName,
          schoolName: admin.schoolName,
          roleLevel: admin.roleLevel,
          isPrimary: admin.isPrimary,
        },
      });
      return;
    }

    const student = getStudentProfileById(payload.sub);
    if (!student) {
      clearSessionCookie(res);
      res.json({ authenticated: false, token: null, user: null });
      return;
    }
    res.json({
      authenticated: true,
      token,
      user: {
        role: 'student',
        id: student.id,
        schoolId: student.schoolId,
        fullName: student.fullName,
        schoolName: student.schoolName,
        gradeLevel: student.gradeLevel,
        section: student.section,
      },
    });
  });

  // ==================== USERNAME COLLISION CHECK & SUGGESTIONS ====================
  app.get('/api/admin/check-username', requireAdmin, (req, res) => {
    const username = typeof req.query.username === 'string' ? req.query.username : '';
    const fullName = typeof req.query.fullName === 'string' ? req.query.fullName : '';
    res.json(checkUsernameAvailability(username, fullName));
  });

  // ==================== ADMIN SELF-SCHOOL SETTINGS ====================
  app.patch('/api/admin/school', requireAdmin, (req: AuthenticatedRequest, res) => {
    const admin = req.admin!;
    if (admin.id === 'env_admin') {
      res.status(400).json({ error: 'حساب الإدارة الافتراضي لا يدعم تعديل الاسم.' });
      return;
    }

    const canRenameSchool = admin.isPrimary || admin.roleLevel === 'director';
    const schoolName = typeof req.body?.schoolName === 'string' ? req.body.schoolName.trim() : undefined;
    const displayName = typeof req.body?.displayName === 'string' ? req.body.displayName.trim() : undefined;
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : undefined;

    if (schoolName !== undefined && schoolName !== admin.schoolName && !canRenameSchool) {
      res.status(403).json({ error: 'تغيير اسم المدرسة مخصص لمدير المدرسة أو الأدمن الرئيسي فقط.' });
      return;
    }
    if (schoolName !== undefined && schoolName.length < 2) {
      res.status(400).json({ error: 'اسم المدرسة يجب أن يكون حرفين على الأقل.' });
      return;
    }
    if (displayName !== undefined && displayName.length < 2) {
      res.status(400).json({ error: 'اسم المشرف يجب أن يكون حرفين على الأقل.' });
      return;
    }
    if (newPassword !== undefined && newPassword.length > 0 && newPassword.length < 6) {
      res.status(400).json({ error: 'كلمة المرور الجديدة يجب أن تكون 6 أحرف على الأقل.' });
      return;
    }

    const result = updateAdminSchoolSettings(admin.id, {
      schoolName: canRenameSchool ? schoolName : undefined,
      displayName,
      newPassword,
    });
    if (!result) {
      res.status(404).json({ error: 'حساب الإدارة غير موجود.' });
      return;
    }

    if (schoolName) {
      notifyMultipleStudents(result.affectedStudentIds, {
        type: 'profile',
        message: `تم تحديث اسم المدرسة إلى: ${result.admin.schoolName}`,
      });
    } else if (displayName) {
      notifyMultipleStudents(result.affectedStudentIds, {
        type: 'messages',
        message: `تم تحديث بيانات ${result.admin.displayName}`,
      });
    }

    notifySchoolAdmins(admin.schoolId, {
      category: 'school',
      actorAdminId: admin.id,
      message: `تم تحديث إعدادات المدرسة بواسطة ${result.admin.displayName}`,
    });

    res.json({ admin: result.admin });
  });

  // Publish online app update & notify all installed users immediately without deleting any user data
  app.post('/api/admin/app-release', requireAdmin, (req: AuthenticatedRequest, res) => {
    const versionLabel =
      typeof req.body?.versionLabel === 'string' ? req.body.versionLabel.trim() : undefined;
    const releaseTitle =
      typeof req.body?.releaseTitle === 'string' ? req.body.releaseTitle.trim() : undefined;
    const releaseNotes =
      typeof req.body?.releaseNotes === 'string' ? req.body.releaseNotes.trim() : undefined;

    if (releaseTitle !== undefined && releaseTitle.length > 0 && releaseTitle.length < 3) {
      res.status(400).json({ error: 'عنوان التحديث يجب أن يكون 3 أحرف على الأقل.' });
      return;
    }

    // Supervisor & Preparer credits are strictly immutable and cannot be altered
    const release = publishAppReleaseUpdate({
      versionLabel,
      releaseTitle,
      releaseNotes,
    });
    const versionPayload = buildEffectiveAppVersionPayload();

    broadcastAppReleaseUpdate({
      version: versionPayload.version,
      buildId: versionPayload.buildId,
      assetsBuildId: versionPayload.assetsBuildId,
      iconHash: versionPayload.iconHash,
      versionCode: release.versionCode,
      releaseTitle: release.releaseTitle,
      releaseNotes: release.releaseNotes,
      supervisorCredit: release.supervisorCredit,
      preparerCredit: release.preparerCredit,
      updatedAt: release.updatedAt,
    });

    res.json({
      releaseConfig: release,
      buildId: versionPayload.buildId,
      assetsBuildId: versionPayload.assetsBuildId,
      iconHash: versionPayload.iconHash,
      version: versionPayload.version,
    });
  });

  // Export FlutterFlow source package only to authenticated admins
  app.get('/api/export/flutterflow.zip', requireAdmin, (_req, res) => {
    const ffDir = path.resolve(process.cwd(), 'flutterflow');
    if (!fs.existsSync(ffDir)) {
      res.status(404).json({ error: 'ملفات مشروع FlutterFlow غير متوفرة حالياً.' });
      return;
    }
    const entries = collectDirectoryZipEntries(ffDir, 'mutafawiqat_flutterflow');
    if (entries.length === 0) {
      res.status(404).json({ error: 'مجلد FlutterFlow فارغ.' });
      return;
    }
    const zipBuf = createZipArchiveBuffer(entries);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="mutafawiqat_flutterflow.zip"'
    );
    res.send(zipBuf);
  });

  // Export complete Android Studio (Kotlin) source package only to authenticated admins
  app.get('/api/export/android-studio.zip', requireAdmin, (_req, res) => {
    const asDir = path.resolve(process.cwd(), 'android-studio');
    if (!fs.existsSync(asDir)) {
      res.status(404).json({ error: 'ملفات مشروع Android Studio غير متوفرة حالياً.' });
      return;
    }
    const entries = collectDirectoryZipEntries(asDir, 'mutafawiqat_android_studio');
    if (entries.length === 0) {
      res.status(404).json({ error: 'مجلد Android Studio فارغ.' });
      return;
    }
    const zipBuf = createZipArchiveBuffer(entries);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="mutafawiqat_android_studio.zip"'
    );
    res.send(zipBuf);
  });

  // Change own Admin/Supervisor username & password without altering displayName/school/student data
  app.patch('/api/admin/credentials', requireAdmin, (req: AuthenticatedRequest, res) => {
    const adminCtx = req.admin!;
    if (adminCtx.id === 'env_admin') {
      res.status(400).json({ error: 'حساب البيئة الافتراضي يدار عبر إعدادات الخادم فقط.' });
      return;
    }

    const currentPassword =
      typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newUsername =
      typeof req.body?.newUsername === 'string' ? req.body.newUsername.trim() : '';
    const newPassword =
      typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    const validationErr = validateCredentialChangeInput({
      currentPassword,
      newUsername,
      newPassword,
      minPasswordLength: 6,
      allowUsernameChange: true,
    });
    if (validationErr) {
      res.status(400).json({ error: validationErr });
      return;
    }

    const adminRecord = getAdminById(adminCtx.id);
    if (!adminRecord || !verifyPassword(currentPassword, adminRecord.passwordHash)) {
      res.status(401).json({ error: 'كلمة المرور الحالية غير صحيحة.' });
      return;
    }

    const updated = updateAdminCredentials(adminCtx.id, {
      newUsername: newUsername || undefined,
      newPassword: newPassword || undefined,
    });
    if (!updated.ok) {
      res.status(updated.code === 'USERNAME_TAKEN' ? 409 : 404).json({
        error: updated.error,
        code: updated.code,
        suggestions: updated.suggestions,
      });
      return;
    }

    notifyAdminAccountUpdate(adminCtx.id, {
      category: 'admins',
      actorAdminId: adminCtx.id,
      message: 'تم تحديث بيانات الدخول الخاصة بحسابك.',
    });

    res.json({
      ok: true,
      admin: updated.admin,
      usernameChanged: Boolean(newUsername),
      passwordChanged: Boolean(newPassword),
    });
  });

  // ==================== MULTI-SCHOOL & MULTI-SUPERVISOR MANAGEMENT ====================
  app.get('/api/admin/schools', requirePrimaryAdmin, (_req, res) => {
    res.json({ schools: listSchools() });
  });

  app.get('/api/admin/accounts', requireDirectorOrPrimary, (req: AuthenticatedRequest, res) => {
    const admin = req.admin!;
    const accounts = admin.isPrimary
      ? listAdminsSummary()
      : listAdminsSummary(admin.schoolId);
    res.json({ accounts, schools: admin.isPrimary ? listSchools() : undefined });
  });

  app.post('/api/admin/accounts', requireDirectorOrPrimary, (req: AuthenticatedRequest, res) => {
    const caller = req.admin!;
    const username = typeof req.body?.username === 'string' ? req.body.username : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const displayName = typeof req.body?.displayName === 'string' ? req.body.displayName : '';
    const requestedSchoolName = typeof req.body?.schoolName === 'string' ? req.body.schoolName : '';
    const targetSchoolId = typeof req.body?.targetSchoolId === 'string' ? req.body.targetSchoolId.trim() : '';
    const requestedRole: 'director' | 'supervisor' =
      req.body?.roleLevel === 'supervisor' ? 'supervisor' : 'director';

    if (!caller.isPrimary && targetSchoolId && targetSchoolId !== caller.schoolId) {
      res.status(403).json({ error: 'لا يمكنك إضافة مشرفين لمدرسة أخرى.' });
      return;
    }

    const effectiveSchoolId = caller.schoolId || listSchools()[0]?.id || undefined;
    const effectiveRole: 'director' | 'supervisor' = caller.isPrimary
      ? requestedRole
      : 'supervisor';
    const effectiveSchoolName = CANONICAL_SCHOOL_NAME;

    const err = validateAdminInput({
      username,
      password,
      displayName,
      schoolName: effectiveSchoolName,
      requirePassword: true,
    });
    if (err) {
      res.status(400).json({ error: err });
      return;
    }

    if (isUsernameTaken(username)) {
      const { suggestions } = checkUsernameAvailability(username, displayName);
      res.status(409).json({
        error: 'اسم المستخدم مستخدم مسبقاً لحساب آخر. يمكنك اختيار أحد المقترحات الجاهزة.',
        code: 'USERNAME_TAKEN',
        suggestions,
      });
      return;
    }

    try {
      const created = createSchoolAdminAccount({
        username,
        password,
        displayName,
        schoolName: effectiveSchoolName,
        targetSchoolId: effectiveSchoolId,
        roleLevel: effectiveRole,
      });
      if (effectiveSchoolId) {
        notifySchoolAdmins(effectiveSchoolId, {
          category: 'admins',
          actorAdminId: caller.id,
          message: `تمت إضافة حساب ${effectiveRole === 'director' ? 'مدير مدرسة' : 'مشرف'}: ${created.displayName}`,
        });
        notifyMultipleStudents(getSchoolStudentIds(effectiveSchoolId), {
          type: 'messages',
          message: `تم تحديث قائمة المشرفين والإدارة (${created.displayName})`,
        });
      }
      res.status(201).json({ account: created });
    } catch (error) {
      res.status(400).json({
        error: error instanceof Error ? error.message : 'تعذر إنشاء الحساب الإداري.',
      });
    }
  });

  app.patch(
    '/api/admin/accounts/:id/password',
    requireDirectorOrPrimary,
    (req: AuthenticatedRequest, res) => {
      const caller = req.admin!;
      const targetId = req.params.id;
      const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
      if (newPassword.length < 6) {
        res.status(400).json({ error: 'كلمة المرور الجديدة يجب أن تكون 6 أحرف على الأقل.' });
        return;
      }
      const target = getAdminById(targetId);
      if (!target) {
        res.status(404).json({ error: 'الحساب الإداري غير موجود.' });
        return;
      }
      if (!caller.isPrimary && (target.isPrimary || target.schoolId !== caller.schoolId)) {
        res.status(403).json({ error: 'لا تملك صلاحية تعديل كلمة مرور هذا الحساب.' });
        return;
      }
      const ok = resetAdminPasswordOnly(
        targetId,
        newPassword,
        caller.isPrimary ? undefined : caller.schoolId
      );
      if (!ok) {
        res.status(400).json({ error: 'تعذر تحديث كلمة المرور.' });
        return;
      }
      notifyAdminAccountUpdate(targetId, {
        category: 'admins',
        actorAdminId: caller.id,
        message: 'تم تحديث كلمة المرور لحسابك من قبل الإدارة.',
      });
      res.json({ ok: true });
    }
  );

  app.delete('/api/admin/accounts/:id', requireDirectorOrPrimary, (req: AuthenticatedRequest, res) => {
    const caller = req.admin!;
    const targetId = req.params.id;
    if (targetId === caller.id) {
      res.status(400).json({ error: 'لا يمكنك حذف حسابك الحالي.' });
      return;
    }
    const targetBefore = getAdminById(targetId);
    const deleted = deleteSchoolAdmin(
      targetId,
      caller.isPrimary ? undefined : caller.schoolId
    );
    if (!deleted) {
      res.status(400).json({ error: 'تعذر حذف الحساب المطلوب.' });
      return;
    }
    if (targetBefore?.schoolId) {
      notifySchoolAdmins(targetBefore.schoolId, {
        category: 'admins',
        actorAdminId: caller.id,
        message: `تم تحديث قائمة المشرفين والإدارة (${targetBefore.displayName})`,
      });
      notifyMultipleStudents(getSchoolStudentIds(targetBefore.schoolId), {
        type: 'messages',
        message: 'تم تحديث قائمة المشرفين والإدارة.',
      });
    }
    res.json({ ok: true });
  });

  // Real-time SSE stream for Primary Admin, School Director, Supervisor, and Subject Admin
  app.get('/api/admin/stream', requireAdmin, (req: AuthenticatedRequest, res) => {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-store, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    res.write(`event: connected\ndata: ${JSON.stringify({ ok: true, adminId: req.admin!.id })}\n\n`);
    const cleanup = addAdminStream(req.admin!.schoolId, req.admin!.id, res);
    const heartbeat = setInterval(() => {
      try {
        res.write(': keepalive\n\n');
      } catch {
        clearInterval(heartbeat);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(heartbeat);
      cleanup();
    });
  });

  // ==================== UNIFIED SECTION & GRADE WEEKLY SCHEDULES ====================
  app.get('/api/admin/section-schedules', requireAdmin, (req: AuthenticatedRequest, res) => {
    const gradeLevel = typeof req.query.gradeLevel === 'string' ? req.query.gradeLevel : undefined;
    const section = typeof req.query.section === 'string' ? req.query.section : undefined;
    res.json({
      items: listSectionSchedules(req.admin!.schoolId, gradeLevel, section),
    });
  });

  app.post('/api/admin/section-schedules', requireAdmin, (req: AuthenticatedRequest, res) => {
    const gradeLevel = typeof req.body?.gradeLevel === 'string' ? req.body.gradeLevel : '';
    const section = typeof req.body?.section === 'string' ? req.body.section : 'شعبة أ';
    const generalizeToAllSectionsInGrade = Boolean(req.body?.generalizeToAllSectionsInGrade);
    const dayOfWeek = req.body?.dayOfWeek as DayOfWeek;
    const periodOrder = Number(req.body?.periodOrder ?? 1);
    const startTime = typeof req.body?.startTime === 'string' ? req.body.startTime : '';
    const endTime = typeof req.body?.endTime === 'string' ? req.body.endTime : '';
    const subject = typeof req.body?.subject === 'string' ? req.body.subject : '';
    const teacherName = typeof req.body?.teacherName === 'string' ? req.body.teacherName : '';
    const room = typeof req.body?.room === 'string' ? req.body.room : '';

    if (gradeLevel.trim().length < 2) {
      res.status(400).json({ error: 'يرجى تحديد الصف الدراسي.' });
      return;
    }
    if (!DAYS_ORDER.includes(dayOfWeek)) {
      res.status(400).json({ error: 'اليوم المحدد غير صالح.' });
      return;
    }
    if (subject.trim().length < 2 || !startTime.trim() || !endTime.trim()) {
      res.status(400).json({ error: 'يرجى إدخال المادة ووقت البداية والنهاية.' });
      return;
    }

    const result = addSectionScheduleForSchool(req.admin!.schoolId, {
      gradeLevel,
      section,
      generalizeToAllSectionsInGrade,
      dayOfWeek,
      periodOrder,
      startTime,
      endTime,
      subject,
      teacherName,
      room,
    });

    notifyMultipleStudents(result.affectedStudentIds, {
      type: 'schedule',
      message: generalizeToAllSectionsInGrade
        ? `تم تعميم حصة ${subject.trim()} على جميع شعب ${gradeLevel.trim()}`
        : `تم تحديث الجدول الأسبوعي للشعبة (${dayOfWeek} - ${subject.trim()})`,
    });
    notifySchoolAdmins(req.admin!.schoolId, {
      category: 'schedules',
      actorAdminId: req.admin!.id,
      message: `تم تحديث الجدول الأسبوعي (${gradeLevel.trim()} - ${subject.trim()})`,
    });

    res.status(201).json({
      items: result.items,
      affectedStudentsCount: result.affectedStudentIds.length,
      targetSections: result.targetSections,
    });
  });

  app.delete('/api/admin/section-schedules/:id', requireAdmin, (req: AuthenticatedRequest, res) => {
    const applyToAll = req.query.allSections === '1';
    const result = deleteSectionScheduleForSchool(
      req.params.id,
      req.admin!.schoolId,
      applyToAll
    );
    if (!result.deleted) {
      res.status(404).json({ error: 'الحصة غير موجودة ضمن مدرستك.' });
      return;
    }
    notifyMultipleStudents(result.affectedStudentIds, {
      type: 'schedule',
      message: 'تم تحديث الجدول الأسبوعي للشعبة.',
    });
    notifySchoolAdmins(req.admin!.schoolId, {
      category: 'schedules',
      actorAdminId: req.admin!.id,
      message: 'تم تحديث الجدول الأسبوعي للشعبة.',
    });
    res.json({ ok: true, affectedStudentsCount: result.affectedStudentIds.length });
  });

  // ==================== ADMIN STUDENT MANAGEMENT (SCHOOL-ISOLATED) ====================
  app.get('/api/admin/students', requireAdmin, (req: AuthenticatedRequest, res) => {
    const students = listStudentsSummary(req.admin!.schoolId);
    res.json({ students });
  });

  app.post('/api/admin/students', requireAdmin, (req: AuthenticatedRequest, res) => {
    const autoGenerate = Boolean(req.body?.autoGenerate);
    const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName : '';
    const gradeLevel = typeof req.body?.gradeLevel === 'string' ? req.body.gradeLevel : '';
    const section = typeof req.body?.section === 'string' ? req.body.section : 'شعبة أ';
    const parentPhone = typeof req.body?.parentPhone === 'string' ? req.body.parentPhone : '';
    const notes = typeof req.body?.notes === 'string' ? req.body.notes : '';

    let username = typeof req.body?.username === 'string' ? req.body.username : '';
    let password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (autoGenerate || (!username.trim() && !password)) {
      username = generateUniqueUsername(fullName, username);
      password = password.trim().length >= 4 ? password : generateServerPassword(8);
    } else if (!username.trim()) {
      username = generateUniqueUsername(fullName);
    }

    const validationError = validateStudentInput({
      username,
      password,
      fullName,
      gradeLevel,
      requirePassword: true,
    });
    if (validationError) {
      res.status(400).json({ error: validationError });
      return;
    }

    if (isUsernameTaken(username)) {
      const { suggestions } = checkUsernameAvailability(username, fullName);
      res.status(409).json({
        error: 'اسم المستخدم مستخدم مسبقاً لحساب آخر. يمكنك اختيار اسم مقترح أو كتابة اسم آخر.',
        code: 'USERNAME_TAKEN',
        suggestions,
      });
      return;
    }

    const created = createStudent(req.admin!.id, req.admin!.schoolId, req.admin!.schoolName, {
      username,
      password,
      fullName,
      gradeLevel,
      section,
      parentPhone,
      notes,
    });
    notifySchoolAdmins(req.admin!.schoolId, {
      category: 'students',
      studentId: created.id,
      actorAdminId: req.admin!.id,
      message: `تمت إضافة الطالبة ${created.fullName} (${created.gradeLevel})`,
    });
    res.status(201).json({
      student: created,
      generatedCredentials: {
        studentId: created.id,
        fullName: created.fullName,
        gradeLevel: created.gradeLevel,
        section: created.section,
        username: username.trim(),
        password,
      },
    });
  });

  app.get('/api/admin/credentials', requireAdmin, (req: AuthenticatedRequest, res) => {
    const credentials = listStudentCredentialsDirectory(req.admin!.schoolId);
    res.json({ credentials });
  });

  app.post('/api/admin/credentials/import', requireAdmin, async (req: AuthenticatedRequest, res) => {
    const defaultGrade =
      typeof req.body?.defaultGrade === 'string' && req.body.defaultGrade.trim()
        ? req.body.defaultGrade.trim()
        : 'الصف الأول متوسط';
    const defaultSection =
      typeof req.body?.defaultSection === 'string' && req.body.defaultSection.trim()
        ? req.body.defaultSection.trim()
        : 'شعبة أ';
    const fileName =
      typeof req.body?.fileName === 'string' ? path.basename(req.body.fileName.trim()) : '';
    const dataBase64 = typeof req.body?.dataBase64 === 'string' ? req.body.dataBase64.trim() : '';
    const rawText = typeof req.body?.rawText === 'string' ? req.body.rawText : '';

    let parsedRows: BulkStudentImportRow[] = [];

    if (Array.isArray(req.body?.rows)) {
      for (const r of req.body.rows as Array<Record<string, unknown>>) {
        const name = typeof r?.fullName === 'string' ? r.fullName.trim() : '';
        if (name.length >= 2) {
          parsedRows.push({
            fullName: name,
            gradeLevel:
              typeof r?.gradeLevel === 'string' && r.gradeLevel.trim()
                ? r.gradeLevel.trim()
                : defaultGrade,
            section:
              typeof r?.section === 'string' && r.section.trim()
                ? r.section.trim()
                : defaultSection,
          });
        }
      }
    } else if (dataBase64) {
      const rawBase64 = dataBase64.includes(',') ? dataBase64.split(',').pop() ?? '' : dataBase64;
      if (!/^[A-Za-z0-9+/=\s]+$/.test(rawBase64)) {
        res.status(400).json({ error: 'بيانات ملف الإكسل المرفق غير صالحة.' });
        return;
      }
      const buf = Buffer.from(rawBase64.replace(/\s+/g, ''), 'base64');
      if (buf.length > MAX_UPLOAD_FILE_BYTES) {
        res.status(413).json({ error: 'حجم الملف يتجاوز الحد الأقصى المسموح به (10 ميجابايت).' });
        return;
      }
      const ext = getFileExtensionLower(fileName);
      if (ext === '.xls' || (buf.length >= 4 && buf[0] === 0xd0 && buf[1] === 0xcf && buf[2] === 0x11 && buf[3] === 0xe0)) {
        res.status(400).json({
          error: 'يرجى حفظ ملف الإكسل بصيغة .xlsx الحديثة أو .csv بدلاً من صيغة .xls القديمة.',
        });
        return;
      }
      if (ext === '.csv' || ext === '.txt') {
        parsedRows = parseStudentImportRowsFromText(buf.toString('utf8'), defaultGrade, defaultSection);
      } else {
        if (buf.length < 4 || buf[0] !== 0x50 || buf[1] !== 0x4b) {
          res.status(400).json({ error: 'يرجى رفع ملف إكسل بصيغة .xlsx أو ملف نصي .csv صالح.' });
          return;
        }
        try {
          parsedRows = await parseStudentRowsFromXlsxBuffer(buf, defaultGrade, defaultSection);
        } catch {
          res.status(400).json({ error: 'تعذر قراءة ملف الإكسل. تأكد من أن الملف بصيغة .xlsx صالحة.' });
          return;
        }
      }
    } else if (rawText.trim()) {
      parsedRows = parseStudentImportRowsFromText(rawText, defaultGrade, defaultSection);
    }

    if (parsedRows.length === 0) {
      res.status(400).json({
        error: 'لم يتم العثور على أسماء طلبة صالحة للاستيراد. تأكد من وجود عمود الاسم الكامل.',
      });
      return;
    }

    if (parsedRows.length > 300) {
      res.status(400).json({
        error: 'الحد الأقصى للاستيراد في الدفعة الواحدة هو 300 طالب/طالبة.',
      });
      return;
    }

    const result = bulkImportStudentsWithGeneratedCredentials(
      req.admin!.id,
      req.admin!.schoolId,
      req.admin!.schoolName,
      parsedRows
    );
    notifySchoolAdmins(req.admin!.schoolId, {
      category: 'credentials',
      actorAdminId: req.admin!.id,
      message: `تم استيراد وإنشاء ${result.createdCount} حساب طالبة في سجل اليوزرات.`,
    });
    res.status(201).json(result);
  });

  app.post(
    '/api/admin/credentials/:studentId/regenerate',
    requireAdmin,
    (req: AuthenticatedRequest, res) => {
      const updated = regenerateStudentCredentials(req.params.studentId, req.admin!.schoolId);
      if (!updated) {
        res.status(404).json({ error: 'حساب الطالبة غير موجود ضمن مدرستك.' });
        return;
      }
      notifyStudentUpdate(req.params.studentId, {
        type: 'profile',
        message: 'تم تحديث بيانات الدخول الخاصة بحسابك من قبل الإدارة.',
      });
      notifySchoolAdmins(req.admin!.schoolId, {
        category: 'credentials',
        studentId: req.params.studentId,
        actorAdminId: req.admin!.id,
        message: `تم تحديث بيانات الدخول للطالبة ${updated.fullName}`,
      });
      res.json({ item: updated });
    }
  );

  app.patch(
    '/api/admin/students/:id/messaging-block',
    requireAdmin,
    (req: AuthenticatedRequest, res) => {
      const blocked = Boolean(req.body?.blocked);
      const reason = typeof req.body?.reason === 'string' ? req.body.reason : '';
      const updated = setStudentMessagingBlock(
        req.params.id,
        req.admin!.schoolId,
        blocked,
        reason
      );
      if (!updated) {
        res.status(404).json({ error: 'حساب الطالبة غير موجود ضمن مدرستك.' });
        return;
      }
      notifyStudentUpdate(req.params.id, {
        type: 'messages',
        message: blocked
          ? 'تم إيقاف ميزة المراسلة لهذا الحساب من قبل المشرف أو الإدارة.'
          : 'تمت إعادة تفعيل ميزة المراسلة لحسابك.',
      });
      notifyStudentUpdate(req.params.id, {
        type: 'profile',
        message: blocked ? 'تم تحديث حالة المراسلة.' : 'تم تفعيل المراسلة.',
      });
      notifySchoolAdmins(req.admin!.schoolId, {
        category: 'students',
        studentId: req.params.id,
        actorAdminId: req.admin!.id,
        message: `تم تحديث حالة المراسلة للطالبة ${updated.fullName}`,
      });
      res.json({ student: updated });
    }
  );

  app.patch('/api/admin/students/:id', requireAdmin, (req: AuthenticatedRequest, res) => {
    const id = req.params.id;
    const newUsername =
      typeof req.body?.newUsername === 'string' ? req.body.newUsername.trim() : undefined;
    const newPassword =
      typeof req.body?.newPassword === 'string' ? req.body.newPassword : undefined;
    const fullName =
      typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : undefined;
    const gradeLevel =
      typeof req.body?.gradeLevel === 'string' ? req.body.gradeLevel.trim() : undefined;

    if (fullName !== undefined && fullName.length < 2) {
      res.status(400).json({ error: 'اسم الطالبة يجب أن يكون حرفين على الأقل.' });
      return;
    }
    if (gradeLevel !== undefined && gradeLevel.length < 2) {
      res.status(400).json({ error: 'يرجى تحديد الصف الدراسي.' });
      return;
    }
    if (newUsername && !/^[a-zA-Z0-9._-]{3,32}$/.test(newUsername)) {
      res.status(400).json({
        error: 'اسم المستخدم الجديد يجب أن يتكون من 3 إلى 32 حرفاً بالإنكليزية أو أرقام أو (._-) بدون مسافات.',
      });
      return;
    }
    if (newPassword !== undefined && newPassword.length > 0 && newPassword.length < 4) {
      res.status(400).json({ error: 'كلمة المرور الجديدة يجب أن تكون 4 أحرف على الأقل.' });
      return;
    }

    const updated = updateStudentForSchool(id, req.admin!.schoolId, {
      fullName,
      gradeLevel,
      section: typeof req.body?.section === 'string' ? req.body.section : undefined,
      parentPhone: typeof req.body?.parentPhone === 'string' ? req.body.parentPhone : undefined,
      notes: typeof req.body?.notes === 'string' ? req.body.notes : undefined,
      newUsername: newUsername || undefined,
      newPassword: newPassword || undefined,
    });
    if (!updated.ok) {
      res.status(updated.code === 'USERNAME_TAKEN' ? 409 : 404).json({
        error: updated.error,
        code: updated.code,
        suggestions: updated.suggestions,
      });
      return;
    }
    notifyStudentUpdate(id, { type: 'profile', message: 'تم تحديث بيانات حسابك من قبل الإدارة.' });
    notifySchoolAdmins(req.admin!.schoolId, {
      category: 'students',
      studentId: id,
      actorAdminId: req.admin!.id,
      message: `تم تحديث بيانات الطالبة ${updated.student.fullName}`,
    });
    res.json({ student: updated.student });
  });

  // Change ONLY student password without altering profile, grades, schedule, notices, or admin data
  app.patch('/api/admin/students/:id/password', requireAdmin, (req: AuthenticatedRequest, res) => {
    const id = req.params.id;
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    if (newPassword.length < 4) {
      res.status(400).json({ error: 'كلمة المرور الجديدة يجب أن تكون 4 أحرف على الأقل.' });
      return;
    }
    const ok = resetStudentPasswordOnly(id, newPassword, req.admin!.schoolId);
    if (!ok) {
      res.status(404).json({ error: 'حساب الطالبة غير موجود ضمن مدرستك.' });
      return;
    }
    notifyStudentUpdate(id, { type: 'profile', message: 'تم تحديث كلمة المرور لحسابك.' });
    notifySchoolAdmins(req.admin!.schoolId, {
      category: 'credentials',
      studentId: id,
      actorAdminId: req.admin!.id,
      message: 'تم تحديث كلمة مرور الطالبة.',
    });
    res.json({ ok: true });
  });

  app.delete('/api/admin/students/:id', requireAdmin, (req: AuthenticatedRequest, res) => {
    const deletion = deleteStudentForSchool(req.params.id, req.admin!.schoolId);
    if (!deletion.deleted) {
      res.status(404).json({ error: 'حساب الطالب غير موجود ضمن مدرستك.' });
      return;
    }
    if (deletion.avatarStoredName) {
      const diskPath = resolveConfinedUploadPath(deletion.avatarStoredName);
      if (diskPath && fs.existsSync(diskPath)) {
        try {
          fs.unlinkSync(diskPath);
        } catch {
          // ignore
        }
      }
    }
    notifySchoolAdmins(req.admin!.schoolId, {
      category: 'students',
      studentId: req.params.id,
      actorAdminId: req.admin!.id,
      message: 'تم حذف حساب طالبة من السجل.',
    });
    res.json({ ok: true });
  });

  app.get('/api/admin/students/:id/portal', requireAdmin, (req: AuthenticatedRequest, res) => {
    if (!isStudentOwnedBySchool(req.params.id, req.admin!.schoolId)) {
      res.status(404).json({ error: 'حساب الطالب غير موجود ضمن مدرستك.' });
      return;
    }
    const portal = getStudentPortalData(req.params.id);
    if (!portal) {
      res.status(404).json({ error: 'حساب الطالب غير موجود.' });
      return;
    }
    res.json(portal);
  });

  app.post('/api/admin/students/:id/grades', requireAdmin, (req: AuthenticatedRequest, res) => {
    if (!isStudentOwnedBySchool(req.params.id, req.admin!.schoolId)) {
      res.status(404).json({ error: 'حساب الطالب غير موجود ضمن مدرستك.' });
      return;
    }

    const subject = typeof req.body?.subject === 'string' ? req.body.subject : '';
    const score = parseGradeNumber(req.body?.score);
    const maxScore = parseGradeNumber(req.body?.maxScore ?? 100);
    const term = typeof req.body?.term === 'string' ? req.body.term : '';
    const teacherNote = typeof req.body?.teacherNote === 'string' ? req.body.teacherNote : '';

    const err = validateGradeInput({ subject, score, maxScore, term });
    if (err) {
      res.status(400).json({ error: err });
      return;
    }

    const grade = addGrade(req.params.id, {
      subject,
      score,
      maxScore,
      term,
      teacherNote,
      createdByAdminId: req.admin!.id,
    });
    notifyStudentUpdate(req.params.id, {
      type: 'grades',
      message: `تمت إضافة درجة جديدة في مادة ${grade.subject}`,
    });
    notifySchoolAdmins(req.admin!.schoolId, {
      category: 'grades',
      studentId: req.params.id,
      actorAdminId: req.admin!.id,
      message: `تمت إضافة درجة مادة ${grade.subject}`,
    });
    res.status(201).json({ grade });
  });

  app.patch('/api/admin/grades/:gradeId', requireAdmin, (req: AuthenticatedRequest, res) => {
    const subject = typeof req.body?.subject === 'string' ? req.body.subject : '';
    const score = parseGradeNumber(req.body?.score);
    const maxScore = parseGradeNumber(req.body?.maxScore ?? 100);
    const term = typeof req.body?.term === 'string' ? req.body.term : '';
    const teacherNote = typeof req.body?.teacherNote === 'string' ? req.body.teacherNote : '';

    const err = validateGradeInput({ subject, score, maxScore, term });
    if (err) {
      res.status(400).json({ error: err });
      return;
    }

    const updated = updateGradeForSchool(req.params.gradeId, req.admin!.schoolId, {
      subject,
      score,
      maxScore,
      term,
      teacherNote,
      updatedByAdminId: req.admin!.id,
    });
    if (!updated) {
      res.status(404).json({ error: 'السجل غير موجود أو لا يتبع مدرستك.' });
      return;
    }
    notifyStudentUpdate(updated.studentId, {
      type: 'grades',
      message: `تم تعديل درجة مادة ${updated.grade.subject}`,
    });
    notifySchoolAdmins(req.admin!.schoolId, {
      category: 'grades',
      studentId: updated.studentId,
      actorAdminId: req.admin!.id,
      message: `تم تعديل درجة مادة ${updated.grade.subject}`,
    });
    res.json({ grade: updated.grade });
  });

  app.delete('/api/admin/grades/:gradeId', requireAdmin, (req: AuthenticatedRequest, res) => {
    const studentId = deleteGradeForSchool(req.params.gradeId, req.admin!.schoolId);
    if (!studentId) {
      res.status(404).json({ error: 'السجل غير موجود أو لا يتبع مدرستك.' });
      return;
    }
    notifyStudentUpdate(studentId, { type: 'grades', message: 'تم تحديث سجل الدرجات.' });
    notifySchoolAdmins(req.admin!.schoolId, {
      category: 'grades',
      studentId,
      actorAdminId: req.admin!.id,
      message: 'تم تحديث سجل الدرجات.',
    });
    res.json({ ok: true });
  });

  app.post('/api/admin/students/:id/schedule', requireAdmin, (req: AuthenticatedRequest, res) => {
    if (!isStudentOwnedBySchool(req.params.id, req.admin!.schoolId)) {
      res.status(404).json({ error: 'حساب الطالب غير موجود ضمن مدرستك.' });
      return;
    }
    const dayOfWeek = req.body?.dayOfWeek as DayOfWeek;
    const periodOrder = Number(req.body?.periodOrder ?? 1);
    const startTime = typeof req.body?.startTime === 'string' ? req.body.startTime : '';
    const endTime = typeof req.body?.endTime === 'string' ? req.body.endTime : '';
    const subject = typeof req.body?.subject === 'string' ? req.body.subject : '';
    const teacherName = typeof req.body?.teacherName === 'string' ? req.body.teacherName : '';
    const room = typeof req.body?.room === 'string' ? req.body.room : '';
    const scope: ScheduleScope =
      req.body?.scope === 'student' || req.body?.scope === 'grade' ? req.body.scope : 'section';

    if (!DAYS_ORDER.includes(dayOfWeek)) {
      res.status(400).json({ error: 'اليوم المحدد غير صالح.' });
      return;
    }
    if (subject.trim().length < 2 || !startTime.trim() || !endTime.trim()) {
      res.status(400).json({ error: 'يرجى إدخال المادة ووقت البداية والنهاية.' });
      return;
    }

    const result = addScheduleItemWithScope(req.params.id, req.admin!.schoolId, scope, {
      dayOfWeek,
      periodOrder: Number.isFinite(periodOrder) && periodOrder >= 1 ? Math.floor(periodOrder) : 1,
      startTime,
      endTime,
      subject,
      teacherName,
      room,
    });
    notifyMultipleStudents(result.affectedStudentIds, {
      type: 'schedule',
      message: `تم تحديث الجدول الأسبوعي (${result.item.dayOfWeek} - ${result.item.subject})`,
    });
    notifySchoolAdmins(req.admin!.schoolId, {
      category: 'schedules',
      studentId: req.params.id,
      actorAdminId: req.admin!.id,
      message: `تم تحديث الجدول الأسبوعي (${result.item.subject})`,
    });
    res.status(201).json({
      item: result.item,
      affectedStudentsCount: result.affectedStudentIds.length,
    });
  });

  app.delete('/api/admin/schedule/:scheduleId', requireAdmin, (req: AuthenticatedRequest, res) => {
    const scopeParam = req.query.scope;
    const scope: ScheduleScope =
      scopeParam === 'student' || scopeParam === 'grade' ? scopeParam : 'section';

    const affectedIds = deleteScheduleItemForSchool(
      req.params.scheduleId,
      req.admin!.schoolId,
      scope
    );
    if (!affectedIds) {
      res.status(404).json({ error: 'الحصة غير موجودة أو لا تتبع مدرستك.' });
      return;
    }
    notifyMultipleStudents(affectedIds, { type: 'schedule', message: 'تم تحديث الجدول الأسبوعي.' });
    notifySchoolAdmins(req.admin!.schoolId, {
      category: 'schedules',
      actorAdminId: req.admin!.id,
      message: 'تم تحديث الجدول الأسبوعي.',
    });
    res.json({ ok: true, affectedStudentsCount: affectedIds.length });
  });

  app.post('/api/admin/students/:id/exams', requireAdmin, (req: AuthenticatedRequest, res) => {
    if (!isStudentOwnedBySchool(req.params.id, req.admin!.schoolId)) {
      res.status(404).json({ error: 'حساب الطالب غير موجود ضمن مدرستك.' });
      return;
    }
    const subject = typeof req.body?.subject === 'string' ? req.body.subject : '';
    const examDate = typeof req.body?.examDate === 'string' ? req.body.examDate : '';
    const examTime = typeof req.body?.examTime === 'string' ? req.body.examTime : '';
    const hall = typeof req.body?.hall === 'string' ? req.body.hall : '';
    const syllabus = typeof req.body?.syllabus === 'string' ? req.body.syllabus : '';

    if (subject.trim().length < 2 || !/^\d{4}-\d{2}-\d{2}$/.test(examDate) || !examTime.trim()) {
      res.status(400).json({ error: 'يرجى إدخال المادة وتاريخ ووقت الامتحان.' });
      return;
    }

    const exam = addExamItem(req.params.id, { subject, examDate, examTime, hall, syllabus });
    notifyStudentUpdate(req.params.id, {
      type: 'exams',
      message: `تمت إضافة موعد امتحان: ${exam.subject}`,
    });
    notifySchoolAdmins(req.admin!.schoolId, {
      category: 'schedules',
      studentId: req.params.id,
      actorAdminId: req.admin!.id,
      message: `تمت إضافة موعد امتحان (${exam.subject})`,
    });
    res.status(201).json({ exam });
  });

  app.delete('/api/admin/exams/:examId', requireAdmin, (req: AuthenticatedRequest, res) => {
    const studentId = deleteExamItemForSchool(req.params.examId, req.admin!.schoolId);
    if (!studentId) {
      res.status(404).json({ error: 'الامتحان غير موجود أو لا يتبع مدرستك.' });
      return;
    }
    notifyStudentUpdate(studentId, { type: 'exams', message: 'تم تحديث جدول الامتحانات.' });
    notifySchoolAdmins(req.admin!.schoolId, {
      category: 'schedules',
      studentId,
      actorAdminId: req.admin!.id,
      message: 'تم تحديث جدول الامتحانات.',
    });
    res.json({ ok: true });
  });

  app.post('/api/admin/students/:id/notices', requireAdmin, (req: AuthenticatedRequest, res) => {
    if (!isStudentOwnedBySchool(req.params.id, req.admin!.schoolId)) {
      res.status(404).json({ error: 'حساب الطالب غير موجود ضمن مدرستك.' });
      return;
    }
    const title = typeof req.body?.title === 'string' ? req.body.title : '';
    const body = typeof req.body?.body === 'string' ? req.body.body : '';
    const priority: NoticePriority =
      req.body?.priority === 'urgent' || req.body?.priority === 'important'
        ? req.body.priority
        : 'normal';

    if (title.trim().length < 2 || body.trim().length < 2) {
      res.status(400).json({ error: 'يرجى كتابة عنوان التبليغ وتفاصيله.' });
      return;
    }

    const notice = addNoticeItem(req.params.id, { title, body, priority });
    notifyStudentUpdate(req.params.id, {
      type: 'notices',
      message: `تبليغ جديد: ${notice.title}`,
    });
    notifySchoolAdmins(req.admin!.schoolId, {
      category: 'notices',
      studentId: req.params.id,
      actorAdminId: req.admin!.id,
      message: `تم إرسال تبليغ خاص (${notice.title})`,
    });
    res.status(201).json({ notice });
  });

  app.delete('/api/admin/notices/:noticeId', requireAdmin, (req: AuthenticatedRequest, res) => {
    const studentId = deleteNoticeItemForSchool(req.params.noticeId, req.admin!.schoolId);
    if (!studentId) {
      res.status(404).json({ error: 'التبليغ غير موجود أو لا يتبع مدرستك.' });
      return;
    }
    notifyStudentUpdate(studentId, { type: 'notices', message: 'تم تحديث التبليغات.' });
    notifySchoolAdmins(req.admin!.schoolId, {
      category: 'notices',
      studentId,
      actorAdminId: req.admin!.id,
      message: 'تم تحديث التبليغات.',
    });
    res.json({ ok: true });
  });

  app.post('/api/admin/broadcast-notice', requireAdmin, (req: AuthenticatedRequest, res) => {
    const gradeLevel = typeof req.body?.gradeLevel === 'string' ? req.body.gradeLevel : 'all';
    const section = typeof req.body?.section === 'string' ? req.body.section : 'all';
    const title = typeof req.body?.title === 'string' ? req.body.title : '';
    const body = typeof req.body?.body === 'string' ? req.body.body : '';
    const priority: NoticePriority =
      req.body?.priority === 'urgent' || req.body?.priority === 'important'
        ? req.body.priority
        : 'normal';

    if (title.trim().length < 2 || body.trim().length < 2) {
      res.status(400).json({ error: 'يرجى كتابة عنوان التبليغ ومحتواه.' });
      return;
    }

    const ids = broadcastNoticeToSchoolStudents(req.admin!.schoolId, {
      gradeLevel,
      section,
      title,
      body,
      priority,
    });
    notifyMultipleStudents(ids, { type: 'notices', message: `تبليغ جديد: ${title.trim()}` });
    notifySchoolAdmins(req.admin!.schoolId, {
      category: 'notices',
      actorAdminId: req.admin!.id,
      message: `تم إرسال تبليغ: ${title.trim()}`,
    });
    res.status(201).json({ sentCount: ids.length });
  });

  // ==================== STUDENT ROUTES (STRICT SELF-ACCESS ONLY) ====================
  app.get('/api/student/portal', requireStudent, (req: AuthenticatedRequest, res) => {
    const portal = getStudentPortalData(req.auth!.sub);
    if (!portal) {
      res.status(404).json({ error: 'الحساب غير موجود.' });
      return;
    }
    res.json(portal);
  });

  app.post('/api/student/notices/:noticeId/read', requireStudent, (req: AuthenticatedRequest, res) => {
    const ok = markNoticeAsRead(req.params.noticeId, req.auth!.sub);
    if (!ok) {
      res.status(404).json({ error: 'التبليغ غير موجود لهذا الحساب.' });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/student/avatar', requireStudent, (req: AuthenticatedRequest, res) => {
    const fileName =
      typeof req.body?.fileName === 'string' ? path.basename(req.body.fileName.trim()) : '';
    const mimeType =
      typeof req.body?.mimeType === 'string' ? req.body.mimeType.trim().toLowerCase() : '';
    const dataBase64 = typeof req.body?.dataBase64 === 'string' ? req.body.dataBase64.trim() : '';

    if (!fileName || !dataBase64) {
      res.status(400).json({ error: 'يرجى اختيار صورة شخصية صالحة.' });
      return;
    }

    const rawBase64 = dataBase64.includes(',') ? dataBase64.split(',').pop() ?? '' : dataBase64;
    if (!/^[A-Za-z0-9+/=\s]+$/.test(rawBase64)) {
      res.status(400).json({ error: 'بيانات الصورة غير صالحة.' });
      return;
    }
    const buf = Buffer.from(rawBase64.replace(/\s+/g, ''), 'base64');
    if (buf.length > MAX_AVATAR_FILE_BYTES) {
      res.status(413).json({ error: 'حجم الصورة الشخصية يتجاوز 2 ميجابايت.' });
      return;
    }

    const validation = isAllowedAvatarImageFile(fileName, mimeType, buf.length);
    if (!validation.valid) {
      res.status(400).json({ error: validation.reason ?? 'صيغة الصورة غير مدعومة.' });
      return;
    }

    const ext = getFileExtensionLower(fileName);
    if (!verifyFileMagicBytes(buf, mimeType, ext)) {
      res.status(400).json({ error: 'محتوى الملف لا يطابق صيغة الصورة المحددة.' });
      return;
    }

    const storedName = `avatar_${crypto.randomUUID()}${ext}`;
    const destPath = resolveConfinedUploadPath(storedName);
    if (!destPath) {
      res.status(400).json({ error: 'مسار حفظ الصورة غير صالح.' });
      return;
    }

    fs.writeFileSync(destPath, buf);
    const updated = updateStudentAvatar(req.auth!.sub, storedName, mimeType);
    if (updated.previousStoredName) {
      const oldPath = resolveConfinedUploadPath(updated.previousStoredName);
      if (oldPath && fs.existsSync(oldPath)) {
        try {
          fs.unlinkSync(oldPath);
        } catch {
          // ignore
        }
      }
    }

    if (updated.student?.schoolId) {
      notifySchoolAdmins(updated.student.schoolId, {
        category: 'students',
        studentId: req.auth!.sub,
        message: `تم تحديث الصورة الشخصية للطالبة ${updated.student.fullName}`,
      });
    }

    res.json({ student: updated.student });
  });

  app.delete('/api/student/avatar', requireStudent, (req: AuthenticatedRequest, res) => {
    const updated = updateStudentAvatar(req.auth!.sub, '', '');
    if (updated.previousStoredName) {
      const oldPath = resolveConfinedUploadPath(updated.previousStoredName);
      if (oldPath && fs.existsSync(oldPath)) {
        try {
          fs.unlinkSync(oldPath);
        } catch {
          // ignore
        }
      }
    }
    if (updated.student?.schoolId) {
      notifySchoolAdmins(updated.student.schoolId, {
        category: 'students',
        studentId: req.auth!.sub,
        message: `تم تحديث الصورة الشخصية للطالبة ${updated.student.fullName}`,
      });
    }
    res.json({ student: updated.student });
  });

  app.get('/api/students/:id/avatar', (req, res) => {
    const { token } = extractBearerOrCookieToken(req);
    if (!token) {
      res.status(401).json({ error: 'يرجى تسجيل الدخول لعرض الصورة الشخصية.' });
      return;
    }
    const payload = verifyAuthToken(token);
    if (!payload) {
      res.status(401).json({ error: 'انتهت صلاحية الجلسة.' });
      return;
    }

    const info = getStudentAvatarInfo(req.params.id);
    if (!info || !info.storedName) {
      res.status(404).json({ error: 'لا توجد صورة شخصية لهذا الحساب.' });
      return;
    }

    if (payload.role === 'student') {
      if (payload.sub !== info.studentId) {
        res.status(403).json({ error: 'غير مصرح بعرض صورة حساب آخر.' });
        return;
      }
    } else {
      let adminSchoolId = '';
      if (payload.sub === 'env_admin') {
        adminSchoolId = listSchools()[0]?.id ?? '';
      } else {
        const adm = getAdminById(payload.sub);
        if (!adm) {
          res.status(401).json({ error: 'حساب الإدارة غير صالح.' });
          return;
        }
        adminSchoolId = adm.schoolId;
      }
      if (!info.schoolId || adminSchoolId !== info.schoolId) {
        res.status(403).json({ error: 'غير مصرح بالوصول إلى صورة طالبة في مدرسة أخرى.' });
        return;
      }
    }

    const filePath = resolveConfinedUploadPath(info.storedName);
    if (!filePath || !fs.existsSync(filePath)) {
      res.status(404).json({ error: 'ملف الصورة غير متوفر على الخادم.' });
      return;
    }

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-cache');
    res.setHeader('Content-Type', info.mimeType || 'image/png');
    res.sendFile(filePath);
  });

  // Students are NOT allowed to change their own username or password; only Director/Supervisor can
  app.post('/api/student/change-password', requireStudent, (_req: AuthenticatedRequest, res) => {
    res.status(403).json({
      error: 'تغيير اسم المستخدم أو كلمة المرور متاح فقط من قبل مدير المدرسة أو المشرف.',
    });
  });

  // Private direct messaging from student to specific subject supervisor / supervisor / director
  app.post('/api/student/messages', requireStudent, (req: AuthenticatedRequest, res) => {
    const student = getStudentProfileById(req.auth!.sub);
    if (!student || !student.schoolId) {
      res.status(404).json({ error: 'حساب الطالبة غير موجود.' });
      return;
    }
    if (student.messagingBlocked) {
      res.status(403).json({
        error: 'تم إيقاف ميزة المراسلة لهذا الحساب من قبل إدارة المدرسة أو المشرف.',
      });
      return;
    }
    const recipientAdminId =
      typeof req.body?.recipientAdminId === 'string' ? req.body.recipientAdminId.trim() : '';
    const subject = typeof req.body?.subject === 'string' ? req.body.subject.trim() : '';
    const body = typeof req.body?.body === 'string' ? req.body.body : '';

    const validationErr = validateDirectMessageInput({ recipientAdminId, subject, body });
    if (validationErr) {
      res.status(400).json({ error: validationErr });
      return;
    }

    const created = sendStudentDirectMessage({
      schoolId: student.schoolId,
      studentId: student.id,
      recipientAdminId,
      subject,
      body,
    });
    if (!created) {
      res.status(404).json({ error: 'المستلم المحدد غير موجود ضمن مدرستك.' });
      return;
    }
    notifyAdminAccountUpdate(recipientAdminId, {
      category: 'messages',
      studentId: student.id,
      message: `رسالة خاصة جديدة من الطالبة ${student.fullName}`,
    });
    res.status(201).json({ message: created });
  });

  app.post('/api/student/messages/read', requireStudent, (req: AuthenticatedRequest, res) => {
    const student = getStudentProfileById(req.auth!.sub);
    if (!student || !student.schoolId) {
      res.status(404).json({ error: 'حساب الطالبة غير موجود.' });
      return;
    }
    markDirectMessagesReadForStudent(student.schoolId, student.id);
    res.json({ ok: true });
  });

  app.get('/api/student/stream', requireStudent, (req: AuthenticatedRequest, res) => {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-store, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);
    const cleanup = addStudentStream(req.auth!.sub, res);
    const heartbeat = setInterval(() => {
      try {
        res.write(': keepalive\n\n');
      } catch {
        clearInterval(heartbeat);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(heartbeat);
      cleanup();
    });
  });

  // ==================== PRIVATE DIRECT MESSAGES (RECIPIENT ADMIN ONLY) ====================
  app.get('/api/admin/messages', requireAdmin, (req: AuthenticatedRequest, res) => {
    const messages = listDirectMessagesForAdmin(req.admin!.schoolId, req.admin!.id);
    res.json({ messages });
  });

  app.post('/api/admin/messages/:studentId/reply', requireAdmin, (req: AuthenticatedRequest, res) => {
    const studentId = req.params.studentId;
    if (!isStudentOwnedBySchool(studentId, req.admin!.schoolId)) {
      res.status(404).json({ error: 'حساب الطالبة غير موجود ضمن مدرستك.' });
      return;
    }
    const subject = typeof req.body?.subject === 'string' ? req.body.subject.trim() : '';
    const body = typeof req.body?.body === 'string' ? req.body.body : '';
    const validationErr = validateDirectMessageInput({
      recipientAdminId: req.admin!.id,
      subject,
      body,
    });
    if (validationErr) {
      res.status(400).json({ error: validationErr });
      return;
    }

    const reply = replyDirectMessageFromAdmin({
      schoolId: req.admin!.schoolId,
      adminId: req.admin!.id,
      studentId,
      subject,
      body,
    });
    if (!reply) {
      res.status(404).json({ error: 'تعذر إرسال الرد.' });
      return;
    }
    notifyStudentUpdate(studentId, {
      type: 'messages',
      message: `رد جديد من ${req.admin!.displayName}`,
    });
    notifyAdminAccountUpdate(req.admin!.id, {
      category: 'messages',
      studentId,
      actorAdminId: req.admin!.id,
      message: 'تم إرسال الرد بنجاح.',
    });
    res.status(201).json({ message: reply });
  });

  app.post('/api/admin/messages/:studentId/read', requireAdmin, (req: AuthenticatedRequest, res) => {
    const studentId = req.params.studentId;
    if (!isStudentOwnedBySchool(studentId, req.admin!.schoolId)) {
      res.status(404).json({ error: 'حساب الطالبة غير موجود ضمن مدرستك.' });
      return;
    }
    markDirectMessagesReadForAdmin(req.admin!.schoolId, req.admin!.id, studentId);
    res.json({ ok: true });
  });

  // ==================== GRADEBOOK (ADMIN & SUPERVISOR SCHOOL-WIDE VIEW) ====================
  app.get('/api/admin/gradebook', requireAdmin, (req: AuthenticatedRequest, res) => {
    res.json({ grades: listGradebookForSchool(req.admin!.schoolId) });
  });

  // ==================== SCHEDULE IMAGES (WRITTEN OR IMAGE SCHEDULE) ====================
  app.get('/api/admin/schedule-images', requireAdmin, (req: AuthenticatedRequest, res) => {
    res.json({ images: listScheduleImagesForSchool(req.admin!.schoolId) });
  });

  app.post('/api/admin/schedule-images', requireAdmin, (req: AuthenticatedRequest, res) => {
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const rawScope = req.body?.scope;
    const targetScope: FileTargetScope =
      rawScope === 'grade' || rawScope === 'section' || rawScope === 'student'
        ? rawScope
        : 'school';
    const targetGrade = typeof req.body?.gradeLevel === 'string' ? req.body.gradeLevel.trim() : '';
    const targetSection = typeof req.body?.section === 'string' ? req.body.section.trim() : '';
    const targetStudentId =
      typeof req.body?.studentId === 'string' ? req.body.studentId.trim() : null;
    const fileName =
      typeof req.body?.fileName === 'string' ? path.basename(req.body.fileName.trim()) : '';
    const mimeType =
      typeof req.body?.mimeType === 'string' ? req.body.mimeType.trim().toLowerCase() : '';
    const dataBase64 = typeof req.body?.dataBase64 === 'string' ? req.body.dataBase64.trim() : '';

    if (title.length < 2 || title.length > 140) {
      res.status(400).json({ error: 'يرجى إدخال عنوان واضح لصورة الجدول (حرفان على الأقل).' });
      return;
    }
    if (!fileName || !dataBase64) {
      res.status(400).json({ error: 'يرجى اختيار صورة للجدول.' });
      return;
    }
    if ((targetScope === 'grade' || targetScope === 'section') && targetGrade.length < 2) {
      res.status(400).json({ error: 'يرجى تحديد الصف الدراسي المستهدف.' });
      return;
    }
    if (targetScope === 'section' && targetSection.length < 1) {
      res.status(400).json({ error: 'يرجى تحديد الشعبة المستهدفة.' });
      return;
    }
    if (targetScope === 'student') {
      if (!targetStudentId || !isStudentOwnedBySchool(targetStudentId, req.admin!.schoolId)) {
        res.status(404).json({ error: 'حساب الطالبة غير موجود ضمن مدرستك.' });
        return;
      }
    }

    const rawBase64 = dataBase64.includes(',') ? dataBase64.split(',').pop() ?? '' : dataBase64;
    if (!/^[A-Za-z0-9+/=\s]+$/.test(rawBase64)) {
      res.status(400).json({ error: 'بيانات الصورة المرفقة غير صالحة.' });
      return;
    }
    const buf = Buffer.from(rawBase64.replace(/\s+/g, ''), 'base64');
    if (buf.length > MAX_UPLOAD_FILE_BYTES) {
      res.status(413).json({ error: 'حجم صورة الجدول يتجاوز الحد الأقصى المسموح به (10 ميجابايت).' });
      return;
    }

    const validation = isAllowedScheduleImageFile(fileName, mimeType, buf.length);
    if (!validation.valid) {
      res.status(400).json({ error: validation.reason ?? 'صيغة الصورة غير مدعومة.' });
      return;
    }

    const ext = getFileExtensionLower(fileName);
    if (!verifyFileMagicBytes(buf, mimeType, ext)) {
      res.status(400).json({ error: 'محتوى الملف لا يطابق صيغة الصورة المحددة.' });
      return;
    }

    const storedName = `${crypto.randomUUID()}${ext}`;
    const destPath = resolveConfinedUploadPath(storedName);
    if (!destPath) {
      res.status(400).json({ error: 'مسار حفظ الصورة غير صالح.' });
      return;
    }

    fs.writeFileSync(destPath, buf);

    const created = createScheduleImage({
      schoolId: req.admin!.schoolId,
      targetScope,
      targetGrade,
      targetSection,
      targetStudentId: targetScope === 'student' ? targetStudentId : null,
      title,
      originalName: fileName,
      storedName,
      mimeType,
      fileSize: buf.length,
    });

    notifyMultipleStudents(created.affectedStudentIds, {
      type: 'schedule',
      message: `تمت إضافة صورة جدول أسبوعي جديدة: ${created.image.title}`,
    });
    notifySchoolAdmins(req.admin!.schoolId, {
      category: 'schedules',
      actorAdminId: req.admin!.id,
      message: `تمت إضافة صورة جدول أسبوعي (${created.image.title})`,
    });

    res.status(201).json({
      image: created.image,
      affectedStudentsCount: created.affectedStudentIds.length,
    });
  });

  app.delete('/api/admin/schedule-images/:id', requireAdmin, (req: AuthenticatedRequest, res) => {
    const deleted = deleteScheduleImageForSchool(req.params.id, req.admin!.schoolId);
    if (!deleted) {
      res.status(404).json({ error: 'صورة الجدول غير موجودة ضمن مدرستك.' });
      return;
    }
    const diskPath = resolveConfinedUploadPath(deleted.storedName);
    if (diskPath && fs.existsSync(diskPath)) {
      try {
        fs.unlinkSync(diskPath);
      } catch {
        // ignore missing unlink
      }
    }
    notifyMultipleStudents(deleted.affectedStudentIds, {
      type: 'schedule',
      message: 'تم تحديث صورة الجدول الأسبوعي.',
    });
    notifySchoolAdmins(req.admin!.schoolId, {
      category: 'schedules',
      actorAdminId: req.admin!.id,
      message: 'تم تحديث صور الجدول الأسبوعي.',
    });
    res.json({ ok: true });
  });

  app.get('/api/schedule-images/:id/image', (req, res) => {
    const { token } = extractBearerOrCookieToken(req);
    if (!token) {
      res.status(401).json({ error: 'يرجى تسجيل الدخول لعرض صورة الجدول.' });
      return;
    }
    const payload = verifyAuthToken(token);
    if (!payload) {
      res.status(401).json({ error: 'انتهت صلاحية الجلسة.' });
      return;
    }

    const record = getScheduleImageById(req.params.id);
    if (!record) {
      res.status(404).json({ error: 'صورة الجدول غير موجودة.' });
      return;
    }

    if (payload.role === 'admin') {
      let adminSchoolId = '';
      if (payload.sub === 'env_admin') {
        adminSchoolId = listSchools()[0]?.id ?? '';
      } else {
        const adm = getAdminById(payload.sub);
        if (!adm) {
          res.status(401).json({ error: 'حساب الإدارة غير صالح.' });
          return;
        }
        adminSchoolId = adm.schoolId;
      }
      if (adminSchoolId !== record.schoolId) {
        res.status(403).json({ error: 'غير مصرح بالوصول إلى جداول مدرسة أخرى.' });
        return;
      }
    } else {
      const student = getStudentProfileById(payload.sub);
      if (!student || !doesScheduleImageApplyToStudent(record, student)) {
        res.status(403).json({ error: 'غير مصرح بعرض صورة هذا الجدول.' });
        return;
      }
    }

    const filePath = resolveConfinedUploadPath(record.storedName);
    if (!filePath || !fs.existsSync(filePath)) {
      res.status(404).json({ error: 'تعذر العثور على صورة الجدول على الخادم.' });
      return;
    }

    const inlineRequested = req.query.inline === '1' && isImageMimeType(record.mimeType);
    const ext = getFileExtensionLower(record.originalName);
    const fallbackName = `schedule${ext || '.png'}`;
    const encodedName = encodeURIComponent(record.originalName);

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.setHeader('Content-Type', record.mimeType);
    res.setHeader(
      'Content-Disposition',
      inlineRequested
        ? `inline; filename="${fallbackName}"; filename*=UTF-8''${encodedName}`
        : `attachment; filename="${fallbackName}"; filename*=UTF-8''${encodedName}`
    );
    res.sendFile(filePath);
  });

  // ==================== SCHOOL FILES & IMAGES (UPLOAD / DOWNLOAD / DELETE) ====================
  app.get('/api/admin/files', requireAdmin, (req: AuthenticatedRequest, res) => {
    res.json({ files: listFilesForSchool(req.admin!.schoolId) });
  });

  app.post('/api/admin/files', requireAdmin, (req: AuthenticatedRequest, res) => {
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
    const rawScope = req.body?.scope;
    const targetScope: FileTargetScope =
      rawScope === 'grade' || rawScope === 'section' || rawScope === 'student'
        ? rawScope
        : 'school';
    const targetGrade = typeof req.body?.gradeLevel === 'string' ? req.body.gradeLevel.trim() : '';
    const targetSection = typeof req.body?.section === 'string' ? req.body.section.trim() : '';
    const targetStudentId =
      typeof req.body?.studentId === 'string' ? req.body.studentId.trim() : null;
    const fileName = typeof req.body?.fileName === 'string' ? path.basename(req.body.fileName.trim()) : '';
    const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType.trim().toLowerCase() : '';
    const dataBase64 = typeof req.body?.dataBase64 === 'string' ? req.body.dataBase64.trim() : '';

    if (title.length < 2 || title.length > 140) {
      res.status(400).json({ error: 'يرجى إدخال عنوان واضح للملف أو الصورة (حرفان على الأقل).' });
      return;
    }
    if (!fileName || !dataBase64) {
      res.status(400).json({ error: 'يرجى اختيار ملف أو صورة للرفع.' });
      return;
    }
    if (targetScope === 'grade' && targetGrade.length < 2) {
      res.status(400).json({ error: 'يرجى تحديد الصف الدراسي المستهدف.' });
      return;
    }
    if (targetScope === 'section' && (targetGrade.length < 2 || targetSection.length < 1)) {
      res.status(400).json({ error: 'يرجى تحديد الصف والشعبة المستهدفة.' });
      return;
    }
    if (targetScope === 'student') {
      if (!targetStudentId || !isStudentOwnedBySchool(targetStudentId, req.admin!.schoolId)) {
        res.status(404).json({ error: 'حساب الطالب غير موجود ضمن مدرستك.' });
        return;
      }
    }

    const rawBase64 = dataBase64.includes(',') ? dataBase64.split(',').pop() ?? '' : dataBase64;
    if (!/^[A-Za-z0-9+/=\s]+$/.test(rawBase64)) {
      res.status(400).json({ error: 'بيانات الملف المرفق غير صالحة.' });
      return;
    }
    const buf = Buffer.from(rawBase64.replace(/\s+/g, ''), 'base64');
    if (buf.length > MAX_UPLOAD_FILE_BYTES) {
      res.status(413).json({ error: 'حجم الملف يتجاوز الحد الأقصى المسموح به (10 ميجابايت).' });
      return;
    }

    const validation = isAllowedUploadFile(fileName, mimeType, buf.length);
    if (!validation.valid) {
      res.status(400).json({ error: validation.reason ?? 'صيغة الملف غير مدعومة.' });
      return;
    }

    const ext = getFileExtensionLower(fileName);
    if (!verifyFileMagicBytes(buf, mimeType, ext)) {
      res.status(400).json({ error: 'محتوى الملف لا يطابق الصيغة المحددة.' });
      return;
    }

    const storedName = `${crypto.randomUUID()}${ext}`;
    const destPath = resolveConfinedUploadPath(storedName);
    if (!destPath) {
      res.status(400).json({ error: 'مسار حفظ الملف غير صالح.' });
      return;
    }

    fs.writeFileSync(destPath, buf);

    const created = createSchoolFile({
      schoolId: req.admin!.schoolId,
      targetScope,
      targetGrade,
      targetSection,
      targetStudentId: targetScope === 'student' ? targetStudentId : null,
      title,
      description,
      originalName: fileName,
      storedName,
      mimeType,
      fileSize: buf.length,
    });

    notifyMultipleStudents(created.affectedStudentIds, {
      type: 'files',
      message: `تمت إضافة ملف جديد: ${created.file.title}`,
    });
    notifySchoolAdmins(req.admin!.schoolId, {
      category: 'files',
      actorAdminId: req.admin!.id,
      message: `تمت إضافة ملف تعليمي: ${created.file.title}`,
    });

    res.status(201).json({
      file: created.file,
      affectedStudentsCount: created.affectedStudentIds.length,
    });
  });

  app.delete('/api/admin/files/:fileId', requireAdmin, (req: AuthenticatedRequest, res) => {
    const deleted = deleteSchoolFileForSchool(req.params.fileId, req.admin!.schoolId);
    if (!deleted) {
      res.status(404).json({ error: 'الملف غير موجود ضمن مدرستك.' });
      return;
    }
    const diskPath = resolveConfinedUploadPath(deleted.storedName);
    if (diskPath && fs.existsSync(diskPath)) {
      try {
        fs.unlinkSync(diskPath);
      } catch {
        // ignore missing unlink
      }
    }
    notifyMultipleStudents(deleted.affectedStudentIds, {
      type: 'files',
      message: 'تم تحديث قائمة الملفات والصور.',
    });
    notifySchoolAdmins(req.admin!.schoolId, {
      category: 'files',
      actorAdminId: req.admin!.id,
      message: 'تم تحديث قائمة الملفات والصور.',
    });
    res.json({ ok: true });
  });

  app.get('/api/files/:fileId/download', (req, res) => {
    const { token } = extractBearerOrCookieToken(req);
    if (!token) {
      res.status(401).json({ error: 'يرجى تسجيل الدخول لتحميل الملف.' });
      return;
    }
    const payload = verifyAuthToken(token);
    if (!payload) {
      res.status(401).json({ error: 'انتهت صلاحية الجلسة.' });
      return;
    }

    const record = getFileRecordById(req.params.fileId);
    if (!record) {
      res.status(404).json({ error: 'الملف غير موجود.' });
      return;
    }

    if (payload.role === 'admin') {
      let adminSchoolId = '';
      if (payload.sub === 'env_admin') {
        adminSchoolId = listSchools()[0]?.id ?? '';
      } else {
        const adm = getAdminById(payload.sub);
        if (!adm) {
          res.status(401).json({ error: 'حساب الإدارة غير صالح.' });
          return;
        }
        adminSchoolId = adm.schoolId;
      }
      if (adminSchoolId !== record.schoolId) {
        res.status(403).json({ error: 'غير مصرح بالوصول إلى ملفات مدرسة أخرى.' });
        return;
      }
    } else {
      const student = getStudentProfileById(payload.sub);
      if (!student || !doesFileApplyToStudent(record, student)) {
        res.status(403).json({ error: 'غير مصرح بتحميل هذا الملف.' });
        return;
      }
    }

    const filePath = resolveConfinedUploadPath(record.storedName);
    if (!filePath || !fs.existsSync(filePath)) {
      res.status(404).json({ error: 'تعذر العثور على الملف على الخادم.' });
      return;
    }

    const inlineRequested = req.query.inline === '1' && isImageMimeType(record.mimeType);
    const ext = getFileExtensionLower(record.originalName);
    const fallbackName = `file${ext || ''}`;
    const encodedName = encodeURIComponent(record.originalName);

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.setHeader('Content-Type', record.mimeType);
    res.setHeader(
      'Content-Disposition',
      inlineRequested
        ? `inline; filename="${fallbackName}"; filename*=UTF-8''${encodedName}`
        : `attachment; filename="${fallbackName}"; filename*=UTF-8''${encodedName}`
    );
    res.sendFile(filePath);
  });

  // Serve dynamic versioned Web App Manifest & revalidatable identity icons so installed Android WebAPKs & iOS PWAs launch standalone without URL bars
  app.get(['/manifest.webmanifest', '/manifest.json'], (_req, res) => {
    const iconHash = computeIconFingerprint();
    res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
    res.json(buildWebAppManifestPayload(iconHash));
  });

  app.use((req, res, next) => {
    if (
      req.path === '/' ||
      req.path === '/index.html' ||
      req.path === '/sw.js' ||
      req.path === '/dev-sw.js' ||
      req.path === '/sw-push.js' ||
      req.path === '/registerSW.js'
    ) {
      res.setHeader('Cache-Control', 'no-cache, must-revalidate, max-age=0');
    } else if (
      req.path === '/favicon.ico' ||
      req.path === '/apple-touch-icon.png' ||
      /^\/pwa-.*\.png$/.test(req.path)
    ) {
      res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
    }
    next();
  });

  // Serve Vite or static dist
  if (process.env.NODE_ENV !== 'production') {
    app.get('/sw-push.js', (_req, res, next) => {
      const pushSwPath = path.resolve(process.cwd(), 'public', 'sw-push.js');
      if (fs.existsSync(pushSwPath)) {
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
        res.sendFile(pushSwPath);
        return;
      }
      next();
    });

    // Prevent /dev-sw.js?dev-sw or workbox scripts from ever falling through to HTML fallback
    app.get(['/dev-sw.js', '/sw.js'], (req, res, next) => {
      const devSwPath = path.resolve(process.cwd(), 'dev-dist', 'sw.js');
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
      if (fs.existsSync(devSwPath)) {
        res.sendFile(devSwPath);
        return;
      }
      if (req.path === '/dev-sw.js' || req.path === '/sw.js') {
        res.send(
          'importScripts("/sw-push.js");self.addEventListener("install",()=>self.skipWaiting());self.addEventListener("activate",(e)=>e.waitUntil(self.clients.claim()));self.addEventListener("fetch",()=>{});'
        );
        return;
      }
      next();
    });

    app.get(/^\/workbox-[a-zA-Z0-9_-]+\.js$/, (req, res, next) => {
      const cleanName = path.basename(req.path);
      const wbPath = path.resolve(process.cwd(), 'dev-dist', cleanName);
      if (fs.existsSync(wbPath)) {
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.sendFile(wbPath);
        return;
      }
      next();
    });

    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        allowedHosts: true,
      },
      appType: 'spa',
    });

    // HMR is intentionally disabled in this environment; serve @vite/client exports without opening a WebSocket
    app.get('/@vite/client', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.send(`const sheetsMap = new Map();
const linkSheetsMap = new Map();
if (typeof document !== 'undefined') {
  document.querySelectorAll('style[data-vite-dev-id]').forEach((el) => {
    sheetsMap.set(el.getAttribute('data-vite-dev-id'), el);
  });
  document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id]').forEach((el) => {
    linkSheetsMap.set(el.getAttribute('data-vite-dev-id'), el);
  });
}
let lastInsertedStyle;
export function updateStyle(id, content) {
  if (linkSheetsMap.has(id)) return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    if (!lastInsertedStyle) {
      document.head.appendChild(style);
      setTimeout(() => { lastInsertedStyle = undefined; }, 0);
    } else {
      lastInsertedStyle.insertAdjacentElement('afterend', style);
    }
    lastInsertedStyle = style;
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  if (linkSheetsMap.has(id)) {
    document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id="' + CSS.escape(id) + '"]').forEach((el) => el.remove());
    linkSheetsMap.delete(id);
  }
  const style = sheetsMap.get(id);
  if (style && style.parentNode) {
    style.parentNode.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== '.' && url[0] !== '/') return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return pathname + '?' + queryToInject + (search ? '&' + search.slice(1) : '') + (hash || '');
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export class ErrorOverlay extends HTMLElement {
  close() {
    this.parentNode?.removeChild(this);
  }
}
`);
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(
      express.static(distDir, {
        setHeaders(res, filePath) {
          const base = path.basename(filePath);
          if (base === 'index.html' || base === 'sw.js' || base === 'registerSW.js') {
            res.setHeader('Cache-Control', 'no-cache, must-revalidate, max-age=0');
          } else if (
            base === 'manifest.webmanifest' ||
            base === 'favicon.ico' ||
            base === 'apple-touch-icon.png' ||
            /^pwa-.*\.png$/.test(base)
          ) {
            res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache, must-revalidate, max-age=0');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const httpServer = app.listen(defaultPort, '0.0.0.0', () => {
    const addr = httpServer.address();
    if (addr && typeof addr === 'object' && addr.port) {
      boundPort = addr.port;
    }
    console.log(`Mutafawiqat Portal listening on http://0.0.0.0:${boundPort}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
