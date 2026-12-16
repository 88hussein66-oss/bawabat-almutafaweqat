import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';
import { getZodiacSignByKey, type ZodiacSignKey } from '../src/utils/schoolLogic';
import { getLocalizedZodiacDetails, type AppLanguage } from '../src/utils/i18n';

export const GEMINI_HOROSCOPE_MODEL = 'gemini-3.5-flash-lite' as const;
export const GEMINI_HOROSCOPE_FALLBACK_MODEL = 'gemini-4-hydrogen' as const;

type HoroscopeModelId = typeof GEMINI_HOROSCOPE_MODEL | typeof GEMINI_HOROSCOPE_FALLBACK_MODEL;

export interface DailyZodiacBulletin {
  dateIso: string;
  signKey: ZodiacSignKey;
  language: AppLanguage;
  title: string;
  paragraph: string;
  studyAdvice: string;
  positiveFocus: string;
  model: string;
}

export class GeminiHoroscopeError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'GeminiHoroscopeError';
    this.status = status;
  }
}

const MAX_CACHE_ENTRIES = 500;
const MODEL_COOLDOWN_MS = 30 * 60 * 1000;
const HOROSCOPE_CACHE_FILE = path.resolve(process.cwd(), 'data', 'horoscope-cache.json');

const DAILY_BULLETIN_CACHE = new Map<string, DailyZodiacBulletin>();
const IN_FLIGHT_BULLETINS = new Map<string, Promise<DailyZodiacBulletin>>();
const modelCooldownUntil = new Map<HoroscopeModelId, number>();
let cacheHydratedFromDisk = false;

function hydrateDiskCacheOnce(): void {
  if (cacheHydratedFromDisk) return;
  cacheHydratedFromDisk = true;
  try {
    if (!fs.existsSync(HOROSCOPE_CACHE_FILE)) return;
    const raw = fs.readFileSync(HOROSCOPE_CACHE_FILE, 'utf8');
    if (!raw.trim()) return;
    const entries = JSON.parse(raw) as Record<string, DailyZodiacBulletin>;
    if (!entries || typeof entries !== 'object') return;
    for (const [k, v] of Object.entries(entries)) {
      if (
        v &&
        typeof v.dateIso === 'string' &&
        typeof v.signKey === 'string' &&
        typeof v.title === 'string' &&
        typeof v.paragraph === 'string' &&
        typeof v.studyAdvice === 'string' &&
        typeof v.positiveFocus === 'string' &&
        !containsNegativeHoroscopeTone(v)
      ) {
        DAILY_BULLETIN_CACHE.set(k, v);
      }
    }
  } catch {
    // Ignore corrupt cache file and regenerate cleanly
  }
}

