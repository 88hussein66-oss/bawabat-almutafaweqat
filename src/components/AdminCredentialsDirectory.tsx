import React, { useCallback, useMemo, useRef, useState } from 'react';
import ExcelJS from 'exceljs';
import {
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileDown,
  FileSpreadsheet,
  KeyRound,
  Lock,
  Maximize2,
  Printer,
  RotateCcw,
  Search,
  Sparkles,
  Upload,
  UserPlus,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  createSingleStudentFirestore,
  createStudentsBulkFirestore,
  parseXlsxFileToRows,
  regenerateStudentCredentialsFirestore,
} from '../services/firestoreSchool';
import {
  downloadCredentialsPdf,
  downloadPrintableCredentialsHtml,
  getStickerLayoutSpec,
  type StickerDensity,
} from '../utils/credentialsPdf';
import { saveOrShareDownload } from '../utils/nativeDownload';
import {
  CANONICAL_SCHOOL_NAME,
  compareArabicText,
  compareGrades,
  groupStudentsByGradeAndSection,
  parseStudentImportRowsFromText,
  sanitizeUserFacingErrorMessage,
  sortStudentsByGradeSectionName,
  type StudentCredentialDirectoryItem,
} from '../utils/schoolLogic';
import { SchoolCrest } from './SchoolCrest';

interface AdminCredentialsDirectoryProps {
  items: StudentCredentialDirectoryItem[];
  loading?: boolean;
}

const DEFAULT_GRADE_OPTIONS = [
  'الأول المتوسط',
  'الثاني المتوسط',
  'الثالث المتوسط',
  'الرابع العلمي',
  'الرابع الأدبي',
  'الخامس العلمي',
  'الخامس الأدبي',
  'السادس العلمي',
  'السادس الأدبي',
];

