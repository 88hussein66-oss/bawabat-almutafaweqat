import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Heart, Send, Sparkles, Trash2 } from 'lucide-react';
import { auth } from '../firebase';
import {
  deleteBirthdayGreetingFirestore,
  sendBirthdayGreetingFirestore,
  subscribeBirthdayGreetingsFirestore,
  subscribePublicBirthdayCelebrationsFirestore,
} from '../services/firestoreSchool';
import {
  type BirthdayCelebrationItem,
  type BirthdayGreetingItem,
  getZodiacSignByKey,
  isBirthdayMatchingDate,
  sanitizeUserFacingErrorMessage,
  validateBirthdayGreetingMessage,
} from '../utils/schoolLogic';
import {
  formatTemplate,
  getLocalizedZodiacDetails,
} from '../utils/i18n';
import { useLanguage } from '../hooks/useLanguage';
import {
  ArrivingRosePetalsOverlay,
  RoseBouquetBadge,
} from './FloralBirthdayDecoration';
import { ZodiacArtIcon } from './ZodiacArtIcon';

interface BirthdayCelebrationsBoardProps {
  viewerRole: 'student' | 'admin';
  viewerName: string;
  viewerGradeInfo: string;
  viewerStudentId?: string | null;
  schoolId?: string | null;
}

