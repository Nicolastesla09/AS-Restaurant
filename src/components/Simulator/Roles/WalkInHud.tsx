import React, { useState } from 'react';
import { gameMenuItems, rolesContent } from '../../../content/index.ts';
import type { Payment, PlayerAction, SimSnapshot, SnapshotGuest } from '../../../sim/types.ts';
import { BTN_PLAIN, BTN_PRIMARY } from '../Hud/styles.ts';
import type { Lang } from '../Hud/text.ts';
import { assistLeft, complimentChoices, queuePosition, ticketProgress, walkChecklist, type WalkStep } from './guestModel.ts';
import { MenuPicker } from './MenuPicker.tsx';
import { useOrderDraft } from './useOrderDraft.ts';
import { SheetShell, type HudLayout } from './RoleHud.tsx';
import { fmt, ROLE_TEXT } from './roleText.ts';

export interface GuestHudProps {
  lang: Lang;
  fs: boolean;
  /** 'phone': drawn inside the phone drawer (default 'desktop'). */
  layout?: HudLayout;
  snapshot: SimSnapshot;
  guest: SnapshotGuest;
  speed: number;
  assistSec: number;
  onSpeed: (v: number) => void;
  onAssist: (sec: number) => void;
  onAct: (a: PlayerAction) => void;
}

const STEP_KEY: Record<WalkStep, 'stepEnter' | 'stepQueue' | 'stepOrder' | 'stepWait' | 'stepSeat' | 'stepEat'> = {
  enter: 'stepEnter',
  queue: 'stepQueue',
  order: 'stepOrder',
  wait: 'stepWait',
  seat: 'stepSeat',
  eat: 'stepEat',
};

