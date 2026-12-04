import React from 'react';
import { ticketLabel, type railTickets } from '../activityLog.ts';
import type { Lang, HudText } from './text.ts';

interface TicketRailProps {
  t: HudText;
  lang: Lang;
  tickets: ReturnType<typeof railTickets>;
  focused: string | null;
  archetypeOf: (guestId: string) => string | undefined;
  tableOf?: (guestId: string) => string | null | undefined;
  onFocus: (guestId: string) => void;
}

/** The tickets being made; tapping one focuses the camera on that guest. */
export const TicketRail: React.FC<TicketRailProps> = ({ t, lang, tickets, focused, archetypeOf, tableOf, onFocus }) => (
  <div className="px-4 pt-2">
    <h3 className="text-xs font-bold uppercase tracking-wider text-[#5E463E] mb-1">{t.rail}</h3>
    {tickets.length === 0 ? (
      <p className="text-xs text-[#5E463E]/80">{t.railEmpty}</p>
    ) : (
      <ul className="flex gap-2 overflow-x-auto pb-1" aria-label={t.rail}>
        {tickets.map((ticket) => (
          <li key={ticket.id} className="shrink-0">
            <button
              type="button"
              onClick={() => onFocus(ticket.guestId)}
              aria-pressed={focused === ticket.guestId}
              aria-label={`${ticketLabel(ticket, archetypeOf(ticket.guestId), lang, tableOf?.(ticket.guestId))}. ${t.railTap}`}
              className={`min-h-[44px] max-w-[15rem] px-3 py-1 rounded-xl border text-left text-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#C24522] ${
                focused === ticket.guestId ? 'border-[#C24522] bg-[#FFF4DE]' : 'border-[#5E463E]/20 bg-white'
              }`}
            >
              {ticketLabel(ticket, archetypeOf(ticket.guestId), lang, tableOf?.(ticket.guestId))}
            </button>
          </li>
        ))}
      </ul>
    )}
  </div>
);