function persistDiskCache(): void {
  try {
    fs.mkdirSync(path.dirname(HOROSCOPE_CACHE_FILE), { recursive: true });
    const obj: Record<string, DailyZodiacBulletin> = {};
    for (const [k, v] of DAILY_BULLETIN_CACHE.entries()) {
      obj[k] = v;
    }
    const tmpFile = `${HOROSCOPE_CACHE_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(obj), 'utf8');
    fs.renameSync(tmpFile, HOROSCOPE_CACHE_FILE);
  } catch {
    // Non-fatal if filesystem is read-only
  }
}

function storeCachedBulletin(cacheKey: string, bulletin: DailyZodiacBulletin): void {
  if (DAILY_BULLETIN_CACHE.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = DAILY_BULLETIN_CACHE.keys().next().value;
    if (oldestKey) DAILY_BULLETIN_CACHE.delete(oldestKey);
  }
  DAILY_BULLETIN_CACHE.set(cacheKey, bulletin);
  persistDiskCache();
}

function getLanguageNameForPrompt(lang: AppLanguage): string {
  if (lang === 'en') return 'English';
  if (lang === 'ku') return 'Central Kurdish (Sorani, Arabic script)';
  return 'Arabic';
}

function getLocalizedErrorMessage(
  kind: 'missing_key' | 'invalid_input' | 'quota' | 'upstream',
  lang: AppLanguage
): string {
  if (lang === 'en') {
    if (kind === 'missing_key') return 'Daily AI horoscope service is not configured right now (missing API key).';
    if (kind === 'invalid_input') return 'Invalid zodiac sign or date.';
    if (kind === 'quota') return 'Daily AI horoscope quota reached. Please try again shortly.';
    return 'Unable to fetch today’s AI horoscope bulletin right now.';
  }
  if (lang === 'ku') {
    if (kind === 'missing_key') return 'خزمەتگوزاری زیرەکی دەستکردی پێشبینییەکان لەم کاتەدا ئامادە نییە.';
    if (kind === 'invalid_input') return 'ناوی بورج یان بەروارەکە دروست نییە.';
    if (kind === 'quota') return 'ڕێژەی داواکاری کاتی تەواو بوو. تکایە دواتر هەوڵ بدەوە.';
    return 'لەم کاتەدا نەتوانرا بڵاوکراوەی پێشبینی ئەمڕۆ بهێنرێت.';
  }
  if (kind === 'missing_key') return 'خدمة نشرة الأبراج بالذكاء الاصطناعي غير مهيأة حالياً (مفتاح الخدمة غير متوفر).';
  if (kind === 'invalid_input') return 'بيانات البرج أو التاريخ غير صالحة.';
  if (kind === 'quota') return 'تم بلوغ الحد المؤقت لخدمة الذكاء الاصطناعي، يرجى المحاولة بعد قليل.';
  return 'تعذر توليد نشرة البرج اليومية عبر الذكاء الاصطناعي في الوقت الحالي.';
}

function parseJsonPayload(rawText: string): {
  title: string;
  paragraph: string;
  studyAdvice: string;
  positiveFocus: string;
} | null {
  const trimmed = rawText.trim();
  if (!trimmed) return null;
  const cleaned = trimmed.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();

  const candidates = [cleaned];
  const braceStart = cleaned.indexOf('{');
  const braceEnd = cleaned.lastIndexOf('}');
  if (braceStart >= 0 && braceEnd > braceStart) {
    candidates.push(cleaned.slice(braceStart, braceEnd + 1));
  }

  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate) as Record<string, unknown>;
      const title = typeof parsed.title === 'string' ? parsed.title.trim() : '';
      const paragraph = typeof parsed.paragraph === 'string' ? parsed.paragraph.trim() : '';
      const studyAdvice = typeof parsed.studyAdvice === 'string' ? parsed.studyAdvice.trim() : '';
      const positiveFocus = typeof parsed.positiveFocus === 'string' ? parsed.positiveFocus.trim() : '';
      if (title && paragraph && studyAdvice && positiveFocus) {
        return { title, paragraph, studyAdvice, positiveFocus };
      }
    } catch {
      // try next candidate
    }
  }
  return null;
}

export function validateHoroscopeRequestParams(body: unknown): {
  signKey: ZodiacSignKey;
  language: AppLanguage;
  dateIso: string;
  forceRefresh: boolean;
} {
  const data = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const rawSign = typeof data.signKey === 'string' ? data.signKey.trim().toLowerCase() : '';
  const sign = getZodiacSignByKey(rawSign);
  const rawLang = typeof data.language === 'string' ? data.language.trim().toLowerCase() : 'ar';
  const language: AppLanguage = rawLang === 'en' ? 'en' : rawLang === 'ku' ? 'ku' : 'ar';

  if (!sign) {
    throw new GeminiHoroscopeError(400, getLocalizedErrorMessage('invalid_input', language));
  }

  const todayIso = new Date().toISOString().slice(0, 10);
  const rawDate = typeof data.dateIso === 'string' ? data.dateIso.trim() : todayIso;
  const dateIso = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : todayIso;
  const forceRefresh = Boolean(data.forceRefresh);

  return { signKey: sign.key, language, dateIso, forceRefresh };
}

const NEGATIVE_HOROSCOPE_PATTERNS: readonly RegExp[] = [
  // Arabic negative, warning, worry, stress, obstacle, or failure terms (bounded at word edges)
  /(?:^|[^\u0600-\u06FF])(?:ال|و|ب|ف|ل)?(?:قلق|توتر|متوتر(?:ة)?|حزن|حزين(?:ة)?|خوف|خائف(?:ة)?|صعب(?:ة)?|صعوب(?:ة|ات)|عراقيل|عقبة|عوائق|تعب|متعب(?:ة)?|إرهاق|ارهاق|فشل|إحباط|احباط|تحذير|احذر|احذري|تجنب|تجنبي|ابتعد|ابتعدي|مشكلة|مشاكل|سلبي(?:ة)?|كسل|ضغط|ضغوط|تشتت|خطأ|أخطاء|اخطاء|ندم|غضب|عناد|متاعب|أزمة|ازمة|تراجع|تشاؤم|هموم|ضياع|عجلة)(?=$|[^\u0600-\u06FF])/i,
  // English negative, warning, worry, stress, obstacle, or avoidance terms
  /\b(?:stress\w*|anxi\w*|worr\w*|fear\w*|sad\w*|tired\w*|exhaust\w*|fatigu\w*|fail\w*|frustrat\w*|warn\w*|caution\w*|avoid\w*|danger\w*|obstacle\w*|difficult\w*|problem\w*|negative\w*|procrastinat\w*|distract\w*|mistake\w*|conflict\w*|regret\w*|anger|angry|overwhelm\w*|burnout|hurdle\w*|setback\w*|struggl\w*)\b/i,
  // Kurdish Sorani negative, warning, worry, or difficulty terms (bounded at word edges)
  /(?:^|[^\u0600-\u06FF])(?:دڵەڕاوکێ|سترێس|ماندوو(?:ی|بوون)?|ترس(?:ان|ناک)?|خەم(?:بار|ناک)?|ناخۆش(?:ی)?|کێشە(?:کان)?|ئاگادار(?:ی|بە)?|دووربە|سەخت(?:ی)?|شڵەژان|هەڵە(?:کان)?|تووڕە(?:بوون|یی)?|بێزار(?:ی)?|شکست|سستی)(?=$|[^\u0600-\u06FF])/i,
];

export function containsNegativeHoroscopeTone(bulletin: {
  title: string;
  paragraph: string;
  studyAdvice: string;
  positiveFocus: string;
}): boolean {
  const combined = `${bulletin.title} ${bulletin.paragraph} ${bulletin.studyAdvice} ${bulletin.positiveFocus}`;
  return NEGATIVE_HOROSCOPE_PATTERNS.some((pattern) => pattern.test(combined));
}

function buildPositiveHoroscopePrompt(params: {
  enSignName: string;
  arSignName: string;
  enElement: string;
  targetLanguage: string;
  dateIso: string;
  strictRetry?: boolean;
}): string {
  const { enSignName, arSignName, enElement, targetLanguage, dateIso, strictRetry = false } = params;
  const lines = [
    `Write a cohesive, joyful, 100% uplifting daily zodiac bulletin for an ambitious high school student born under ${enSignName} (${arSignName}, element: ${enElement}) for the date ${dateIso}.`,
    `Write EVERY JSON field strictly in ${targetLanguage}.`,
    `Style guidelines:`,
    `- Share only bright, optimistic, reassuring words celebrating academic curiosity, mental clarity, warm friendships, confidence, and joyful progress.`,
    `- Phrase every sentence purely in warm affirmative language focused on brilliance, creativity, enthusiasm, kindness, and success.`,
    `JSON fields:`,
    `- "title": A bright, inspiring headline for today's bulletin (5-9 words).`,
    `- "paragraph": ONE rich, complete, flowing paragraph (4-5 well-crafted sentences) covering intellectual clarity, joy in learning, warm harmony with classmates, bright self-confidence, and rewarding moments throughout the day—no bullet points or emojis inside the paragraph.`,
    `- "studyAdvice": One concrete, upbeat, empowering study habit or learning tip for today (1-2 clear sentences).`,
    `- "positiveFocus": A radiant daily affirmation or uplifting theme (3-6 words).`,
  ];

  if (strictRetry) {
    lines.push(
      `Important: Keep every single word purely joyful, radiant, calm, and encouraging for study and life.`
    );
  }

  return lines.join('\n');
}