/** The walk-in guest's bottom sheet: the 6-step strip, the menu at the counter, ticket progress, seat, eating, compliment and leave. */
export const WalkInHud: React.FC<GuestHudProps> = ({ lang, fs, layout, snapshot, guest, speed, assistSec, onSpeed, onAssist, onAct }) => {
  const t = ROLE_TEXT[lang];
  const { dish, drink, options, setDrink, setOptions, pick: setDish } = useOrderDraft();
  const [dineIn, setDineIn] = useState(true);
  const [praiseOpen, setPraiseOpen] = useState(false);
  const check = walkChecklist(snapshot, guest);
  const pos = queuePosition(snapshot, guest);
  const progress = ticketProgress(snapshot, guest);
  const choosing = !guest.dishChosen && (guest.phase === 'waiting_order' || guest.phase === 'ordering');
  const atCounter = choosing && pos === 1;
  const order = (payment: Payment) => {
    if (!dish) return;
    // beer and wine only for guests who eat in; the check of the ID happens at the counter
    const safeDrink = drink && !dineIn && gameMenuItems.find((m) => m.id === drink)?.alcohol ? null : drink;
    onAct({ kind: 'choose_order', dishId: dish, dineIn, payment, ...(options ? { options } : {}), ...(safeDrink ? { drinkId: safeDrink } : {}) });
  };
  const assistIn = assistLeft(snapshot, 'choose_order', speed);
  const eaten = guest.eaten ?? 0;
  const canLeave = guest.phase === 'eating' && eaten >= 0.5;
  return (
    <SheetShell lang={lang} fs={fs} layout={layout} title={t.walkSheet} role="guest_walk" speed={speed} assistSec={assistSec} onSpeed={onSpeed} onAssist={onAssist}>
      <ol aria-label={t.checklist} className="px-3 pt-2 flex flex-wrap gap-x-1 gap-y-1" data-testid="guest-checklist">
        {check.steps.map((s, i) => (
          <li
            key={s.id}
            data-step={s.id}
            data-state={s.state}
            aria-current={s.state === 'current' ? 'step' : undefined}
            className={`rounded-full px-2 py-1 text-[11px] font-bold border ${s.state === 'current' ? 'bg-[#2B2440] text-[#FFF4DE] border-[#2B2440]' : s.state === 'done' ? 'bg-[#E6F4EA] text-[#1B4D2E] border-[#2E7D4F]/50' : 'bg-white text-[#5E463E] border-[#5E463E]/25'}`}
          >
            {i + 1}. {t[STEP_KEY[s.id]]}
          </li>
        ))}
      </ol>
      <div className="px-3 pt-2 space-y-2" data-testid="guest-body">
        {guest.phase === 'arriving' && <p className="text-sm">{t.walkingIn}</p>}
        {(guest.phase === 'waiting_order' || guest.phase === 'ordering') && pos !== null && (
          <p className="text-sm font-semibold" data-testid="guest-queue">
            {pos > 1 ? fmt(t.queuePos, { n: pos }) : t.yourTurn}
          </p>
        )}
        {choosing && (
          <div className="rounded-xl border-2 border-[#5E463E]/25 bg-white p-2" data-testid="guest-order">
            <p className="text-xs text-[#5E463E]">{t.chooseHint}</p>
            <div className="mt-1">
              <MenuPicker lang={lang} selected={dish} onPick={setDish} options={options} onOptions={setOptions} drinkId={drink} onDrink={setDrink} allowAlcohol={dineIn} layout={layout} />
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2" role="group" aria-label={t.how}>
              <span className="text-xs font-semibold">{t.how}</span>
              <button type="button" aria-pressed={dineIn} onClick={() => setDineIn(true)} className={`${BTN_PLAIN} ${dineIn ? '!bg-[#2B2440] !text-[#FFF4DE]' : ''}`} data-testid="guest-eat-in">
                {rolesContent.ui.eatIn[lang]}
              </button>
              <button type="button" aria-pressed={!dineIn} onClick={() => setDineIn(false)} className={`${BTN_PLAIN} ${!dineIn ? '!bg-[#2B2440] !text-[#FFF4DE]' : ''}`} data-testid="guest-take-away">
                {rolesContent.ui.takeAway[lang]}
              </button>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold">{t.pay}</span>
              <button type="button" disabled={!dish || !atCounter} onClick={() => order('cash')} className={BTN_PRIMARY} data-testid="guest-pay-cash">
                {rolesContent.ui.cash[lang]}
              </button>
              <button type="button" disabled={!dish || !atCounter} onClick={() => order('card')} className={BTN_PRIMARY} data-testid="guest-pay-card">
                {rolesContent.ui.card[lang]}
              </button>
            </div>
            {assistIn !== null && (
              <p className="mt-1 text-[11px] text-[#5E463E]" data-testid="role-assist-in">
                {fmt(t.assistIn, { n: assistIn })}
              </p>
            )}
          </div>
        )}
        {progress?.kind === 'waiting_cashier' && <p className="text-sm">{t.waitCashier}</p>}
        {progress?.kind === 'waiting_seat' && <p className="text-sm">{t.waitSeat}</p>}
        {progress?.kind === 'cooking' && (
          <p className="text-sm font-semibold" data-testid="guest-progress">
            {fmt(t.cooking, { i: progress.i, n: progress.n })}
          </p>
        )}
        {progress?.kind === 'ready' && guest.phase !== 'eating' && <p className="text-sm font-semibold">{t.readyFood}</p>}
        {guest.tableId && guest.phase !== 'eating' && guest.seatId && <p className="text-sm font-semibold" data-testid="guest-seat">{fmt(t.seatedAt, { n: guest.tableId.replace(/\D/g, '') })}</p>}
        {guest.phase === 'eating' && (
          <div data-testid="guest-eating">
            <p className="text-sm font-semibold">{t.eating}</p>
            <div className="mt-1 h-2 rounded-full bg-[#5E463E]/15 overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(eaten * 100)} aria-label={t.eating}>
              <div className="h-full bg-[#2E7D4F]" style={{ width: `${Math.round(eaten * 100)}%` }} />
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" onClick={() => setPraiseOpen((o) => !o)} aria-expanded={praiseOpen} className={BTN_PLAIN} data-testid="guest-praise">
                {t.praise}
              </button>
              <button type="button" disabled={!canLeave} onClick={() => onAct({ kind: 'leave' })} className={BTN_PRIMARY} data-testid="guest-leave">
                {t.leaveGuest}
              </button>
            </div>
            {!canLeave && <p className="mt-1 text-[11px] text-[#5E463E]">{t.leaveLater}</p>}
            {praiseOpen && (
              <div className="mt-2 rounded-xl border border-[#5E463E]/25 bg-white p-2" role="group" aria-label={t.praisePick} data-testid="guest-praise-lines">
                <ul className="flex flex-col gap-2">
                  {complimentChoices().map((c) => (
                    <li key={c.id}>
                      <button
                        type="button"
                        lang={c.lang === 'mix' ? undefined : c.lang}
                        onClick={() => {
                          onAct({ kind: 'say', lineId: c.id });
                          setPraiseOpen(false);
                        }}
                        className={`${BTN_PLAIN} w-full justify-start text-left`}
                        data-testid={`guest-say-${c.lang}`}
                      >
                        {c.text}
                      </button>
                    </li>
                  ))}
                </ul>
                <button type="button" onClick={() => setPraiseOpen(false)} className={`${BTN_PLAIN} mt-2`} data-testid="guest-say-none">
                  {t.praiseNone}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
      <p className="px-3 py-2 text-[11px] text-[#5E463E]">{t.hint}</p>
    </SheetShell>
  );
};
