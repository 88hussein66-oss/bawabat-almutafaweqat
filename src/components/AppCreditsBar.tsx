import React from 'react';
import { usePublicSchoolConfig } from '../hooks/usePublicSchoolConfig';

interface BottomPreparerBarProps {
  bottomNavBreakpoint?: 'none' | 'md' | 'lg';
}

export const AppCreditsFooter: React.FC<BottomPreparerBarProps> = ({
  bottomNavBreakpoint = 'none',
}) => {
  const publicConfig = usePublicSchoolConfig();
  const offsetClass =
    bottomNavBreakpoint === 'lg'
      ? 'mb-16 lg:mb-0'
      : bottomNavBreakpoint === 'md'
      ? 'mb-16 md:mb-0'
      : '';
  return (
    <footer
      data-testid="immutable-credits-footer"
      className={`relative z-30 shrink-0 w-full bg-[#092C4C] text-slate-100 border-t border-sky-400/20 px-3 py-2 text-center ${offsetClass} print:hidden`}
    >
      <div className="max-w-4xl mx-auto flex flex-col items-center justify-center gap-1">
        <p
          dir="auto"
          data-testid="immutable-supervisor-line"
          className="text-[11px] sm:text-xs font-bold tracking-wide text-sky-100 leading-relaxed break-words"
        >
          {publicConfig.supervisorCredit}
        </p>
        <p
          dir="auto"
          data-testid="immutable-preparer-line"
          className="text-[11px] sm:text-xs font-semibold tracking-wide text-slate-100 leading-relaxed break-words"
        >
          {publicConfig.preparerCredit}
        </p>
      </div>
    </footer>
  );
};

export const BottomPreparerBar = AppCreditsFooter;
