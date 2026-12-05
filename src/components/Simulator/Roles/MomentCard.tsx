import React, { useEffect, useRef } from 'react';
import { Heart } from 'lucide-react';
import { COUPLE_TEXT, mmss, type MomentModel } from './momentModel.ts';
import type { PlayerAction } from '../../../sim/types.ts';

interface Props {
  lang: 'vi' | 'en';
  model: MomentModel;
  now: number;
  phone: boolean;
  reduced: boolean;
  onAct: (action: PlayerAction) => void;
}

/**
 * The moment card (v6 8.5): the partner speaks to the played person and 2 to 3 replies wait; the offers (lend a hand, offer a
 * rest, go home) use the same card. Desktop: a small card over the lower left of the scene; phone: a speech chip above the dock.
 * `M` focuses it and focus goes back to where it was when the card closes.
 */
export const MomentCard: React.FC<Props> = ({ lang, model, now, phone, reduced, onAct }) => {
  const card = model.card;
  const ref = useRef<HTMLDivElement>(null);
  const before = useRef<HTMLElement | null>(null);
  const has = !!card;
  useEffect(() => {
    if (!has) return;
    const holder = ref;
    const onKey = (e: KeyboardEvent) => {
      if ((e.key === 'm' || e.key === 'M') && !e.ctrlKey && !e.metaKey && !e.altKey && !/^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement | null)?.tagName ?? '')) {
        before.current = document.activeElement as HTMLElement | null;
        ref.current?.querySelector<HTMLButtonElement>('button')?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      const root = holder.current;
      const back = before.current;
      before.current = null;
      if (back && back.isConnected && (!document.activeElement || document.activeElement === document.body || root?.contains(document.activeElement))) back.focus();
    };
  }, [has]);
  const resting = model.restLeft !== null && (
    <div className="pointer-events-none flex items-center gap-1 rounded-full bg-[#FFE9EA] text-[#7A1F1A] border border-[#D8433A] px-2 py-0.5 text-[11px] font-semibold" data-testid="rest-status" role="status">
      <Heart size={12} aria-hidden="true" className="text-[#D8433A]" />
      {COUPLE_TEXT.resting(mmss(model.restLeft ?? 0), lang)}
    </div>
  );
  if (!card && !resting) return null;
  const left = card && card.until !== null ? Math.max(0, card.until - now) : null;
  return (
    <div className={`absolute z-20 flex flex-col gap-1 pointer-events-none ${phone ? 'bottom-[64px] left-2 max-w-[46%]' : 'bottom-3 left-3 max-w-[340px]'}`} data-testid="moment-wrap">
      {resting}
      {card && (
        <div
          ref={ref}
          role="group"
          aria-label={card.title}
          data-testid="moment-card"
          data-kind={card.kind}
          className={`pointer-events-auto rounded-2xl border-2 border-[#D8433A] bg-[#FFF8F6] text-[#241916] shadow-md ${phone ? 'p-1.5 text-[11px]' : 'p-2.5 text-sm'}`}
        >
          <div className="flex items-center gap-1 font-bold text-[#7A1F1A]">
            <Heart size={phone ? 12 : 14} aria-hidden="true" className="text-[#D8433A] shrink-0" />
            <span className="truncate">{card.title}</span>
            {!phone && <kbd className="ml-auto rounded border border-[#5E463E]/30 px-1 text-[10px] text-[#5E463E]">M</kbd>}
          </div>
          {card.speech && <p className={`${phone ? 'line-clamp-2' : ''} my-1 italic`} data-testid="moment-speech">“{card.speech}”</p>}
          <div className={`flex ${phone ? 'flex-row' : 'flex-wrap'} gap-1`}>
            {/* the phone shows the first answer and the polite no (minimal on a small screen); the keyboard and the desktop card keep all */}
            {card.buttons.filter((b, i) => !phone || i === 0 || b.tone === 'decline').map((b) => (
              <button
                key={b.id}
                type="button"
                data-testid={`moment-${b.id.startsWith('closing') || b.id === 'go-home' || b.id === 'help' || b.id === 'offer-rest' ? b.id : b.tone === 'decline' ? 'decline' : 'reply'}`}
                data-tone={b.tone}
                onClick={() => {
                  if (b.action === 'help') onAct({ kind: 'help_partner' });
                  else if (b.action === 'say_new' && b.lineId) onAct({ kind: 'couple_say', momentId: 'new', lineId: b.lineId });
                  else if (b.action === 'say' && b.lineId && card.momentId) onAct({ kind: 'couple_say', momentId: card.momentId, lineId: b.lineId });
                }}
                className={`min-h-[44px] ${phone ? 'flex-1 leading-tight' : ''} rounded-xl border px-2 font-semibold touch-manipulation focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-[#C24522] ${b.tone === 'decline' ? 'border-[#5E463E]/40 bg-white text-[#241916]' : 'border-[#7A1F1A] bg-[#C0392B] text-white'}`}
              >
                {b.label}
              </button>
            ))}
          </div>
          {left !== null && (
            <div className="mt-1 h-1 rounded-full bg-[#5E463E]/15 overflow-hidden" aria-hidden="true" data-testid="moment-countdown">
              <div className={`h-full bg-[#D8433A]/70 ${reduced ? '' : 'transition-[width] duration-300'}`} style={{ width: `${Math.round((left / Math.max(1, card.windowSec)) * 100)}%` }} />
            </div>
          )}
        </div>
      )}
    </div>
  );
};
