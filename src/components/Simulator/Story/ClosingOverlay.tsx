import React, { useEffect, useRef } from 'react';
import type { BeatPhase } from '../../../diorama/closingBeat.ts';
import type { CoupleContent } from '../../../sim/types.ts';

export interface ClosingView {
  phase: BeatPhase;
  reduced: boolean;
  skipped: boolean;
}

interface Props {
  lang: 'vi' | 'en';
  view: ClosingView | null;
  dayEnd: CoupleContent['dayEnd'];
  hasReport: boolean;
  phone: boolean;
  cardOpen: boolean;
  onSkip: () => void;
  onNewDay: () => void;
  onReport: () => void;
  onStay: () => void;
}

const BTN = 'min-h-[44px] rounded-xl border px-3 font-semibold touch-manipulation focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-[#FFD27A]';

/**
 * The end of the day (v6.1 2.2): the Skip link while the beat runs, the fade to Night ink (a static dim with reduced motion),
 * and the day-end card. Over the canvas only; the activity log carries every step in words.
 */
export const ClosingOverlay: React.FC<Props> = ({ lang, view, dayEnd, hasReport, phone, cardOpen, onSkip, onNewDay, onReport, onStay }) => {
  const firstButton = useRef<HTMLButtonElement>(null);
  const phase = view?.phase ?? 'off';
  const card = phase === 'card' && cardOpen;
  useEffect(() => {
    if (card) firstButton.current?.focus();
  }, [card]);
  if (!view || phase === 'off') return null;
  const running = phase !== 'card';
  const dark = phase === 'fade' || (phase === 'card' && cardOpen);
  return (
    <div className="absolute inset-0 z-40 pointer-events-none" data-testid="closing-overlay" data-phase={phase} data-reduced={view.reduced ? 'true' : 'false'}>
      <div
        data-testid="closing-fade"
        className={`absolute inset-0 bg-[#1E1633] ${view.reduced ? '' : 'mp-closing-fade'}`}
        style={{ opacity: dark ? (view.reduced || phase === 'card' ? 0.82 : 1) : 0 }}
        aria-hidden="true"
      />
      {running && (
        <button type="button" onClick={onSkip} data-testid="closing-skip" className={`pointer-events-auto absolute ${phone ? 'top-[68px] right-2' : 'top-3 right-3'} rounded-full bg-[#1E1633]/85 text-white border border-[#FFD27A] px-3 min-h-[44px] text-xs font-semibold`}>
          {lang === 'vi' ? 'Bỏ qua' : 'Skip'}
        </button>
      )}
      {card && (
        <div className="absolute inset-0 flex items-center justify-center p-3">
          <div role="dialog" aria-modal="false" aria-labelledby="day-end-title" data-testid="day-end-card" className={`pointer-events-auto max-w-[min(92%,420px)] max-h-[86%] overflow-auto rounded-2xl border-2 border-[#FFD27A] bg-[#1E1633] text-[#FFF4DE] text-center shadow-xl ${phone ? 'p-3' : 'p-5'}`}>
            <h2 id="day-end-title" className={`${phone ? 'text-base' : 'text-xl'} font-bold`}>{dayEnd.title[lang]}</h2>
            <div className={`mt-3 flex ${phone ? 'flex-row flex-wrap justify-center' : 'flex-col'} gap-2`}>
              <button ref={firstButton} type="button" onClick={onNewDay} data-testid="day-end-new" className={`${BTN} border-[#FFD27A] bg-[#FFD27A] text-[#2A1C00]`}>
                {dayEnd.newDay[lang]}
              </button>
              {hasReport && (
                <button type="button" onClick={onReport} data-testid="day-end-report" className={`${BTN} border-[#FFD27A] bg-transparent text-[#FFF4DE]`}>
                  {dayEnd.report[lang]}
                </button>
              )}
              <button type="button" onClick={onStay} data-testid="day-end-stay" className={`${BTN} border-[#FFF4DE]/40 bg-transparent text-[#FFF4DE]`}>
                {dayEnd.stay[lang]}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