export const AdminCredentialsDirectory: React.FC<AdminCredentialsDirectoryProps> = ({
  items: liveItems,
  loading = false,
}) => {
  const items = useMemo(() => sortStudentsByGradeSectionName(liveItems), [liveItems]);
  const [status, setStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [gradeFilter, setGradeFilter] = useState('all');
  const [sectionFilter, setSectionFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showPasswords, setShowPasswords] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [regeneratingId, setRegeneratingId] = useState<string | null>(null);

  // Import Excel/CSV or Manual bulk names
  const [importMode, setImportMode] = useState<'excel' | 'manual_list' | 'single'>('excel');
  const [defaultGrade, setDefaultGrade] = useState('الثاني المتوسط');
  const [defaultSection, setDefaultSection] = useState('شعبة أ');
  const [excelFile, setExcelFile] = useState<File | null>(null);
  const excelInputRef = useRef<HTMLInputElement | null>(null);
  const [manualBulkText, setManualBulkText] = useState('');
  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState<{ done: number; total: number } | null>(null);

  // Single auto-generate creation
  const [singleName, setSingleName] = useState('');
  const [singleGrade, setSingleGrade] = useState('الثاني المتوسط');
  const [singleSection, setSingleSection] = useState('شعبة أ');
  const [creatingSingle, setCreatingSingle] = useState(false);

  // Highlight recently generated items
  const [latestGenerated, setLatestGenerated] = useState<StudentCredentialDirectoryItem[]>([]);
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [stickerDensity, setStickerDensity] = useState<StickerDensity>('compact_18');
  const [exportingPdf, setExportingPdf] = useState(false);
  const [printTip, setPrintTip] = useState<string | null>(null);
  const [previewZoom, setPreviewZoom] = useState<number>(1);
  const [previewMode, setPreviewMode] = useState<'responsive' | 'a4'>('responsive');
  const previewViewportRef = useRef<HTMLDivElement | null>(null);
  const pinchStartRef = useRef<{ dist: number; zoom: number } | null>(null);

  const gradeOptions = useMemo(() => {
    const set = new Set<string>();
    for (const item of items) if (item.gradeLevel) set.add(item.gradeLevel);
    return Array.from(set).sort(compareGrades);
  }, [items]);

  const sectionOptions = useMemo(() => {
    const set = new Set<string>();
    for (const item of items) {
      if ((gradeFilter === 'all' || item.gradeLevel === gradeFilter) && item.section) {
        set.add(item.section);
      }
    }
    return Array.from(set).sort(compareArabicText);
  }, [items, gradeFilter]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = items.filter((item) => {
      if (gradeFilter !== 'all' && item.gradeLevel !== gradeFilter) return false;
      if (sectionFilter !== 'all' && item.section !== sectionFilter) return false;
      if (!q) return true;
      return (
        item.fullName.toLowerCase().includes(q) ||
        item.gradeLevel.toLowerCase().includes(q) ||
        item.section.toLowerCase().includes(q) ||
        (item.username ?? '').toLowerCase().includes(q)
      );
    });
    return sortStudentsByGradeSectionName(filtered);
  }, [items, gradeFilter, sectionFilter, searchQuery]);

  const groupedByGrade = useMemo(() => {
    return groupStudentsByGradeAndSection(filteredItems);
  }, [filteredItems]);

  const stickerLayout = useMemo(() => getStickerLayoutSpec(stickerDensity), [stickerDensity]);

  const stickerPages = useMemo(() => {
    const pages: StudentCredentialDirectoryItem[][] = [];
    for (let i = 0; i < filteredItems.length; i += stickerLayout.stickersPerPage) {
      pages.push(filteredItems.slice(i, i + stickerLayout.stickersPerPage));
    }
    return pages;
  }, [filteredItems, stickerLayout.stickersPerPage]);

  const handleDownloadSampleXlsx = async () => {
    setStatus(null);
    try {
      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet('أسماء الطالبات', {
        views: [{ rightToLeft: true }],
      });
      sheet.columns = [
        { header: 'الاسم الكامل', key: 'fullName', width: 30 },
        { header: 'الصف الدراسي', key: 'gradeLevel', width: 24 },
        { header: 'الشعبة', key: 'section', width: 16 },
      ];
      sheet.addRows([
        { fullName: 'زينب علي حسن', gradeLevel: 'الثاني المتوسط', section: 'شعبة أ' },
        { fullName: 'مريم كريم عباس', gradeLevel: 'الثاني المتوسط', section: 'شعبة ب' },
        { fullName: 'نور الهدى صباح', gradeLevel: 'الثالث المتوسط', section: 'شعبة أ' },
      ]);
      const headerRow = sheet.getRow(1);
      headerRow.font = { bold: true };
      const buffer = await workbook.xlsx.writeBuffer();
      const bytes = new Uint8Array(buffer as ArrayBuffer);
      await saveOrShareDownload({
        fileName: 'students_import_template.xlsx',
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        data: bytes,
      });
      setStatus({
        type: 'ok',
        text: 'تم تجهيز نموذج ملف الإكسل (.xlsx) بنجاح.',
      });
    } catch (err) {
      setStatus({
        type: 'err',
        text: sanitizeUserFacingErrorMessage(err, 'تعذر تنزيل نموذج ملف الإكسل.'),
      });
    }
  };

  const handleDownloadSampleCsv = async () => {
    setStatus(null);
    try {
      const csvContent =
        '\uFEFFالاسم الكامل,الصف الدراسي,الشعبة\n' +
        'زينب علي حسن,الثاني المتوسط,شعبة أ\n' +
        'مريم كريم عباس,الثاني المتوسط,شعبة ب\n' +
        'نور الهدى صباح,الثالث المتوسط,شعبة أ\n';
      await saveOrShareDownload({
        fileName: 'students_import_template.csv',
        mimeType: 'text/csv;charset=utf-8;',
        data: csvContent,
      });
      setStatus({
        type: 'ok',
        text: 'تم تجهيز نموذج CSV بنجاح.',
      });
    } catch (err) {
      setStatus({
        type: 'err',
        text: sanitizeUserFacingErrorMessage(err, 'تعذر تنزيل نموذج CSV.'),
      });
    }
  };

  const handleExcelImport = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus(null);
    if (!excelFile) {
      setStatus({ type: 'err', text: 'يرجى اختيار ملف إكسل (.xlsx) أو ملف CSV أولاً.' });
      return;
    }

    setImporting(true);
    setImportProgress(null);
    try {
      const rows = await parseXlsxFileToRows(
        excelFile,
        defaultGrade.trim() || 'الثاني المتوسط',
        defaultSection.trim() || 'شعبة أ'
      );
      if (rows.length === 0) {
        setStatus({ type: 'err', text: 'لم يتم العثور على أسماء طالبات صالحة داخل الملف.' });
        return;
      }
      setImportProgress({ done: 0, total: rows.length });
      const created = await createStudentsBulkFirestore({
        rows,
        existingUsernames: items.map((i) => i.username ?? '').filter(Boolean),
        onProgress: (done, total) => setImportProgress({ done, total }),
      });
      setLatestGenerated(sortStudentsByGradeSectionName(created));
      setExcelFile(null);
      if (excelInputRef.current) excelInputRef.current.value = '';
      setStatus({
        type: 'ok',
        text: `تم استيراد ${created.length} حساب طالبة وإرسالها للسحابة فورياً (مرتبة حسب الصف والشعبة والأسماء الأبجدية) بنجاح.`,
      });
    } catch (err) {
      setStatus({
        type: 'err',
        text: sanitizeUserFacingErrorMessage(err, 'تعذر استيراد ملف الإكسل.'),
      });
    } finally {
      setImporting(false);
      setImportProgress(null);
    }
  };

  const handleManualBulkImport = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus(null);
    if (!manualBulkText.trim()) {
      setStatus({ type: 'err', text: 'يرجى كتابة أو لصق أسماء الطالبات (اسم في كل سطر).' });
      return;
    }

    setImporting(true);
    setImportProgress(null);
    try {
      const rows = parseStudentImportRowsFromText(
        manualBulkText,
        defaultGrade.trim() || 'الثاني المتوسط',
        defaultSection.trim() || 'شعبة أ'
      );
      if (rows.length === 0) {
        setStatus({ type: 'err', text: 'لم يتم العثور على أسماء صالحة في النص المدخل.' });
        return;
      }
      setImportProgress({ done: 0, total: rows.length });
      const created = await createStudentsBulkFirestore({
        rows,
        existingUsernames: items.map((i) => i.username ?? '').filter(Boolean),
        onProgress: (done, total) => setImportProgress({ done, total }),
      });
      setLatestGenerated(sortStudentsByGradeSectionName(created));
      setManualBulkText('');
      setStatus({
        type: 'ok',
        text: `تم إنشاء ${created.length} حساباً وإرسالها مباشرة للسحابة بدون الحاجة لأي نشر يدوي.`,
      });
    } catch (err) {
      setStatus({
        type: 'err',
        text: sanitizeUserFacingErrorMessage(err, 'تعذر توليد الحسابات من القائمة.'),
      });
    } finally {
      setImporting(false);
      setImportProgress(null);
    }
  };

  const handleSingleAutoCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus(null);
    if (singleName.trim().length < 2) {
      setStatus({ type: 'err', text: 'يرجى كتابة اسم الطالبة الكامل (حرفان على الأقل).' });
      return;
    }
    if (singleGrade.trim().length < 2) {
      setStatus({ type: 'err', text: 'يرجى تحديد الصف الدراسي.' });
      return;
    }

    setCreatingSingle(true);
    try {
      const res = await createSingleStudentFirestore({
        fullName: singleName.trim(),
        gradeLevel: singleGrade.trim(),
        section: singleSection.trim() || 'شعبة أ',
        existingUsernames: items.map((i) => i.username ?? '').filter(Boolean),
      });
      setLatestGenerated([
        {
          studentId: res.student.id,
          fullName: res.student.fullName,
          gradeLevel: res.student.gradeLevel,
          section: res.student.section,
          username: res.username,
          password: res.password,
          vaultStatus: 'available',
          messagingBlocked: Boolean(res.student.messagingBlocked),
          avatarUrl: res.student.avatarUrl ?? null,
          updatedAt: res.student.updatedAt,
        },
      ]);
      setSingleName('');
      setStatus({
        type: 'ok',
        text: `تم إنشاء حساب "${res.student.fullName}" وتفعيل رمز الدخول مباشرة على السحابة.`,
      });
    } catch (err) {
      setStatus({
        type: 'err',
        text: sanitizeUserFacingErrorMessage(err, 'تعذر إنشاء الحساب التلقائي.'),
      });
    } finally {
      setCreatingSingle(false);
    }
  };

  const handleRegenerate = async (studentId: string, fullName: string) => {
    setRegeneratingId(studentId);
    setStatus(null);
    try {
      await regenerateStudentCredentialsFirestore(studentId);
      setStatus({
        type: 'ok',
        text: `تم توليد رمز دخول جديد ومحدث سحابياً لحساب "${fullName}".`,
      });
    } catch (err) {
      setStatus({
        type: 'err',
        text: sanitizeUserFacingErrorMessage(err, 'تعذر تجديد بيانات الدخول.'),
      });
    } finally {
      setRegeneratingId(null);
    }
  };

  const handleCopyOne = async (item: StudentCredentialDirectoryItem) => {
    if (!item.username || !item.password) return;
    const text = `${CANONICAL_SCHOOL_NAME}\nالطالبة: ${item.fullName} (${item.gradeLevel} - ${item.section})\nاسم المستخدم: ${item.username}\nكلمة المرور: ${item.password}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(item.studentId);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const clampPreviewZoom = useCallback((val: number) => {
    const rounded = Math.round(val * 100) / 100;
    return Math.min(2.2, Math.max(0.45, rounded));
  }, []);

  const handleFitPreviewToScreen = useCallback(
    (targetMode: 'responsive' | 'a4' = previewMode) => {
      if (targetMode === 'responsive') {
        setPreviewZoom(1);
        return;
      }
      const vw = previewViewportRef.current?.clientWidth ?? (typeof window !== 'undefined' ? window.innerWidth : 794);
      const fitScale = Math.min(1, Math.max(0.45, (vw - 24) / 794));
      setPreviewZoom(clampPreviewZoom(fitScale));
    },
    [clampPreviewZoom, previewMode]
  );

  const handleTogglePreviewMode = useCallback(() => {
    setPreviewMode((prev) => {
      const next = prev === 'responsive' ? 'a4' : 'responsive';
      if (next === 'a4') {
        const vw = previewViewportRef.current?.clientWidth ?? (typeof window !== 'undefined' ? window.innerWidth : 794);
        setPreviewZoom(clampPreviewZoom(Math.min(1, Math.max(0.45, (vw - 24) / 794))));
      } else {
        setPreviewZoom(1);
      }
      return next;
    });
  }, [clampPreviewZoom]);

  const handleOpenPrintPreview = (specificGrade?: string) => {
    setPrintTip(null);
    if (specificGrade) {
      setGradeFilter(specificGrade);
      setSectionFilter('all');
    }
    setPreviewMode('responsive');
    setPreviewZoom(1);
    setShowPrintModal(true);
  };

  const handleNativePrint = () => {
    setPrintTip(null);
    let isEmbedded = false;
    try {
      isEmbedded = window.self !== window.top;
    } catch {
      isEmbedded = true;
    }
    try {
      window.focus();
      window.print();
      if (isEmbedded) {
        setPrintTip(
          'في حال منع المتصفح نافذة الطابعة داخل إطار المعاينة، اضغطي «حفظ كملف PDF» أو «تنزيل ورقة للطباعة» لطباعتها مباشرة من جهازك.'
        );
      }
    } catch {
      setPrintTip(
        'تعذر فتح الطابعة داخل هذا الإطار؛ يمكنك حفظ الملف مباشرة بصيغة PDF عبر الزر المجاور.'
      );
    }
  };

  const handleSavePdf = async (specificGrade?: string) => {
    setStatus(null);
    setExportingPdf(true);
    try {
      const targetItems = specificGrade
        ? items.filter((it) => it.gradeLevel === specificGrade)
        : filteredItems;
      const targetGroups = groupStudentsByGradeAndSection(targetItems);
      if (targetGroups.length === 0) {
        setStatus({ type: 'err', text: 'لا توجد حسابات لتصديرها كملف PDF.' });
        return;
      }
      const filterLabel = specificGrade
        ? specificGrade
        : gradeFilter === 'all'
        ? 'جميع الصفوف'
        : gradeFilter;

      await downloadCredentialsPdf(targetGroups, {
        schoolName: CANONICAL_SCHOOL_NAME,
        filterLabel,
        totalCount: targetItems.length,
        showPasswords,
        stickerDensity,
      });
      setStatus({
        type: 'ok',
        text: `تم إنشاء وتنزيل ملف PDF (${targetItems.length} ستيكر بمعدل ${stickerLayout.stickersPerPage} ستيكر/صفحة) بنجاح.`,
      });
    } catch (err) {
      setStatus({
        type: 'err',
        text: sanitizeUserFacingErrorMessage(err, 'تعذر إنشاء ملف PDF.'),
      });
    } finally {
      setExportingPdf(false);
    }
  };

  const handleSavePrintableHtml = async () => {
    setStatus(null);
    try {
      await downloadPrintableCredentialsHtml(groupedByGrade, {
        schoolName: CANONICAL_SCHOOL_NAME,
        filterLabel: gradeFilter === 'all' ? 'جميع الصفوف' : gradeFilter,
        totalCount: filteredItems.length,
        showPasswords,
        stickerDensity,
      });
    } catch (err) {
      setStatus({
        type: 'err',
        text: sanitizeUserFacingErrorMessage(err, 'تعذر تنزيل صفحة الطباعة.'),
      });
    }
  };

  const inputClass =
    'w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-[#0F4C81] focus:outline-none';

  return (
    <>
      {/* SCREEN UI (hidden during @media print) */}
      <div className="space-y-6 print:hidden">
        {/* Online Encryption Security Notice + Print Bar */}
        <section className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-2xl bg-sky-50 dark:bg-sky-950/60 text-[#0F4C81] dark:text-sky-400 flex items-center justify-center shrink-0 border border-sky-100 dark:border-sky-900">
                <Lock className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-slate-100">
                  سجل يوزرات الصفوف والاستيراد من إكسل
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                  يتم ترتيب الحسابات تلقائياً حسب الصف ← الشعبة ← الأسماء الأبجدية، وتشفيرها أونلاين داخل الخادم مع طباعة عدة ستيكرات في كل صفحة A4.
                </p>
              </div>
            </div>

            <div className="w-full sm:w-auto flex flex-wrap items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => setShowPasswords((v) => !v)}
                className="min-h-[40px] px-3 sm:px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
              >
                {showPasswords ? <EyeOff className="w-4 h-4 shrink-0" /> : <Eye className="w-4 h-4 shrink-0" />}
                <span>{showPasswords ? 'إخفاء كلمات السر' : 'إظهار كلمات السر'}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleSavePdf()}
                disabled={filteredItems.length === 0 || exportingPdf}
                className="min-h-[40px] px-3 sm:px-4 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 text-xs font-bold hover:bg-emerald-100 dark:hover:bg-emerald-900/50 disabled:opacity-50 inline-flex items-center gap-1.5 sm:gap-2 cursor-pointer"
              >
                <FileDown className="w-4 h-4 shrink-0" />
                <span>{exportingPdf ? 'جاري إنشاء PDF...' : 'حفظ كملف PDF'}</span>
              </button>

              <button
                type="button"
                onClick={() => handleOpenPrintPreview()}
                disabled={filteredItems.length === 0}
                className="min-h-[40px] px-3.5 sm:px-4 rounded-xl bg-[#0F4C81] text-white text-xs font-bold hover:bg-[#0c3e6a] disabled:opacity-50 inline-flex items-center gap-1.5 sm:gap-2 cursor-pointer max-w-full"
              >
                <Printer className="w-4 h-4 shrink-0" />
                <span className="truncate">
                  {gradeFilter === 'all'
                    ? `طباعة جميع اليوزرات (${filteredItems.length})`
                    : `طباعة يوزرات ${gradeFilter} (${filteredItems.length})`}
                </span>
              </button>
            </div>
          </div>

          {/* Bulk Import / Auto-Create Tabs */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-4">
            <div className="grid grid-cols-1 sm:inline-flex sm:flex-wrap p-1 rounded-xl bg-slate-100 dark:bg-slate-800 gap-1 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setImportMode('excel')}
                className={`min-h-[38px] px-3 rounded-lg text-xs font-bold inline-flex items-center justify-center sm:justify-start gap-1.5 cursor-pointer ${
                  importMode === 'excel'
                    ? 'bg-white dark:bg-slate-900 text-[#0F4C81] dark:text-sky-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <FileSpreadsheet className="w-4 h-4 shrink-0" />
                <span>رفع ملف إكسل (Excel / CSV)</span>
              </button>
              <button
                type="button"
                onClick={() => setImportMode('manual_list')}
                className={`min-h-[38px] px-3 rounded-lg text-xs font-bold inline-flex items-center justify-center sm:justify-start gap-1.5 cursor-pointer ${
                  importMode === 'manual_list'
                    ? 'bg-white dark:bg-slate-900 text-[#0F4C81] dark:text-sky-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Sparkles className="w-4 h-4 shrink-0" />
                <span>إنشاء قائمة أسماء يدوياً</span>
              </button>
              <button
                type="button"
                onClick={() => setImportMode('single')}
                className={`min-h-[38px] px-3 rounded-lg text-xs font-bold inline-flex items-center justify-center sm:justify-start gap-1.5 cursor-pointer ${
                  importMode === 'single'
                    ? 'bg-white dark:bg-slate-900 text-[#0F4C81] dark:text-sky-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <UserPlus className="w-4 h-4 shrink-0" />
                <span>طالبة واحدة (توليد تلقائي)</span>
              </button>
            </div>

            {importMode === 'excel' && (
              <form onSubmit={handleExcelImport} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="cred-excel-file"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      ملف الإكسل (.xlsx أو .csv) يحتوي على أسماء الطالبات
                    </label>
                    <input
                      ref={excelInputRef}
                      id="cred-excel-file"
                      type="file"
                      accept=".xlsx,.csv,.txt,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv,text/comma-separated-values,text/plain,application/csv,application/octet-stream"
                      onChange={(e) => setExcelFile(e.target.files?.[0] ?? null)}
                      className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 file:ml-3 file:rounded-lg file:border-0 file:bg-sky-50 dark:file:bg-sky-950 file:px-3 file:py-1 file:text-xs file:font-bold file:text-[#0F4C81] dark:file:text-sky-300 cursor-pointer"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="cred-default-grade"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      الصف الافتراضي (عند خلو عمود الصف)
                    </label>
                    <input
                      id="cred-default-grade"
                      type="text"
                      value={defaultGrade}
                      onChange={(e) => setDefaultGrade(e.target.value)}
                      placeholder="الثاني المتوسط"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="cred-default-section"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      الشعبة الافتراضية
                    </label>
                    <input
                      id="cred-default-section"
                      type="text"
                      value={defaultSection}
                      onChange={(e) => setDefaultSection(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {DEFAULT_GRADE_OPTIONS.map((g) => (
                    <button
                      key={`excel-grade-chip-${g}`}
                      type="button"
                      onClick={() => setDefaultGrade(g)}
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold transition cursor-pointer ${
                        defaultGrade.trim() === g
                          ? 'border-[#0F4C81] bg-sky-50 dark:bg-sky-950/60 text-[#0F4C81] dark:text-sky-300'
                          : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      {g}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleDownloadSampleXlsx()}
                      className="min-h-[38px] px-3 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/80 dark:bg-emerald-950/40 text-xs font-bold text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <FileSpreadsheet className="w-4 h-4" />
                      <span>تنزيل نموذج إكسل (.xlsx)</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleDownloadSampleCsv()}
                      className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      <span>نموذج CSV</span>
                    </button>
                  </div>

                  <button
                    type="submit"
                    disabled={importing}
                    className="w-full sm:w-auto min-h-[42px] px-5 rounded-xl bg-[#0F4C81] text-white text-xs sm:text-sm font-bold hover:bg-[#0c3e6a] disabled:opacity-60 inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Upload className="w-4 h-4 shrink-0" />
                    <span>
                      {importing
                        ? importProgress && importProgress.total > 0
                          ? `جاري استيراد (${importProgress.done} / ${importProgress.total})...`
                          : 'جاري الاستيراد والتوليد...'
                        : 'استيراد وتوليد اليوزرات وكلمات السر'}
                    </span>
                  </button>
                </div>
              </form>
            )}

            {importMode === 'manual_list' && (
              <form onSubmit={handleManualBulkImport} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="cred-manual-grade"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      الصف الافتراضي
                    </label>
                    <input
                      id="cred-manual-grade"
                      type="text"
                      value={defaultGrade}
                      onChange={(e) => setDefaultGrade(e.target.value)}
                      placeholder="الثاني المتوسط"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="cred-manual-section"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      الشعبة الافتراضية
                    </label>
                    <input
                      id="cred-manual-section"
                      type="text"
                      value={defaultSection}
                      onChange={(e) => setDefaultSection(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {DEFAULT_GRADE_OPTIONS.map((g) => (
                    <button
                      key={`manual-grade-chip-${g}`}
                      type="button"
                      onClick={() => setDefaultGrade(g)}
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold transition cursor-pointer ${
                        defaultGrade.trim() === g
                          ? 'border-[#0F4C81] bg-sky-50 dark:bg-sky-950/60 text-[#0F4C81] dark:text-sky-300'
                          : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      {g}
                    </button>
                  ))}
                </div>
                <div>
                  <label
                    htmlFor="cred-manual-names"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    أسماء الطالبات (اسم في كل سطر، أو بصيغة: الاسم الكامل، الصف، الشعبة)
                  </label>
                  <textarea
                    id="cred-manual-names"
                    rows={4}
                    value={manualBulkText}
                    onChange={(e) => setManualBulkText(e.target.value)}
                    placeholder={'فاطمة الزهراء علي\nزينب عباس كريم، الثاني المتوسط، شعبة ب'}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 p-3 text-sm text-slate-900 dark:text-slate-100 focus:border-[#0F4C81] focus:outline-none"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={importing}
                    className="w-full sm:w-auto min-h-[42px] px-5 rounded-xl bg-[#0F4C81] text-white text-xs sm:text-sm font-bold hover:bg-[#0c3e6a] disabled:opacity-60 inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4 shrink-0" />
                    <span>
                      {importing
                        ? importProgress && importProgress.total > 0
                          ? `جاري الإنشاء (${importProgress.done} / ${importProgress.total})...`
                          : 'جاري الإنشاء...'
                        : 'توليد يوزرات وكلمات سر للقائمة'}
                    </span>
                  </button>
                </div>
              </form>
            )}

            {importMode === 'single' && (
              <form onSubmit={handleSingleAutoCreate} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
                  <div className="lg:col-span-2">
                    <label
                      htmlFor="cred-single-name"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      اسم الطالبة الكامل
                    </label>
                    <input
                      id="cred-single-name"
                      type="text"
                      value={singleName}
                      onChange={(e) => setSingleName(e.target.value)}
                      placeholder="مثال: رقية حيدر جاسم"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="cred-single-grade"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      الصف الدراسي
                    </label>
                    <input
                      id="cred-single-grade"
                      type="text"
                      value={singleGrade}
                      onChange={(e) => setSingleGrade(e.target.value)}
                      placeholder="الثاني المتوسط"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="cred-single-section"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      الشعبة
                    </label>
                    <input
                      id="cred-single-section"
                      type="text"
                      value={singleSection}
                      onChange={(e) => setSingleSection(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={creatingSingle}
                    className="min-h-[42px] px-4 rounded-xl bg-[#0F4C81] text-white text-xs sm:text-sm font-bold hover:bg-[#0c3e6a] disabled:opacity-60 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>{creatingSingle ? 'جاري التوليد...' : 'إنشاء وتوليد تلقائي'}</span>
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {DEFAULT_GRADE_OPTIONS.map((g) => (
                    <button
                      key={`single-grade-chip-${g}`}
                      type="button"
                      onClick={() => setSingleGrade(g)}
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold transition cursor-pointer ${
                        singleGrade.trim() === g
                          ? 'border-[#0F4C81] bg-sky-50 dark:bg-sky-950/60 text-[#0F4C81] dark:text-sky-300'
                          : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </form>
            )}

            {status && (
              <div
                role="status"
                className={`p-3.5 rounded-xl border text-xs sm:text-sm font-medium ${
                  status.type === 'ok'
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-900 dark:text-emerald-200'
                    : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-900 dark:text-red-200'
                }`}
              >
                {status.text}
              </div>
            )}

            {latestGenerated.length > 0 && (
              <div className="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-extrabold text-emerald-950 dark:text-emerald-200">
                    تم توليد {latestGenerated.length} حساب جديد وتشفيرها أونلاين:
                  </p>
                  <button
                    type="button"
                    onClick={() => setLatestGenerated([])}
                    className="text-xs font-bold text-emerald-800 dark:text-emerald-300 hover:underline cursor-pointer"
                  >
                    إخفاء
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-48 overflow-y-auto">
                  {latestGenerated.map((it) => (
                    <div
                      key={it.studentId}
                      className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-emerald-200/80 dark:border-emerald-800 text-xs flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 dark:text-slate-100 truncate">
                          {it.fullName}
                        </p>
                        <p className="font-mono-num text-[11px] text-[#0F4C81] dark:text-sky-400" dir="ltr">
                          {it.username} / {it.password}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleCopyOne(it)}
                        className="min-w-[30px] min-h-[30px] rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer"
                        aria-label={`نسخ بيانات ${it.fullName}`}
                      >
                        {copiedId === it.studentId ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Filter Bar + Directory Grouped by Grade */}
        <section className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  aria-label="بحث في يوزرات الصفوف"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="ابحث باسم الطالبة أو اسم المستخدم..."
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pr-9 pl-3 text-xs text-slate-900 dark:text-slate-100 focus:border-[#0F4C81] focus:outline-none"
                />
              </div>
              <select
                aria-label="تصفية السجل حسب الصف"
                value={gradeFilter}
                onChange={(e) => {
                  setGradeFilter(e.target.value);
                  setSectionFilter('all');
                }}
                className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                <option value="all">جميع الصفوف ({items.length})</option>
                {gradeOptions.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
              {sectionOptions.length > 0 && (
                <select
                  aria-label="تصفية حسب الشعبة"
                  value={sectionFilter}
                  onChange={(e) => setSectionFilter(e.target.value)}
                  className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  <option value="all">جميع الشعب</option>
                  {sectionOptions.map((sec) => (
                    <option key={sec} value={sec}>
                      {sec}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {loading ? (
            <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
              جاري فك تشفير وتحميل سجل يوزرات الصفوف من الخادم...
            </p>
          ) : groupedByGrade.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
              لا توجد حسابات مطابقة للتصفية الحالية. ارفعي ملف إكسل أو أضيفي أسماء الطالبات أعلاه.
            </p>
          ) : (
            <div className="space-y-5">
              {groupedByGrade.map((group) => (
                <div
                  key={`${group.gradeLevel}::${group.section}`}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden"
                >
                  <div className="px-4 py-3 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                        {group.gradeLevel} · {group.section}
                      </h3>
                      <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                        ({group.items.length} طالبة)
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleSavePdf(group.gradeLevel)}
                        disabled={exportingPdf}
                        className="min-h-[34px] px-3 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-xs font-bold text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <FileDown className="w-3.5 h-3.5" />
                        <span>PDF</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenPrintPreview(group.gradeLevel)}
                        className="min-h-[34px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-[#0F4C81] dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>طباعة هذا الصف</span>
                      </button>
                    </div>
                  </div>

                  {/* Mobile Card List (clean on 360px phones without cramped columns) */}
                  <div className="sm:hidden divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900">
                    {group.items.map((st) => (
                      <div key={`m-${st.studentId}`} className="p-3.5 space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-extrabold text-slate-900 dark:text-slate-100 leading-snug">
                              {st.fullName}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                              {st.section}
                              {st.messagingBlocked ? ' · محظورة المراسلة' : ''}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {st.vaultStatus === 'available' && (
                              <button
                                type="button"
                                onClick={() => void handleCopyOne(st)}
                                title="نسخ بيانات الدخول"
                                aria-label={`نسخ بيانات ${st.fullName}`}
                                className="min-w-[34px] min-h-[34px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer"
                              >
                                {copiedId === st.studentId ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={regeneratingId === st.studentId}
                              onClick={() => void handleRegenerate(st.studentId, st.fullName)}
                              aria-label={`تجديد كلمة مرور ${st.fullName}`}
                              className="min-h-[34px] px-2.5 rounded-lg border border-sky-200 dark:border-sky-800 bg-sky-50/70 dark:bg-sky-950/40 text-[11px] font-bold text-[#0F4C81] dark:text-sky-300 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            >
                              <KeyRound className="w-3.5 h-3.5" />
                              <span>{regeneratingId === st.studentId ? '...' : 'تجديد'}</span>
                            </button>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2 text-xs">
                          <div className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/70">
                            <span className="block text-[10px] text-slate-500 dark:text-slate-400">اسم المستخدم</span>
                            <span className="font-mono-num font-bold text-[#0F4C81] dark:text-sky-400" dir="ltr">
                              {st.username ? st.username : '—'}
                            </span>
                          </div>
                          <div className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/70">
                            <span className="block text-[10px] text-slate-500 dark:text-slate-400">كلمة المرور</span>
                            {st.password ? (
                              showPasswords ? (
                                <span className="font-mono-num font-bold text-emerald-700 dark:text-emerald-400" dir="ltr">
                                  {st.password}
                                </span>
                              ) : (
                                <span className="font-mono-num font-bold text-slate-400">••••••••</span>
                              )
                            ) : (
                              <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                                اضغط تجديد
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Desktop Table */}
                  <div className="hidden sm:block overflow-x-auto">
                    <table className="w-full text-right text-xs sm:text-sm">
                      <thead className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                        <tr>
                          <th className="py-2.5 px-4">اسم الطالبة</th>
                          <th className="py-2.5 px-3">الشعبة</th>
                          <th className="py-2.5 px-3">اسم المستخدم</th>
                          <th className="py-2.5 px-3">كلمة المرور</th>
                          <th className="py-2.5 px-4 text-left">إجراءات</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900">
                        {group.items.map((st) => (
                          <tr key={st.studentId} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                            <td className="py-3 px-4 font-bold text-slate-900 dark:text-slate-100">
                              <span>{st.fullName}</span>
                              {st.messagingBlocked && (
                                <span className="mr-2 px-1.5 py-0.5 rounded bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300 text-[10px] font-bold">
                                  محظورة المراسلة
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                              {st.section}
                            </td>
                            <td className="py-3 px-3 font-mono-num text-[#0F4C81] dark:text-sky-400 font-bold whitespace-nowrap" dir="ltr">
                              {st.username ? st.username : '—'}
                            </td>
                            <td className="py-3 px-3 font-mono-num font-bold whitespace-nowrap" dir="ltr">
                              {st.password ? (
                                showPasswords ? (
                                  <span className="text-emerald-700 dark:text-emerald-400">{st.password}</span>
                                ) : (
                                  <span className="text-slate-400">••••••••</span>
                                )
                              ) : (
                                <span className="text-[11px] font-sans font-semibold text-amber-700 dark:text-amber-300">
                                  غير محفوظة — اضغط تجديد
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4">
                              <div className="flex items-center justify-end gap-1.5">
                                {st.vaultStatus === 'available' && (
                                  <button
                                    type="button"
                                    onClick={() => void handleCopyOne(st)}
                                    title="نسخ بيانات الدخول"
                                    aria-label={`نسخ بيانات ${st.fullName}`}
                                    className="min-w-[34px] min-h-[34px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 text-xs cursor-pointer"
                                  >
                                    {copiedId === st.studentId ? (
                                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                                    ) : (
                                      <Copy className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={regeneratingId === st.studentId}
                                  onClick={() => void handleRegenerate(st.studentId, st.fullName)}
                                  className="min-h-[34px] px-2.5 rounded-lg border border-sky-200 dark:border-sky-800 bg-sky-50/70 dark:bg-sky-950/40 text-[11px] font-bold text-[#0F4C81] dark:text-sky-300 hover:bg-sky-100 inline-flex items-center gap-1 whitespace-nowrap cursor-pointer disabled:opacity-50"
                                >
                                  <KeyRound className="w-3.5 h-3.5" />
                                  <span>
                                    {regeneratingId === st.studentId
                                      ? 'جاري التجديد...'
                                      : st.vaultStatus === 'available'
                                      ? 'تجديد كلمة السر'
                                      : 'توليد وتشفير'}
                                  </span>
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* PRINT & PDF PREVIEW MODAL (responsive + zoomable without overflowing phone viewports) */}
      {showPrintModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="print-credentials-modal-title"
          className="fixed inset-0 z-50 w-full max-w-full overflow-hidden bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 print:hidden"
        >
          <div className="w-full max-w-5xl max-h-[94dvh] min-w-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
            <div className="sticky top-0 z-20 px-3 sm:px-6 py-2.5 sm:py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50 dark:bg-slate-800/95 shrink-0">
              <div className="min-w-0 flex-1">
                <h2
                  id="print-credentials-modal-title"
                  className="text-xs sm:text-lg font-extrabold text-slate-900 dark:text-slate-100 truncate"
                >
                  معاينة طباعة اليوزرات ({filteredItems.length} ستيكر · {stickerPages.length} صفحة)
                </h2>
                <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
                  {previewMode === 'a4' ? 'وضع ورقة A4 كاملة' : 'عرض متجاوب مناسب للهاتف'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPrintModal(false)}
                aria-label="إغلاق معاينة الطباعة"
                className="min-h-[38px] px-2.5 sm:px-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 flex items-center justify-center gap-1 text-xs font-bold text-slate-800 dark:text-slate-100 hover:bg-red-50 hover:text-red-700 hover:border-red-300 dark:hover:bg-red-950/50 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
                <span>إغلاق</span>
              </button>
            </div>

            <div className="px-3 sm:px-6 py-2.5 border-b border-slate-200 dark:border-slate-800 space-y-2 bg-white dark:bg-slate-900 shrink-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                  <button
                    type="button"
                    onClick={handleNativePrint}
                    className="min-h-[38px] px-3 sm:px-4 rounded-xl bg-[#0F4C81] text-white text-xs font-bold hover:bg-[#0c3e6a] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-4 h-4 shrink-0" />
                    <span>طباعة</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleSavePdf()}
                    disabled={exportingPdf}
                    className="min-h-[38px] px-3 sm:px-4 rounded-xl bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800 disabled:opacity-60 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileDown className="w-4 h-4 shrink-0" />
                    <span>{exportingPdf ? 'جاري التجهيز...' : 'حفظ PDF'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleSavePrintableHtml()}
                    className="min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-4 h-4 shrink-0" />
                    <span>صفحة (.html)</span>
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <label
                    htmlFor="sticker-density-select"
                    className="text-[11px] font-bold text-slate-600 dark:text-slate-300 whitespace-nowrap"
                  >
                    الكثافة:
                  </label>
                  <select
                    id="sticker-density-select"
                    value={stickerDensity}
                    onChange={(e) => setStickerDensity(e.target.value as StickerDensity)}
                    className="min-h-[36px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 text-xs font-bold text-slate-800 dark:text-slate-100"
                  >
                    <option value="compact_18">18 ستيكر (3×6)</option>
                    <option value="standard_12">12 ستيكر (2×6)</option>
                    <option value="micro_24">24 ستيكر (3×8)</option>
                  </select>
                </div>
              </div>

              {/* Responsive & Zoom Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="inline-flex items-center gap-1 rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
                  <button
                    type="button"
                    onClick={() => setPreviewZoom((z) => clampPreviewZoom(z - 0.15))}
                    aria-label="تصغير المعاينة"
                    title="تصغير"
                    className="min-w-[34px] min-h-[32px] px-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 inline-flex items-center justify-center cursor-pointer"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewZoom(1)}
                    title="إعادة الضبط إلى 100%"
                    className="min-w-[54px] min-h-[32px] px-2 rounded-lg text-xs font-mono-num font-bold text-[#0F4C81] dark:text-sky-300 hover:bg-white/70 dark:hover:bg-slate-700 inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <span>{Math.round(previewZoom * 100)}%</span>
                    {previewZoom !== 1 && <RotateCcw className="w-3 h-3" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewZoom((z) => clampPreviewZoom(z + 0.15))}
                    aria-label="تكبير المعاينة"
                    title="تكبير"
                    className="min-w-[34px] min-h-[32px] px-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 inline-flex items-center justify-center cursor-pointer"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleFitPreviewToScreen()}
                    className="min-h-[32px] px-2.5 rounded-lg text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Maximize2 className="w-3 h-3" />
                    <span>ملاءمة</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleTogglePreviewMode}
                  className={`min-h-[34px] px-3 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                    previewMode === 'a4'
                      ? 'border-[#0F4C81] bg-sky-50 dark:bg-sky-950/50 text-[#0F4C81] dark:text-sky-300'
                      : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <span>{previewMode === 'a4' ? 'العودة للعرض المتجاوب' : 'معاينة صفحة A4 كاملة'}</span>
                </button>
              </div>
            </div>

            {printTip && (
              <div
                role="status"
                className="mx-3 sm:mx-6 mt-2 p-2.5 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-xs font-semibold text-amber-900 dark:text-amber-200 shrink-0"
              >
                {printTip}
              </div>
            )}

            <div
              ref={previewViewportRef}
              onWheel={(e) => {
                if (e.ctrlKey || e.metaKey) {
                  e.preventDefault();
                  const delta = e.deltaY < 0 ? 0.1 : -0.1;
                  setPreviewZoom((z) => clampPreviewZoom(z + delta));
                }
              }}
              onTouchStart={(e) => {
                if (e.touches.length === 2) {
                  const dx = e.touches[0].clientX - e.touches[1].clientX;
                  const dy = e.touches[0].clientY - e.touches[1].clientY;
                  pinchStartRef.current = { dist: Math.hypot(dx, dy), zoom: previewZoom };
                }
              }}
              onTouchMove={(e) => {
                if (e.touches.length === 2 && pinchStartRef.current && pinchStartRef.current.dist > 10) {
                  const dx = e.touches[0].clientX - e.touches[1].clientX;
                  const dy = e.touches[0].clientY - e.touches[1].clientY;
                  const dist = Math.hypot(dx, dy);
                  setPreviewZoom(clampPreviewZoom(pinchStartRef.current.zoom * (dist / pinchStartRef.current.dist)));
                }
              }}
              onTouchEnd={() => {
                pinchStartRef.current = null;
              }}
              className="p-2.5 sm:p-5 overflow-auto touch-pan-x touch-pan-y bg-slate-100 dark:bg-slate-950/60 flex-1 min-w-0 w-full"
            >
              <div
                className={previewMode === 'a4' ? 'mx-auto overflow-x-auto' : 'w-full min-w-0'}
                style={
                  previewMode === 'a4'
                    ? { width: `${Math.round(740 * previewZoom)}px` }
                    : undefined
                }
              >
                <div
                  style={
                    previewMode === 'a4'
                      ? {
                          width: '740px',
                          transform: previewZoom !== 1 ? `scale(${previewZoom})` : undefined,
                          transformOrigin: 'top right',
                        }
                      : previewZoom !== 1
                      ? { fontSize: `${Math.round(previewZoom * 100)}%` }
                      : undefined
                  }
                  className="space-y-4 w-full min-w-0"
                >
                  {stickerPages.map((pageItems, pageIdx) => (
                    <div
                      key={`preview-page-${pageIdx}`}
                      className="bg-white text-slate-900 rounded-xl border border-slate-200 p-3 sm:p-5 shadow-xs space-y-3 w-full min-w-0"
                      dir="rtl"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#0F4C81] text-white rounded-xl px-3 sm:px-4 py-2 sm:py-2.5">
                        <div className="flex items-center gap-2 min-w-0">
                          <SchoolCrest size="sm" />
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-extrabold truncate">{CANONICAL_SCHOOL_NAME}</p>
                            <p className="text-[10px] sm:text-[11px] text-sky-100 truncate">
                              ستيكرات دخول الطالبات ({gradeFilter === 'all' ? 'جميع الصفوف' : gradeFilter}) · مرتبة حسب الصف والشعبة وأبجدياً
                            </p>
                          </div>
                        </div>
                        <p className="text-[10px] sm:text-[11px] font-mono-num text-sky-100 shrink-0">
                          صفحة {pageIdx + 1} / {stickerPages.length} · {pageItems.length} ستيكر
                        </p>
                      </div>

                      <div
                        className={`grid gap-2 sm:gap-2.5 ${
                          previewMode === 'a4'
                            ? stickerLayout.columns === 3
                              ? 'grid-cols-3'
                              : 'grid-cols-2'
                            : stickerLayout.columns === 3
                            ? 'grid-cols-2 md:grid-cols-3'
                            : 'grid-cols-2'
                        }`}
                      >
                        {pageItems.map((st) => (
                          <div
                            key={`modal-sticker-${st.studentId}`}
                            className="border border-dashed border-slate-400 rounded-lg p-2 sm:p-2.5 text-[11px] sm:text-xs space-y-1 bg-white min-w-0"
                          >
                            <div className="rounded bg-slate-100 px-1.5 sm:px-2 py-0.5 sm:py-1 text-[10px] sm:text-[11px] font-bold text-[#0F4C81] truncate">
                              {st.gradeLevel} · {st.section}
                            </div>
                            <p className="font-extrabold text-xs sm:text-sm text-slate-900 truncate">
                              {st.fullName}
                            </p>
                            <div className="pt-1 border-t border-dashed border-slate-300 flex items-center justify-between gap-1.5">
                              <span className="text-slate-500 shrink-0">اليوزر:</span>
                              <span className="font-mono-num font-bold text-[#0F4C81] truncate" dir="ltr">
                                {st.username ?? 'يتطلب تجديداً'}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="text-slate-500 shrink-0">الرمز:</span>
                              <span className="font-mono-num font-bold text-emerald-700 truncate" dir="ltr">
                                {st.password
                                  ? showPasswords
                                    ? st.password
                                    : '••••••••'
                                  : 'يتطلب تجديداً'}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PRINT-ONLY MULTI-STICKER A4 SHEETS (up to 12/18/24 cuttable stickers per single A4 page) */}
      <div className="hidden print:block w-full bg-white text-black" dir="rtl">
        {stickerPages.map((pageItems, pageIdx) => (
          <section
            key={`print-sheet-${pageIdx}`}
            className={pageIdx < stickerPages.length - 1 ? 'break-after-page' : 'break-after-auto'}
          >
            <div className="flex items-center justify-between bg-[#0F4C81] text-white px-2.5 py-1.5 rounded-md mb-1.5">
              <div className="flex items-center gap-2 min-w-0">
                <SchoolCrest size="sm" />
                <div className="min-w-0">
                  <h1 className="text-xs font-extrabold truncate">{CANONICAL_SCHOOL_NAME}</h1>
                  <p className="text-[9.5px] text-sky-100 truncate">
                    ستيكرات دخول الطالبات — {gradeFilter === 'all' ? 'جميع الصفوف' : gradeFilter} (الصف ← الشعبة ← أبجدياً)
                  </p>
                </div>
              </div>
              <p className="text-[9.5px] font-mono-num text-sky-100 shrink-0">
                صفحة {pageIdx + 1}/{stickerPages.length} · {pageItems.length} ستيكر
              </p>
            </div>

            <div
              className={`grid gap-1.5 ${
                stickerLayout.columns === 3 ? 'grid-cols-3' : 'grid-cols-2'
              }`}
            >
              {pageItems.map((st) => (
                <div
                  key={`print-sticker-${st.studentId}`}
                  className={`border border-dashed border-slate-500 rounded-md text-[10px] leading-tight break-inside-avoid bg-white min-w-0 ${
                    stickerDensity === 'micro_24' ? 'p-1 space-y-0.5' : 'p-1.5 space-y-0.5'
                  }`}
                >
                  <div className="rounded bg-slate-100 px-1.5 py-0.5 text-[9.5px] font-bold text-[#0F4C81] truncate">
                    {st.gradeLevel} · {st.section}
                  </div>
                  <p className="font-extrabold text-[11px] text-slate-900 truncate">{st.fullName}</p>
                  <div className="pt-0.5 border-t border-dashed border-slate-300 flex items-center justify-between gap-1">
                    <span className="text-slate-600 shrink-0">اليوزر:</span>
                    <span className="font-mono-num font-bold text-[#0F4C81] truncate" dir="ltr">
                      {st.username ?? 'يتطلب تجديداً'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-slate-600 shrink-0">الرمز:</span>
                    <span className="font-mono-num font-bold text-emerald-700 truncate" dir="ltr">
                      {st.password
                        ? showPasswords
                          ? st.password
                          : '••••••••'
                        : 'يتطلب تجديداً'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
    </>
  );
};
