import type { AdminRoleLevel, DayOfWeek, PerformanceLevelKey, ZodiacSignKey } from './schoolLogic';

export type AppLanguage = 'ar' | 'en' | 'ku';

export const APP_LANGUAGE_STORAGE_KEY = 'abu_edwad_baneen_lang';

export function isSupportedLanguage(value: unknown): value is AppLanguage {
  return value === 'ar' || value === 'en' || value === 'ku';
}

export function getLanguageDirection(lang: AppLanguage): 'rtl' | 'ltr' {
  return lang === 'en' ? 'ltr' : 'rtl';
}

export function getHtmlLangCode(lang: AppLanguage): 'ar' | 'en' | 'ckb' {
  if (lang === 'en') return 'en';
  if (lang === 'ku') return 'ckb';
  return 'ar';
}

export function getIntlLocale(lang: AppLanguage): string {
  if (lang === 'en') return 'en-US';
  if (lang === 'ku') return 'ckb-IQ';
  return 'ar-IQ';
}

export const LANGUAGE_META: Record<
  AppLanguage,
  { code: AppLanguage; nativeLabel: string; shortLabel: string; dir: 'rtl' | 'ltr' }
> = {
  ar: { code: 'ar', nativeLabel: 'العربية', shortLabel: 'عربي', dir: 'rtl' },
  en: { code: 'en', nativeLabel: 'English', shortLabel: 'EN', dir: 'ltr' },
  ku: { code: 'ku', nativeLabel: 'کوردی', shortLabel: 'کوردی', dir: 'rtl' },
};

export interface AppTranslations {
  brandName: string;
  schoolName: string;
  languageLabel: string;
  themeLight: string;
  themeDark: string;
  switchToLight: string;
  switchToDark: string;
  installApp: string;
  installIosTitle: string;
  closeLabel: string;
  okLabel: string;
  loadingCloud: string;
  loadingPortal: string;
  offlineBanner: string;
  contactDeveloper: string;
  whatsapp: string;
  emailLabel: string;
  refreshData: string;
  logout: string;
  liveSync: string;
  liveConnected: string;
  backToLogin: string;
  authStudentHeading: string;
  authAdminHeading: string;
  authStudentSubtitle: string;
  authAdminSubtitle: string;
  authStudentTab: string;
  authAdminTab: string;
  authUsernameLabel: string;
  authUsernamePlaceholder: string;
  authPasswordLabel: string;
  authAdminUsernameLabel: string;
  authAdminUsernamePlaceholder: string;
  authAdminPasswordLabel: string;
  authShowPassword: string;
  authHidePassword: string;
  authSigningIn: string;
  authSignIn: string;
  authAdminSignIn: string;
  authAdminGoogleRecovery: string;
  authMissingStudentCreds: string;
  authMissingAdminCreds: string;
  authInvalidCredsFallback: string;
  authInvalidAdminCredsFallback: string;
  authPanelKicker: string;
  authPanelTitle: string;
  authPanelDesc: string;
  tabProfile: string;
  tabProfileShort: string;
  tabGrades: string;
  tabGradesShort: string;
  tabSchedule: string;
  tabScheduleShort: string;
  tabExams: string;
  tabExamsShort: string;
  tabNotices: string;
  tabNoticesShort: string;
  tabFiles: string;
  tabFilesShort: string;
  tabMessages: string;
  tabMessagesShort: string;
  optionalTag: string;
  studentSidebarNote: string;
  avatarCardTitle: string;
  avatarVisibleNote: string;
  profilePrivateAccountNote: string;
  avatarHintNote: string;
  avatarAdd: string;
  avatarChange: string;
  avatarUploading: string;
  avatarRemoveAria: string;
  avatarUploadedOk: string;
  avatarRemovedOk: string;
  profileHeading: string;
  birthdateOptionalBadge: string;
  birthdatePrompt: string;
  dayLabel: string;
  monthLabel: string;
  yearLabel: string;
  dayPlaceholder: string;
  monthPlaceholder: string;
  yearPlaceholder: string;
  makeBirthdayPublicTitle: string;
  makeBirthdayPublicDesc: string;
  saveProfileBtn: string;
  savingLabel: string;
  clearBirthdateBtn: string;
  profileIncompleteError: string;
  profileInvalidDateError: string;
  profileSavedOk: string;
  profileClearedBySaveOk: string;
  profileClearedOk: string;
  noBirthdateTitle: string;
  noBirthdateDesc: string;
  yourAgeNowLabel: string;
  totalDaysSinceBirth: string;
  daysUnitLabel: string;
  nextBirthdayLabel: string;
  todayIsYourBirthday: string;
  birthdayRoseArrivalTag: string;
  birthdayOnDateTurning: string;
  zodiacTitle: string;
  zodiacElementLabel: string;
  zodiacPeriodLabel: string;
  horoscopeAiTitlePrefix: string;
  horoscopeAiBadge: string;
  horoscopeDailyBulletinSub: string;
  horoscopeRefreshBtn: string;
  horoscopeGenerating: string;
  horoscopeRetryBtn: string;
  horoscopeStudyAdviceTitle: string;
  horoscopePositiveFocusTitle: string;
  horoscopeFullBulletinTag: string;
  horoscopeFullForecastTitle: string;
  horoscopeCompatibilityTitle: string;
  horoscopeCosmicInsightTitle: string;
  horoscopeLuckyFocusTitle: string;
  horoscopeErrorFallback: string;
  moreTab: string;
  moreMenuTitle: string;
  wishesArchiveTitle: string;
  wishesPublicActive: string;
  wishesArchiveEmpty: string;
  deleteGreetingAria: string;
  replyWishBtn: string;
  replyingToWishLabel: string;
  replyWishPlaceholder: string;
  sendReplyBtn: string;
  replySentOk: string;
  repliesCountLabel: string;
  replyPresets: readonly string[];
  boardTitle: string;
  boardSubtitle: string;
  boardRoseBadge: string;
  boardOwnBirthdaySuffix: string;
  boardShowWishes: string;
  boardHideWishes: string;
  boardWishPlaceholder: string;
  boardSendWish: string;
  boardSendingWish: string;
  boardWishSentOk: string;
  boardReceivedWishes: string;
  boardEmptyOwnWishes: string;
  boardEmptyOtherWishes: string;
  boardWishPresets: readonly string[];
  myLevelPrefix: string;
  noGradesYet: string;
  accountOwnerOnly: string;
  gradesEmptySubtitle: string;
  gradesLogHeading: string;
  filterAll: string;
  filterTerm: string;
  filterFinal: string;
  generalAverage: string;
  recordedSubjects: string;
  passedSubjectsLabel: string;
  highestSubject: string;
  noDataLabel: string;
  noGradesRecorded: string;
  noGradesInCategory: string;
  supervisedByPrefix: string;
  messageAboutSubject: string;
  passedLabel: string;
  needsFollowupLabel: string;
  termShort: string;
  finalShort: string;
  weeklyScheduleHeading: string;
  scheduleViewAll: string;
  scheduleViewText: string;
  scheduleViewImage: string;
  scheduleImageHeading: string;
  noScheduleImage: string;
  noWrittenPeriodsForDay: string;
  periodLabel: string;
  zoomLabel: string;
  saveLabel: string;
  saveImageLabel: string;
  closePreviewAria: string;
  examsHeading: string;
  examsCountUnit: string;
  noExamsRecorded: string;
  todayLabel: string;
  tomorrowLabel: string;
  inDaysPrefix: string;
  endedLabel: string;
  requiredSyllabusPrefix: string;
  noticesHeading: string;
  unreadLabel: string;
  noNoticesYet: string;
  noticeUrgent: string;
  noticeImportant: string;
  noticeNormal: string;
  newLabel: string;
  confirmReadBtn: string;
  filesHeading: string;
  filesCountUnit: string;
  noFilesYet: string;
  downloadFileBtn: string;
  downloadingFileBtn: string;
  messagesHeading: string;
  messagesSubtitle: string;
  messagesPrivateBadge: string;
  messagesPrivacyNote: string;
  messagesBlockedTitle: string;
  messagesBlockedDesc: string;
  noAdminsToMessage: string;
  recipientLabel: string;
  subjectOptionalLabel: string;
  subjectPlaceholder: string;
  messageBodyLabel: string;
  messageBodyPlaceholder: string;
  sendMessageBtn: string;
  sendingMessageBtn: string;
  messagesHistoryHeading: string;
  noMessagesHistory: string;
  messageAgainBtn: string;
  yourMessageLabel: string;
  replyFromPrefix: string;
  downloadAttachmentBtn: string;
  statusReadForSelfOnly: string;
  statusUnreadCanUnsend: string;
  statusReceivedForSelfOnly: string;
  confirmUnsendPrompt: string;
  confirmDeleteSelfPrompt: string;
  confirmUnsendBtn: string;
  confirmDeleteSelfBtn: string;
  executingBtn: string;
  cancelBtn: string;
  unsendForBothBtn: string;
  deleteForMeOnlyBtn: string;
  msgSentOk: string;
  msgUnsentOk: string;
  msgDeletedSelfOk: string;
  msgDeleteErr: string;
  adminNavStudents: string;
  adminNavGrades: string;
  adminNavCredentials: string;
  adminNavCredentialsShort: string;
  adminNavMessages: string;
  adminNavSchedules: string;
  adminNavFiles: string;
  adminNavBroadcast: string;
  adminNavSchool: string;
  adminNavAdmins: string;
  adminTitleStudents: string;
  adminTitleGrades: string;
  adminTitleCredentials: string;
  adminTitleMessages: string;
  adminTitleSchedules: string;
  adminTitleFiles: string;
  adminTitleBroadcast: string;
  adminTitleSchool: string;
  adminTitleAdmins: string;
  adminLiveShort: string;
  adminDeleteForeverBtn: string;
  adminConfirmDeleteForever: string;
  adminConfirmBtn: string;
  adminReceivedFromStudent: string;
  adminSentFromAdmin: string;
  telegramLabel: string;
  facebookLabel: string;
  instagramLabel: string;
  websiteLabel: string;
  updateAvailableTitle: string;
  updateVersionPrefix: string;
  updateNowBtn: string;
  updateNativeAutoBtn: string;
  updatingNowLabel: string;
  updateDownloadingLabel: string;
  updatePreparingInstallLabel: string;
  updatePermissionPrompt: string;
  installDownloadedBtn: string;
  downloadPackageBtn: string;
  laterBtn: string;
  cancelUpdateBtn: string;
  cancelDownloadBtn: string;
  downloadCanceledMsg: string;
  updateInPlaceNote: string;
  updateConnectingLabel: string;
  updateCurrentVersionLabel: string;
  updateNextVersionLabel: string;
  updateRetryBtn: string;
  updateReopenChipLabel: string;
  updatedBannerToast: string;
  updateRetryError: string;
}

