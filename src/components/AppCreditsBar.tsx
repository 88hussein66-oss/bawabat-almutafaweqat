import React from 'react';
import { Lock } from 'lucide-react';
import {
  APP_PREPARED_BY_STUDENT_EN,
  APP_SUPERVISOR_EN,
} from '../utils/schoolLogic';

interface BottomPreparerBarProps {
  bottomNavBreakpoint?: 'none' | 'md' | 'lg';
}

export const AppCreditsFooter: React.FC<BottomPreparerBarProps> = ({
  bottomNavBreakpoint = 'none',
}) => {
  const offsetClass =
    bottomNavBreakpoint === 'lg'
      ? 'mb-16 lg:mb-0'
      : bottomNavBreakpoint === 'md'
      ? 'mb-16 md:mb-0'
      : '';
  return (
    <footer
      data-testid="immutable-credits-footer"
      className={`relative z-30 shrink-0 w-full bg-[#092C4C] text-slate-100 border-t border-sky-400/20 px-3 py-2 text-center select-none ${offsetClass} print:hidden`}
    >
      <div className="max-w-4xl mx-auto flex flex-col items-center justify-center gap-1">
        <p
          dir="ltr"
          data-testid="immutable-supervisor-line"
          className="text-[11px] sm:text-xs font-bold tracking-wide text-sky-100 inline-flex items-center justify-center gap-1.5"
        >
          <Lock className="w-3 h-3 text-sky-300 shrink-0" aria-hidden="true" />
          <span>{APP_SUPERVISOR_EN}</span>
        </p>
        <p
          dir="ltr"
          data-testid="immutable-preparer-line"
          className="text-[11px] sm:text-xs font-semibold tracking-wide text-slate-100 inline-flex items-center justify-center gap-1.5"
        >
          <Lock className="w-3 h-3 text-amber-300 shrink-0" aria-hidden="true" />
          <span>{APP_PREPARED_BY_STUDENT_EN}</span>
        </p>
      </div>
    </footer>
  );
};

export const BottomPreparerBar = AppCreditsFooter;
