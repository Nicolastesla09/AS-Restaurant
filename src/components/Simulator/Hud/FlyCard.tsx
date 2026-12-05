import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { city, type Lang } from '../../../story/city.ts';

interface FlyCardProps {
  home: 'vn' | 'syd' | null;
  lang: Lang;
  onClose: () => void;
}

/** The small "fly home" moment (v6.1 9.4): original line art of a plane over a sun and the sea, and one line of text. UI only. */
export const FlyCard: React.FC<FlyCardProps> = ({ home, lang, onClose }) => {
  const ref = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    if (!home) return;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [home, onClose]);
  if (!home) return null;
  const m = city.flyMoments[home];
  return (
    <section role="dialog" aria-label={m.button[lang]} data-testid="fly-card" data-home={home} className="mx-4 mt-3 rounded-2xl border-2 border-[#2B2440]/25 bg-[#FFF4DE] p-4 text-[#241916]">
      <svg viewBox="0 0 320 120" role="img" aria-label={m.button[lang]} className="w-full h-auto max-h-32">
        <rect width="320" height="120" rx="10" fill="#FBD7A0" />
        <circle cx="236" cy="58" r="26" fill="#F4A261" />
        <path d="M0 84 Q40 74 80 84 T160 84 T240 84 T320 84 V120 H0 Z" fill="#3E8A6E" opacity="0.8" />
        <path d="M0 96 Q40 86 80 96 T160 96 T240 96 T320 96 V120 H0 Z" fill="#2B2440" opacity="0.7" />
        <g fill="none" stroke="#2B2440" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
          <path d="M70 52 L150 40 L158 36 L164 40 L150 46 L92 56 Z" fill="#FFF4DE" />
          <path d="M112 50 L96 28 L108 28 L132 46" />
          <path d="M78 52 L70 40 L78 40 L88 52" />
          <path d="M40 60 H62 M30 68 H54" opacity="0.5" />
        </g>
      </svg>
      <p className="mt-2 text-base font-bold" role="status">
        {m.card[lang]}
      </p>
      <button ref={ref} type="button" onClick={onClose} className="mt-2 min-h-[44px] rounded-xl border border-[#5E463E]/25 bg-white px-3 text-sm font-semibold inline-flex items-center gap-1" data-testid="fly-card-close">
        <X className="w-4 h-4" aria-hidden="true" />
        {lang === 'vi' ? 'Đóng' : 'Close'}
      </button>
    </section>
  );
};