const TRANSLATIONS: Record<AppLanguage, AppTranslations> = {
  ar: {
    brandName: 'بوابة المتفوقات',
    schoolName: 'ثانوية المتفوقات الثانية في تربية ميسان',
    languageLabel: 'اللغة',
    themeLight: 'ثيم مشرق',
    themeDark: 'ثيم مظلم',
    switchToLight: 'التبديل إلى الثيم المشرق',
    switchToDark: 'التبديل إلى الثيم المظلم',
    installApp: 'تثبيت التطبيق',
    installIosTitle: 'تثبيت بوابة المتفوقات كتطبيق مستقل',
    closeLabel: 'إغلاق',
    okLabel: 'حسناً',
    loadingCloud: 'جاري الاتصال السحابي المباشر ببوابة المتفوقات...',
    loadingPortal: 'جاري تحميل صفحتك في بوابة المتفوقات...',
    offlineBanner: 'لا يوجد اتصال بالإنترنت — قد لا تظهر التحديثات الجديدة حتى يعود الاتصال',
    contactDeveloper: 'تواصل مع المطور:',
    whatsapp: 'واتساب',
    emailLabel: 'تواصل عبر البريد الإلكتروني',
    refreshData: 'تحديث البيانات',
    logout: 'خروج',
    liveSync: 'تحديث فوري',
    liveConnected: 'متصل بالتحديثات الفورية',
    backToLogin: 'العودة لتسجيل الدخول',
    authStudentHeading: 'دخول الطالبة',
    authAdminHeading: 'دخول إدارة المدرسة',
    authStudentSubtitle: 'ادخلي باستخدام اسم المستخدم وكلمة المرور التي زودتكِ بها إدارة المدرسة.',
    authAdminSubtitle:
      'دخول الأدمن الرئيسي والمدير والمشرفات الخاص بـ ثانوية المتفوقات الثانية في تربية ميسان باستخدام اسم المستخدم وكلمة المرور الإدارية.',
    authStudentTab: 'دخول الطالب',
    authAdminTab: 'دخول الإدارة',
    authUsernameLabel: 'اسم المستخدم',
    authUsernamePlaceholder: 'أدخل اسم المستخدم',
    authPasswordLabel: 'كلمة المرور',
    authAdminUsernameLabel: 'اسم المستخدم الإداري',
    authAdminUsernamePlaceholder: 'أدخل اسم المستخدم الإداري',
    authAdminPasswordLabel: 'كلمة المرور الإدارية',
    authShowPassword: 'إظهار كلمة المرور',
    authHidePassword: 'إخفاء كلمة المرور',
    authSigningIn: 'جاري تسجيل الدخول...',
    authSignIn: 'تسجيل الدخول',
    authAdminSignIn: 'دخول الإدارة',
    authAdminGoogleRecovery: 'الدخول بحساب Google الإداري (للإعداد الأول أو الاسترداد)',
    authMissingStudentCreds: 'يرجى إدخال اسم المستخدم وكلمة المرور التي زودتكِ بها المدرسة.',
    authMissingAdminCreds: 'يرجى إدخال اسم المستخدم وكلمة المرور الإدارية.',
    authInvalidCredsFallback: 'اسم المستخدم أو كلمة المرور غير صحيحة، يرجى التحقق والمحاولة مرة أخرى.',
    authInvalidAdminCredsFallback:
      'اسم المستخدم أو كلمة المرور الإدارية غير صحيحة، يرجى التحقق والمحاولة مرة أخرى.',
    authPanelKicker: 'مزامنة سحابية فورية تلقائية · سجل الدرجات الفصلية والنهائية · الجداول والتبليغات',
    authPanelTitle: 'تواصل مدرسي مباشر وآمن بين الإدارة والطالبة',
    authPanelDesc:
      'منصة خاصة بـ ثانوية المتفوقات الثانية في تربية ميسان لمتابعة الجداول الأسبوعية، الدرجات الفصلية والنهائية، التبليغات، والملفات الدراسية بشكل فوري ومباشر.',
    tabProfile: 'ملف الطالب',
    tabProfileShort: 'ملفي',
    tabGrades: 'المستويات والدرجات',
    tabGradesShort: 'الدرجات',
    tabSchedule: 'الجدول الأسبوعي',
    tabScheduleShort: 'الجدول',
    tabExams: 'جدول الامتحانات',
    tabExamsShort: 'الامتحانات',
    tabNotices: 'التبليغات',
    tabNoticesShort: 'التبليغات',
    tabFiles: 'الملفات والصور',
    tabFilesShort: 'الملفات',
    tabMessages: 'تواصل مع الإدارة',
    tabMessagesShort: 'التواصل',
    optionalTag: 'اختياري',
    studentSidebarNote:
      'صفحة خاصة بالطالبة فقط. إدارة بيانات الدخول (اسم المستخدم وكلمة المرور) تتم حصراً عبر مدير المدرسة أو المشرف.',
    avatarCardTitle: 'صورة حسابكِ الشخصي',
    avatarVisibleNote: 'تظهر لإدارة المدرسة وحسابكِ فقط',
    profilePrivateAccountNote: 'الحساب خاص لا أحد يستطيع الاطلاع عليه، فقط أنتِ وإدارة المدرسة',
    avatarHintNote: 'اختاري صورة PNG أو JPG (حتى 5 ميجا)',
    avatarAdd: 'إضافة صورة',
    avatarChange: 'تغيير الصورة',
    avatarUploading: 'جاري الرفع...',
    avatarRemoveAria: 'حذف الصورة الشخصية',
    avatarUploadedOk: 'تم تحديث صورتكِ الشخصية بنجاح.',
    avatarRemovedOk: 'تمت إزالة الصورة الشخصية.',
    profileHeading: 'ملف الطالب والمعلومات الشخصية',
    birthdateOptionalBadge: 'حقل المواليد اختياري بالكامل',
    birthdatePrompt: 'تاريخ الميلاد (اختياري — اليوم / الشهر / السنة)',
    dayLabel: 'اليوم',
    monthLabel: 'الشهر',
    yearLabel: 'السنة',
    dayPlaceholder: '— اليوم (اختياري) —',
    monthPlaceholder: '— الشهر (اختياري) —',
    yearPlaceholder: '— السنة (اختياري) —',
    makeBirthdayPublicTitle: 'جعل عيد ميلادي علنياً عند قدومه (اختياري)',
    makeBirthdayPublicDesc:
      'عند تفعيل هذا الخيار، يظهر إشعار لطيف بالورود والتهاني لجميع حسابات البوابة في يوم عيد ميلادكِ (بدون إظهار سنة الميلاد أو العمر) لتلقي التهاني من الزميلات والإدارة.',
    saveProfileBtn: 'حفظ المعلومات',
    savingLabel: 'جاري الحفظ...',
    clearBirthdateBtn: 'مسح تاريخ الميلاد (تخطي)',
    profileIncompleteError: 'يرجى تحديد اليوم والشهر والسنة معاً، أو مسح الحقول لترك المواليد غير مسجلة.',
    profileInvalidDateError: 'تاريخ الميلاد المحدد غير صالح. يرجى التحقق من اليوم والشهر والسنة.',
    profileSavedOk: 'تم حفظ معلومات الطالبة وتحديث العمر والبرج بنجاح.',
    profileClearedBySaveOk: 'تم إزالة تاريخ الميلاد وإلغاء المشاركة العلنية.',
    profileClearedOk: 'تم مسح تاريخ الميلاد اختيارياً من ملفكِ.',
    noBirthdateTitle: 'لم يتم تحديد تاريخ الميلاد بعد',
    noBirthdateDesc:
      'إدخال المواليد اختياري بالكامل. عند اختيار اليوم والشهر والسنة ستظهر لكِ تلقائياً بطاقة عمركِ الدقيق، العد التنازلي لعيد ميلادكِ القادم، برجكِ الفلكي، ونشرة توقعات برجكِ اليومية بالذكاء الاصطناعي.',
    yourAgeNowLabel: 'كم بلغتِ من العمر الآن',
    totalDaysSinceBirth: 'إجمالي الأيام منذ الميلاد:',
    daysUnitLabel: 'يوماً',
    nextBirthdayLabel: 'عيد الميلاد القادم',
    todayIsYourBirthday: 'اليوم هو عيد ميلادكِ السعيد!',
    birthdayRoseArrivalTag: 'باقة ورد ومباركة خاصة تصل إليكِ في يوم ميلادكِ',
    birthdayOnDateTurning: 'بتاريخ {date} (ستكملين {age} سنة بإذن الله)',
    zodiacTitle: 'برجكِ الفلكي',
    zodiacElementLabel: 'العنصر:',
    zodiacPeriodLabel: 'الفترة:',
    horoscopeAiTitlePrefix: 'نشرة توقعات',
    horoscopeAiBadge: 'نشرة ذكاء اصطناعي',
    horoscopeDailyBulletinSub: 'نشرة يومية متجددة',
    horoscopeRefreshBtn: 'تحديث النشرة',
    horoscopeGenerating: 'جاري إعداد نشرة برجكِ اليومية عبر الذكاء الاصطناعي...',
    horoscopeRetryBtn: 'إعادة المحاولة',
    horoscopeStudyAdviceTitle: 'نصيحة دراسية لليوم',
    horoscopePositiveFocusTitle: 'طاقة اليوم الإيجابية',
    horoscopeFullBulletinTag: 'النشرة الفلكية اليومية الكاملة',
    horoscopeFullForecastTitle: 'التوقعات اليومية الكاملة للبرج',
    horoscopeCompatibilityTitle: 'توافقات البرج اليوم',
    horoscopeCosmicInsightTitle: 'نصيحة يومية ودراسية',
    horoscopeLuckyFocusTitle: 'طاقة وأرقام الحظ اليوم',
    horoscopeErrorFallback: 'تعذر تحميل نشرة البرج اليومية من الذكاء الاصطناعي حالياً، يرجى المحاولة لاحقاً.',
    moreTab: 'المزيد',
    moreMenuTitle: 'الأقسام الإضافية',
    wishesArchiveTitle: 'دفتر تهاني عيد ميلادكِ',
    wishesPublicActive: 'عيد الميلاد مفعّل كعلني عند قدومه',
    wishesArchiveEmpty:
      'لا توجد رسائل تهنئة مسجلة حتى الآن؛ عند قدوم يوم ميلادكِ ستصل الورود وإشعار التهنئة للجميع تلقائياً.',
    deleteGreetingAria: 'حذف التهنئة',
    replyWishBtn: 'رد',
    replyingToWishLabel: 'الرد على {name}',
    replyWishPlaceholder: 'اكتبي رداً لطيفاً على تهنئة {name}...',
    sendReplyBtn: 'إرسال الرد',
    replySentOk: 'تم إرسال ردكِ على التهنئة بنجاح.',
    repliesCountLabel: 'الردود ({count})',
    replyPresets: [
      'شكراً جزيلاً على هذه التهنئة الجميلة وباقة الورد!',
      'أفرحتني كلماتكِ كثيراً، كل التوفيق والنجاح لكِ!',
    ],
    boardTitle: 'باقات ورد ومباركات أعياد ميلاد اليوم',
    boardSubtitle: 'تصل اليوم باقات ورد وتهاني لطيفة — شاركي زميلاتكِ فرحة عيد ميلادهنّ',
    boardRoseBadge: 'ورد وتهنئة تصل الآن',
    boardOwnBirthdaySuffix: '(عيد ميلادكِ اليوم!)',
    boardShowWishes: 'إرسال ورد وتهنئة',
    boardHideWishes: 'إخفاء التهاني',
    boardWishPlaceholder: 'اكتبي تهنئة جميلة لـ {name}...',
    boardSendWish: 'إرسال التهنئة',
    boardSendingWish: 'جاري الإرسال...',
    boardWishSentOk: 'تم إرسال باقة الورد وتهنئتكِ إلى {name} بنجاح.',
    boardReceivedWishes: 'التهاني والورود الواردة',
    boardEmptyOwnWishes: 'ستظهر هنا الورود والتهاني التي يرسلها لكِ زميلاتكِ ومعلماتكِ اليوم.',
    boardEmptyOtherWishes: 'كوني أول من يرسل باقة ورد وتهنئة سعيدة بمناسبة عيد الميلاد!',
    boardWishPresets: [
      'باقة ورد وألف مبروك، كل عام وأنتِ بألف خير وصحة وسعادة!',
      'عيد ميلاد سعيد كأجمل الأزهار، وأمنياتنا لكِ بدوام التفوق والنجاح!',
      'أجمل باقات التهاني والورود بيوم ميلادكِ السعيد!',
    ],
    myLevelPrefix: 'مستواي الدراسي:',
    noGradesYet: 'لا توجد درجات بعد',
    accountOwnerOnly: 'خاص بصاحب الحساب فقط',
    gradesEmptySubtitle:
      'تظهر مستوياتكِ ودرجاتكِ هنا فور إضافتها من قبل الإدارة، ولا يمكن لأي شخص آخر الاطلاع عليها.',
    gradesLogHeading: 'سجل الدرجات الفصلية والنهائية',
    filterAll: 'الكل',
    filterTerm: 'فصلية',
    filterFinal: 'نهائية',
    generalAverage: 'المعدل العام',
    recordedSubjects: 'المواد المسجلة',
    passedSubjectsLabel: 'مواد ناجحة',
    highestSubject: 'أعلى مادة',
    noDataLabel: 'لا توجد بيانات',
    noGradesRecorded: 'لم تقم الإدارة بإضافة درجات لحسابك حتى الآن.',
    noGradesInCategory: 'لا توجد درجات مسجلة ضمن هذا التصنيف حالياً.',
    supervisedByPrefix: 'بإشراف:',
    messageAboutSubject: 'تواصل حول المادة',
    passedLabel: 'ناجح',
    needsFollowupLabel: 'يحتاج متابعة',
    termShort: 'فصلي',
    finalShort: 'نهائي',
    weeklyScheduleHeading: 'الجدول الأسبوعي',
    scheduleViewAll: 'الكل',
    scheduleViewText: 'كتابي',
    scheduleViewImage: 'صورة',
    scheduleImageHeading: 'صورة الجدول الأسبوعي',
    noScheduleImage: 'لم تقم الإدارة برفع صورة جدول أسبوعي حتى الآن.',
    noWrittenPeriodsForDay: 'لا توجد حصص مكتوبة لهذا اليوم.',
    periodLabel: 'الحصة',
    zoomLabel: 'تكبير',
    saveLabel: 'حفظ',
    saveImageLabel: 'حفظ الصورة',
    closePreviewAria: 'إغلاق المعاينة',
    examsHeading: 'جدول الامتحانات',
    examsCountUnit: 'امتحان',
    noExamsRecorded: 'لا توجد مواعيد امتحانات مسجلة حالياً.',
    todayLabel: 'اليوم',
    tomorrowLabel: 'غداً',
    inDaysPrefix: 'بعد {days} أيام',
    endedLabel: 'منتهي',
    requiredSyllabusPrefix: 'المادة المطلوبة:',
    noticesHeading: 'التبليغات والإعلانات',
    unreadLabel: 'غير مقروء',
    noNoticesYet: 'لا توجد تبليغات واردة لحسابك حتى الآن.',
    noticeUrgent: 'تبليغ عاجل',
    noticeImportant: 'تبليغ مهم',
    noticeNormal: 'تبليغ',
    newLabel: 'جديد',
    confirmReadBtn: 'تأكيد الاطلاع',
    filesHeading: 'الملفات والصور المدرسية',
    filesCountUnit: 'ملف',
    noFilesYet: 'لا توجد ملفات أو صور مرفوعة لصفك أو حسابك حتى الآن.',
    downloadFileBtn: 'تحميل الملف',
    downloadingFileBtn: 'جاري التحميل...',
    messagesHeading: 'تواصل خاص مع مدرس المادة أو إدارة المدرسة',
    messagesSubtitle:
      'اختاري مدرس المادة (مثل التربية الإسلامية) أو إدارة المدرسة لإرسال رسالة خاصة ومباشرة.',
    messagesPrivateBadge: 'تواصل سري ومحصور',
    messagesPrivacyNote:
      'رسالتكِ لا تظهر لأي طالبة أخرى، ولا تظهر إلا للجهة التي تختارينها بنفسكِ (مدرس المادة أو إدارة المدرسة). يمكنكِ أيضاً حذف أي رسالة مستلمة أو مقروءة من ملفكِ لديكِ فقط.',
    messagesBlockedTitle: 'تم إيقاف ميزة المراسلة لهذا الحساب من قبل إدارة المدرسة',
    messagesBlockedDesc: 'لا يمكنكِ إرسال رسائل جديدة في الوقت الحالي.',
    noAdminsToMessage: 'لا توجد جهات تواصل متاحة للمراسلة حالياً.',
    recipientLabel: 'المستلم (مدرس المادة أو إدارة المدرسة)',
    subjectOptionalLabel: 'المادة / الموضوع (اختياري)',
    subjectPlaceholder: 'مثال: التربية الإسلامية',
    messageBodyLabel: 'نص الرسالة',
    messageBodyPlaceholder: 'اكتبي رسالتكِ أو استفساركِ هنا...',
    sendMessageBtn: 'إرسال الرسالة الخاصة',
    sendingMessageBtn: 'جاري الإرسال...',
    messagesHistoryHeading: 'سجل رسائلكِ الخاصة',
    noMessagesHistory: 'لم ترسلي أي رسائل خاصة بعد.',
    messageAgainBtn: 'مراسلة مجدداً',
    yourMessageLabel: 'رسالتكِ',
    replyFromPrefix: 'رد',
    downloadAttachmentBtn: 'تنزيل المرفق',
    statusReadForSelfOnly: 'تمت القراءة (الحذف لديكِ فقط)',
    statusUnreadCanUnsend: 'لم تُقرأ بعد (يمكن إلغاء الإرسال)',
    statusReceivedForSelfOnly: 'رسالة مستلمة (الحذف لديكِ فقط)',
    confirmUnsendPrompt: 'حذف نهائي لدى الطرفين؟',
    confirmDeleteSelfPrompt: 'حذف هذه الرسالة من ملفكِ لديكِ فقط؟',
    confirmUnsendBtn: 'تأكيد إلغاء الإرسال',
    confirmDeleteSelfBtn: 'تأكيد الحذف لدي فقط',
    executingBtn: 'جاري التنفيذ...',
    cancelBtn: 'إلغاء',
    unsendForBothBtn: 'إلغاء الإرسال للطرفين',
    deleteForMeOnlyBtn: 'حذف لدي فقط',
    msgSentOk: 'تم إرسال رسالتكِ الخاصة إلى "{name}" بنجاح. لا يطلع عليها إلا المستلم المحدد فقط.',
    msgUnsentOk: 'تم إلغاء إرسال الرسالة وحذفها نهائياً لدى الطرفين قبل قراءتها.',
    msgDeletedSelfOk: 'تم حذف الرسالة من ملف التواصل لديكِ فقط مع بقائها في أرشيف الإدارة.',
    msgDeleteErr: 'تعذر تنفيذ حذف الرسالة.',
    adminNavStudents: 'الطالبات',
    adminNavGrades: 'الدرجات',
    adminNavCredentials: 'يوزرات الصفوف',
    adminNavCredentialsShort: 'اليوزرات',
    adminNavMessages: 'الرسائل',
    adminNavSchedules: 'الجداول',
    adminNavFiles: 'الملفات',
    adminNavBroadcast: 'تبليغ',
    adminNavSchool: 'المدرسة',
    adminNavAdmins: 'المشرفون',
    adminTitleStudents: 'إدارة',
    adminTitleGrades: 'مستويات الطالبات وسجل الدرجات',
    adminTitleCredentials: 'يوزرات الصفوف والإنشاء التلقائي',
    adminTitleMessages: 'الرسائل الخاصة الواردة إليكِ',
    adminTitleSchedules: 'الجداول الأسبوعية (كتابة وصور)',
    adminTitleFiles: 'الملفات والصور التعليمية',
    adminTitleBroadcast: 'إرسال تبليغ جماعي أو خاص',
    adminTitleSchool: 'معلومات المدرسة وحسابي',
    adminTitleAdmins: 'إدارة المشرفات والمديرين',
    adminLiveShort: 'مباشر',
    adminDeleteForeverBtn: 'حذف نهائي',
    adminConfirmDeleteForever: 'حذف نهائي للطرفين؟',
    adminConfirmBtn: 'تأكيد الحذف',
    adminReceivedFromStudent: 'رسالة مستلمة من الطالبة',
    adminSentFromAdmin: 'رسالة مرسلة من الإدارة',
    telegramLabel: 'تيليغرام',
    facebookLabel: 'فيسبوك',
    instagramLabel: 'إنستغرام',
    websiteLabel: 'الموقع الإلكتروني',
    updateAvailableTitle: 'تحديث التطبيق متوفر',
    updateVersionPrefix: 'الإصدار',
    updateNowBtn: 'تحديث الآن',
    updateNativeAutoBtn: 'تنزيل وتحديث',
    updatingNowLabel: 'جاري التحديث...',
    updateDownloadingLabel: 'جاري تنزيل التحديث داخل التطبيق...',
    updatePreparingInstallLabel: 'جاري بدء التثبيت المباشر...',
    updatePermissionPrompt: 'تم تنزيل التحديث بنجاح. يرجى تفعيل خيار «السماح بتثبيت التطبيقات» من الإعدادات ثم الضغط على «تثبيت التحديث الآن».',
    installDownloadedBtn: 'تثبيت التحديث الآن',
    downloadPackageBtn: '',
    laterBtn: 'إلغاء',
    cancelUpdateBtn: 'إلغاء',
    cancelDownloadBtn: 'إلغاء التنزيل',
    downloadCanceledMsg: 'تم إلغاء التنزيل. يمكنك التحديث في أي وقت عند إعادة المحاولة.',
    updateInPlaceNote: 'تحديث مباشر داخل التطبيق — لن تُحذف أي بيانات أو درجات أو حسابات.',
    updateConnectingLabel: 'جاري الاتصال بخادم الحزمة...',
    updateCurrentVersionLabel: 'الحالي',
    updateNextVersionLabel: 'الجديد',
    updateRetryBtn: 'إعادة المحاولة',
    updateReopenChipLabel: 'تحديث متاح',
    updatedBannerToast: 'تم تحديث البوابة وتنزيل أحدث البيانات بنجاح.',
    updateRetryError: 'تعذر تنزيل التحديث حالياً، يرجى التحقق من اتصال الإنترنت والمحاولة مرة أخرى.',
  },
  en: {
    brandName: 'Al-Mutafawiqat Portal',
    schoolName: 'Al-Mutafawiqat Second High School · Maysan',
    languageLabel: 'Language',
    themeLight: 'Light',
    themeDark: 'Dark',
    switchToLight: 'Switch to light theme',
    switchToDark: 'Switch to dark theme',
    installApp: 'Install App',
    installIosTitle: 'Install Al-Mutafawiqat Portal',
    closeLabel: 'Close',
    okLabel: 'OK',
    loadingCloud: 'Connecting securely to Al-Mutafawiqat Portal...',
    loadingPortal: 'Loading your student portal...',
    offlineBanner: 'No internet connection — new updates will sync once you are back online',
    contactDeveloper: 'Developer Contact:',
    whatsapp: 'WhatsApp',
    emailLabel: 'Contact via Email',
    refreshData: 'Refresh',
    logout: 'Sign Out',
    liveSync: 'Live Sync',
    liveConnected: 'Connected to live updates',
    backToLogin: 'Back to Sign In',
    authStudentHeading: 'Student Sign In',
    authAdminHeading: 'School Administration Sign In',
    authStudentSubtitle: 'Sign in using the username and password provided by your school administration.',
    authAdminSubtitle:
      'Authorized sign-in for the principal, directors, and supervisors of Al-Mutafawiqat Second High School in Maysan.',
    authStudentTab: 'Student Login',
    authAdminTab: 'Admin Login',
    authUsernameLabel: 'Username',
    authUsernamePlaceholder: 'Enter your username',
    authPasswordLabel: 'Password',
    authAdminUsernameLabel: 'Admin Username',
    authAdminUsernamePlaceholder: 'Enter admin username',
    authAdminPasswordLabel: 'Admin Password',
    authShowPassword: 'Show password',
    authHidePassword: 'Hide password',
    authSigningIn: 'Signing in...',
    authSignIn: 'Sign In',
    authAdminSignIn: 'Admin Sign In',
    authAdminGoogleRecovery: 'Sign in with Admin Google Account (Setup / Recovery)',
    authMissingStudentCreds: 'Please enter the username and password provided by the school.',
    authMissingAdminCreds: 'Please enter your admin username and password.',
    authInvalidCredsFallback: 'Invalid username or password. Please verify and try again.',
    authInvalidAdminCredsFallback: 'Invalid admin username or password. Please verify and try again.',
    authPanelKicker: 'Instant Cloud Sync · Term & Final Grades · Schedules & Notices',
    authPanelTitle: 'Direct, secure school communication between administration and students',
    authPanelDesc:
      'Dedicated portal for Al-Mutafawiqat Second High School in Maysan to follow weekly timetables, term and final grades, announcements, and study files in real time.',
    tabProfile: 'Student Profile',
    tabProfileShort: 'Profile',
    tabGrades: 'Levels & Grades',
    tabGradesShort: 'Grades',
    tabSchedule: 'Weekly Schedule',
    tabScheduleShort: 'Schedule',
    tabExams: 'Exam Schedule',
    tabExamsShort: 'Exams',
    tabNotices: 'Notices',
    tabNoticesShort: 'Notices',
    tabFiles: 'Files & Images',
    tabFilesShort: 'Files',
    tabMessages: 'Contact Admin',
    tabMessagesShort: 'Messages',
    optionalTag: 'Optional',
    studentSidebarNote:
      'Private student space. Account credentials (username and password) are managed exclusively by the school administration.',
    avatarCardTitle: 'Your Profile Photo',
    avatarVisibleNote: 'Visible only to you and school administration',
    profilePrivateAccountNote: 'This account is strictly private — only you and the school administration can view it',
    avatarHintNote: 'Choose PNG or JPG photo (up to 5 MB)',
    avatarAdd: 'Add Photo',
    avatarChange: 'Change Photo',
    avatarUploading: 'Uploading...',
    avatarRemoveAria: 'Remove profile photo',
    avatarUploadedOk: 'Profile photo updated successfully.',
    avatarRemovedOk: 'Profile photo removed.',
    profileHeading: 'Student Profile & Personal Info',
    birthdateOptionalBadge: 'Birthdate field is completely optional',
    birthdatePrompt: 'Date of Birth (Optional — Day / Month / Year)',
    dayLabel: 'Day',
    monthLabel: 'Month',
    yearLabel: 'Year',
    dayPlaceholder: '— Day (optional) —',
    monthPlaceholder: '— Month (optional) —',
    yearPlaceholder: '— Year (optional) —',
    makeBirthdayPublicTitle: 'Make my birthday public when it arrives (Optional)',
    makeBirthdayPublicDesc:
      'When enabled, a cheerful floral birthday greeting banner appears to school portal members on your birthday (without showing birth year or age) so classmates and teachers can send wishes.',
    saveProfileBtn: 'Save Profile',
    savingLabel: 'Saving...',
    clearBirthdateBtn: 'Clear Birthdate (Skip)',
    profileIncompleteError: 'Please select day, month, and year together, or clear all fields.',
    profileInvalidDateError: 'The selected birthdate is invalid. Please check day, month, and year.',
    profileSavedOk: 'Student profile saved; age and zodiac sign updated.',
    profileClearedBySaveOk: 'Birthdate removed and public celebration turned off.',
    profileClearedOk: 'Birthdate cleared from your profile.',
    noBirthdateTitle: 'No Birthdate Added Yet',
    noBirthdateDesc:
      'Adding your birthdate is completely optional. Once selected, your exact age, next birthday countdown, zodiac sign, and AI daily horoscope bulletin will appear automatically.',
    yourAgeNowLabel: 'Your Current Age',
    totalDaysSinceBirth: 'Total days since birth:',
    daysUnitLabel: 'days',
    nextBirthdayLabel: 'Next Birthday',
    todayIsYourBirthday: 'Today is your birthday!',
    birthdayRoseArrivalTag: 'A bouquet of roses & birthday blessings arriving for you today',
    birthdayOnDateTurning: 'On {date} (turning {age})',
    zodiacTitle: 'Your Zodiac Sign',
    zodiacElementLabel: 'Element:',
    zodiacPeriodLabel: 'Period:',
    horoscopeAiTitlePrefix: 'Daily Forecast Bulletin:',
    horoscopeAiBadge: 'AI Bulletin',
    horoscopeDailyBulletinSub: 'Updated daily',
    horoscopeRefreshBtn: 'Refresh Bulletin',
    horoscopeGenerating: 'Composing your daily zodiac bulletin with AI...',
    horoscopeRetryBtn: 'Retry',
    horoscopeStudyAdviceTitle: 'Study Tip for Today',
    horoscopePositiveFocusTitle: 'Today’s Positive Focus',
    horoscopeFullBulletinTag: 'Full Daily Celestial Bulletin',
    horoscopeFullForecastTitle: 'Full Daily Zodiac Forecast',
    horoscopeCompatibilityTitle: 'Today’s Zodiac Compatibility',
    horoscopeCosmicInsightTitle: 'Daily & Study Insight',
    horoscopeLuckyFocusTitle: 'Lucky Vibes & Focus',
    horoscopeErrorFallback: 'Could not load today’s AI horoscope bulletin right now. Please try again shortly.',
    moreTab: 'More',
    moreMenuTitle: 'More Sections',
    wishesArchiveTitle: 'Your Birthday Wishes Book',
    wishesPublicActive: 'Public birthday celebration is enabled',
    wishesArchiveEmpty:
      'No birthday wishes yet; when your birthday arrives, floral greetings from classmates and teachers will appear here.',
    deleteGreetingAria: 'Delete greeting',
    replyWishBtn: 'Reply',
    replyingToWishLabel: 'Replying to {name}',
    replyWishPlaceholder: 'Write a warm reply to {name}...',
    sendReplyBtn: 'Send Reply',
    replySentOk: 'Your reply was sent.',
    repliesCountLabel: 'Replies ({count})',
    replyPresets: [
      'Thank you so much for the lovely roses and wishes!',
      'Your kind words made my day—wishing you every success!',
    ],
    boardTitle: 'Today’s Floral Birthday Celebrations',
    boardSubtitle: 'Fresh bouquets of roses & wishes are arriving — celebrate your classmates today',
    boardRoseBadge: 'Roses Arriving Today',
    boardOwnBirthdaySuffix: '(Your Birthday Today!)',
    boardShowWishes: 'Send Roses & Wish',
    boardHideWishes: 'Hide Wishes',
    boardWishPlaceholder: 'Write a warm birthday wish for {name}...',
    boardSendWish: 'Send Wish',
    boardSendingWish: 'Sending...',
    boardWishSentOk: 'Your floral birthday wish was sent to {name}.',
    boardReceivedWishes: 'Arriving Wishes & Bouquets',
    boardEmptyOwnWishes: 'Birthday wishes and rose greetings from classmates and teachers will appear here.',
    boardEmptyOtherWishes: 'Be the first to send a rose bouquet and happy birthday wish!',
    boardWishPresets: [
      'Sending a bouquet of roses and wishing you a year filled with joy and success!',
      'Happy Birthday! May your year bloom like roses with top grades and happiness!',
      'Warmest birthday wishes and flowers on your special day!',
    ],
    myLevelPrefix: 'My Academic Standing:',
    noGradesYet: 'No grades yet',
    accountOwnerOnly: 'Private to account owner',
    gradesEmptySubtitle:
      'Your academic standing and grades appear here as soon as added by administration; nobody else can view them.',
    gradesLogHeading: 'Term & Final Grades Record',
    filterAll: 'All',
    filterTerm: 'Term',
    filterFinal: 'Final',
    generalAverage: 'Overall Average',
    recordedSubjects: 'Recorded Subjects',
    passedSubjectsLabel: 'Passed subjects',
    highestSubject: 'Highest Subject',
    noDataLabel: 'No data',
    noGradesRecorded: 'No grades have been recorded for your account yet.',
    noGradesInCategory: 'No grades recorded in this category.',
    supervisedByPrefix: 'Supervised by:',
    messageAboutSubject: 'Inquire about subject',
    passedLabel: 'Passed',
    needsFollowupLabel: 'Needs review',
    termShort: 'Term',
    finalShort: 'Final',
    weeklyScheduleHeading: 'Weekly Schedule',
    scheduleViewAll: 'All',
    scheduleViewText: 'Written',
    scheduleViewImage: 'Image',
    scheduleImageHeading: 'Schedule Image',
    noScheduleImage: 'No schedule image has been uploaded yet.',
    noWrittenPeriodsForDay: 'No written classes scheduled for this day.',
    periodLabel: 'Period',
    zoomLabel: 'Zoom',
    saveLabel: 'Save',
    saveImageLabel: 'Save Image',
    closePreviewAria: 'Close preview',
    examsHeading: 'Exam Schedule',
    examsCountUnit: 'exam(s)',
    noExamsRecorded: 'No upcoming exams scheduled right now.',
    todayLabel: 'Today',
    tomorrowLabel: 'Tomorrow',
    inDaysPrefix: 'In {days} days',
    endedLabel: 'Completed',
    requiredSyllabusPrefix: 'Required syllabus:',
    noticesHeading: 'Notices & Announcements',
    unreadLabel: 'unread',
    noNoticesYet: 'No notices received for your account yet.',
    noticeUrgent: 'Urgent Notice',
    noticeImportant: 'Important Notice',
    noticeNormal: 'Notice',
    newLabel: 'New',
    confirmReadBtn: 'Mark as Read',
    filesHeading: 'School Files & Images',
    filesCountUnit: 'file(s)',
    noFilesYet: 'No files or images uploaded for your class or account yet.',
    downloadFileBtn: 'Download File',
    downloadingFileBtn: 'Downloading...',
    messagesHeading: 'Private Messages with Subject Teachers & Administration',
    messagesSubtitle:
      'Select a subject teacher or school administration to send a private direct message.',
    messagesPrivateBadge: 'Private & Confidential',
    messagesPrivacyNote:
      'Your messages are never visible to other students—only to the subject teacher or administration you select. You can also delete any received or read message from your own view only.',
    messagesBlockedTitle: 'Messaging has been disabled for this account by administration',
    messagesBlockedDesc: 'You cannot send new messages right now.',
    noAdminsToMessage: 'No contact channels are available right now.',
    recipientLabel: 'Recipient (Subject Teacher or Administration)',
    subjectOptionalLabel: 'Subject / Topic (Optional)',
    subjectPlaceholder: 'e.g., Mathematics',
    messageBodyLabel: 'Message',
    messageBodyPlaceholder: 'Write your message or question here...',
    sendMessageBtn: 'Send Private Message',
    sendingMessageBtn: 'Sending...',
    messagesHistoryHeading: 'Your Private Message History',
    noMessagesHistory: 'No private messages sent or received yet.',
    messageAgainBtn: 'Message again',
    yourMessageLabel: 'Your message',
    replyFromPrefix: 'Reply from',
    downloadAttachmentBtn: 'Download Attachment',
    statusReadForSelfOnly: 'Read (delete for you only)',
    statusUnreadCanUnsend: 'Unread (can unsend for both)',
    statusReceivedForSelfOnly: 'Received (delete for you only)',
    confirmUnsendPrompt: 'Unsend and delete for both sides?',
    confirmDeleteSelfPrompt: 'Delete this message from your view only?',
    confirmUnsendBtn: 'Confirm Unsend',
    confirmDeleteSelfBtn: 'Confirm Delete for Me',
    executingBtn: 'Processing...',
    cancelBtn: 'Cancel',
    unsendForBothBtn: 'Unsend for Both',
    deleteForMeOnlyBtn: 'Delete for Me Only',
    msgSentOk: 'Your private message was sent to "{name}". Only the chosen recipient can view it.',
    msgUnsentOk: 'Message unsent and permanently deleted for both sides before reading.',
    msgDeletedSelfOk: 'Message removed from your inbox only; kept in administration archive.',
    msgDeleteErr: 'Could not delete the message.',
    adminNavStudents: 'Students',
    adminNavGrades: 'Grades',
    adminNavCredentials: 'Class Logins',
    adminNavCredentialsShort: 'Logins',
    adminNavMessages: 'Messages',
    adminNavSchedules: 'Schedules',
    adminNavFiles: 'Files',
    adminNavBroadcast: 'Broadcast',
    adminNavSchool: 'School',
    adminNavAdmins: 'Supervisors',
    adminTitleStudents: 'Manage',
    adminTitleGrades: 'Student Levels & Gradebook',
    adminTitleCredentials: 'Class Usernames & Auto Setup',
    adminTitleMessages: 'Private Direct Messages',
    adminTitleSchedules: 'Weekly Schedules (Text & Images)',
    adminTitleFiles: 'Educational Files & Images',
    adminTitleBroadcast: 'Send Group or Private Notice',
    adminTitleSchool: 'School Info & My Account',
    adminTitleAdmins: 'Manage Supervisors & Directors',
    adminLiveShort: 'Live',
    adminDeleteForeverBtn: 'Delete Forever',
    adminConfirmDeleteForever: 'Delete permanently for both?',
    adminConfirmBtn: 'Confirm Delete',
    adminReceivedFromStudent: 'Received from student',
    adminSentFromAdmin: 'Sent by administration',
    telegramLabel: 'Telegram',
    facebookLabel: 'Facebook',
    instagramLabel: 'Instagram',
    websiteLabel: 'Website',
    updateAvailableTitle: 'App update available',
    updateVersionPrefix: 'Version',
    updateNowBtn: 'Update Now',
    updateNativeAutoBtn: 'Download & Update',
    updatingNowLabel: 'Updating...',
    updateDownloadingLabel: 'Downloading update inside app...',
    updatePreparingInstallLabel: 'Starting direct install...',
    updatePermissionPrompt: 'Update downloaded. Enable install permission in Settings, then tap "Install Downloaded Update".',
    installDownloadedBtn: 'Install Downloaded Update',
    downloadPackageBtn: '',
    laterBtn: 'Cancel',
    cancelUpdateBtn: 'Cancel',
    cancelDownloadBtn: 'Cancel Download',
    downloadCanceledMsg: 'Download canceled. You can update anytime by trying again.',
    updateInPlaceNote: 'Direct in-place update — your account, grades, and data stay intact.',
    updateConnectingLabel: 'Connecting to package server...',
    updateCurrentVersionLabel: 'Current',
    updateNextVersionLabel: 'New',
    updateRetryBtn: 'Try Again',
    updateReopenChipLabel: 'Update available',
    updatedBannerToast: 'The portal has been updated successfully.',
    updateRetryError: 'Could not download the update right now. Please check your internet connection and try again.',
  },
  ku: {
    brandName: 'دەروازەی سەرکەوتووان',
    schoolName: 'ئامادەیی سەرکەوتووانی دووەم لە پەروەردەی میسان',
    languageLabel: 'زمان',
    themeLight: 'دۆخی ڕووناک',
    themeDark: 'دۆخی تاریک',
    switchToLight: 'گۆڕین بۆ دۆخی ڕووناک',
    switchToDark: 'گۆڕین بۆ دۆخی تاریک',
    installApp: 'دامەزراندنی ئەپ',
    installIosTitle: 'دامەزراندنی دەروازەی سەرکەوتووان وەک ئەپ',
    closeLabel: 'داخستن',
    okLabel: 'باشە',
    loadingCloud: 'پەیوەندیکردن بە دەروازەی سەرکەوتووانەوە...',
    loadingPortal: 'بارکردنی پەڕەی قوتابی لە دەروازەی سەرکەوتووان...',
    offlineBanner: 'ئینتەرنێت نییە — نوێکارییەکان دوای گەڕانەوەی پەیوەندی دەگەن',
    contactDeveloper: 'پەیوەندی بە گەشەپێدەر:',
    whatsapp: 'واتساپ',
    emailLabel: 'پەیوەندی لە ڕێگەی ئیمەیڵ',
    refreshData: 'نوێکردنەوە',
    logout: 'چوونەدەرەوە',
    liveSync: 'نوێکاری ڕاستەوخۆ',
    liveConnected: 'پەیوەستە بە نوێکاری ڕاستەوخۆ',
    backToLogin: 'گەڕانەوە بۆ چوونەژوورەوە',
    authStudentHeading: 'چوونەژوورەوەی قوتابی',
    authAdminHeading: 'چوونەژوورەوەی کارگێڕی قوتابخانە',
    authStudentSubtitle: 'بە ناوی بەکارهێنەر و وشەی تێپەڕ بچۆرە ژوورەوە کە لە لایەن قوتابخانەوە پێت دراوە.',
    authAdminSubtitle:
      'چوونەژوورەوەی بەڕێوەبەری سەرەکی، بەڕێوەبەر و سەرپەرشتیارانی ئامادەیی سەرکەوتووانی دووەم لە میسان.',
    authStudentTab: 'چوونەژوورەوەی قوتابی',
    authAdminTab: 'چوونەژوورەوەی کارگێڕی',
    authUsernameLabel: 'ناوی بەکارهێنەر',
    authUsernamePlaceholder: 'ناوی بەکارهێنەر بنووسە',
    authPasswordLabel: 'وشەی تێپەڕ',
    authAdminUsernameLabel: 'ناوی بەکارهێنەری کارگێڕی',
    authAdminUsernamePlaceholder: 'ناوی بەکارهێنەری کارگێڕی بنووسە',
    authAdminPasswordLabel: 'وشەی تێپەڕی کارگێڕی',
    authShowPassword: 'پیشاندانی وشەی تێپەڕ',
    authHidePassword: 'شاردنەوەی وشەی تێپەڕ',
    authSigningIn: 'چوونەژوورەوە...',
    authSignIn: 'چوونەژوورەوە',
    authAdminSignIn: 'چوونەژوورەوەی کارگێڕی',
    authAdminGoogleRecovery: 'چوونەژوورەوە بە هەژماری Google کارگێڕی (ڕێکخستنی سەرەتا / گەڕاندنەوە)',
    authMissingStudentCreds: 'تکایە ناوی بەکارهێنەر و وشەی تێپەڕی قوتابخانە بنووسە.',
    authMissingAdminCreds: 'تکایە ناوی بەکارهێنەر و وشەی تێپەڕی کارگێڕی بنووسە.',
    authInvalidCredsFallback: 'ناوی بەکارهێنەر یان وشەی تێپەڕ هەڵەیە، تکایە دڵنیابە و دووبارە هەوڵبدە.',
    authInvalidAdminCredsFallback:
      'ناوی بەکارهێنەر یان وشەی تێپەڕی کارگێڕی هەڵەیە، تکایە دووبارە هەوڵبدە.',
    authPanelKicker: 'هاوکاتکردنی خێرای هەور · تۆماری نمرەی وەرز و کۆتایی · خشتە و ئاگادارییەکان',
    authPanelTitle: 'پەیوەندی ڕاستەوخۆ و پارێزراو لە نێوان کارگێڕی و قوتابیدا',
    authPanelDesc:
      'پلاتفۆرمی تایبەت بە ئامادەیی سەرکەوتووانی دووەم لە میسان بۆ شوێنکەوتنی خشتەی هەفتانە، نمرەکان، ئاگاداری و فایلە خوێندنییەکان.',
    tabProfile: 'پرۆفایلی قوتابی',
    tabProfileShort: 'پرۆفایل',
    tabGrades: 'ئاست و نمرەکان',
    tabGradesShort: 'نمرەکان',
    tabSchedule: 'خشتەی هەفتانە',
    tabScheduleShort: 'خشتە',
    tabExams: 'خشتەی تاقیکردنەوەکان',
    tabExamsShort: 'تاقیکردنەوە',
    tabNotices: 'ئاگادارییەکان',
    tabNoticesShort: 'ئاگاداری',
    tabFiles: 'فایل و وێنەکان',
    tabFilesShort: 'فایلەکان',
    tabMessages: 'پەیوەندی بە کارگێڕی',
    tabMessagesShort: 'پەیامەکان',
    optionalTag: 'دڵخواز',
    studentSidebarNote:
      'پەڕەی تایبەتی قوتابی. بەڕێوەبردنی زانیاری چوونەژوورەوە تەنها لە لایەن کارگێڕی یان سەرپەرشتیارەوە دەکرێت.',
    avatarCardTitle: 'وێنەی هەژمارەکەت',
    avatarVisibleNote: 'تەنها بۆ تۆ و کارگێڕی قوتابخانە دەردەکەوێت',
    profilePrivateAccountNote: 'ئەم هەژمارە تایبەتە و کەس ناتوانێت بیبینێت، تەنها خۆت و کارگێڕی قوتابخانە',
    avatarHintNote: 'وێنەی PNG یان JPG هەڵبژێرە (تا 5 MB)',
    avatarAdd: 'دانانی وێنە',
    avatarChange: 'گۆڕینی وێنە',
    avatarUploading: 'باردەکرێت...',
    avatarRemoveAria: 'سڕینەوەی وێنەی پرۆفایل',
    avatarUploadedOk: 'وێنەی پرۆفایلەکەت بە سەرکەوتوویی نوێکرایەوە.',
    avatarRemovedOk: 'وێنەی پرۆفایل سڕایەوە.',
    profileHeading: 'پرۆفایلی قوتابی و زانیاری کەسی',
    birthdateOptionalBadge: 'بەشی لەدایکبوون بە تەواوی دڵخوازانەیە',
    birthdatePrompt: 'ڕۆژی لەدایکبوون (دڵخوازانە — ڕۆژ / مانگ / ساڵ)',
    dayLabel: 'ڕۆژ',
    monthLabel: 'مانگ',
    yearLabel: 'ساڵ',
    dayPlaceholder: '— ڕۆژ (دڵخواز) —',
    monthPlaceholder: '— مانگ (دڵخواز) —',
    yearPlaceholder: '— ساڵ (دڵخواز) —',
    makeBirthdayPublicTitle: 'ڕۆژی لەدایکبوونم بکرێت بە گشتی لە کاتی هاتنیدا (دڵخوازانە)',
    makeBirthdayPublicDesc:
      'لە کاتی چالاککردنیدا، لە ڕۆژی لەدایکبوونتدا پەیامی پیرۆزبایی و گوڵ بۆ هەموو بەکارهێنەرانی دەروازەکە دەردەکەوێت (بەبێ پیشاندانی ساڵ و تەمەن) بۆ وەرگرتنی پیرۆزبایی.',
    saveProfileBtn: 'پاشەکەوتکردن',
    savingLabel: 'پاشەکەوت دەکرێت...',
    clearBirthdateBtn: 'سڕینەوەی ڕۆژی لەدایکبوون',
    profileIncompleteError: 'تکایە ڕۆژ، مانگ و ساڵ پێکەوە هەڵبژێرە یان هەموویان بسڕەوە.',
    profileInvalidDateError: 'ڕۆژی لەدایکبوونی هەڵبژێردراو دروست نییە.',
    profileSavedOk: 'زانیاری قوتابی پاشەکەوت کرا و تەمەن و بورج نوێکرانەوە.',
    profileClearedBySaveOk: 'ڕۆژی لەدایکبوون لابرا و پیرۆزبایی گشتی ناچالاک کرا.',
    profileClearedOk: 'ڕۆژی لەدایکبوون لە پرۆفایلەکەت سڕایەوە.',
    noBirthdateTitle: 'هێشتا ڕۆژی لەدایکبوون دیاری نەکراوە',
    noBirthdateDesc:
      'نووسینی ڕۆژی لەدایکبوون بە تەواوی دڵخوازانەیە. دوای هەڵبژاردنی، تەمەنی وردت، ژماردنی پێچەوانە بۆ لەدایکبوونی داهاتوو، بورج و پێشبینی ڕۆژانەی بورجەکەت بە زیرەکی دەستکرد دەردەکەون.',
    yourAgeNowLabel: 'تەمەنی ئێستات',
    totalDaysSinceBirth: 'کۆی ڕۆژەکان لە لەدایکبوونەوە:',
    daysUnitLabel: 'ڕۆژ',
    nextBirthdayLabel: 'لەدایکبوونی داهاتوو',
    todayIsYourBirthday: 'ئەمڕۆ ڕۆژی لەدایکبوونتە، پیرۆزە!',
    birthdayRoseArrivalTag: 'چەپکە گوڵ و پیرۆزبایی تایبەت لە ڕۆژی لەدایکبوونتدا دەگات',
    birthdayOnDateTurning: 'لە ڕێکەوتی {date} (دەبیتە {age} ساڵ)',
    zodiacTitle: 'بورجی فەلەکیت',
    zodiacElementLabel: 'توخم:',
    zodiacPeriodLabel: 'ماوە:',
    horoscopeAiTitlePrefix: 'ڕاپۆرتی ڕۆژانەی',
    horoscopeAiBadge: 'بڵاوکراوەی زیرەکی دەستکرد',
    horoscopeDailyBulletinSub: 'ڕاپۆرتی ڕۆژانە',
    horoscopeRefreshBtn: 'نوێکردنەوە',
    horoscopeGenerating: 'ئامادەکردنی ڕاپۆرتی ڕۆژانەی بورجەکەت بە زیرەکی دەستکرد...',
    horoscopeRetryBtn: 'هەوڵدانەوە',
    horoscopeStudyAdviceTitle: 'ئامۆژگاری خوێندن بۆ ئەمڕۆ',
    horoscopePositiveFocusTitle: 'وزەی ئەرێنی ئەمڕۆ',
    horoscopeFullBulletinTag: 'بڵاوکراوەی تەواوی ڕۆژانەی بورج',
    horoscopeFullForecastTitle: 'پێشبینی تەواوی ئەمڕۆی بورج',
    horoscopeCompatibilityTitle: 'گونجانی بورجەکەت ئەمڕۆ',
    horoscopeCosmicInsightTitle: 'ئامۆژگاری ڕۆژانە و خوێندن',
    horoscopeLuckyFocusTitle: 'وزە و ژمارەی بەختی ئەمڕۆ',
    horoscopeErrorFallback: 'لەم کاتەدا نەتوانرا ڕاپۆرتی ڕۆژانەی بورج بهێنرێت، تکایە دووبارە هەوڵبدە.',
    moreTab: 'زیاتر',
    moreMenuTitle: 'بەشە زیادەکان',
    wishesArchiveTitle: 'دەفتەری پیرۆزباییەکانی لەدایکبوونت',
    wishesPublicActive: 'لەدایکبوون وەک گشتی چالاکە',
    wishesArchiveEmpty:
      'هێشتا هیچ پیرۆزباییەک تۆمار نەکراوە؛ لە ڕۆژی لەدایکبوونتدا گوڵ و پیرۆزبایی هاوپۆل و مامۆستاکان دەگەن.',
    deleteGreetingAria: 'سڕینەوەی پیرۆزبایی',
    replyWishBtn: 'وەڵامدانەوە',
    replyingToWishLabel: 'وەڵامدانەوە بۆ {name}',
    replyWishPlaceholder: 'وەڵامێکی جوان بۆ {name} بنووسە...',
    sendReplyBtn: 'ناردنی وەڵام',
    replySentOk: 'وەڵامەکەت بە سەرکەوتوویی نێردرا.',
    repliesCountLabel: 'وەڵامەکان ({count})',
    replyPresets: [
      'زۆر سوپاس بۆ ئەم پیرۆزباییە جوانە و چەپکە گوڵەکە!',
      'قسە جوانەکانت دڵخۆشی کردم، هیوای سەرکەوتنت بۆ دەخوازم!',
    ],
    boardTitle: 'چەپکە گوڵ و پیرۆزبایی لەدایکبووانی ئەمڕۆ',
    boardSubtitle: 'چەپکە گوڵ و پیرۆزبایی جوان دەگەن — هاوبەشی خۆشی هاوپۆلەکانت بکە',
    boardRoseBadge: 'گوڵ و پیرۆزبایی دەگات',
    boardOwnBirthdaySuffix: '(ڕۆژی لەدایکبوونی تۆیە!)',
    boardShowWishes: 'ناردنی گوڵ و پیرۆزبایی',
    boardHideWishes: 'شاردنەوەی پیرۆزباییەکان',
    boardWishPlaceholder: 'پیرۆزباییەکی جوان بۆ {name} بنووسە...',
    boardSendWish: 'ناردنی پیرۆزبایی',
    boardSendingWish: 'دەنێردرێت...',
    boardWishSentOk: 'چەپکە گوڵ و پیرۆزباییەکەت بە سەرکەوتوویی بۆ {name} نێردرا.',
    boardReceivedWishes: 'پیرۆزبایی و گوڵە گەیشتووەکان',
    boardEmptyOwnWishes: 'لێرەدا گوڵ و پیرۆزبایی هاوپۆل و مامۆستاکانت دەردەکەون.',
    boardEmptyOtherWishes: 'یەکەم کەس بە کە چەپکە گوڵ و پیرۆزبایی لەدایکبوون دەنێرێت!',
    boardWishPresets: [
      'چەپکە گوڵێک و هەزار پیرۆزبایی، هەموو ساڵێکت بە خۆشی و تەندروستی و سەرکەوتن بێت!',
      'ڕۆژی لەدایکبوونت پیرۆز بێت وەک گوڵەکان، هیوای سەرکەوتنی بەردەوامت بۆ دەخوازین!',
      'جوانترین چەپکە گوڵ و پیرۆزبایی بۆ ڕۆژی لەدایکبوونی بەختەوەرت!',
    ],
    myLevelPrefix: 'ئاستی خوێندنم:',
    noGradesYet: 'هێشتا نمرە نییە',
    accountOwnerOnly: 'تایبەتە بە خاوەن هەژمار',
    gradesEmptySubtitle:
      'ئاست و نمرەکانت لێرەدا دەردەکەون هەر کە لە لایەن کارگێڕییەوە زیاد کران؛ هیچ کەسێکی تر ناتوانێت بیانبینێت.',
    gradesLogHeading: 'تۆماری نمرەی وەرز و کۆتایی',
    filterAll: 'هەمووی',
    filterTerm: 'وەرزانە',
    filterFinal: 'کۆتایی',
    generalAverage: 'تێکڕای گشتی',
    recordedSubjects: 'وانە تۆمارکراوەکان',
    passedSubjectsLabel: 'وانە سەرکەوتووەکان',
    highestSubject: 'بەرزترین وانە',
    noDataLabel: 'داتا نییە',
    noGradesRecorded: 'تا ئێستا کارگێڕی نمرەی بۆ هەژمارەکەت زیاد نەکردووە.',
    noGradesInCategory: 'لەم بەشەدا هیچ نمرەیەک تۆمار نەکراوە.',
    supervisedByPrefix: 'بە سەرپەرشتی:',
    messageAboutSubject: 'پەیوەندی لەسەر وانەکە',
    passedLabel: 'سەرکەوتوو',
    needsFollowupLabel: 'پێویستی بە بەدواداچوونە',
    termShort: 'وەرزانە',
    finalShort: 'کۆتایی',
    weeklyScheduleHeading: 'خشتەی هەفتانە',
    scheduleViewAll: 'هەمووی',
    scheduleViewText: 'نووسراو',
    scheduleViewImage: 'وێنە',
    scheduleImageHeading: 'وێنەی خشتەی هەفتانە',
    noScheduleImage: 'هێشتا وێنەی خشتەی هەفتانە بار نەکراوە.',
    noWrittenPeriodsForDay: 'بۆ ئەم ڕۆژە هیچ وانەیەکی نووسراو نییە.',
    periodLabel: 'وانەی',
    zoomLabel: 'گەورەکردن',
    saveLabel: 'پاشەکەوت',
    saveImageLabel: 'پاشەکەوتکردنی وێنە',
    closePreviewAria: 'داخستنی پێشبینین',
    examsHeading: 'خشتەی تاقیکردنەوەکان',
    examsCountUnit: 'تاقیکردنەوە',
    noExamsRecorded: 'لەم کاتەدا هیچ کاتێکی تاقیکردنەوە تۆمار نەکراوە.',
    todayLabel: 'ئەمڕۆ',
    tomorrowLabel: 'سبەینێ',
    inDaysPrefix: 'دوای {days} ڕۆژ',
    endedLabel: 'تەواو بوو',
    requiredSyllabusPrefix: 'بابەتی داواکراو:',
    noticesHeading: 'ئاگاداری و ڕاگەیاندنەکان',
    unreadLabel: 'نەخوێندراوە',
    noNoticesYet: 'تا ئێستا هیچ ئاگادارییەک نەگەیشتووە.',
    noticeUrgent: 'ئاگاداری بەپەلە',
    noticeImportant: 'ئاگاداری گرنگ',
    noticeNormal: 'ئاگاداری',
    newLabel: 'نوێ',
    confirmReadBtn: 'خوێندمەوە',
    filesHeading: 'فایل و وێنەکانی قوتابخانە',
    filesCountUnit: 'فایل',
    noFilesYet: 'تا ئێستا هیچ فایل و وێنەیەک بۆ پۆلەکەت بار نەکراوە.',
    downloadFileBtn: 'داگرتنی فایل',
    downloadingFileBtn: 'دادەگیرێت...',
    messagesHeading: 'پەیوەندی تایبەت لەگەڵ مامۆستای وانە یان کارگێڕی قوتابخانە',
    messagesSubtitle:
      'مامۆستای وانە یان کارگێڕی قوتابخانە هەڵبژێرە بۆ ناردنی پەیامی تایبەت و ڕاستەوخۆ.',
    messagesPrivateBadge: 'پەیوەندی نهێنی و تایبەت',
    messagesPrivacyNote:
      'پەیامەکەت بۆ هیچ قوتابییەکی تر دەرناکەوێت، تەنها بۆ ئەو مامۆستا یان کارگێڕییە دێت کە دیاریت کردووە. هەروەها دەتوانیت هەر پەیامێک تەنها لای خۆت بسڕیتەوە.',
    messagesBlockedTitle: 'تایبەتمەندی نامە ناردن بۆ ئەم هەژمارە لە لایەن کارگێڕییەوە ڕاگیراوە',
    messagesBlockedDesc: 'لەم کاتەدا ناتوانیت نامەی نوێ بنێریت.',
    noAdminsToMessage: 'هیچ کەناڵێکی پەیوەندی لەبەردەست نییە.',
    recipientLabel: 'وەرگر (مامۆستای وانە یان کارگێڕی)',
    subjectOptionalLabel: 'وانە / بابەت (دڵخواز)',
    subjectPlaceholder: 'نموونە: بیرکاری',
    messageBodyLabel: 'دەقی پەیام',
    messageBodyPlaceholder: 'پەیامەکەت یان پرسیارەکەت لێرە بنووسە...',
    sendMessageBtn: 'ناردنی پەیامی تایبەت',
    sendingMessageBtn: 'دەنێردرێت...',
    messagesHistoryHeading: 'تۆماری پەیامە تایبەتەکانت',
    noMessagesHistory: 'هێشتا هیچ پەیامێکی تایبەتت نەناردووە.',
    messageAgainBtn: 'دووبارە پەیام بنێرە',
    yourMessageLabel: 'پەیامەکەت',
    replyFromPrefix: 'وەڵامی',
    downloadAttachmentBtn: 'داگرتنی هاوپێچ',
    statusReadForSelfOnly: 'خوێنراوەتەوە (سڕینەوە تەنها لای خۆت)',
    statusUnreadCanUnsend: 'نەخوێنراوەتەوە (دەکرێت هەڵبوەشێنرێتەوە)',
    statusReceivedForSelfOnly: 'پەیامی وەرگیراو (سڕینەوە تەنها لای خۆت)',
    confirmUnsendPrompt: 'بە تەواوی لای هەردوولا بسڕدرێتەوە؟',
    confirmDeleteSelfPrompt: 'ئەم پەیامە تەنها لای خۆت بسڕدرێتەوە؟',
    confirmUnsendBtn: 'دڵنیابوون لە هەڵوەشاندنەوە',
    confirmDeleteSelfBtn: 'سڕینەوە تەنها لای من',
    executingBtn: 'جێبەجێ دەکرێت...',
    cancelBtn: 'پاشگەزبوونەوە',
    unsendForBothBtn: 'هەڵوەشاندنەوە بۆ هەردوولا',
    deleteForMeOnlyBtn: 'سڕینەوە تەنها لای من',
    msgSentOk: 'پەیامە تایبەتەکەت بە سەرکەوتوویی بۆ «{name}» نێردرا.',
    msgUnsentOk: 'پەیامەکە پێش خوێندنەوە هەڵوەشایەوە و لای هەردوولا سڕایەوە.',
    msgDeletedSelfOk: 'پەیامەکە تەنها لای تۆ سڕایەوە و لە ئەرشیفی کارگێڕیدا دەمێنێتەوە.',
    msgDeleteErr: 'سڕینەوەی پەیامەکە سەرکەوتوو نەبوو.',
    adminNavStudents: 'قوتابیان',
    adminNavGrades: 'نمرەکان',
    adminNavCredentials: 'هەژماری پۆلەکان',
    adminNavCredentialsShort: 'هەژمارەکان',
    adminNavMessages: 'پەیامەکان',
    adminNavSchedules: 'خشتەکان',
    adminNavFiles: 'فایلەکان',
    adminNavBroadcast: 'ئاگاداری',
    adminNavSchool: 'قوتابخانە',
    adminNavAdmins: 'سەرپەرشتیاران',
    adminTitleStudents: 'بەڕێوەبردنی',
    adminTitleGrades: 'ئاستی قوتابیان و تۆماری نمرە',
    adminTitleCredentials: 'ناوی بەکارهێنەری پۆلەکان و دروستکردنی خۆکار',
    adminTitleMessages: 'پەیامە تایبەتە هاتووەکان',
    adminTitleSchedules: 'خشتە هەفتانەکان (نووسین و وێنە)',
    adminTitleFiles: 'فایل و وێنە پەروەردەییەکان',
    adminTitleBroadcast: 'ناردنی ئاگاداری گشتی یان تایبەت',
    adminTitleSchool: 'زانیاری قوتابخانە و هەژمارەکەم',
    adminTitleAdmins: 'بەڕێوەبردنی سەرپەرشتیاران و بەڕێوەبەران',
    adminLiveShort: 'ڕاستەوخۆ',
    adminDeleteForeverBtn: 'سڕینەوەی هەمیشەیی',
    adminConfirmDeleteForever: 'سڕینەوەی هەمیشەیی لای هەردوولا؟',
    adminConfirmBtn: 'دڵنیابوون',
    adminReceivedFromStudent: 'پەیامی وەرگیراو لە قوتابییەوە',
    adminSentFromAdmin: 'پەیامی نێردراو لە کارگێڕییەوە',
    telegramLabel: 'تیلێگرام',
    facebookLabel: 'فەیسبووک',
    instagramLabel: 'ئینستاگرام',
    websiteLabel: 'ماڵپەڕ',
    updateAvailableTitle: 'نوێکردنەوەی ئەپ بەردەستە',
    updateVersionPrefix: 'وەشان',
    updateNowBtn: 'نوێکردنەوە ئێستا',
    updateNativeAutoBtn: 'داگرتن و نوێکردنەوە',
    updatingNowLabel: 'نوێ دەکرێتەوە...',
    updateDownloadingLabel: 'نوێکاری لە ناو ئەپدا دادەگیرێت...',
    updatePreparingInstallLabel: 'دەستپێکردنی دامەزراندنی ڕاستەوخۆ...',
    updatePermissionPrompt: 'نوێکاری داگیرا. تکایە ڕێگەدان بە دامەزراندن لە ڕێکخستنەکان چالاک بکە و پاشان کلیک لە «دامەزراندنی نوێکاری ئێستا» بکە.',
    installDownloadedBtn: 'دامەزراندنی نوێکاری ئێستا',
    downloadPackageBtn: '',
    laterBtn: 'هەڵوەشاندنەوە',
    cancelUpdateBtn: 'هەڵوەشاندنەوە',
    cancelDownloadBtn: 'ڕاگرتنی داگرتن',
    downloadCanceledMsg: 'داگرتن ڕاگیرا. دەتوانیت هەر کاتێک بتەوێت دووبارە نوێ بکەیتەوە.',
    updateInPlaceNote: 'نوێکردنەوەی ڕاستەوخۆ لە ناو ئەپ — هیچ زانیاری و نمرەیەک ناسڕێتەوە.',
    updateConnectingLabel: 'پەیوەندیکردن بە سێرڤەری پاکێجەوە...',
    updateCurrentVersionLabel: 'ئێستا',
    updateNextVersionLabel: 'نوێ',
    updateRetryBtn: 'دووبارە هەوڵبدە',
    updateReopenChipLabel: 'نوێکاری بەردەستە',
    updatedBannerToast: 'دەروازە بە سەرکەوتوویی نوێ کرایەوە.',
    updateRetryError: 'لەم کاتەدا نەتوانرا نوێکاری دابگیرێت، تکایە هێڵی ئینتەرنێت بپشکنە و دووبارە هەوڵبدە.',
  },
};

