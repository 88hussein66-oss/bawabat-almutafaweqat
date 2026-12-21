import crypto from 'node:crypto';
import fs from 'node:fs';
import zlib from 'node:zlib';

export interface ParsedApkManifest {
  packageName: string;
  versionCode: number | null;
  versionName: string;
  signingCertSha256?: string;
}

const EOCD_SIGNATURE = 0x06054b50;
const CDFH_SIGNATURE = 0x02014b50;
const LFH_SIGNATURE = 0x04034b50;
const AXML_TYPE_STRING_POOL = 0x0001;
const AXML_TYPE_RESOURCE_MAP = 0x0180;
const AXML_TYPE_START_ELEMENT = 0x0102;
const ATTR_TYPE_STRING = 0x03;
const ATTR_TYPE_INT_DEC = 0x10;
const ATTR_TYPE_INT_HEX = 0x11;

function extractX509Sha256FromBufferSlice(buf: Buffer): string {
  for (let i = 0; i < buf.length - 10; i += 1) {
    if (buf[i] === 0x30 && (buf[i + 1] & 0x80) !== 0) {
      const lenBytes = buf[i + 1] & 0x7f;
      if (lenBytes >= 1 && lenBytes <= 3 && i + 2 + lenBytes < buf.length) {
        let bodyLen = 0;
        for (let k = 0; k < lenBytes; k += 1) {
          bodyLen = (bodyLen << 8) | buf[i + 2 + k];
        }
        const totalLen = 2 + lenBytes + bodyLen;
        if (totalLen > 200 && i + totalLen <= buf.length) {
          try {
            const cert = new crypto.X509Certificate(buf.subarray(i, i + totalLen));
            const clean = cert.fingerprint256.replace(/:/g, '').toLowerCase();
            if (/^[0-9a-f]{64}$/.test(clean)) {
              return clean;
            }
          } catch {
            // Continue scanning remaining ASN.1 DER sequences
          }
        }
      }
    }
  }
  return '';
}

/**
 * Extracts raw bytes of a single named entry (e.g. "AndroidManifest.xml") or pattern match
 * from an APK/ZIP file without external dependencies.
 */
function extractZipEntry(
  filePath: string,
  matcher: string | ((entryName: string) => boolean)
): Buffer | null {
  const fd = fs.openSync(filePath, 'r');
  try {
    const stat = fs.fstatSync(fd);
    const fileSize = stat.size;
    if (fileSize < 22) return null;

    const tailSize = Math.min(fileSize, 65557);
    const tailBuf = Buffer.alloc(tailSize);
    fs.readSync(fd, tailBuf, 0, tailSize, fileSize - tailSize);

    let eocdOffsetInTail = -1;
    for (let i = tailSize - 22; i >= 0; i -= 1) {
      if (tailBuf.readUInt32LE(i) === EOCD_SIGNATURE) {
        eocdOffsetInTail = i;
        break;
      }
    }
    if (eocdOffsetInTail < 0) return null;

    const totalEntries = tailBuf.readUInt16LE(eocdOffsetInTail + 10);
    const cdSize = tailBuf.readUInt32LE(eocdOffsetInTail + 12);
    const cdOffset = tailBuf.readUInt32LE(eocdOffsetInTail + 16);
    if (cdOffset + cdSize > fileSize || cdSize > 32 * 1024 * 1024) return null;

    const cdBuf = Buffer.alloc(cdSize);
    fs.readSync(fd, cdBuf, 0, cdSize, cdOffset);

    let pos = 0;
    for (let i = 0; i < totalEntries && pos + 46 <= cdBuf.length; i += 1) {
      if (cdBuf.readUInt32LE(pos) !== CDFH_SIGNATURE) break;
      const compressionMethod = cdBuf.readUInt16LE(pos + 10);
      const compressedSize = cdBuf.readUInt32LE(pos + 20);
      const fileNameLen = cdBuf.readUInt16LE(pos + 28);
      const extraLen = cdBuf.readUInt16LE(pos + 30);
      const commentLen = cdBuf.readUInt16LE(pos + 32);
      const localHeaderOffset = cdBuf.readUInt32LE(pos + 42);

      const entryName = cdBuf.toString('utf8', pos + 46, pos + 46 + fileNameLen);
      pos += 46 + fileNameLen + extraLen + commentLen;

      const matched =
        typeof matcher === 'string' ? entryName === matcher : matcher(entryName);
      if (!matched) continue;
      if (compressedSize > 4 * 1024 * 1024 || localHeaderOffset + 30 > fileSize) return null;

      const lfh = Buffer.alloc(30);
      fs.readSync(fd, lfh, 0, 30, localHeaderOffset);
      if (lfh.readUInt32LE(0) !== LFH_SIGNATURE) return null;
      const lfhNameLen = lfh.readUInt16LE(26);
      const lfhExtraLen = lfh.readUInt16LE(28);
      const dataStart = localHeaderOffset + 30 + lfhNameLen + lfhExtraLen;
      if (dataStart + compressedSize > fileSize) return null;

      const rawData = Buffer.alloc(compressedSize);
      fs.readSync(fd, rawData, 0, compressedSize, dataStart);

      if (compressionMethod === 0) {
        return rawData;
      }
      if (compressionMethod === 8) {
        return zlib.inflateRawSync(rawData, { maxOutputLength: 4 * 1024 * 1024 });
      }
      return null;
    }
    return null;
  } catch {
    return null;
  } finally {
    fs.closeSync(fd);
  }
}