const HOROSCOPE_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string', description: 'Bright uplifting daily bulletin headline.' },
    paragraph: { type: 'string', description: 'Rich 3-4 sentence optimistic daily paragraph.' },
    studyAdvice: { type: 'string', description: 'Positive empowering study habit for today.' },
    positiveFocus: { type: 'string', description: 'Short inspiring daily theme or affirmation.' },
  },
  required: ['title', 'paragraph', 'studyAdvice', 'positiveFocus'],
} as const;

function isQuotaOrRateError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const status = 'status' in err ? Number((err as { status?: unknown }).status) : NaN;
  if (status === 429) return true;
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
  return msg.includes('429') || msg.includes('quota') || msg.includes('rate limit') || msg.includes('resource_exhausted');
}

async function requestBulletinFromGemini(
  ai: GoogleGenAI,
  model: HoroscopeModelId,
  prompt: string
): Promise<{
  title: string;
  paragraph: string;
  studyAdvice: string;
  positiveFocus: string;
} | null> {
  const interaction = await ai.interactions.create({
    model,
    input: prompt,
    system_instruction:
      'You are an inspiring school counselor writing bright, encouraging, purely optimistic daily zodiac bulletins for top female high school students. Return valid JSON only matching the requested schema.',
    generation_config: {
      thinking_level: model === 'gemini-4-hydrogen' ? 'low' : 'minimal',
    },
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: HOROSCOPE_RESPONSE_SCHEMA,
    },
    store: false,
  });

  return parseJsonPayload(interaction.output_text ?? '');
}

