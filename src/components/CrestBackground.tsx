import React, { useState } from 'react';
import { APP_BACKGROUND_CREST_SRC } from './SchoolCrest';

/**
 * خلفية البرنامج الرسمية باستخدام الصورة المعتمدة لثانوية المتفوقات الثانية في تربية ميسان
 */
export const CrestBackground: React.FC = () => {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-0 overflow-hidden select-none print:hidden"
    >
      {/* Subtle full-bleed soft-focus backdrop layer */}
      {!imgFailed && (
        <img
          src={APP_BACKGROUND_CREST_SRC}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="absolute inset-0 w-full h-full object-cover object-center opacity-[0.09] dark:opacity-[0.11] scale-105 blur-[1px]"
        />
      )}

      {/* Ambient royal cobalt & emerald washes matching the school crest palette */}
      <div className="absolute -top-36 right-1/2 translate-x-1/2 w-[900px] h-[360px] rounded-[100%] bg-gradient-to-b from-[#081B8A]/12 via-[#2B84E8]/8 to-transparent dark:from-[#0B2A9E]/30 dark:via-[#2B84E8]/14 dark:to-transparent blur-2xl" />
      <div className="absolute -bottom-40 left-1/2 -translate-x-1/2 w-[920px] h-[360px] rounded-[100%] bg-gradient-to-t from-[#081B8A]/12 via-[#0B7A43]/8 to-transparent dark:from-[#0B2A9E]/28 dark:via-[#0B7A43]/14 dark:to-transparent blur-2xl" />

      {/* Concentric seal rings */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[560px] h-[560px] sm:w-[700px] sm:h-[700px] rounded-full border border-[#081B8A]/[0.08] dark:border-[#2B84E8]/[0.14]" />
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[430px] h-[430px] sm:w-[540px] sm:h-[540px] rounded-full border-2 border-[#2B84E8]/[0.09] dark:border-[#2B84E8]/[0.15]" />

      {/* Crisp centered circular crest watermark clearly visible behind translucent panels */}
      {!imgFailed && (
        <img
          src={APP_BACKGROUND_CREST_SRC}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[280px] h-[280px] sm:w-[380px] sm:h-[380px] rounded-full object-cover opacity-[0.18] dark:opacity-[0.16] shadow-2xl"
        />
      )}
    </div>
  );
};
