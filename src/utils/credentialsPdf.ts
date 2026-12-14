import { saveOrShareDownload } from './nativeDownload';
import {
  sortStudentsByGradeSectionName,
  type StudentCredentialDirectoryItem,
} from './schoolLogic';

export interface JpegPdfPage {
  jpegBytes: Uint8Array;
  widthPx: number;
  heightPx: number;
}

export interface CredentialGroupForPrint {
  gradeLevel: string;
  section: string;
  items: StudentCredentialDirectoryItem[];
}

export type StickerDensity = 'compact_18' | 'standard_12' | 'micro_24';

export interface StickerLayoutSpec {
  density: StickerDensity;
  label: string;
  columns: number;
  rowsPerPage: number;
  stickersPerPage: number;
  cardHeightPx: number;
  colGapPx: number;
  rowGapPx: number;
}

export const A4_CANVAS_WIDTH = 1240;
export const A4_CANVAS_HEIGHT = 1754;
export const STICKER_MARGIN_X = 44;
export const STICKER_MARGIN_TOP = 38;
export const STICKER_HEADER_H = 76;
export const STICKER_FOOTER_H = 38;

export function getStickerLayoutSpec(density: StickerDensity = 'compact_18'): StickerLayoutSpec {
  if (density === 'standard_12') {
    return {
      density: 'standard_12',
      label: '12 ستيكر بالصفحة (2×6 — حجم كبير)',
      columns: 2,
      rowsPerPage: 6,
      stickersPerPage: 12,
      cardHeightPx: 250,
      colGapPx: 20,
      rowGapPx: 14,
    };
  }
  if (density === 'micro_24') {
    return {
      density: 'micro_24',
      label: '24 ستيكر بالصفحة (3×8 — حجم موفر)',
      columns: 3,
      rowsPerPage: 8,
      stickersPerPage: 24,
      cardHeightPx: 186,
      colGapPx: 14,
      rowGapPx: 11,
    };
  }
  return {
    density: 'compact_18',
    label: '18 ستيكر بالصفحة (3×6 — قياسي للقص)',
    columns: 3,
    rowsPerPage: 6,
    stickersPerPage: 18,
    cardHeightPx: 250,
    colGapPx: 14,
    rowGapPx: 14,
  };
}

function concatUint8Arrays(chunks: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const c of chunks) total += c.length;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

/**
 * Pure binary PDF 1.4 builder from JPEG-encoded A4 page images.
 * Uses exact byte offsets for cross-reference integrity in both browsers and Node.
 */
export function buildPdfFromJpegPages(pages: JpegPdfPage[]): Uint8Array {
  if (pages.length === 0) {
    throw new Error('لا توجد صفحات لإنشاء ملف PDF.');
  }

  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0];
  let bytePos = 0;

  const pushBytes = (bytes: Uint8Array) => {
    chunks.push(bytes);
    bytePos += bytes.length;
  };
  const pushStr = (text: string) => {
    pushBytes(encoder.encode(text));
  };

  pushStr('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n');

  const pageIds: number[] = [];
  for (let i = 0; i < pages.length; i += 1) {
    pageIds.push(3 + i * 3);
  }

  offsets.push(bytePos);
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  offsets.push(bytePos);
  pushStr(
    `2 0 obj\n<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pages.length} >>\nendobj\n`
  );

  const pageWidthPt = 595.28;
  const pageHeightPt = 841.89;

  for (let i = 0; i < pages.length; i += 1) {
    const page = pages[i];
    const pageObjId = 3 + i * 3;
    const contentObjId = 4 + i * 3;
    const imageObjId = 5 + i * 3;

    offsets.push(bytePos);
    pushStr(
      `${pageObjId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidthPt} ${pageHeightPt}] /Resources << /XObject << /Im0 ${imageObjId} 0 R >> >> /Contents ${contentObjId} 0 R >>\nendobj\n`
    );

    const streamStr = `q\n${pageWidthPt} 0 0 ${pageHeightPt} 0 0 cm\n/Im0 Do\nQ\n`;
    const streamBytes = encoder.encode(streamStr);
    offsets.push(bytePos);
    pushStr(
      `${contentObjId} 0 obj\n<< /Length ${streamBytes.length} >>\nstream\n`
    );
    pushBytes(streamBytes);
    pushStr('\nendstream\nendobj\n');

    offsets.push(bytePos);
    pushStr(
      `${imageObjId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${page.widthPx} /Height ${page.heightPx} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.jpegBytes.length} >>\nstream\n`
    );
    pushBytes(page.jpegBytes);
    pushStr('\nendstream\nendobj\n');
  }

  const xrefPos = bytePos;
  const totalObjects = offsets.length;
  pushStr(`xref\n0 ${totalObjects}\n`);
  pushStr('0000000000 65535 f \n');
  for (let id = 1; id < totalObjects; id += 1) {
    pushStr(`${String(offsets[id]).padStart(10, '0')} 00000 n \n`);
  }
  pushStr(
    `trailer\n<< /Size ${totalObjects} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`
  );

  return concatUint8Arrays(chunks);
}