export function getTranslations(lang: AppLanguage): AppTranslations {
  return TRANSLATIONS[lang] ?? TRANSLATIONS.ar;
}

export function formatTemplate(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_match, key: string) =>
    key in vars ? String(vars[key]) : ''
  );
}

const MONTH_NAMES_BY_LANG: Record<AppLanguage, readonly string[]> = {
  ar: [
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
  ],
  en: [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ],
  ku: [
    'کانوونی دووەم',
    'شوبات',
    'ئازار',
    'نیسان',
    'ئایار',
    'حوزەیران',
    'تەمموز',
    'ئاب',
    'ئەیلوول',
    'تشرینی یەکەم',
    'تشرینی دووەم',
    'کانوونی یەکەم',
  ],
};

export function getLocalizedMonths(lang: AppLanguage): readonly string[] {
  return MONTH_NAMES_BY_LANG[lang] ?? MONTH_NAMES_BY_LANG.ar;
}

export function formatLocalizedDateParts(
  year: number,
  month: number,
  day: number,
  lang: AppLanguage
): string {
  const monthName = getLocalizedMonths(lang)[month - 1] ?? String(month);
  if (lang === 'en') {
    return `${monthName} ${day}, ${year}`;
  }
  return `${day} ${monthName} ${year}`;
}

