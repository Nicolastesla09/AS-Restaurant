import React from 'react';
import { BellRing, Brush, ChefHat, ClipboardList, Coffee, Flame, Hand, IdCard, MessageCircle, MoreHorizontal, Truck, Users } from 'lucide-react';
import type { DockAction, DockIcon } from '../Roles/roleModel.ts';
import { DOCK_MAX } from '../Roles/roleModel.ts';
import type { Lang } from './text.ts';

const ICONS: Record<DockIcon, React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>> = {
  flame: Flame,
  hand: Hand,
  order: ClipboardList,
  seat: Users,
  serve: Truck,
  ask: MessageCircle,
  clean: Brush,
  step: ChefHat,
  id: IdCard,
  cup: Coffee,
};

interface PhoneDockProps {
  lang: Lang;
  actions: readonly DockAction[];
  /** Cards beyond the three on the dock: the overflow button opens the drawer. */
  total: number;
  overflowLabel: string;
  /** A dock action that needs input (action null) or the overflow opens the drawer. */
  onAct: (a: DockAction) => void;
  onOverflow: () => void;
  /** The urgent action pulses unless reduced motion. */
  reducedMotion: boolean;
}

/** The thumb dock (v6 11.5): at most three primary actions (icon and one word) and an overflow. */
export const PhoneDock: React.FC<PhoneDockProps> = ({ lang, actions, total, overflowLabel, onAct, onOverflow, reducedMotion }) => {
  const shown = actions.slice(0, DOCK_MAX);
  return (
    <div role="group" aria-label={overflowLabel} data-testid="phone-dock" className="flex items-end gap-1">
      {shown.map((a) => {
        const Icon = ICONS[a.icon] ?? BellRing;
        const word = a.short[lang];
        return (
          <button
            key={a.id}
            type="button"
            aria-label={word}
            data-testid="phone-dock-action"
            data-urgent={a.urgent ? 'true' : 'false'}
            onClick={() => onAct(a)}
            className={`pointer-events-auto touch-manipulation min-h-[52px] min-w-[52px] max-w-[84px] px-1 rounded-2xl shadow inline-flex flex-col items-center justify-center text-[11px] font-bold leading-tight focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#C24522] ${a.urgent ? `bg-[#FFD27A] text-[#241916] ring-2 ring-[#B8860B] ${reducedMotion ? '' : 'mp-urgent-pulse'}` : 'bg-[#241916]/85 text-[#FFF4DE]'}`}
          >
            <Icon className="w-5 h-5" aria-hidden={true} />
            <span className="max-w-full truncate">{word}</span>
          </button>
        );
      })}
      {total > shown.length && (
        <button type="button" aria-label={overflowLabel} onClick={onOverflow} data-testid="phone-dock-overflow" className="pointer-events-auto min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full bg-[#241916]/85 text-[#FFF4DE] shadow">
          <MoreHorizontal className="w-5 h-5" aria-hidden="true" />
        </button>
      )}
    </div>
  );
};
