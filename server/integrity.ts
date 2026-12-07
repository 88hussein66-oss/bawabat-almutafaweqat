import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  CANONICAL_BRAND_NAME,
  CANONICAL_PACKAGE_ID,
  CANONICAL_PACKAGE_NAME,
  CANONICAL_PACKAGE_SHA256,
} from '../src/utils/schoolLogic';

export interface IntegrityCheckResult {
  valid: boolean;
  packageName: string;
  packageId: string;
  brandName: string;
  reason?: string;
}

const SEAL_KEY = crypto
  .createHash('sha256')
  .update(`${CANONICAL_PACKAGE_NAME}::${CANONICAL_PACKAGE_ID}::${CANONICAL_PACKAGE_SHA256}`, 'utf8')
  .digest();

export function computePackageIdentityDigest(
  packageName: string,
  packageId: string,
  brandName: string
): string {
  return crypto
    .createHash('sha256')
    .update(`${packageName}::${packageId}::${brandName}`, 'utf8')
    .digest('hex');
}

export function verifyPackageIntegrityFromValues(
  packageName: string,
  packageId: string = CANONICAL_PACKAGE_ID,
  brandName: string = CANONICAL_BRAND_NAME
): IntegrityCheckResult {
  const actualDigest = computePackageIdentityDigest(packageName, packageId, brandName);
  const actualBuf = Buffer.from(actualDigest, 'hex');
  const expectedBuf = Buffer.from(CANONICAL_PACKAGE_SHA256, 'hex');

  const valid =
    actualBuf.length === expectedBuf.length && crypto.timingSafeEqual(actualBuf, expectedBuf);

  return valid
    ? { valid: true, packageName, packageId, brandName }
    : {
        valid: false,
        packageName,
        packageId,
        brandName,
        reason: 'تم إيقاف البرنامج أمنياً بسبب تغيير غير مصرح به في اسم الحزمة (Package Name).',
      };
}

export function verifyServerPackageIntegrity(): IntegrityCheckResult {
  try {
    const pkgPath = path.resolve(process.cwd(), 'package.json');
    const rawPkg = fs.readFileSync(pkgPath, 'utf8');
    const pkg = JSON.parse(rawPkg) as { name?: unknown };
    const packageName = typeof pkg.name === 'string' ? pkg.name : '';

    let packageId = CANONICAL_PACKAGE_ID;
    let brandName = CANONICAL_BRAND_NAME;
    const capPath = path.resolve(process.cwd(), 'capacitor.config.json');
    if (fs.existsSync(capPath)) {
      const cap = JSON.parse(fs.readFileSync(capPath, 'utf8')) as {
        appId?: unknown;
        appName?: unknown;
      };
      packageId = typeof cap.appId === 'string' ? cap.appId : '';
      brandName = typeof cap.appName === 'string' ? cap.appName : '';
    }

    return verifyPackageIntegrityFromValues(packageName, packageId, brandName);
  } catch {
    return {
      valid: false,
      packageName: '',
      packageId: CANONICAL_PACKAGE_ID,
      brandName: CANONICAL_BRAND_NAME,
      reason: 'تعذر التحقق من ملفات هوية الحزمة.',
    };
  }
}

export function createEncryptedIntegritySeal(nonce: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', SEAL_KEY, iv);
  const payload = JSON.stringify({
    pkg: CANONICAL_PACKAGE_NAME,
    id: CANONICAL_PACKAGE_ID,
    nonce,
    ts: Date.now(),
  });
  const encrypted = Buffer.concat([cipher.update(payload, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64url')}.${tag.toString('base64url')}.${encrypted.toString('base64url')}`;
}