export function formatLocalizedAge(
  years: number,
  months: number,
  days: number,
  lang: AppLanguage,
  arabicFallback: string
): string {
  if (lang === 'ar') return arabicFallback;
  if (lang === 'en') {
    const parts: string[] = [];
    if (years > 0) parts.push(`${years} ${years === 1 ? 'year' : 'years'}`);
    if (months > 0) parts.push(`${months} ${months === 1 ? 'month' : 'months'}`);
    if (days > 0 || parts.length === 0) parts.push(`${days} ${days === 1 ? 'day' : 'days'}`);
    return parts.join(', ');
  }
  const parts: string[] = [];
  if (years > 0) parts.push(`${years} ساڵ`);
  if (months > 0) parts.push(`${months} مانگ`);
  if (days > 0 || parts.length === 0) parts.push(`${days} ڕۆژ`);
  return parts.join(' و ');
}

export function formatLocalizedDaysUntilBirthday(daysUntil: number, lang: AppLanguage): string {
  if (lang === 'en') {
    return daysUntil === 1 ? '1 day remaining' : `${daysUntil} days remaining`;
  }
  if (lang === 'ku') {
    return `${daysUntil} ڕۆژ ماوە`;
  }
  if (daysUntil === 1) return 'متبقي يوم واحد';
  if (daysUntil <= 10) return `متبقي ${daysUntil} أيام`;
  return `متبقي ${daysUntil} يوماً`;
}