export function extractApkSigningCertSha256(filePath: string): string {
  try {
    // 1. V1 JAR signature block (META-INF/*.RSA, *.DSA, *.EC)
    const pkcs7 = extractZipEntry(filePath, (name) =>
      /^META-INF\/[^/]+\.(RSA|DSA|EC)$/i.test(name)
    );
    if (pkcs7) {
      const certSha = extractX509Sha256FromBufferSlice(pkcs7);
      if (certSha) return certSha;
    }

    // 2. Fallback: APK Signing Block v2/v3 located immediately before Central Directory
    const fd = fs.openSync(filePath, 'r');
    try {
      const stat = fs.fstatSync(fd);
      const fileSize = stat.size;
      const tailSize = Math.min(fileSize, 65557);
      const tailBuf = Buffer.alloc(tailSize);
      fs.readSync(fd, tailBuf, 0, tailSize, fileSize - tailSize);
      let eocdOffsetInTail = -1;
      for (let i = tailSize - 22; i >= 0; i -= 1) {
        if (tailBuf.readUInt32LE(i) === EOCD_SIGNATURE) {
          eocdOffsetInTail = i;
          break;
        }
      }
      if (eocdOffsetInTail < 0) return '';
      const cdOffset = tailBuf.readUInt32LE(eocdOffsetInTail + 16);
      if (cdOffset < 24 || cdOffset > fileSize) return '';
      const magicBuf = Buffer.alloc(24);
      fs.readSync(fd, magicBuf, 0, 24, cdOffset - 24);
      if (magicBuf.toString('ascii', 8, 24) !== 'APK Sig Block 42') return '';
      const blockSizeLow = magicBuf.readUInt32LE(0);
      const blockSizeHigh = magicBuf.readUInt32LE(4);
      if (blockSizeHigh !== 0 || blockSizeLow <= 24 || blockSizeLow > 4 * 1024 * 1024) return '';
      const blockStart = cdOffset - (blockSizeLow + 8);
      if (blockStart < 0) return '';
      const blockBuf = Buffer.alloc(blockSizeLow);
      fs.readSync(fd, blockBuf, 0, blockSizeLow, blockStart + 8);
      return extractX509Sha256FromBufferSlice(blockBuf);
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    return '';
  }
}

/**
 * Parses Android's compiled binary XML (AXML) <manifest> attributes to read
 * the exact package name, versionCode, and versionName embedded inside an APK.
 */
export function parseBinaryAndroidManifest(buf: Buffer): ParsedApkManifest | null {
  try {
    if (buf.length < 8) return null;
    const hdrSize = buf.readUInt16LE(2);
    let off = hdrSize;
    const strings: string[] = [];

    while (off + 8 <= buf.length) {
      const chunkType = buf.readUInt16LE(off);
      const chunkHdrSize = buf.readUInt16LE(off + 2);
      const chunkSize = buf.readUInt32LE(off + 4);
      if (chunkSize < 8 || off + chunkSize > buf.length) break;

      if (chunkType === AXML_TYPE_STRING_POOL && off + 28 <= buf.length) {
        const strCount = buf.readUInt32LE(off + 8);
        const flags = buf.readUInt32LE(off + 16);
        const strStart = buf.readUInt32LE(off + 20);
        const isUtf8 = (flags & (1 << 8)) !== 0;
        const poolBase = off + strStart;

        for (let i = 0; i < strCount && off + chunkHdrSize + i * 4 + 4 <= buf.length; i += 1) {
          const strOffset = buf.readUInt32LE(off + chunkHdrSize + i * 4);
          let p = poolBase + strOffset;
          if (p >= off + chunkSize) {
            strings.push('');
            continue;
          }
          if (isUtf8) {
            let charLen = buf[p];
            p += 1;
            if ((charLen & 0x80) !== 0 && p < buf.length) {
              charLen = ((charLen & 0x7f) << 8) | buf[p];
              p += 1;
            }
            let byteLen = buf[p];
            p += 1;
            if ((byteLen & 0x80) !== 0 && p < buf.length) {
              byteLen = ((byteLen & 0x7f) << 8) | buf[p];
              p += 1;
            }
            void charLen;
            strings.push(buf.toString('utf8', p, Math.min(buf.length, p + byteLen)));
          } else {
            if (p + 2 > buf.length) {
              strings.push('');
              continue;
            }
            let charLen = buf.readUInt16LE(p);
            p += 2;
            if ((charLen & 0x8000) !== 0 && p + 2 <= buf.length) {
              charLen = ((charLen & 0x7fff) << 16) | buf.readUInt16LE(p);
              p += 2;
            }
            strings.push(buf.toString('utf16le', p, Math.min(buf.length, p + charLen * 2)));
          }
        }
      } else if (chunkType === AXML_TYPE_RESOURCE_MAP) {
        // resource IDs not required when attribute names are present in string pool
      } else if (chunkType === AXML_TYPE_START_ELEMENT && off + 36 <= buf.length) {
        const nameIdx = buf.readUInt32LE(off + 20);
        const attrStart = buf.readUInt16LE(off + 24);
        const attrSize = buf.readUInt16LE(off + 26);
        const attrCount = buf.readUInt16LE(off + 28);
        const elemName = strings[nameIdx] ?? '';

        if (elemName === 'manifest' && attrSize >= 20) {
          let packageName = '';
          let versionCode: number | null = null;
          let versionName = '';
          const base = off + 16 + attrStart;

          for (let i = 0; i < attrCount && base + i * attrSize + 20 <= off + chunkSize; i += 1) {
            const aOff = base + i * attrSize;
            const aNameIdx = buf.readUInt32LE(aOff + 4);
            const aRawIdx = buf.readUInt32LE(aOff + 8);
            const aType = buf.readUInt8(aOff + 15);
            const aData = buf.readUInt32LE(aOff + 16);
            const aName = strings[aNameIdx] ?? '';

            if (aName === 'package') {
              if (aType === ATTR_TYPE_STRING && aData < strings.length) {
                packageName = strings[aData];
              } else if (aRawIdx !== 0xffffffff && aRawIdx < strings.length) {
                packageName = strings[aRawIdx];
              }
            } else if (aName === 'versionCode') {
              if (aType === ATTR_TYPE_INT_DEC || aType === ATTR_TYPE_INT_HEX) {
                versionCode = aData;
              }
            } else if (aName === 'versionName') {
              if (aType === ATTR_TYPE_STRING && aData < strings.length) {
                versionName = strings[aData];
              } else if (aRawIdx !== 0xffffffff && aRawIdx < strings.length) {
                versionName = strings[aRawIdx];
              }
            }
          }
          if (packageName || versionCode !== null || versionName) {
            return { packageName, versionCode, versionName };
          }
        }
      }

      off += chunkSize;
    }
    return null;
  } catch {
    return null;
  }
}

export function readApkManifestMetadata(filePath: string): ParsedApkManifest | null {
  const manifestBytes = extractZipEntry(filePath, 'AndroidManifest.xml');
  if (!manifestBytes) return null;
  const manifest = parseBinaryAndroidManifest(manifestBytes);
  if (!manifest) return null;
  const signingCertSha256 = extractApkSigningCertSha256(filePath);
  return {
    ...manifest,
    ...(signingCertSha256 ? { signingCertSha256 } : {}),
  };
}
