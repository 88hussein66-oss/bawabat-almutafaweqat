import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { getZodiacSignByKey, type ZodiacSignKey } from '../src/utils/schoolLogic';
import { getLocalizedZodiacDetails, type AppLanguage } from '../src/utils/i18n';

export const GEMINI_HOROSCOPE_MODEL = 'gemini-4-hydrogen';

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

const DAILY_BULLETIN_CACHE = new Map<string, DailyZodiacBulletin>();
const MAX_CACHE_ENTRIES = 500;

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
  try {
    const parsed = JSON.parse(cleaned) as Record<string, unknown>;
    const title = typeof parsed.title === 'string' ? parsed.title.trim() : '';
    const paragraph = typeof parsed.paragraph === 'string' ? parsed.paragraph.trim() : '';
    const studyAdvice = typeof parsed.studyAdvice === 'string' ? parsed.studyAdvice.trim() : '';
    const positiveFocus = typeof parsed.positiveFocus === 'string' ? parsed.positiveFocus.trim() : '';
    if (!title || !paragraph || !studyAdvice || !positiveFocus) return null;
    return { title, paragraph, studyAdvice, positiveFocus };
  } catch {
    return null;
  }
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
  // Arabic negative, warning, worry, stress, obstacle, or failure terms
  /(?:^|[\s،.؛:()«»"'])(?:ال)?(?:قلق|توتر|متوتر|حزن|حزين|خوف|خائف|صعوب|صعب|عراقيل|عقبة|عوائق|تعب|متعب|إرهاق|ارهاق|فشل|إحباط|احباط|تحذير|احذر|احذري|تجنب|تجنبي|ابتعد|ابتعدي|مشكل|مشكلة|مشاكل|سلبي|سلبية|كسل|ضغط|ضغوط|تشتت|خطأ|أخطاء|اخطاء|ندم|غضب|عناد|متاعب|أزمة|ازمة|تراجع|تشاؤم|هموم|ضياع|عجلة)/i,
  // English negative, warning, worry, stress, obstacle, or avoidance terms
  /\b(?:stress\w*|anxi\w*|worr\w*|fear\w*|sad\w*|tired\w*|exhaust\w*|fatigu\w*|fail\w*|frustrat\w*|warn\w*|caution\w*|avoid\w*|danger\w*|obstacle\w*|difficult\w*|problem\w*|negative\w*|procrastinat\w*|distract\w*|mistake\w*|conflict\w*|regret\w*|anger|angry|overwhelm\w*|burnout|hurdle\w*|setback\w*|struggl\w*)\b/i,
  // Kurdish Sorani negative, warning, worry, or difficulty terms
  /(?:دڵەڕاوکێ|سترێس|ماندوو|ترس|خەم|ناخۆش|کێشە|ئاگادار|دووربە|سەخت|شڵەژان|هەڵە|تووڕە|بێزار|شکست|سستی)/i,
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
    `POSITIVE-ONLY CONTENT RULE (MANDATORY):`,
    `- Include ONLY bright, motivating, optimistic, reassuring predictions for study, academic curiosity, friendships, confidence, and joyful daily life.`,
    `- Do NOT mention ANY negative feelings, stress, anxiety, fatigue, problems, obstacles, difficulties, mistakes, failures, sadness, or warnings.`,
    `- Do NOT use "avoid", "be careful of", "don't worry", or negative framing—phrase EVERYTHING affirmatively (e.g., "embrace calm clarity and joyful progress").`,
    `Structure:`,
    `- "title": A bright, inspiring headline for today's bulletin (5-9 words).`,
    `- "paragraph": ONE rich, flowing paragraph (3-4 complete sentences) highlighting academic clarity, joyful confidence, smooth teamwork, and rewarding moments today—no bullet points or emojis inside the paragraph.`,
    `- "studyAdvice": One concrete, upbeat, empowering study habit or learning tip for today (1 sentence).`,
    `- "positiveFocus": A radiant daily affirmation or uplifting theme (2-5 words).`,
  ];

  if (strictRetry) {
    lines.push(
      `CRITICAL CORRECTION: Your previous draft contained cautionary or negative phrasing. Rewrite completely with 100% sunshine, optimism, effortless enthusiasm, and pure encouragement for study and life.`
    );
  }

  return lines.join('\n');
}