const DAY_LABELS: Record<AppLanguage, Record<DayOfWeek, string>> = {
  ar: {
    الأحد: 'الأحد',
    الإثنين: 'الإثنين',
    الثلاثاء: 'الثلاثاء',
    الأربعاء: 'الأربعاء',
    الخميس: 'الخميس',
    السبت: 'السبت',
  },
  en: {
    الأحد: 'Sunday',
    الإثنين: 'Monday',
    الثلاثاء: 'Tuesday',
    الأربعاء: 'Wednesday',
    الخميس: 'Thursday',
    السبت: 'Saturday',
  },
  ku: {
    الأحد: 'یەکشەممە',
    الإثنين: 'دووشەممە',
    الثلاثاء: 'سێشەممە',
    الأربعاء: 'چوارشەممە',
    الخميس: 'پێنجشەممە',
    السبت: 'شەممە',
  },
};

export function localizeDayOfWeek(day: DayOfWeek, lang: AppLanguage): string {
  return DAY_LABELS[lang]?.[day] ?? day;
}

export function localizeAdminRole(
  role: AdminRoleLevel,
  lang: AppLanguage,
  isPrimary?: boolean
): string {
  if (lang === 'en') {
    if (isPrimary || role === 'primary') return 'Primary Admin';
    if (role === 'director') return 'School Principal';
    return 'Supervisor / Teacher';
  }
  if (lang === 'ku') {
    if (isPrimary || role === 'primary') return 'بەڕێوەبەری سەرەکی';
    if (role === 'director') return 'بەڕێوەبەری قوتابخانە';
    return 'سەرپەرشتیار / مامۆستا';
  }
  if (isPrimary || role === 'primary') return 'الأدمن الرئيسي';
  if (role === 'director') return 'مدير المدرسة';
  return 'مشرف مادة / مدرسة';
}

