import type { AppLanguage } from './i18n';

export type SeasonKey = 'winter' | 'spring' | 'summer' | 'autumn';

export interface SeasonalMonthTheme {
  month: number; // 1..12
  season: SeasonKey;
  seasonLabel: string;
  monthLabel: string;
  pageAmbientGradient: string;
  heroCard: string;
  heroIconBox: string;
  heroKicker: string;
  cardSurface: string;
  softPanel: string;
  secondaryPanel: string;
  primaryBtn: string;
  accentText: string;
  navActiveTab: string;
  swatchHex: readonly [string, string];
}

interface MonthPaletteSpec {
  season: SeasonKey;
  themeNames: Record<AppLanguage, string>;
  swatchHex: readonly [string, string];
  pageAmbientGradient: string;
  heroCard: string;
  heroIconBox: string;
  heroKicker: string;
  cardSurface: string;
  softPanel: string;
  secondaryPanel: string;
  primaryBtn: string;
  accentText: string;
  navActiveTab: string;
}

const SEASON_LABELS: Record<AppLanguage, Record<SeasonKey, string>> = {
  ar: {
    winter: 'فصل الشتاء',
    spring: 'فصل الربيع',
    summer: 'فصل الصيف',
    autumn: 'فصل الخريف',
  },
  en: {
    winter: 'Winter Season',
    spring: 'Spring Season',
    summer: 'Summer Season',
    autumn: 'Autumn Season',
  },
  ku: {
    winter: 'وەرزی زستان',
    spring: 'وەرزی بەهار',
    summer: 'وەرزی هاوین',
    autumn: 'وەرزی پاییز',
  },
};