async function requestBulletinFromGemini(
  ai: GoogleGenAI,
  prompt: string
): Promise<{
  title: string;
  paragraph: string;
  studyAdvice: string;
  positiveFocus: string;
} | null> {
  const response = await ai.models.generateContent({
    model: GEMINI_HOROSCOPE_MODEL,
    contents: prompt,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          paragraph: { type: Type.STRING },
          studyAdvice: { type: Type.STRING },
          positiveFocus: { type: Type.STRING },
        },
        required: ['title', 'paragraph', 'studyAdvice', 'positiveFocus'],
      },
    },
  });

  return parseJsonPayload(response.text ?? '');
}

export async function generateDailyZodiacBulletin(params: {
  signKey: ZodiacSignKey;
  language: AppLanguage;
  dateIso: string;
  forceRefresh?: boolean;
}): Promise<DailyZodiacBulletin> {
  const { signKey, language, dateIso, forceRefresh = false } = params;
  const sign = getZodiacSignByKey(signKey);
  if (!sign) {
    throw new GeminiHoroscopeError(400, getLocalizedErrorMessage('invalid_input', language));
  }

  const cacheKey = `${dateIso}::${signKey}::${language}`;
  if (!forceRefresh) {
    const cached = DAILY_BULLETIN_CACHE.get(cacheKey);
    if (cached && !containsNegativeHoroscopeTone(cached)) {
      return cached;
    }
  }

  const apiKey = (process.env.GEMINI_API_KEY ?? '').trim();
  if (!apiKey) {
    throw new GeminiHoroscopeError(503, getLocalizedErrorMessage('missing_key', language));
  }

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
    let parsed = await requestBulletinFromGemini(
      ai,
      buildPositiveHoroscopePrompt({
        enSignName: enZodiac.name,
        arSignName: sign.arabicName,
        enElement: enZodiac.element,
        targetLanguage,
        dateIso,
      })
    );

    if (parsed && containsNegativeHoroscopeTone(parsed)) {
      parsed = await requestBulletinFromGemini(
        ai,
        buildPositiveHoroscopePrompt({
          enSignName: enZodiac.name,
          arSignName: sign.arabicName,
          enElement: enZodiac.element,
          targetLanguage,
          dateIso,
          strictRetry: true,
        })
      );
    }

    if (!parsed || containsNegativeHoroscopeTone(parsed)) {
      throw new GeminiHoroscopeError(502, getLocalizedErrorMessage('upstream', language));
    }

    const result: DailyZodiacBulletin = {
      dateIso,
      signKey,
      language,
      title: parsed.title,
      paragraph: parsed.paragraph,
      studyAdvice: parsed.studyAdvice,
      positiveFocus: parsed.positiveFocus,
      model: GEMINI_HOROSCOPE_MODEL,
    };

    if (DAILY_BULLETIN_CACHE.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = DAILY_BULLETIN_CACHE.keys().next().value;
      if (oldestKey) DAILY_BULLETIN_CACHE.delete(oldestKey);
    }
    DAILY_BULLETIN_CACHE.set(cacheKey, result);
    return result;
  } catch (err) {
    if (err instanceof GeminiHoroscopeError) throw err;
    const rawMsg = err instanceof Error ? err.message.toLowerCase() : '';
    if (rawMsg.includes('429') || rawMsg.includes('quota') || rawMsg.includes('rate')) {
      throw new GeminiHoroscopeError(429, getLocalizedErrorMessage('quota', language));
    }
    throw new GeminiHoroscopeError(502, getLocalizedErrorMessage('upstream', language));
  }
}
