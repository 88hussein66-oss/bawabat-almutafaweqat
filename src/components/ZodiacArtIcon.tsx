import React, { useId } from 'react';
import type { ZodiacSignKey } from '../utils/schoolLogic';

interface ZodiacArtIconProps {
  signKey: ZodiacSignKey;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

type ZodiacElementPalette = {
  bgFrom: string;
  bgMid: string;
  bgTo: string;
  ring: string;
  strokeMain: string;
  strokeSoft: string;
  fillGlow: string;
  star: string;
};

const ELEMENT_PALETTES: Record<ZodiacSignKey, ZodiacElementPalette> = {
  // Fire signs: radiant amber-gold & coral nebula
  aries: {
    bgFrom: '#451a03',
    bgMid: '#9a3412',
    bgTo: '#ea580c',
    ring: '#fed7aa',
    strokeMain: '#fef3c7',
    strokeSoft: '#fdba74',
    fillGlow: '#fb923c',
    star: '#fde047',
  },
  leo: {
    bgFrom: '#422006',
    bgMid: '#a16207',
    bgTo: '#d97706',
    ring: '#fde68a',
    strokeMain: '#fffbeb',
    strokeSoft: '#fcd34d',
    fillGlow: '#f59e0b',
    star: '#fef08a',
  },
  sagittarius: {
    bgFrom: '#3b0764',
    bgMid: '#9d174d',
    bgTo: '#e11d48',
    ring: '#fbcfe8',
    strokeMain: '#fff1f2',
    strokeSoft: '#fda4af',
    fillGlow: '#fb7185',
    star: '#fde047',
  },
  // Earth signs: deep botanical emerald & golden stardust
  taurus: {
    bgFrom: '#052e16',
    bgMid: '#047857',
    bgTo: '#10b981',
    ring: '#a7f3d0',
    strokeMain: '#ecfdf5',
    strokeSoft: '#6ee7b7',
    fillGlow: '#34d399',
    star: '#fde68a',
  },
  virgo: {
    bgFrom: '#064e3b',
    bgMid: '#0f766e',
    bgTo: '#14b8a6',
    ring: '#99f6e4',
    strokeMain: '#f0fdfa',
    strokeSoft: '#5eead4',
    fillGlow: '#2dd4bf',
    star: '#fef08a',
  },
  capricorn: {
    bgFrom: '#0f172a',
    bgMid: '#115e59',
    bgTo: '#0d9488',
    ring: '#bae6fd',
    strokeMain: '#f0f9ff',
    strokeSoft: '#5eead4',
    fillGlow: '#38bdf8',
    star: '#fde68a',
  },
  // Air signs: celestial twilight, sapphire & silver mist
  gemini: {
    bgFrom: '#1e1b4b',
    bgMid: '#4338ca',
    bgTo: '#0284c7',
    ring: '#c7d2fe',
    strokeMain: '#eef2ff',
    strokeSoft: '#93c5fd',
    fillGlow: '#60a5fa',
    star: '#fef08a',
  },
  libra: {
    bgFrom: '#312e81',
    bgMid: '#6d28d9',
    bgTo: '#db2777',
    ring: '#e9d5ff',
    strokeMain: '#faf5ff',
    strokeSoft: '#f9a8d4',
    fillGlow: '#c084fc',
    star: '#fde68a',
  },
  aquarius: {
    bgFrom: '#0c4a6e',
    bgMid: '#0284c7',
    bgTo: '#06b6d4',
    ring: '#bae6fd',
    strokeMain: '#f0f9ff',
    strokeSoft: '#67e8f9',
    fillGlow: '#22d3ee',
    star: '#fef08a',
  },
  // Water signs: deep ocean indigo, pearl & moonlit amethyst
  cancer: {
    bgFrom: '#172554',
    bgMid: '#1d4ed8',
    bgTo: '#0ea5e9',
    ring: '#bae6fd',
    strokeMain: '#f8fafc',
    strokeSoft: '#7dd3fc',
    fillGlow: '#38bdf8',
    star: '#fef3c7',
  },
  scorpio: {
    bgFrom: '#2e1065',
    bgMid: '#701a75',
    bgTo: '#be185d',
    ring: '#f5d0fe',
    strokeMain: '#fdf4ff',
    strokeSoft: '#f0abfc',
    fillGlow: '#e879f9',
    star: '#fde68a',
  },
  pisces: {
    bgFrom: '#083344',
    bgMid: '#0e7490',
    bgTo: '#6366f1',
    ring: '#a5f3fc',
    strokeMain: '#ecfeff',
    strokeSoft: '#a5b4fc',
    fillGlow: '#22d3ee',
    star: '#fef08a',
  },
};

function renderSignConstellationArt(signKey: ZodiacSignKey, p: ZodiacElementPalette): React.ReactNode {
  switch (signKey) {
    case 'aries':
      return (
        <g strokeLinecap="round" strokeLinejoin="round" fill="none">
          {/* Crown spark */}
          <path d="M50 22 L52.5 29 L59.5 31.5 L52.5 34 L50 41 L47.5 34 L40.5 31.5 L47.5 29 Z" fill={p.star} stroke="none" />
          {/* Graceful soaring golden ram horns */}
          <path d="M50 74 V49 C50 37 40 31 32 34 C25 37 25 46 31 48 C35 49 38 46 37 42" stroke={p.strokeMain} strokeWidth="4.2" />
          <path d="M50 74 V49 C50 37 60 31 68 34 C75 37 75 46 69 48 C65 49 62 46 63 42" stroke={p.strokeMain} strokeWidth="4.2" />
          {/* Radiant inner halo arc */}
          <path d="M35 66 Q50 58 65 66" stroke={p.strokeSoft} strokeWidth="1.8" strokeDasharray="3 3" />
          <circle cx="50" cy="74" r="3" fill={p.star} />
        </g>
      );

    case 'taurus':
      return (
        <g strokeLinecap="round" strokeLinejoin="round" fill="none">
          {/* Aldebaran golden crescent horns & jewel center */}
          <path d="M29 31 C33 43 41 48 50 48 C59 48 67 43 71 31" stroke={p.strokeMain} strokeWidth="4.2" />
          <circle cx="50" cy="61" r="14" stroke={p.strokeMain} strokeWidth="3.8" fill={p.fillGlow} fillOpacity="0.18" />
          <circle cx="50" cy="61" r="6.5" stroke={p.strokeSoft} strokeWidth="1.8" />
          {/* Botanical blossom sparkles */}
          <circle cx="29" cy="31" r="2.6" fill={p.star} />
          <circle cx="71" cy="31" r="2.6" fill={p.star} />
          <path d="M50 23 L51.8 27.2 L56 29 L51.8 30.8 L50 35 L48.2 30.8 L44 29 L48.2 27.2 Z" fill={p.star} />
        </g>
      );

    case 'gemini':
      return (
        <g strokeLinecap="round" strokeLinejoin="round" fill="none">
          {/* Mirrored cosmic twin pillars crowned with Castor & Pollux stars */}
          <path d="M31 32 Q50 38 69 32" stroke={p.strokeMain} strokeWidth="3.6" />
          <path d="M31 68 Q50 62 69 68" stroke={p.strokeMain} strokeWidth="3.6" />
          <path d="M40 35 V65" stroke={p.strokeMain} strokeWidth="3.6" />
          <path d="M60 35 V65" stroke={p.strokeMain} strokeWidth="3.6" />
          <circle cx="40" cy="27" r="3.4" fill={p.star} />
          <circle cx="60" cy="27" r="3.4" fill={p.star} />
          <path d="M40 49 L50 45 L60 49" stroke={p.strokeSoft} strokeWidth="1.8" strokeDasharray="2.5 2.5" />
          <circle cx="50" cy="45" r="2.3" fill={p.strokeMain} />
        </g>
      );

    case 'cancer':
      return (
        <g strokeLinecap="round" strokeLinejoin="round" fill="none">
          {/* Glowing pearl moon center */}
          <circle cx="50" cy="50" r="8" fill={p.star} fillOpacity="0.24" stroke={p.strokeSoft} strokeWidth="1.6" />
          {/* Twin orbital moons & silver crescent arms */}
          <circle cx="36" cy="42" r="7.5" stroke={p.strokeMain} strokeWidth="3.6" />
          <path d="M40 35 C52 29 66 32 72 42" stroke={p.strokeMain} strokeWidth="3.6" />
          <circle cx="64" cy="58" r="7.5" stroke={p.strokeMain} strokeWidth="3.6" />
          <path d="M60 65 C48 71 34 68 28 58" stroke={p.strokeMain} strokeWidth="3.6" />
          <circle cx="36" cy="42" r="2.2" fill={p.star} />
          <circle cx="64" cy="58" r="2.2" fill={p.star} />
        </g>
      );

    case 'leo':
      return (
        <g strokeLinecap="round" strokeLinejoin="round" fill="none">
          {/* Solar corona rays */}
          <path
            d="M42 25 L45 29 M55 24 L53 29 M28 36 L33 39 M67 36 L63 40"
            stroke={p.star}
            strokeWidth="2.2"
          />
          {/* Leo solar orb & flowing mane spiral */}
          <circle cx="39" cy="48" r="9.5" stroke={p.strokeMain} strokeWidth="4" fill={p.fillGlow} fillOpacity="0.22" />
          <path
            d="M46 41 C52 29 66 30 68 41 C70 51 59 56 61 66 C63 73 71 74 75 68"
            stroke={p.strokeMain}
            strokeWidth="4"
          />
          <circle cx="75" cy="68" r="2.8" fill={p.star} />
          <circle cx="39" cy="48" r="3" fill={p.star} />
        </g>
      );

    case 'virgo':
      return (
        <g strokeLinecap="round" strokeLinejoin="round" fill="none">
          {/* Flowing botanical calligraphy & Spica harvest star */}
          <path d="M30 35 V64" stroke={p.strokeMain} strokeWidth="3.5" />
          <path d="M30 41 C35 33 43 33 44 43 V64" stroke={p.strokeMain} strokeWidth="3.5" />
          <path d="M44 41 C49 33 57 33 58 43 V66 C58 72 64 74 70 70" stroke={p.strokeMain} strokeWidth="3.5" />
          <path d="M58 46 C68 41 74 47 70 57 C66 65 55 68 46 72" stroke={p.strokeSoft} strokeWidth="3.2" />
          {/* Spica star */}
          <path d="M68 25 L70 30 L75 32 L70 34 L68 39 L66 34 L61 32 L66 30 Z" fill={p.star} />
        </g>
      );

    case 'libra':
      return (
        <g strokeLinecap="round" strokeLinejoin="round" fill="none">
          {/* Radiant sun dome rising over balanced golden horizon scales */}
          <path d="M26 67 H74" stroke={p.strokeMain} strokeWidth="4" />
          <path d="M26 55 H39 A11.5 11.5 0 1 1 61 55 H74" stroke={p.strokeMain} strokeWidth="4" />
          <circle cx="50" cy="52" r="4.5" fill={p.star} />
          <path d="M50 24 L52 29 L57 31 L52 33 L50 38 L48 33 L43 31 L48 29 Z" fill={p.star} />
          <circle cx="30" cy="43" r="2" fill={p.strokeSoft} />
          <circle cx="70" cy="43" r="2" fill={p.strokeSoft} />
        </g>
      );

    case 'scorpio':
      return (
        <g strokeLinecap="round" strokeLinejoin="round" fill="none">
          {/* Starlit M emblem & ascending celestial arrow */}
          <path d="M28 36 V63" stroke={p.strokeMain} strokeWidth="3.6" />
          <path d="M28 42 C33 34 42 34 43 44 V63" stroke={p.strokeMain} strokeWidth="3.6" />
          <path d="M43 42 C48 34 57 34 58 44 V61 C58 68 65 71 71 65 L75 56" stroke={p.strokeMain} strokeWidth="3.6" />
          <path d="M69 59 L75 55 L78 62" stroke={p.star} strokeWidth="3" />
          {/* Antares jewel star */}
          <circle cx="43" cy="30" r="3" fill={p.star} />
        </g>
      );

    case 'sagittarius':
      return (
        <g strokeLinecap="round" strokeLinejoin="round" fill="none">
          {/* Soaring starlight bow & arrow aiming high */}
          <path d="M31 69 L69 31" stroke={p.strokeMain} strokeWidth="4" />
          <path d="M53 31 H69 V47" stroke={p.strokeMain} strokeWidth="4" />
          <path d="M35 47 L53 65" stroke={p.strokeSoft} strokeWidth="3.4" />
          {/* Celestial bow curve */}
          <path d="M41 31 Q62 43 69 59" stroke={p.strokeSoft} strokeWidth="2" strokeDasharray="3 3" />
          <path d="M69 22 L70.6 26.4 L75 28 L70.6 29.6 L69 34 L67.4 29.6 L63 28 L67.4 26.4 Z" fill={p.star} />
        </g>
      );

    case 'capricorn':
      return (
        <g strokeLinecap="round" strokeLinejoin="round" fill="none">
          {/* Alpine ascent peak & cosmic spiral tail */}
          <path
            d="M27 37 L40 65 L52 39 C56 31 67 32 67 42 C67 51 58 55 58 62 C58 69 65 73 72 68 C75 65 74 58 68 57"
            stroke={p.strokeMain}
            strokeWidth="3.8"
          />
          <circle cx="52" cy="27" r="2.8" fill={p.star} />
          <circle cx="40" cy="65" r="2.4" fill={p.strokeSoft} />
          <path d="M25 69 H49" stroke={p.strokeSoft} strokeWidth="1.8" strokeDasharray="3 3" />
        </g>
      );

    case 'aquarius':
      return (
        <g strokeLinecap="round" strokeLinejoin="round" fill="none">
          {/* Twin luminous celestial ripples with floating droplets of light */}
          <path
            d="M24 44 L33 36 L42 44 L50 36 L58 44 L67 36 L76 44"
            stroke={p.strokeMain}
            strokeWidth="4"
          />
          <path
            d="M24 61 L33 53 L42 61 L50 53 L58 61 L67 53 L76 61"
            stroke={p.strokeSoft}
            strokeWidth="4"
          />
          <circle cx="50" cy="25" r="3" fill={p.star} />
          <circle cx="33" cy="28" r="1.8" fill={p.strokeMain} />
          <circle cx="67" cy="28" r="1.8" fill={p.strokeMain} />
          <circle cx="50" cy="72" r="2.2" fill={p.star} />
        </g>
      );

    case 'pisces':
      return (
        <g strokeLinecap="round" strokeLinejoin="round" fill="none">
          {/* Twin celestial arcs united by a golden starlight bridge */}
          <path d="M31 28 C44 40 44 60 31 72" stroke={p.strokeMain} strokeWidth="4" />
          <path d="M69 28 C56 40 56 60 69 72" stroke={p.strokeMain} strokeWidth="4" />
          <path d="M26 50 H74" stroke={p.strokeSoft} strokeWidth="3.5" />
          <circle cx="50" cy="50" r="4" fill={p.star} />
          <circle cx="31" cy="28" r="2.3" fill={p.star} />
          <circle cx="69" cy="72" r="2.3" fill={p.star} />
        </g>
      );
  }
}

export const ZodiacArtIcon: React.FC<ZodiacArtIconProps> = ({
  signKey,
  size = 'lg',
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const palette = ELEMENT_PALETTES[signKey];

  const sizeClass =
    size === 'sm'
      ? 'w-11 h-11 rounded-xl'
      : size === 'md'
      ? 'w-14 h-14 rounded-2xl'
      : 'w-20 h-20 rounded-2xl';

  return (
    <div
      className={`relative shrink-0 overflow-hidden shadow-md ring-1 ring-white/25 select-none ${sizeClass} ${className}`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 100 100" className="w-full h-full block">
        <defs>
          <linearGradient id={`${uid}-bg`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={palette.bgFrom} />
            <stop offset="52%" stopColor={palette.bgMid} />
            <stop offset="100%" stopColor={palette.bgTo} />
          </linearGradient>
          <radialGradient id={`${uid}-aura`} cx="35%" cy="28%" r="70%">
            <stop offset="0%" stopColor={palette.fillGlow} stopOpacity="0.48" />
            <stop offset="65%" stopColor={palette.bgMid} stopOpacity="0.12" />
            <stop offset="100%" stopColor={palette.bgFrom} stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Celestial Nebula Backdrop */}
        <rect x="0" y="0" width="100" height="100" fill={`url(#${uid}-bg)`} />
        <rect x="0" y="0" width="100" height="100" fill={`url(#${uid}-aura)`} />

        {/* Delicate Orbital Constellation Ring */}
        <circle
          cx="50"
          cy="50"
          r="41"
          fill="none"
          stroke={palette.ring}
          strokeOpacity="0.35"
          strokeWidth="1.3"
          strokeDasharray="4 4"
        />
        <circle
          cx="50"
          cy="50"
          r="35"
          fill="none"
          stroke={palette.ring}
          strokeOpacity="0.18"
          strokeWidth="1"
        />

        {/* Ambient Twinkling Stars */}
        <circle cx="17" cy="20" r="1.4" fill={palette.star} fillOpacity="0.9" />
        <circle cx="83" cy="21" r="1.6" fill="#ffffff" fillOpacity="0.75" />
        <circle cx="19" cy="80" r="1.5" fill="#ffffff" fillOpacity="0.7" />
        <circle cx="82" cy="79" r="1.4" fill={palette.star} fillOpacity="0.85" />
        <circle cx="50" cy="11" r="1.2" fill="#ffffff" fillOpacity="0.65" />

        {/* Sign-Specific Constellation & Celestial Glyph */}
        {renderSignConstellationArt(signKey, palette)}
      </svg>
    </div>
  );
};
