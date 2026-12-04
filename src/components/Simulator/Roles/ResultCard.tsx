import React, { useEffect, useRef } from 'react';
import { BTN_PRIMARY } from '../Hud/styles.ts';
import type { Lang } from '../Hud/text.ts';
import { fmt, ROLE_TEXT } from './roleText.ts';

export interface GuestResult {
  waitSec: number | null;
  quoteSec: number;
  satisfaction: number | null;
  crispy: boolean | null;
  /** The guest drove off or left without a meal (lane full). */
  walkedAway: boolean;
}

interface Props {
  lang: Lang;
  fs: boolean;
  layout?: 'desktop' | 'phone';
  result: GuestResult;
  onClose: () => void;
}

/** "Waited 6 min, quote 20 min, satisfaction 92, Cháy giòn!" after the guest's visit (v5 8.2). */
export const ResultCard: React.FC<Props> = ({ lang, fs, layout = 'desktop', result, onClose }) => {
  const t = ROLE_TEXT[lang];
  const ref = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    ref.current?.focus();
  }, []);
  const minutes = (sec: number) => Math.max(1, Math.round(sec / 60));
  return (
    <section
      role="dialog"
      aria-modal="false"
      aria-label={t.resultTitle}
      data-testid="guest-result"
      className={`${layout === 'phone' ? 'absolute z-40 left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[min(88%,480px)] max-h-[86%] overflow-auto' : fs ? 'absolute inset-x-2 bottom-2 z-40' : 'mx-3 my-3'} rounded-2xl border-2 border-[#2B2440]/30 bg-[#FFFDF9] p-4 text-[#241916] shadow-xl`}
    >
      <h3 className="font-display text-lg font-bold">{t.resultTitle}</h3>
      <div className="mt-1 space-y-1 text-sm">
        {result.walkedAway || result.waitSec === null ? (
          <p>{t.resultLeft}</p>
        ) : (
          <>
            <p data-testid="result-wait">{fmt(t.resultWait, { m: minutes(result.waitSec), q: minutes(result.quoteSec) })}</p>
            {result.satisfaction !== null && <p data-testid="result-score">{fmt(t.resultScore, { s: result.satisfaction })}</p>}
            {result.crispy === true && <p className="font-bold text-[#7A4B00]" data-testid="result-crisp">{t.resultCrisp}</p>}
          </>
        )}
      </div>
      <div className="mt-3 flex justify-end">
        <button ref={ref} type="button" onClick={onClose} className={BTN_PRIMARY} data-testid="guest-result-close">
          {t.resultClose}
        </button>
      </div>
    </section>
  );
};
