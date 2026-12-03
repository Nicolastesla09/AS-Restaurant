import React from 'react';
import { BookHeart, DoorClosed, DoorOpen, Dumbbell, Flame, Home, Mailbox, Receipt, Timer } from 'lucide-react';
import type { StaffId } from '../../../sim/types.ts';
import { BTN_PLAIN, BTN_PRIMARY } from './styles.ts';
import type { HudText } from './text.ts';

interface StoryControlsProps {
  t: HudText;
  ready: boolean;
  shopOpen: boolean;
  ticketVisible: boolean;
  journalOpen: boolean;
  journalCount: number;
  rehearsalOpen: boolean;
  /** True while the rehearsal session (not the story session) is on screen. */
  rehearsing: boolean;
  /** Staff who are on a break right now. */
  breaking: readonly StaffId[];
  /** The full-screen bottom bar has its own Tập dượt button. */
  omitRehearse?: boolean;
  onOpenShop: () => void;
  onCloseShop: () => void;
  onLiftLid: () => void;
  onMailbox: () => void;
  onTicket: () => void;
  onJournal: () => void;
  onToggleRehearsal: () => void;
  onBackToShop: () => void;
  onBrb: (who: StaffId) => void;
}

/** The control bar: every tappable thing in the scene is also a labeled button here. */
export const StoryControls: React.FC<StoryControlsProps> = ({
  t,
  ready,
  shopOpen,
  ticketVisible,
  journalOpen,
  journalCount,
  rehearsalOpen,
  rehearsing,
  breaking,
  omitRehearse,
  onOpenShop,
  onCloseShop,
  onLiftLid,
  onMailbox,
  onTicket,
  onJournal,
  onToggleRehearsal,
  onBackToShop,
  onBrb,
}) => (
  <nav className="flex flex-wrap gap-2 px-4 pt-3" aria-label={t.scene} data-testid="story-controls">
    {shopOpen ? (
      <button type="button" disabled={!ready} onClick={onCloseShop} className={BTN_PLAIN}>
        <DoorClosed className="w-4 h-4" />
        {t.closeShop}
      </button>
    ) : (
      <button type="button" disabled={!ready} onClick={onOpenShop} className={BTN_PRIMARY}>
        <DoorOpen className="w-4 h-4" />
        {t.openShop}
      </button>
    )}
    <button type="button" disabled={!ready} onClick={onLiftLid} className={BTN_PLAIN}>
      <Flame className="w-4 h-4" />
      {t.liftLid}
    </button>
    <button type="button" disabled={!ready} onClick={onMailbox} className={BTN_PLAIN}>
      <Mailbox className="w-4 h-4" />
      {t.mailbox}
    </button>
    {ticketVisible && (
      <button type="button" disabled={!ready} onClick={onTicket} className={BTN_PLAIN}>
        <Receipt className="w-4 h-4" />
        {t.firstTicket}
      </button>
    )}
    <button type="button" disabled={!ready} onClick={onJournal} aria-expanded={journalOpen} className={BTN_PLAIN}>
      <BookHeart className="w-4 h-4" />
      {t.journal}
      <span className="tabular-nums text-xs text-[#C24522]">{journalCount}</span>
    </button>
    {!omitRehearse && (
      <button type="button" disabled={!ready} onClick={onToggleRehearsal} aria-expanded={rehearsalOpen} aria-controls="rehearsal-region" className={BTN_PLAIN}>
        <Dumbbell className="w-4 h-4" />
        {t.rehearse}
      </button>
    )}
    {rehearsing && (
      <button type="button" onClick={onBackToShop} className={BTN_PRIMARY}>
        <Home className="w-4 h-4" />
        {t.backToShop}
      </button>
    )}
    {(['anh', 'son'] as const).map((who) => {
      const away = breaking.includes(who);
      return (
        <button key={who} type="button" disabled={!ready} onClick={() => onBrb(who)} aria-pressed={away} className={BTN_PLAIN}>
          <Timer className="w-4 h-4" />
          {who === 'anh' ? (away ? t.backAnh : t.brbAnh) : away ? t.backSon : t.brbSon}
        </button>
      );
    })}
  </nav>
);