const CelebrationCard: React.FC<{
  celebration: BirthdayCelebrationItem;
  defaultExpanded: boolean;
  viewerRole: 'student' | 'admin';
  viewerName: string;
  viewerGradeInfo: string;
  viewerStudentId?: string | null;
  schoolId?: string | null;
}> = ({
  celebration,
  defaultExpanded,
  viewerRole,
  viewerName,
  viewerGradeInfo,
  viewerStudentId,
  schoolId,
}) => {
  const { language, t } = useLanguage();
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [greetings, setGreetings] = useState<BirthdayGreetingItem[]>([]);
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const currentYear = new Date().getFullYear();
  const isOwnCelebration = Boolean(viewerStudentId && viewerStudentId === celebration.studentId);

  useEffect(() => {
    if (!expanded) return undefined;
    const unsub = subscribeBirthdayGreetingsFirestore(
      celebration.studentId,
      (items) => {
        setGreetings(items);
      },
      () => {
        // Ignore transient permission edge cases if celebrant turns off public mode mid-session
      }
    );
    return () => unsub();
  }, [celebration.studentId, expanded]);

  const currentYearGreetings = useMemo(
    () => greetings.filter((g) => g.celebrationYear === currentYear),
    [greetings, currentYear]
  );

  const resolvedZodiacSign = useMemo(
    () => (celebration.zodiacSign ? getZodiacSignByKey(celebration.zodiacSign) : null),
    [celebration.zodiacSign]
  );

  const localizedZodiacName = useMemo(() => {
    if (!celebration.zodiacSign) return '';
    if (resolvedZodiacSign) return getLocalizedZodiacDetails(resolvedZodiacSign.key, language).name;
    return celebration.zodiacSign;
  }, [celebration.zodiacSign, resolvedZodiacSign, language]);

  const handleSubmitWish = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const valErr = validateBirthdayGreetingMessage(message);
    if (valErr) {
      setFeedback({ type: 'err', text: valErr });
      return;
    }
    setSending(true);
    try {
      await sendBirthdayGreetingFirestore({
        targetStudentId: celebration.studentId,
        schoolId: schoolId || celebration.schoolId,
        senderRole: viewerRole,
        senderName: viewerName,
        senderGradeInfo: viewerGradeInfo,
        message: message.trim(),
        celebrationYear: currentYear,
      });
      setMessage('');
      setFeedback({
        type: 'ok',
        text: formatTemplate(t.boardWishSentOk, { name: celebration.fullName }),
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: sanitizeUserFacingErrorMessage(err, t.horoscopeErrorFallback),
      });
    } finally {
      setSending(false);
    }
  };

  const handleDeleteWish = async (greetingId: string) => {
    setFeedback(null);
    setDeletingId(greetingId);
    try {
      await deleteBirthdayGreetingFirestore(celebration.studentId, greetingId);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: sanitizeUserFacingErrorMessage(err, t.msgDeleteErr),
      });
    } finally {
      setDeletingId(null);
    }
  };

  const currentUid = auth.currentUser?.uid ?? '';

  return (
    <div className="relative rounded-2xl border border-rose-200/90 dark:border-rose-900/60 bg-white/95 dark:bg-slate-900/95 overflow-hidden shadow-xs">
      <div className="relative px-4 py-3 flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-rose-50/90 via-pink-50/70 to-amber-50/80 dark:from-rose-950/35 dark:via-rose-950/20 dark:to-amber-950/25 border-b border-rose-100 dark:border-rose-900/40">
        <ArrivingRosePetalsOverlay />

        <div className="relative z-10 flex items-center gap-3.5 min-w-0">
          <RoseBouquetBadge size="sm" />
          {resolvedZodiacSign && <ZodiacArtIcon signKey={resolvedZodiacSign.key} size="sm" />}
          <div className="min-w-0">
            <p className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-slate-100 truncate">
              {celebration.fullName}
              {isOwnCelebration ? t.boardOwnBirthdaySuffix : ''}
            </p>
            <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 truncate mt-0.5">
              <span>{t.boardRoseBadge}</span>
              <span aria-hidden="true"> · </span>
              <span>{celebration.gradeLevel}</span>
              <span aria-hidden="true"> · </span>
              <span>{celebration.section}</span>
              {localizedZodiacName && (
                <>
                  <span aria-hidden="true"> · </span>
                  <span>{localizedZodiacName}</span>
                </>
              )}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="relative z-10 min-h-[36px] px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition"
        >
          <Heart className="w-3.5 h-3.5" />
          <span>{expanded ? t.boardHideWishes : t.boardShowWishes}</span>
          {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      {expanded && (
        <div className="p-4 space-y-3">
          {!isOwnCelebration && (
            <form onSubmit={(e) => void handleSubmitWish(e)} className="space-y-2.5">
              <div className="flex flex-wrap gap-1.5">
                {t.boardWishPresets.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setMessage(preset)}
                    className="px-2.5 py-1 rounded-lg border border-rose-200/80 dark:border-rose-900/60 bg-rose-50/50 dark:bg-rose-950/20 text-[11px] font-semibold text-slate-700 dark:text-slate-300 hover:border-rose-400 dark:hover:border-rose-700 cursor-pointer text-start"
                  >
                    {preset}
                  </button>
                ))}
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  maxLength={300}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder={formatTemplate(t.boardWishPlaceholder, { name: celebration.fullName })}
                  aria-label={formatTemplate(t.boardWishPlaceholder, { name: celebration.fullName })}
                  className="flex-1 min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-sm text-slate-900 dark:text-slate-100 focus:border-rose-500 dark:focus:border-rose-400 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={sending}
                  className="min-h-[42px] px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-bold disabled:opacity-60 inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 transition"
                >
                  <Send className="w-4 h-4" />
                  <span>{sending ? t.boardSendingWish : t.boardSendWish}</span>
                </button>
              </div>
            </form>
          )}

          {feedback && (
            <p
              role="status"
              className={`text-xs font-semibold ${
                feedback.type === 'ok'
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-red-700 dark:text-red-400'
              }`}
            >
              {feedback.text}
            </p>
          )}

          <div className="space-y-2">
            <p className="text-xs font-bold text-slate-600 dark:text-slate-400">
              {t.boardReceivedWishes} ({currentYearGreetings.length})
            </p>
            {currentYearGreetings.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
                {isOwnCelebration ? t.boardEmptyOwnWishes : t.boardEmptyOtherWishes}
              </p>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto pe-1">
                {currentYearGreetings.map((g) => {
                  const canDelete =
                    viewerRole === 'admin' || isOwnCelebration || (currentUid && g.senderUid === currentUid);
                  return (
                    <div
                      key={g.id}
                      className="p-2.5 rounded-xl border border-rose-100 dark:border-rose-900/40 bg-rose-50/40 dark:bg-rose-950/15 flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                          {g.senderName}
                          {g.senderGradeInfo && (
                            <span className="font-normal text-slate-600 dark:text-slate-400">
                              {' '}
                              · {g.senderGradeInfo}
                            </span>
                          )}
                        </p>
                        <p className="mt-1 text-sm sm:text-base text-slate-800 dark:text-slate-100 leading-relaxed whitespace-pre-wrap">
                          {g.message}
                        </p>
                      </div>
                      {canDelete && (
                        <button
                          type="button"
                          disabled={deletingId === g.id}
                          onClick={() => void handleDeleteWish(g.id)}
                          aria-label={t.deleteGreetingAria}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 shrink-0 cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export const BirthdayCelebrationsBoard: React.FC<BirthdayCelebrationsBoardProps> = ({
  viewerRole,
  viewerName,
  viewerGradeInfo,
  viewerStudentId,
  schoolId,
}) => {
  const { intlLocale, t } = useLanguage();
  const [publicCelebrations, setPublicCelebrations] = useState<BirthdayCelebrationItem[]>([]);

  useEffect(() => {
    const unsub = subscribePublicBirthdayCelebrationsFirestore(
      (items) => setPublicCelebrations(items),
      () => {
        // Non-fatal background listener
      }
    );
    return () => unsub();
  }, []);

  const todayCelebrations = useMemo(() => {
    const now = new Date();
    return publicCelebrations
      .filter((c) => c.isPublic && isBirthdayMatchingDate(c.birthMonth, c.birthDay, now))
      .sort((a, b) => a.fullName.localeCompare(b.fullName, intlLocale));
  }, [publicCelebrations, intlLocale]);

  if (todayCelebrations.length === 0) {
    return null;
  }

  return (
    <section
      aria-labelledby="birthdays-today-heading"
      className="relative rounded-2xl border border-rose-300/80 dark:border-rose-900/70 bg-gradient-to-br from-rose-50/70 via-pink-50/50 to-amber-50/60 dark:from-rose-950/25 dark:via-slate-900/80 dark:to-amber-950/20 p-4 space-y-3 overflow-hidden print:hidden"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-rose-100 dark:bg-rose-900/50 text-rose-600 dark:text-rose-300 flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <h2
              id="birthdays-today-heading"
              className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-slate-100 [text-wrap:balance]"
            >
              {t.boardTitle}
            </h2>
            <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 mt-0.5">
              {t.boardSubtitle}
            </p>
          </div>
        </div>
        <span className="font-mono-num text-xs font-bold px-2.5 py-1 rounded-lg bg-rose-100 dark:bg-rose-900/50 text-rose-900 dark:text-rose-200 shrink-0">
          {todayCelebrations.length}
        </span>
      </div>

      <div className="space-y-3">
        {todayCelebrations.map((c, idx) => (
          <CelebrationCard
            key={c.id}
            celebration={c}
            defaultExpanded={idx === 0}
            viewerRole={viewerRole}
            viewerName={viewerName}
            viewerGradeInfo={viewerGradeInfo}
            viewerStudentId={viewerStudentId}
            schoolId={schoolId}
          />
        ))}
      </div>
    </section>
  );
};