export function localizePerformanceLabel(level: PerformanceLevelKey, lang: AppLanguage): string {
  if (lang === 'ar') {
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
        return 'لا توجد درجات';
    }
  }
  if (lang === 'en') {
    switch (level) {
      case 'excellent':
        return 'Excellent';
      case 'very_good':
        return 'Very Good';
      case 'good':
        return 'Good';
      case 'medium':
        return 'Fair';
      case 'acceptable':
        return 'Pass';
      case 'weak':
        return 'Needs Support';
      case 'ungraded':
        return 'No Grades';
    }
  }
  switch (level) {
    case 'excellent':
      return 'نایاب';
    case 'very_good':
      return 'زۆر باش';
    case 'good':
      return 'باش';
    case 'medium':
      return 'ناوەند';
    case 'acceptable':
      return 'پەسەند';
    case 'weak':
      return 'لاواز';
    case 'ungraded':
      return 'نمرە نییە';
  }
}

export interface LocalizedZodiacDetails {
  name: string;
  element: string;
  dateRange: string;
  traits: string;
}

const LOCALIZED_ZODIAC: Record<AppLanguage, Record<ZodiacSignKey, LocalizedZodiacDetails>> = {
  ar: {
    capricorn: {
      name: 'برج الجدي',
      element: 'ترابي',
      dateRange: '22 كانون الأول – 19 كانون الثاني',
      traits: 'مثابرة، تنظيم عالٍ، وطموح هادئ نحو التفوق.',
    },
    aquarius: {
      name: 'برج الدلو',
      element: 'هوائي',
      dateRange: '20 كانون الثاني – 18 شباط',
      traits: 'تفكير إبداعي، فضول معرفي، وروح تعاون جميلة.',
    },
    pisces: {
      name: 'برج الحوت',
      element: 'مائي',
      dateRange: '19 شباط – 20 آذار',
      traits: 'حس فني مرهف، تعاطف صادق، وخيال واسع.',
    },
    aries: {
      name: 'برج الحمل',
      element: 'ناري',
      dateRange: '21 آذار – 19 نيسان',
      traits: 'حماس متجدد، مبادرة جريئة، وطاقة قيادية.',
    },
    taurus: {
      name: 'برج الثور',
      element: 'ترابي',
      dateRange: '20 نيسان – 20 أيار',
      traits: 'ثبات وهدوء، صبر في المذاكرة، وإخلاص في الصداقة.',
    },
    gemini: {
      name: 'برج الجوزاء',
      element: 'هوائي',
      dateRange: '21 أيار – 20 حزيران',
      traits: 'سرعة بديهة، حب القراءة، ومهارة عالية في التواصل.',
    },
    cancer: {
      name: 'برج السرطان',
      element: 'مائي',
      dateRange: '21 حزيران – 22 تموز',
      traits: 'اهتمام بالآخرين، ذاكرة قوية، وإحساس بالمسؤولية.',
    },
    leo: {
      name: 'برج الأسد',
      element: 'ناري',
      dateRange: '23 تموز – 22 آب',
      traits: 'ثقة بالنفس، حضور مشرق، وسخاء في مساعدة الزميلات.',
    },
    virgo: {
      name: 'برج العذراء',
      element: 'ترابي',
      dateRange: '23 آب – 22 أيلول',
      traits: 'دقة في التفاصيل، ترتيب الدفاتر، وحب الإتقان.',
    },
    libra: {
      name: 'برج الميزان',
      element: 'هوائي',
      dateRange: '23 أيلول – 22 تشرين الأول',
      traits: 'توازن واتزان، ذوق رفيع، وعدل في التعامل.',
    },
    scorpio: {
      name: 'برج العقرب',
      element: 'مائي',
      dateRange: '23 تشرين الأول – 21 تشرين الثاني',
      traits: 'تركيز عميق، عزيمة قوية، وشغف باكتشاف الحقائق.',
    },
    sagittarius: {
      name: 'برج القوس',
      element: 'ناري',
      dateRange: '22 تشرين الثاني – 21 كانون الأول',
      traits: 'تفاؤل مشرق، حب الاستطلاع، ونظرة مستقبلية رحبة.',
    },
  },
  en: {
    capricorn: {
      name: 'Capricorn',
      element: 'Earth',
      dateRange: 'Dec 22 – Jan 19',
      traits: 'Steadfast perseverance, strong organization, and calm ambition toward excellence.',
    },
    aquarius: {
      name: 'Aquarius',
      element: 'Air',
      dateRange: 'Jan 20 – Feb 18',
      traits: 'Creative thinking, curiosity for knowledge, and a warm collaborative spirit.',
    },
    pisces: {
      name: 'Pisces',
      element: 'Water',
      dateRange: 'Feb 19 – Mar 20',
      traits: 'Artistic sensitivity, genuine empathy, and vivid imagination.',
    },
    aries: {
      name: 'Aries',
      element: 'Fire',
      dateRange: 'Mar 21 – Apr 19',
      traits: 'Renewed enthusiasm, bold initiative, and natural leadership.',
    },
    taurus: {
      name: 'Taurus',
      element: 'Earth',
      dateRange: 'Apr 20 – May 20',
      traits: 'Steady calm, patience in studying, and loyalty in friendship.',
    },
    gemini: {
      name: 'Gemini',
      element: 'Air',
      dateRange: 'May 21 – Jun 20',
      traits: 'Quick wit, love of reading, and strong communication skills.',
    },
    cancer: {
      name: 'Cancer',
      element: 'Water',
      dateRange: 'Jun 21 – Jul 22',
      traits: 'Care for others, sharp memory, and a strong sense of responsibility.',
    },
    leo: {
      name: 'Leo',
      element: 'Fire',
      dateRange: 'Jul 23 – Aug 22',
      traits: 'Self-confidence, radiant presence, and generosity in helping classmates.',
    },
    virgo: {
      name: 'Virgo',
      element: 'Earth',
      dateRange: 'Aug 23 – Sep 22',
      traits: 'Attention to detail, neat study notes, and dedication to mastery.',
    },
    libra: {
      name: 'Libra',
      element: 'Air',
      dateRange: 'Sep 23 – Oct 22',
      traits: 'Graceful balance, refined taste, and fairness with others.',
    },
    scorpio: {
      name: 'Scorpio',
      element: 'Water',
      dateRange: 'Oct 23 – Nov 21',
      traits: 'Deep concentration, strong willpower, and passion for discovery.',
    },
    sagittarius: {
      name: 'Sagittarius',
      element: 'Fire',
      dateRange: 'Nov 22 – Dec 21',
      traits: 'Bright optimism, curiosity, and an open outlook toward the future.',
    },
  },
  ku: {
    capricorn: {
      name: 'بورجی گیسک',
      element: 'خاکی',
      dateRange: '22 کانوونی یەکەم – 19 کانوونی دووەم',
      traits: 'کۆڵنەدان، ڕێکخستنی بەرز، و ویستی ئارام بەرەو پێشکەوتن.',
    },
    aquarius: {
      name: 'بورجی سەتڵ',
      element: 'هەوایی',
      dateRange: '20 کانوونی دووەم – 18 شوبات',
      traits: 'بیرکردنەوەی داهێنەرانە، حەزی زانیاری، و ڕۆحی هاوکاری جوان.',
    },
    pisces: {
      name: 'بورجی ماسی',
      element: 'ئاوی',
      dateRange: '19 شوبات – 20 ئازار',
      traits: 'هەستی هونەری ناسک، دڵسۆزی، و خەیاڵێکی فراوان.',
    },
    aries: {
      name: 'بورجی کاوڕ',
      element: 'ئاگری',
      dateRange: '21 ئازار – 19 نیسان',
      traits: 'جۆش و خرۆشی نوێ، دەستپێشخەری بوێرانە، و وزەی سەرکردایەتی.',
    },
    taurus: {
      name: 'بورجی گا',
      element: 'خاکی',
      dateRange: '20 نیسان – 20 ئایار',
      traits: 'جێگیری و ئارامی، سەبر لە خوێندندا، و دڵسۆزی لە هاوڕێتیدا.',
    },
    gemini: {
      name: 'بورجی دووانە',
      element: 'هەوایی',
      dateRange: '21 ئایار – 20 حوزەیران',
      traits: 'ژیری خێرا، حەزی خوێندنەوە، و لێهاتوویی لە پەیوەندیکردندا.',
    },
    cancer: {
      name: 'بورجی قرژاڵ',
      element: 'ئاوی',
      dateRange: '21 حوزەیران – 22 تەمموز',
      traits: 'گرنگیدان بە ئەوانی تر، یادەوەری بەهێز، و هەستکردن بە بەرپرسیارێتی.',
    },
    leo: {
      name: 'بورجی شێر',
      element: 'ئاگری',
      dateRange: '23 تەمموز – 22 ئاب',
      traits: 'بڕوابەخۆبوون، ئامادەبوونی درەوشاوە، و یارمەتیدانی هاوپۆلەکان.',
    },
    virgo: {
      name: 'بورجی فەریک',
      element: 'خاکی',
      dateRange: '23 ئاب – 22 ئەیلوول',
      traits: 'وردبینی لە وردەکارییەکاندا، ڕێکی دەفتەرەکان، و خۆشەویستی تەواوکاری.',
    },
    libra: {
      name: 'بورجی تەرازوو',
      element: 'هەوایی',
      dateRange: '23 ئەیلوول – 22 تشرینی یەکەم',
      traits: 'هاوسەنگی و هێمنی، سەلیقەی جوان، و دادپەروەری لە مامەڵەدا.',
    },
    scorpio: {
      name: 'بورجی دووپشک',
      element: 'ئاوی',
      dateRange: '23 تشرینی یەکەم – 21 تشرینی دووەم',
      traits: 'تەرکیزی قووڵ، ئیرادەی بەهێز، و شەوقی دۆزینەوەی ڕاستییەکان.',
    },
    sagittarius: {
      name: 'بورجی کەوان',
      element: 'ئاگری',
      dateRange: '22 تشرینی دووەم – 21 کانوونی یەکەم',
      traits: 'گەشبینی درەوشاوە، حەزی پرسیارکردن، و تێڕوانینی فراوان بۆ داهاتوو.',
    },
  },
};

export function getLocalizedZodiacDetails(
  signKey: ZodiacSignKey,
  lang: AppLanguage
): LocalizedZodiacDetails {
  return LOCALIZED_ZODIAC[lang]?.[signKey] ?? LOCALIZED_ZODIAC.ar[signKey];
}
