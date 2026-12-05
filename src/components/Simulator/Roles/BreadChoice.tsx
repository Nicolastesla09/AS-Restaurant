import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import type { PlayerAction } from '../../../sim/types.ts';
import type { Lang } from '../Hud/text.ts';
import { ROLE_TEXT } from './roleText.ts';

interface Props {
  lang: Lang;
  ticketId: string;
  onAct: (a: PlayerAction) => void;
  onClose: () => void;
}

/** The toast choice as a small strip over the dock (phone mode): Bánh thường / Ổ lớn, the scene stays visible behind it. */
export const BreadChoice: React.FC<Props> = ({ lang, ticketId, onAct, onClose }) => {
  const t = ROLE_TEXT[lang];
  const first = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    first.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const go = (bread: 'regular' | 'big') => {
    onAct({ kind: 'cook_step', ticketId, bread });
    onClose();
  };
  return (
    <div role="group" aria-label={t.dockBreadChoice} data-testid="bread-choice" className="pointer-events-auto absolute z-40 flex items-center gap-1.5 rounded-2xl border-2 border-[#C24522] bg-[#FFF8EC] p-1.5 shadow-xl" style={{ left: 'max(8px, var(--sa-l, 0px))', bottom: 'calc(max(8px, var(--sa-b, 0px)) + 58px)' }}>
      <button ref={first} type="button" onClick={() => go('regular')} data-testid="role-do" data-bread="regular" className="min-h-[48px] px-3 rounded-xl bg-[#B03A18] text-white text-[13px] font-extrabold">
        {t.optBreadRegular}
      </button>
      <button type="button" onClick={() => go('big')} data-testid="role-do" data-bread="big" className="min-h-[48px] px-3 rounded-xl bg-[#1E1633] text-white text-[13px] font-extrabold">
        {t.optBreadLarge}
      </button>
      <button type="button" onClick={onClose} aria-label={t.closeChoice} className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full text-[#241916]">
        <X className="w-5 h-5" aria-hidden="true" />
      </button>
    </div>
  );
};
