import React from 'react';

interface RoseBouquetBadgeProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export const RoseBouquetBadge: React.FC<RoseBouquetBadgeProps> = ({
  size = 'md',
  className = '',
}) => {
  const sizeClass =
    size === 'lg' ? 'w-16 h-16' : size === 'sm' ? 'w-10 h-10' : 'w-12 h-12';

  return (
    <div
      aria-hidden="true"
      className={`${sizeClass} rounded-2xl bg-gradient-to-br from-rose-100 via-pink-50 to-amber-100 dark:from-rose-950/70 dark:via-rose-900/50 dark:to-amber-950/60 border border-rose-200/80 dark:border-rose-800/70 flex items-center justify-center shrink-0 shadow-xs animate-bouquet-float ${className}`}
    >
      <svg viewBox="0 0 64 64" className="w-[82%] h-[82%]" fill="none">
        {/* Emerald leaves */}
        <path
          d="M17 34C12 27 14 20 22 22C25 26 24 32 17 34Z"
          className="fill-emerald-600 dark:fill-emerald-500"
        />
        <path
          d="M47 34C52 27 50 20 42 22C39 26 40 32 47 34Z"
          className="fill-emerald-600 dark:fill-emerald-500"
        />
        <path
          d="M32 42V55"
          stroke="#15803D"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        <path
          d="M25 39L32 54L39 39"
          stroke="#16A34A"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        {/* Bouquet paper cone & gold ribbon */}
        <path
          d="M21 36H43L35 55H29L21 36Z"
          className="fill-amber-100 dark:fill-amber-900/60 stroke-amber-400 dark:stroke-amber-600"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <path
          d="M25.5 44.5H38.5"
          stroke="#D97706"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <circle cx="32" cy="44.5" r="2.6" fill="#F59E0B" />
        {/* Side roses */}
        <circle cx="22.5" cy="25.5" r="6.5" className="fill-rose-500" />
        <path
          d="M20 25C20 23.2 21.5 22 23 22.5C24.5 23 24.8 24.8 23.8 26.2"
          stroke="#FFE4E6"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
        <circle cx="41.5" cy="25.5" r="6.5" className="fill-pink-500" />
        <path
          d="M39 25C39 23.2 40.5 22 42 22.5C43.5 23 43.8 24.8 42.8 26.2"
          stroke="#FFE4E6"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
        {/* Center hero crimson rose */}
        <circle cx="32" cy="20" r="9" className="fill-rose-600 dark:fill-rose-500" />
        <path
          d="M27.5 19.5C27.5 16.5 30 14.5 32.8 15C35.8 15.6 37 18.7 35.4 21.3C34 23.4 30.8 23.8 29 22.1"
          stroke="#FECDD3"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <path
          d="M30.5 19C30.5 17.8 31.6 17 32.7 17.4C33.8 17.8 34 19.1 33.1 20"
          stroke="#FFF1F2"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
};

interface PetalSpec {
  left: string;
  delay: string;
  duration: string;
  sway: string;
  size: number;
  tone: string;
}

const PETAL_SPECS: readonly PetalSpec[] = [
  { left: '8%', delay: '0s', duration: '5.6s', sway: '18px', size: 12, tone: 'fill-rose-400/80' },
  { left: '21%', delay: '1.1s', duration: '6.4s', sway: '-14px', size: 10, tone: 'fill-pink-400/80' },
  { left: '36%', delay: '0.5s', duration: '5.9s', sway: '22px', size: 13, tone: 'fill-rose-500/75' },
  { left: '53%', delay: '1.8s', duration: '6.7s', sway: '-18px', size: 11, tone: 'fill-amber-300/85' },
  { left: '68%', delay: '0.8s', duration: '5.4s', sway: '15px', size: 12, tone: 'fill-rose-400/80' },
  { left: '83%', delay: '2.1s', duration: '6.1s', sway: '-20px', size: 10, tone: 'fill-pink-500/75' },
  { left: '92%', delay: '0.3s', duration: '6.8s', sway: '-12px', size: 11, tone: 'fill-rose-300/85' },
];

export const ArrivingRosePetalsOverlay: React.FC = () => {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden select-none"
    >
      {PETAL_SPECS.map((petal, idx) => (
        <svg
          key={idx}
          viewBox="0 0 24 24"
          width={petal.size}
          height={petal.size}
          style={
            {
              left: petal.left,
              top: '-10px',
              '--petal-delay': petal.delay,
              '--petal-duration': petal.duration,
              '--petal-sway': petal.sway,
            } as React.CSSProperties
          }
          className={`absolute animate-rose-petal ${petal.tone}`}
        >
          <path d="M12 2C16.5 4.8 19.5 9.8 18 15.2C16.8 19.2 13.8 21.6 12 22C10.2 21.6 7.2 19.2 6 15.2C4.5 9.8 7.5 4.8 12 2Z" />
        </svg>
      ))}
    </div>
  );
};