function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const comma = dataUrl.indexOf(',');
  const base64 = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function truncateTextToWidth(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let trimmed = text;
  while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed}…`;
}

export async function renderCredentialsToPdfBlob(
  groups: CredentialGroupForPrint[],
  options: {
    schoolName: string;
    filterLabel: string;
    totalCount: number;
    showPasswords: boolean;
    stickerDensity?: StickerDensity;
  }
): Promise<Blob> {
  if (typeof document === 'undefined') {
    throw new Error('إنشاء PDF متاح داخل المتصفح فقط.');
  }

  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready.catch(() => undefined);
  }

  const layout = getStickerLayoutSpec(options.stickerDensity ?? 'compact_18');
  const orderedItems = sortStudentsByGradeSectionName(
    groups.flatMap((g) => g.items)
  );
  if (orderedItems.length === 0) {
    throw new Error('لا توجد حسابات لإنشاء ملف PDF.');
  }

  const W = A4_CANVAS_WIDTH;
  const H = A4_CANVAS_HEIGHT;
  const CONTENT_W = W - STICKER_MARGIN_X * 2;
  const CARD_W =
    (CONTENT_W - layout.colGapPx * (layout.columns - 1)) / layout.columns;
  const CARD_H = layout.cardHeightPx;
  const isMicro = layout.density === 'micro_24';
  const isStandard = layout.density === 'standard_12';

  const pages: Array<{ canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D }> = [];

  const createPage = () => {
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('تعذر تهيئة محرك رسم PDF في المتصفح.');
    }
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, W, H);

    // Compact Top School Header
    ctx.fillStyle = '#0F4C81';
    drawRoundedRect(ctx, STICKER_MARGIN_X, STICKER_MARGIN_TOP, CONTENT_W, 64, 12);
    ctx.fill();

    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 22px "Cairo", "Tajawal", sans-serif';
    ctx.fillText(options.schoolName, W - STICKER_MARGIN_X - 20, STICKER_MARGIN_TOP + 29);

    ctx.fillStyle = '#E0F2FE';
    ctx.font = '500 15px "Tajawal", sans-serif';
    ctx.fillText(
      `ستيكرات دخول الطالبات (مرتبة: الصف ← الشعبة ← أبجدياً) — ${options.filterLabel}`,
      W - STICKER_MARGIN_X - 20,
      STICKER_MARGIN_TOP + 52
    );

    ctx.direction = 'ltr';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#BAE6FD';
    ctx.font = 'bold 15px "IBM Plex Mono", monospace';
    ctx.fillText(
      `${orderedItems.length} Stickers | ${layout.stickersPerPage}/Page`,
      STICKER_MARGIN_X + 20,
      STICKER_MARGIN_TOP + 40
    );

    const entry = { canvas, ctx };
    pages.push(entry);
    return entry;
  };

  for (let start = 0; start < orderedItems.length; start += layout.stickersPerPage) {
    const pageItems = orderedItems.slice(start, start + layout.stickersPerPage);
    const { ctx } = createPage();
    const startY = STICKER_MARGIN_TOP + STICKER_HEADER_H;

    pageItems.forEach((st, idx) => {
      const rowIdx = Math.floor(idx / layout.columns);
      const colIdxRtl = idx % layout.columns;
      // Draw right-to-left across columns so RTL reading order matches Grade -> Section -> Name
      const colFromLeft = layout.columns - 1 - colIdxRtl;
      const cardX = STICKER_MARGIN_X + colFromLeft * (CARD_W + layout.colGapPx);
      const cardY = startY + rowIdx * (CARD_H + layout.rowGapPx);

      // Dashed cuttable sticker border
      ctx.save();
      ctx.fillStyle = '#FFFFFF';
      drawRoundedRect(ctx, cardX, cardY, CARD_W, CARD_H, 10);
      ctx.fill();
      ctx.setLineDash([6, 4]);
      ctx.strokeStyle = '#64748B';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();

      // Top sticker mini band
      const bandH = isMicro ? 28 : 34;
      ctx.fillStyle = '#F1F5F9';
      drawRoundedRect(ctx, cardX + 6, cardY + 6, CARD_W - 12, bandH, 6);
      ctx.fill();

      // Right cobalt accent tag inside band
      ctx.direction = 'rtl';
      ctx.textAlign = 'right';
      ctx.fillStyle = '#0F4C81';
      ctx.font = isMicro
        ? 'bold 12px "Cairo", "Tajawal", sans-serif'
        : 'bold 13px "Cairo", "Tajawal", sans-serif';
      const gradeSec = truncateTextToWidth(
        ctx,
        `${st.gradeLevel} · ${st.section}`,
        CARD_W - 28
      );
      ctx.fillText(gradeSec, cardX + CARD_W - 14, cardY + (isMicro ? 24 : 28));

      // Student Full Name
      ctx.direction = 'rtl';
      ctx.textAlign = 'right';
      ctx.fillStyle = '#0F172A';
      ctx.font = isMicro
        ? 'bold 16px "Cairo", "Tajawal", sans-serif'
        : isStandard
        ? 'bold 21px "Cairo", "Tajawal", sans-serif'
        : 'bold 18px "Cairo", "Tajawal", sans-serif';
      const nameY = cardY + (isMicro ? 60 : 72);
      const safeName = truncateTextToWidth(ctx, st.fullName, CARD_W - 26);
      ctx.fillText(safeName, cardX + CARD_W - 13, nameY);

      // Subtle dashed separator
      const divY = cardY + (isMicro ? 74 : 88);
      ctx.save();
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(cardX + 12, divY);
      ctx.lineTo(cardX + CARD_W - 12, divY);
      ctx.stroke();
      ctx.restore();

      // Credential Boxes
      const row1Y = cardY + (isMicro ? 106 : 126);
      const row2Y = cardY + (isMicro ? 148 : 178);
      const labelFont = isMicro
        ? 'bold 13px "Tajawal", sans-serif'
        : isStandard
        ? 'bold 16px "Tajawal", sans-serif'
        : 'bold 14px "Tajawal", sans-serif';
      const valueFont = isMicro
        ? 'bold 15px "IBM Plex Mono", monospace'
        : isStandard
        ? 'bold 19px "IBM Plex Mono", monospace'
        : 'bold 16px "IBM Plex Mono", monospace';

      // Username row
      ctx.direction = 'rtl';
      ctx.textAlign = 'right';
      ctx.fillStyle = '#475569';
      ctx.font = labelFont;
      ctx.fillText('اليوزر:', cardX + CARD_W - 13, row1Y);

      ctx.direction = 'ltr';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#0F4C81';
      ctx.font = valueFont;
      const safeUser = truncateTextToWidth(
        ctx,
        st.username ?? 'يتطلب تجديداً',
        CARD_W - (isMicro ? 85 : 105)
      );
      ctx.fillText(safeUser, cardX + 13, row1Y);

      // Password row
      ctx.direction = 'rtl';
      ctx.textAlign = 'right';
      ctx.fillStyle = '#475569';
      ctx.font = labelFont;
      ctx.fillText('الرمز:', cardX + CARD_W - 13, row2Y);

      ctx.direction = 'ltr';
      ctx.textAlign = 'left';
      ctx.fillStyle = st.password ? '#047857' : '#B45309';
      ctx.font = valueFont;
      const pwDisplay = st.password
        ? options.showPasswords
          ? st.password
          : '••••••••'
        : 'يتطلب تجديداً';
      ctx.fillText(
        truncateTextToWidth(ctx, pwDisplay, CARD_W - (isMicro ? 85 : 105)),
        cardX + 13,
        row2Y
      );

      // Tiny portal footer line on taller cards (12 & 18 per page)
      if (!isMicro) {
        ctx.direction = 'rtl';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#94A3B8';
        ctx.font = '500 11px "Tajawal", sans-serif';
        ctx.fillText('بوابة المتفوقات الإلكترونية', cardX + CARD_W / 2, cardY + CARD_H - 14);
      }
    });
  }

  const jpegPages: JpegPdfPage[] = pages.map((p, idx) => {
    p.ctx.direction = 'rtl';
    p.ctx.textAlign = 'center';
    p.ctx.fillStyle = '#64748B';
    p.ctx.font = '500 14px "Tajawal", sans-serif';
    p.ctx.fillText(
      `صفحة ${idx + 1} من ${pages.length} — ${options.schoolName} (${layout.label})`,
      W / 2,
      H - 14
    );
    const dataUrl = p.canvas.toDataURL('image/jpeg', 0.92);
    return {
      jpegBytes: dataUrlToUint8Array(dataUrl),
      widthPx: W,
      heightPx: H,
    };
  });

  const pdfBytes = buildPdfFromJpegPages(jpegPages);
  const copy = new Uint8Array(pdfBytes.byteLength);
  copy.set(pdfBytes);
  return new Blob([copy.buffer], { type: 'application/pdf' });
}

export async function downloadCredentialsPdf(
  groups: CredentialGroupForPrint[],
  options: {
    schoolName: string;
    filterLabel: string;
    totalCount: number;
    showPasswords: boolean;
    stickerDensity?: StickerDensity;
  }
): Promise<void> {
  const blob = await renderCredentialsToPdfBlob(groups, options);
  await saveOrShareDownload({
    fileName: `mutafawiqat_stickers_${new Date().toISOString().slice(0, 10)}.pdf`,
    mimeType: 'application/pdf',
    data: blob,
  });
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export async function downloadPrintableCredentialsHtml(
  groups: CredentialGroupForPrint[],
  options: {
    schoolName: string;
    filterLabel: string;
    totalCount: number;
    showPasswords: boolean;
    stickerDensity?: StickerDensity;
  }
): Promise<void> {
  const layout = getStickerLayoutSpec(options.stickerDensity ?? 'compact_18');
  const orderedItems = sortStudentsByGradeSectionName(
    groups.flatMap((g) => g.items)
  );

  const pagesHtml: string[] = [];
  for (let start = 0; start < orderedItems.length; start += layout.stickersPerPage) {
    const chunk = orderedItems.slice(start, start + layout.stickersPerPage);
    const cards = chunk
      .map((st) => {
        const pw = st.password
          ? options.showPasswords
            ? st.password
            : '••••••••'
          : 'يتطلب تجديداً';
        return `<div class="sticker ${layout.density}">
          <div class="band">${escapeHtml(st.gradeLevel)} · ${escapeHtml(st.section)}</div>
          <div class="name">${escapeHtml(st.fullName)}</div>
          <div class="row"><span>اليوزر:</span><strong dir="ltr">${escapeHtml(st.username ?? 'يتطلب تجديداً')}</strong></div>
          <div class="row"><span>الرمز:</span><strong dir="ltr" class="pw">${escapeHtml(pw)}</strong></div>
        </div>`;
      })
      .join('');
    pagesHtml.push(`<section class="sheet">
      <div class="hdr">
        <div>
          <h1>${escapeHtml(options.schoolName)}</h1>
          <div class="sub">ستيكرات دخول الطالبات (الصف ← الشعبة ← أبجدياً) — ${escapeHtml(options.filterLabel)}</div>
        </div>
        <div class="meta-r">${orderedItems.length} طالبة · ${layout.stickersPerPage} ستيكر/صفحة</div>
      </div>
      <div class="grid cols-${layout.columns}">${cards}</div>
    </section>`);
  }

  const html = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=5.0, user-scalable=yes" />
<title>${escapeHtml(options.schoolName)} — ستيكرات الدخول</title>
<style>
  @page { size: A4 portrait; margin: 7mm; }
  * { box-sizing: border-box; }
  html, body { height: auto; margin: 0; padding: 0; }
  body { font-family: Tahoma, Arial, sans-serif; padding: 12px; background: #f1f5f9; color: #0f172a; -webkit-text-size-adjust: 100%; }
  .toolbar { position: sticky; top: 8px; z-index: 20; margin-bottom: 12px; padding: 10px 12px; border-radius: 12px; background: rgba(255,255,255,0.96); border: 1px solid #cbd5e1; box-shadow: 0 4px 16px rgba(15,23,42,0.08); display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
  .toolbar-group { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
  .btn { background: #0f4c81; color: #fff; border: 0; padding: 9px 14px; border-radius: 8px; font-size: 13px; font-weight: bold; cursor: pointer; }
  .btn-sec { background: #fff; color: #0f172a; border: 1px solid #cbd5e1; padding: 8px 12px; border-radius: 8px; font-size: 12px; font-weight: bold; cursor: pointer; }
  .btn-sec.active { background: #e0f2fe; border-color: #0f4c81; color: #0f4c81; }
  .zoom-badge { min-width: 52px; text-align: center; font-family: monospace; font-size: 12px; font-weight: bold; color: #0f4c81; }
  .viewport { overflow: auto; -webkit-overflow-scrolling: touch; padding-bottom: 24px; }
  .sheets-wrap { transform-origin: top right; transition: transform 0.12s ease; }
  body.a4-mode .sheets-wrap { width: 780px; }
  .sheet { break-after: page; page-break-after: always; margin: 0 auto 16px; max-width: 980px; background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 12px; }
  .sheet:last-child { break-after: auto; page-break-after: auto; }
  .hdr { background: #0f4c81; color: #fff; padding: 8px 12px; border-radius: 8px; margin-bottom: 8px; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 6px; }
  .hdr h1 { margin: 0; font-size: 13px; }
  .sub { font-size: 10.5px; color: #e0f2fe; margin-top: 2px; }
  .meta-r { font-size: 10.5px; font-family: monospace; color: #bae6fd; }
  .grid { display: grid; gap: 7px; }
  .cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .cols-3 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  @media (max-width: 310px) {
    .cols-2, .cols-3 { grid-template-columns: 1fr; }
  }
  @media (min-width: 680px) {
    .cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .cols-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  }
  body.a4-mode .cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  body.a4-mode .cols-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .sticker { border: 1.5px dashed #64748b; border-radius: 8px; padding: 7px 9px; break-inside: avoid; page-break-inside: avoid; background: #fff; min-width: 0; }
  .sticker.micro_24 { padding: 5px 7px; }
  .band { background: #f1f5f9; color: #0f4c81; font-size: 10.5px; font-weight: bold; padding: 2.5px 6px; border-radius: 4px; margin-bottom: 4px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .name { font-weight: bold; font-size: 12.5px; margin-bottom: 4px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .sticker.micro_24 .name { font-size: 11.5px; margin-bottom: 3px; }
  .row { display: flex; justify-content: space-between; gap: 6px; font-size: 11px; padding-top: 3px; border-top: 1px dashed #cbd5e1; }
  .row strong { font-family: monospace; color: #0f4c81; direction: ltr; overflow: hidden; text-overflow: ellipsis; }
  .row strong.pw { color: #047857; }
  @media print {
    .toolbar { display: none !important; }
    html, body { width: 100% !important; height: auto !important; margin: 0 !important; padding: 0 !important; background: #fff !important; overflow: visible !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .viewport { overflow: visible !important; padding: 0 !important; }
    .sheets-wrap { transform: none !important; width: auto !important; }
    .sheet { margin: 0 !important; border: 0 !important; padding: 0 !important; max-width: none !important; border-radius: 0 !important; break-after: page; page-break-after: always; }
    .sheet:last-child { break-after: auto; page-break-after: auto; }
    .hdr { padding: 6px 10px !important; margin-bottom: 6px !important; }
    .grid { gap: 5px !important; }
    .cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; }
    .cols-3 { grid-template-columns: repeat(3, minmax(0, 1fr)) !important; }
    .sticker { padding: 5px 7px !important; }
    .sticker.micro_24 { padding: 4px 6px !important; }
    .band { font-size: 9.5px !important; padding: 2px 5px !important; margin-bottom: 3px !important; }
    .name { font-size: 11px !important; margin-bottom: 3px !important; }
    .row { font-size: 10px !important; padding-top: 2px !important; }
  }
</style>
</head>
<body>
  <div class="toolbar">
    <div class="toolbar-group">
      <button class="btn" type="button" onclick="window.print()">طباعة الستيكرات / حفظ PDF</button>
      <button class="btn-sec" id="modeBtn" type="button" onclick="toggleMode()">عرض A4 كامل</button>
    </div>
    <div class="toolbar-group">
      <button class="btn-sec" type="button" onclick="setZoom(currentZoom - 0.15)">تصغير -</button>
      <button class="btn-sec zoom-badge" id="zoomLabel" type="button" onclick="setZoom(1)">100%</button>
      <button class="btn-sec" type="button" onclick="setZoom(currentZoom + 0.15)">تكبير +</button>
      <button class="btn-sec" type="button" onclick="fitToScreen()">ملاءمة الشاشة</button>
    </div>
  </div>
  <div class="viewport" id="viewport">
    <div class="sheets-wrap" id="sheetsWrap">
      ${pagesHtml.join('')}
    </div>
  </div>
  <script>
    var currentZoom = 1;
    var wrap = document.getElementById('sheetsWrap');
    var label = document.getElementById('zoomLabel');
    var modeBtn = document.getElementById('modeBtn');
    function setZoom(next) {
      currentZoom = Math.min(2.2, Math.max(0.45, Math.round(next * 100) / 100));
      wrap.style.transform = currentZoom === 1 ? '' : 'scale(' + currentZoom + ')';
      label.textContent = Math.round(currentZoom * 100) + '%';
    }
    function toggleMode() {
      var isA4 = document.body.classList.toggle('a4-mode');
      modeBtn.classList.toggle('active', isA4);
      modeBtn.textContent = isA4 ? 'عرض متجاوب' : 'عرض A4 كامل';
      if (isA4) fitToScreen();
      else setZoom(1);
    }
    function fitToScreen() {
      var vw = Math.max(280, document.documentElement.clientWidth - 28);
      if (document.body.classList.contains('a4-mode')) {
        setZoom(Math.min(1, vw / 794));
      } else {
        setZoom(1);
      }
    }
    var pinchStartDist = 0;
    var pinchStartZoom = 1;
    var vp = document.getElementById('viewport');
    vp.addEventListener('touchstart', function (e) {
      if (e.touches && e.touches.length === 2) {
        var dx = e.touches[0].clientX - e.touches[1].clientX;
        var dy = e.touches[0].clientY - e.touches[1].clientY;
        pinchStartDist = Math.hypot(dx, dy);
        pinchStartZoom = currentZoom;
      }
    }, { passive: true });
    vp.addEventListener('touchmove', function (e) {
      if (e.touches && e.touches.length === 2 && pinchStartDist > 10) {
        var dx = e.touches[0].clientX - e.touches[1].clientX;
        var dy = e.touches[0].clientY - e.touches[1].clientY;
        var dist = Math.hypot(dx, dy);
        setZoom(pinchStartZoom * (dist / pinchStartDist));
      }
    }, { passive: true });
  </script>
</body>
</html>`;

  await saveOrShareDownload({
    fileName: `mutafawiqat_stickers_${new Date().toISOString().slice(0, 10)}.html`,
    mimeType: 'text/html;charset=utf-8',
    data: '\uFEFF' + html,
  });
}