const MONTH_PALETTES: Record<number, MonthPaletteSpec> = {
  1: {
    season: 'winter',
    themeNames: {
      ar: 'كانون الثاني · صفاء السماء الشتوية',
      en: 'January · Winter Sapphire',
      ku: 'کانوونی دووەم · سافیی زستان',
    },
    swatchHex: ['#0369a1', '#4f46e5'],
    pageAmbientGradient:
      'bg-gradient-to-b from-sky-100/80 via-slate-50 to-indigo-50/60 dark:from-sky-950/60 dark:via-slate-950 dark:to-indigo-950/40',
    heroCard:
      'bg-gradient-to-br from-sky-50 via-white to-indigo-50/90 dark:from-sky-950/75 dark:via-slate-900 dark:to-indigo-950/70 border-sky-200 dark:border-sky-800',
    heroIconBox:
      'bg-sky-100 dark:bg-sky-900/70 text-sky-800 dark:text-sky-200 border-sky-200 dark:border-sky-700',
    heroKicker: 'text-sky-800 dark:text-sky-300',
    cardSurface:
      'bg-white/95 dark:bg-slate-900/95 border-sky-200/90 dark:border-sky-900/70',
    softPanel:
      'bg-sky-50/85 dark:bg-sky-950/45 border-sky-200/80 dark:border-sky-800/70',
    secondaryPanel:
      'bg-indigo-50/80 dark:bg-indigo-950/40 border-indigo-200/80 dark:border-indigo-800/70',
    primaryBtn:
      'bg-sky-700 hover:bg-sky-800 text-white dark:bg-sky-600 dark:hover:bg-sky-500',
    accentText: 'text-sky-800 dark:text-sky-300',
    navActiveTab: 'bg-sky-700 text-white dark:bg-sky-600',
  },
  2: {
    season: 'winter',
    themeNames: {
      ar: 'شباط · ألوان البنفسج والغيم',
      en: 'February · Violet Dusk',
      ku: 'شوبات · وەنەوشەیی زستان',
    },
    swatchHex: ['#6d28d9', '#0284c7'],
    pageAmbientGradient:
      'bg-gradient-to-b from-violet-100/75 via-slate-50 to-sky-50/60 dark:from-violet-950/55 dark:via-slate-950 dark:to-sky-950/40',
    heroCard:
      'bg-gradient-to-br from-violet-50 via-white to-sky-50/90 dark:from-violet-950/75 dark:via-slate-900 dark:to-sky-950/65 border-violet-200 dark:border-violet-800',
    heroIconBox:
      'bg-violet-100 dark:bg-violet-900/70 text-violet-800 dark:text-violet-200 border-violet-200 dark:border-violet-700',
    heroKicker: 'text-violet-800 dark:text-violet-300',
    cardSurface:
      'bg-white/95 dark:bg-slate-900/95 border-violet-200/90 dark:border-violet-900/70',
    softPanel:
      'bg-violet-50/85 dark:bg-violet-950/45 border-violet-200/80 dark:border-violet-800/70',
    secondaryPanel:
      'bg-sky-50/80 dark:bg-sky-950/40 border-sky-200/80 dark:border-sky-800/70',
    primaryBtn:
      'bg-violet-700 hover:bg-violet-800 text-white dark:bg-violet-600 dark:hover:bg-violet-500',
    accentText: 'text-violet-800 dark:text-violet-300',
    navActiveTab: 'bg-violet-700 text-white dark:bg-violet-600',
  },
  3: {
    season: 'spring',
    themeNames: {
      ar: 'آذار · إشراقة الزمرد الربيعي',
      en: 'March · Spring Emerald',
      ku: 'ئازار · سەوزی بەهار',
    },
    swatchHex: ['#047857', '#0d9488'],
    pageAmbientGradient:
      'bg-gradient-to-b from-emerald-100/75 via-slate-50 to-teal-50/65 dark:from-emerald-950/55 dark:via-slate-950 dark:to-teal-950/40',
    heroCard:
      'bg-gradient-to-br from-emerald-50 via-white to-teal-50/90 dark:from-emerald-950/75 dark:via-slate-900 dark:to-teal-950/70 border-emerald-200 dark:border-emerald-800',
    heroIconBox:
      'bg-emerald-100 dark:bg-emerald-900/70 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-700',
    heroKicker: 'text-emerald-800 dark:text-emerald-300',
    cardSurface:
      'bg-white/95 dark:bg-slate-900/95 border-emerald-200/90 dark:border-emerald-900/70',
    softPanel:
      'bg-emerald-50/85 dark:bg-emerald-950/45 border-emerald-200/80 dark:border-emerald-800/70',
    secondaryPanel:
      'bg-teal-50/80 dark:bg-teal-950/40 border-teal-200/80 dark:border-teal-800/70',
    primaryBtn:
      'bg-emerald-700 hover:bg-emerald-800 text-white dark:bg-emerald-600 dark:hover:bg-emerald-500',
    accentText: 'text-emerald-800 dark:text-emerald-300',
    navActiveTab: 'bg-emerald-700 text-white dark:bg-emerald-600',
  },
  4: {
    season: 'spring',
    themeNames: {
      ar: 'نيسان · تفتّح الورد الربيعي',
      en: 'April · Spring Rose Blossom',
      ku: 'نیسان · گوڵی بەهار',
    },
    swatchHex: ['#be123c', '#059669'],
    pageAmbientGradient:
      'bg-gradient-to-b from-rose-100/75 via-slate-50 to-emerald-50/55 dark:from-rose-950/55 dark:via-slate-950 dark:to-emerald-950/35',
    heroCard:
      'bg-gradient-to-br from-rose-50 via-white to-amber-50/85 dark:from-rose-950/70 dark:via-slate-900 dark:to-amber-950/55 border-rose-200 dark:border-rose-800',
    heroIconBox:
      'bg-rose-100 dark:bg-rose-900/70 text-rose-800 dark:text-rose-200 border-rose-200 dark:border-rose-700',
    heroKicker: 'text-rose-800 dark:text-rose-300',
    cardSurface:
      'bg-white/95 dark:bg-slate-900/95 border-rose-200/90 dark:border-rose-900/70',
    softPanel:
      'bg-rose-50/85 dark:bg-rose-950/45 border-rose-200/80 dark:border-rose-800/70',
    secondaryPanel:
      'bg-emerald-50/80 dark:bg-emerald-950/40 border-emerald-200/80 dark:border-emerald-800/70',
    primaryBtn:
      'bg-rose-700 hover:bg-rose-800 text-white dark:bg-rose-600 dark:hover:bg-rose-500',
    accentText: 'text-rose-800 dark:text-rose-300',
    navActiveTab: 'bg-rose-700 text-white dark:bg-rose-600',
  },
  5: {
    season: 'spring',
    themeNames: {
      ar: 'أيار · ياسمين الربيع والضياء',
      en: 'May · Jasmine & Sunlit Teal',
      ku: 'ئایار · یاسەمینی بەهار',
    },
    swatchHex: ['#0f766e', '#d97706'],
    pageAmbientGradient:
      'bg-gradient-to-b from-teal-100/75 via-slate-50 to-amber-50/60 dark:from-teal-950/55 dark:via-slate-950 dark:to-amber-950/35',
    heroCard:
      'bg-gradient-to-br from-teal-50 via-white to-amber-50/90 dark:from-teal-950/75 dark:via-slate-900 dark:to-amber-950/60 border-teal-200 dark:border-teal-800',
    heroIconBox:
      'bg-teal-100 dark:bg-teal-900/70 text-teal-800 dark:text-teal-200 border-teal-200 dark:border-teal-700',
    heroKicker: 'text-teal-800 dark:text-teal-300',
    cardSurface:
      'bg-white/95 dark:bg-slate-900/95 border-teal-200/90 dark:border-teal-900/70',
    softPanel:
      'bg-teal-50/85 dark:bg-teal-950/45 border-teal-200/80 dark:border-teal-800/70',
    secondaryPanel:
      'bg-amber-50/80 dark:bg-amber-950/40 border-amber-200/80 dark:border-amber-800/70',
    primaryBtn:
      'bg-teal-700 hover:bg-teal-800 text-white dark:bg-teal-600 dark:hover:bg-teal-500',
    accentText: 'text-teal-800 dark:text-teal-300',
    navActiveTab: 'bg-teal-700 text-white dark:bg-teal-600',
  },
  6: {
    season: 'summer',
    themeNames: {
      ar: 'حزيران · فيروز الصيف المنعش',
      en: 'June · Summer Turquoise',
      ku: 'حوزەیران · فیرووزەیی هاوین',
    },
    swatchHex: ['#0e7490', '#0284c7'],
    pageAmbientGradient:
      'bg-gradient-to-b from-cyan-100/75 via-slate-50 to-sky-50/65 dark:from-cyan-950/55 dark:via-slate-950 dark:to-sky-950/40',
    heroCard:
      'bg-gradient-to-br from-cyan-50 via-white to-sky-50/90 dark:from-cyan-950/75 dark:via-slate-900 dark:to-sky-950/65 border-cyan-200 dark:border-cyan-800',
    heroIconBox:
      'bg-cyan-100 dark:bg-cyan-900/70 text-cyan-800 dark:text-cyan-200 border-cyan-200 dark:border-cyan-700',
    heroKicker: 'text-cyan-800 dark:text-cyan-300',
    cardSurface:
      'bg-white/95 dark:bg-slate-900/95 border-cyan-200/90 dark:border-cyan-900/70',
    softPanel:
      'bg-cyan-50/85 dark:bg-cyan-950/45 border-cyan-200/80 dark:border-cyan-800/70',
    secondaryPanel:
      'bg-sky-50/80 dark:bg-sky-950/40 border-sky-200/80 dark:border-sky-800/70',
    primaryBtn:
      'bg-cyan-700 hover:bg-cyan-800 text-white dark:bg-cyan-600 dark:hover:bg-cyan-500',
    accentText: 'text-cyan-800 dark:text-cyan-300',
    navActiveTab: 'bg-cyan-700 text-white dark:bg-cyan-600',
  },
  7: {
    season: 'summer',
    themeNames: {
      ar: 'تموز · إشراقة الذهب الصيفي',
      en: 'July · Golden Sunburst',
      ku: 'تەمموز · زێڕینی هاوین',
    },
    swatchHex: ['#b45309', '#0369a1'],
    pageAmbientGradient:
      'bg-gradient-to-b from-amber-100/75 via-slate-50 to-orange-50/60 dark:from-amber-950/50 dark:via-slate-950 dark:to-orange-950/35',
    heroCard:
      'bg-gradient-to-br from-amber-50 via-white to-orange-50/85 dark:from-amber-950/70 dark:via-slate-900 dark:to-orange-950/55 border-amber-200 dark:border-amber-800',
    heroIconBox:
      'bg-amber-100 dark:bg-amber-900/70 text-amber-900 dark:text-amber-200 border-amber-200 dark:border-amber-700',
    heroKicker: 'text-amber-800 dark:text-amber-300',
    cardSurface:
      'bg-white/95 dark:bg-slate-900/95 border-amber-200/90 dark:border-amber-900/70',
    softPanel:
      'bg-amber-50/85 dark:bg-amber-950/45 border-amber-200/80 dark:border-amber-800/70',
    secondaryPanel:
      'bg-sky-50/80 dark:bg-sky-950/40 border-sky-200/80 dark:border-sky-800/70',
    primaryBtn:
      'bg-amber-700 hover:bg-amber-800 text-white dark:bg-amber-600 dark:hover:bg-amber-500',
    accentText: 'text-amber-800 dark:text-amber-300',
    navActiveTab: 'bg-amber-700 text-white dark:bg-amber-600',
  },
  8: {
    season: 'summer',
    themeNames: {
      ar: 'آب · شفق الصيف الدافئ',
      en: 'August · Coral Sunset',
      ku: 'ئاب · شەفەقی هاوین',
    },
    swatchHex: ['#c2410c', '#be123c'],
    pageAmbientGradient:
      'bg-gradient-to-b from-orange-100/75 via-slate-50 to-rose-50/60 dark:from-orange-950/50 dark:via-slate-950 dark:to-rose-950/35',
    heroCard:
      'bg-gradient-to-br from-orange-50 via-white to-rose-50/90 dark:from-orange-950/70 dark:via-slate-900 dark:to-rose-950/60 border-orange-200 dark:border-orange-800',
    heroIconBox:
      'bg-orange-100 dark:bg-orange-900/70 text-orange-800 dark:text-orange-200 border-orange-200 dark:border-orange-700',
    heroKicker: 'text-orange-800 dark:text-orange-300',
    cardSurface:
      'bg-white/95 dark:bg-slate-900/95 border-orange-200/90 dark:border-orange-900/70',
    softPanel:
      'bg-orange-50/85 dark:bg-orange-950/45 border-orange-200/80 dark:border-orange-800/70',
    secondaryPanel:
      'bg-rose-50/80 dark:bg-rose-950/40 border-rose-200/80 dark:border-rose-800/70',
    primaryBtn:
      'bg-orange-700 hover:bg-orange-800 text-white dark:bg-orange-600 dark:hover:bg-orange-500',
    accentText: 'text-orange-800 dark:text-orange-300',
    navActiveTab: 'bg-orange-700 text-white dark:bg-orange-600',
  },
  9: {
    season: 'autumn',
    themeNames: {
      ar: 'أيلول · نسيم الخريف الهادئ',
      en: 'September · Autumn Sage & Amber',
      ku: 'ئەیلوول · نەسیمی پاییز',
    },
    swatchHex: ['#15803d', '#b45309'],
    pageAmbientGradient:
      'bg-gradient-to-b from-amber-50/85 via-slate-50 to-emerald-50/60 dark:from-emerald-950/45 dark:via-slate-950 dark:to-amber-950/40',
    heroCard:
      'bg-gradient-to-br from-emerald-50/90 via-white to-amber-50/90 dark:from-emerald-950/70 dark:via-slate-900 dark:to-amber-950/60 border-emerald-200 dark:border-emerald-800',
    heroIconBox:
      'bg-emerald-100 dark:bg-emerald-900/70 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-700',
    heroKicker: 'text-emerald-800 dark:text-emerald-300',
    cardSurface:
      'bg-white/95 dark:bg-slate-900/95 border-emerald-200/90 dark:border-emerald-900/70',
    softPanel:
      'bg-emerald-50/85 dark:bg-emerald-950/45 border-emerald-200/80 dark:border-emerald-800/70',
    secondaryPanel:
      'bg-amber-50/85 dark:bg-amber-950/40 border-amber-200/80 dark:border-amber-800/70',
    primaryBtn:
      'bg-emerald-700 hover:bg-emerald-800 text-white dark:bg-emerald-600 dark:hover:bg-emerald-500',
    accentText: 'text-emerald-800 dark:text-emerald-300',
    navActiveTab: 'bg-emerald-700 text-white dark:bg-emerald-600',
  },
  10: {
    season: 'autumn',
    themeNames: {
      ar: 'تشرين الأول · أوراق الخريف الذهبية',
      en: 'October · Autumn Maple',
      ku: 'تشرینی یەکەم · گەڵای زێڕینی پاییز',
    },
    swatchHex: ['#b45309', '#be123c'],
    pageAmbientGradient:
      'bg-gradient-to-b from-amber-100/75 via-slate-50 to-orange-50/65 dark:from-amber-950/55 dark:via-slate-950 dark:to-rose-950/35',
    heroCard:
      'bg-gradient-to-br from-amber-50 via-white to-rose-50/85 dark:from-amber-950/70 dark:via-slate-900 dark:to-rose-950/55 border-amber-200 dark:border-amber-800',
    heroIconBox:
      'bg-amber-100 dark:bg-amber-900/70 text-amber-900 dark:text-amber-200 border-amber-200 dark:border-amber-700',
    heroKicker: 'text-amber-800 dark:text-amber-300',
    cardSurface:
      'bg-white/95 dark:bg-slate-900/95 border-amber-200/90 dark:border-amber-900/70',
    softPanel:
      'bg-amber-50/85 dark:bg-amber-950/45 border-amber-200/80 dark:border-amber-800/70',
    secondaryPanel:
      'bg-rose-50/80 dark:bg-rose-950/40 border-rose-200/80 dark:border-rose-800/70',
    primaryBtn:
      'bg-amber-700 hover:bg-amber-800 text-white dark:bg-amber-600 dark:hover:bg-amber-500',
    accentText: 'text-amber-800 dark:text-amber-300',
    navActiveTab: 'bg-amber-700 text-white dark:bg-amber-600',
  },
  11: {
    season: 'autumn',
    themeNames: {
      ar: 'تشرين الثاني · أرجوان الخريف العميق',
      en: 'November · Mulberry Indigo',
      ku: 'تشرینی دووەم · ئەرخەوانی پاییز',
    },
    swatchHex: ['#4338ca', '#9d174d'],
    pageAmbientGradient:
      'bg-gradient-to-b from-indigo-100/75 via-slate-50 to-purple-50/65 dark:from-indigo-950/55 dark:via-slate-950 dark:to-purple-950/40',
    heroCard:
      'bg-gradient-to-br from-indigo-50 via-white to-purple-50/90 dark:from-indigo-950/75 dark:via-slate-900 dark:to-purple-950/65 border-indigo-200 dark:border-indigo-800',
    heroIconBox:
      'bg-indigo-100 dark:bg-indigo-900/70 text-indigo-800 dark:text-indigo-200 border-indigo-200 dark:border-indigo-700',
    heroKicker: 'text-indigo-800 dark:text-indigo-300',
    cardSurface:
      'bg-white/95 dark:bg-slate-900/95 border-indigo-200/90 dark:border-indigo-900/70',
    softPanel:
      'bg-indigo-50/85 dark:bg-indigo-950/45 border-indigo-200/80 dark:border-indigo-800/70',
    secondaryPanel:
      'bg-purple-50/80 dark:bg-purple-950/40 border-purple-200/80 dark:border-purple-800/70',
    primaryBtn:
      'bg-indigo-700 hover:bg-indigo-800 text-white dark:bg-indigo-600 dark:hover:bg-indigo-500',
    accentText: 'text-indigo-800 dark:text-indigo-300',
    navActiveTab: 'bg-indigo-700 text-white dark:bg-indigo-600',
  },
  12: {
    season: 'winter',
    themeNames: {
      ar: 'كانون الأول · ليل الشتاء المرصّع بالنجوم',
      en: 'December · Starlight Cobalt',
      ku: 'کانوونی یەکەم · شینی ئەستێرەیی',
    },
    swatchHex: ['#0F4C81', '#0d9488'],
    pageAmbientGradient:
      'bg-gradient-to-b from-sky-100/80 via-slate-50 to-teal-50/65 dark:from-sky-950/60 dark:via-slate-950 dark:to-teal-950/40',
    heroCard:
      'bg-gradient-to-br from-sky-50 via-white to-teal-50/90 dark:from-sky-950/75 dark:via-slate-900 dark:to-teal-950/65 border-sky-200 dark:border-sky-800',
    heroIconBox:
      'bg-sky-100 dark:bg-sky-900/70 text-[#0F4C81] dark:text-sky-200 border-sky-200 dark:border-sky-700',
    heroKicker: 'text-[#0F4C81] dark:text-sky-300',
    cardSurface:
      'bg-white/95 dark:bg-slate-900/95 border-sky-200/90 dark:border-sky-900/70',
    softPanel:
      'bg-sky-50/85 dark:bg-sky-950/45 border-sky-200/80 dark:border-sky-800/70',
    secondaryPanel:
      'bg-amber-50/85 dark:bg-amber-950/40 border-amber-200/80 dark:border-amber-800/70',
    primaryBtn:
      'bg-[#0F4C81] hover:bg-[#0c3e6a] text-white dark:bg-sky-600 dark:hover:bg-sky-500',
    accentText: 'text-[#0F4C81] dark:text-sky-300',
    navActiveTab: 'bg-[#0F4C81] text-white dark:bg-sky-600',
  },
};

export function getSeasonalThemeForDate(
  date: Date = new Date(),
  lang: AppLanguage = 'ar'
): SeasonalMonthTheme {
  const rawMonth = date.getMonth() + 1;
  const month = Number.isInteger(rawMonth) && rawMonth >= 1 && rawMonth <= 12 ? rawMonth : 12;
  const spec = MONTH_PALETTES[month] ?? MONTH_PALETTES[12];

  return {
    month,
    season: spec.season,
    seasonLabel: SEASON_LABELS[lang]?.[spec.season] ?? SEASON_LABELS.ar[spec.season],
    monthLabel: spec.themeNames[lang] ?? spec.themeNames.ar,
    pageAmbientGradient: spec.pageAmbientGradient,
    heroCard: spec.heroCard,
    heroIconBox: spec.heroIconBox,
    heroKicker: spec.heroKicker,
    cardSurface: spec.cardSurface,
    softPanel: spec.softPanel,
    secondaryPanel: spec.secondaryPanel,
    primaryBtn: spec.primaryBtn,
    accentText: spec.accentText,
    navActiveTab: spec.navActiveTab,
    swatchHex: spec.swatchHex,
  };
}