async function fetchPositiveBulletinWithModelFallback(
  ai: GoogleGenAI,
  promptParams: {
    enSignName: string;
    arSignName: string;
    enElement: string;
    targetLanguage: string;
    dateIso: string;
  }
): Promise<{
  parsed: {
    title: string;
    paragraph: string;
    studyAdvice: string;
    positiveFocus: string;
  };
  usedModel: HoroscopeModelId;
}> {
  const now = Date.now();
  const preferredOrder: HoroscopeModelId[] = [
    GEMINI_HOROSCOPE_MODEL,
    GEMINI_HOROSCOPE_FALLBACK_MODEL,
  ];
  const candidateModels = preferredOrder.filter((m) => (modelCooldownUntil.get(m) ?? 0) <= now);
  const modelsToTry = candidateModels.length > 0 ? candidateModels : [GEMINI_HOROSCOPE_MODEL];

  let lastErr: unknown = null;

  for (const model of modelsToTry) {
    try {
      let parsed = await requestBulletinFromGemini(
        ai,
        model,
        buildPositiveHoroscopePrompt(promptParams)
      );

      if (!parsed || containsNegativeHoroscopeTone(parsed)) {
        parsed = await requestBulletinFromGemini(
          ai,
          model,
          buildPositiveHoroscopePrompt({ ...promptParams, strictRetry: true })
        );
      }

      if (parsed && !containsNegativeHoroscopeTone(parsed)) {
        return { parsed, usedModel: model };
      }
      lastErr = new Error('Incomplete or filtered JSON bulletin');
    } catch (err) {
      lastErr = err;
      if (isQuotaOrRateError(err)) {
        modelCooldownUntil.set(model, Date.now() + MODEL_COOLDOWN_MS);
      }
    }
  }

  throw lastErr ?? new Error('Gemini horoscope request failed');
}

export async function generateDailyZodiacBulletin(params: {
  signKey: ZodiacSignKey;
  language: AppLanguage;
  dateIso: string;
  forceRefresh?: boolean;
}): Promise<DailyZodiacBulletin> {
  hydrateDiskCacheOnce();

  const { signKey, language, dateIso, forceRefresh = false } = params;
  const sign = getZodiacSignByKey(signKey);
  if (!sign) {
    throw new GeminiHoroscopeError(400, getLocalizedErrorMessage('invalid_input', language));
  }

  const cacheKey = `${dateIso}::${signKey}::${language}`;
  const cached = DAILY_BULLETIN_CACHE.get(cacheKey);
  if (!forceRefresh && cached && !containsNegativeHoroscopeTone(cached)) {
    return cached;
  }

  const apiKey = (process.env.GEMINI_API_KEY ?? '').trim();
  if (!apiKey) {
    throw new GeminiHoroscopeError(503, getLocalizedErrorMessage('missing_key', language));
  }

  const inFlightKey = `${cacheKey}::${forceRefresh ? 'refresh' : 'std'}`;
  const existingPromise = IN_FLIGHT_BULLETINS.get(inFlightKey);
  if (existingPromise) {
    return existingPromise;
  }

  const work = (async (): Promise<DailyZodiacBulletin> => {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const targetLanguage = getLanguageNameForPrompt(language);
    const enZodiac = getLocalizedZodiacDetails(sign.key, 'en');

    try {
      const { parsed, usedModel } = await fetchPositiveBulletinWithModelFallback(ai, {
        enSignName: enZodiac.name,
        arSignName: sign.arabicName,
        enElement: enZodiac.element,
        targetLanguage,
        dateIso,
      });

      const result: DailyZodiacBulletin = {
        dateIso,
        signKey,
        language,
        title: parsed.title,
        paragraph: parsed.paragraph,
        studyAdvice: parsed.studyAdvice,
        positiveFocus: parsed.positiveFocus,
        model: usedModel,
      };

      storeCachedBulletin(cacheKey, result);
      return result;
    } catch (err) {
      if (forceRefresh && cached && !containsNegativeHoroscopeTone(cached)) {
        return cached;
      }
      if (err instanceof GeminiHoroscopeError) throw err;
      if (isQuotaOrRateError(err)) {
        throw new GeminiHoroscopeError(429, getLocalizedErrorMessage('quota', language));
      }
      throw new GeminiHoroscopeError(502, getLocalizedErrorMessage('upstream', language));
    }
  })();

  IN_FLIGHT_BULLETINS.set(inFlightKey, work);
  try {
    return await work;
  } finally {
    if (IN_FLIGHT_BULLETINS.get(inFlightKey) === work) {
      IN_FLIGHT_BULLETINS.delete(inFlightKey);
    }
  }
}
