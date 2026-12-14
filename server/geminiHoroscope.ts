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
    if (cached) return cached;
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
  const prompt = [
    `Write a cohesive, warm, uplifting daily zodiac bulletin for a high-achieving high school female student born under ${enZodiac.name} (${sign.arabicName}, element: ${enZodiac.element}) for the date ${dateIso}.`,
    `Write EVERY JSON field strictly in ${targetLanguage}.`,
    `Style & Constraints:`,
    `- "title": A poetic, encouraging headline for today's bulletin (5-9 words).`,
    `- "paragraph": ONE rich, flowing editorial paragraph (3-4 complete sentences) blending reflection, calm optimism, daily energy, and harmony with classmates—no bullet points or emojis inside the paragraph.`,
    `- "studyAdvice": One concrete, motivating study or time-management tip tailored to today's focus (1 sentence).`,
    `- "positiveFocus": A short uplifting daily keyword or theme (2-5 words).`,
    `- Tone must be school-appropriate, inspiring, warm, and respectful. Avoid superstition, fatalistic claims, or romance clichés.`,
  ].join('\n');

  try {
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

    const parsed = parseJsonPayload(response.text ?? '');
    if (!parsed) {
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
