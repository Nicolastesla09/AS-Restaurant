import React from 'react';
import { rolesContent } from '../../../content/index.ts';
import { BTN_PLAIN, BTN_PRIMARY } from '../Hud/styles.ts';
import { assistLeft, CAR_STEPS, carStep, laneIsFull, lanePosition } from './guestModel.ts';
import { MenuPicker } from './MenuPicker.tsx';
import { useOrderDraft } from './useOrderDraft.ts';
import { SheetShell } from './RoleHud.tsx';
import { fmt, ROLE_TEXT } from './roleText.ts';
import type { GuestHudProps } from './WalkInHud.tsx';

interface CarProps extends GuestHudProps {
  /** The last `drive` was refused because the lane is full (shows the lane-full card even when the strip cannot tell). */
  laneBlocked: boolean;
}

const STEP_LABEL = { in: 'in', speaker: 'speaker', window: 'window', out: 'out' } as const;

/** The drive-thru guest's bottom sheet: lane strip, Lái tới at each gate, the lane-full card, the menu board, payment and Lái đi. */
export const CarHud: React.FC<CarProps> = ({ lang, fs, layout, snapshot, guest, speed, assistSec, onSpeed, onAssist, onAct, laneBlocked }) => {
  const t = ROLE_TEXT[lang];
  const { dish, drink, options, setDrink, setOptions, pick: setDish } = useOrderDraft();
  const step = carStep(guest.carState);
  const pos = lanePosition(snapshot, guest);
  const gate = guest.gate;
  const full = gate === 'approach' && (laneBlocked || laneIsFull(snapshot));
  const atSpeaker = guest.carState === 'order_point' && !guest.dishChosen;
  const atWindow = guest.carState === 'window';
  const driveLabel = gate === 'window' ? t.driveAway : rolesContent.ui.drive[lang];
  const driveIn = gate ? assistLeft(snapshot, 'drive', speed) : null;
  const payIn = assistLeft(snapshot, 'pay', speed);
  const orderIn = assistLeft(snapshot, 'choose_order', speed);
  const status =
    guest.carState === 'approach'
      ? full
        ? t.waitLane
        : t.laneEntry
      : atSpeaker
        ? t.atSpeaker
        : guest.carState === 'order_point' || guest.carState === 'creep'
          ? gate === 'creep'
            ? t.waitWindow
            : t.waitBag
          : atWindow
            ? guest.paid
              ? gate === 'window'
                ? t.atWindow
                : t.waitBag
              : t.atWindow
            : '';
  return (
    <SheetShell lang={lang} fs={fs} layout={layout} title={t.carSheet} role="guest_car" speed={speed} assistSec={assistSec} onSpeed={onSpeed} onAssist={onAssist}>
      <ol aria-label={t.checklist} className="px-3 pt-2 flex flex-wrap gap-x-1 gap-y-1" data-testid="car-strip">
        {CAR_STEPS.map((s, i) => {
          const at = CAR_STEPS.indexOf(step);
          const state = i < at ? 'done' : i === at ? 'current' : 'todo';
          return (
            <li
              key={s}
              data-step={s}
              data-state={state}
              aria-current={state === 'current' ? 'step' : undefined}
              className={`rounded-full px-2 py-1 text-[11px] font-bold border ${state === 'current' ? 'bg-[#2B2440] text-[#FFF4DE] border-[#2B2440]' : state === 'done' ? 'bg-[#E6F4EA] text-[#1B4D2E] border-[#2E7D4F]/50' : 'bg-white text-[#5E463E] border-[#5E463E]/25'}`}
            >
              {i + 1}. {t.carSteps[STEP_LABEL[s]]}
            </li>
          );
        })}
      </ol>
      <div className="px-3 pt-2 space-y-2" data-testid="car-body">
        <p className="text-sm font-semibold" data-testid="car-lane">
          {pos !== null ? fmt(t.laneStrip, { n: pos }) : t.laneEntry}
        </p>
        {status && <p className="text-sm">{status}</p>}

        {full && (
          <div className="rounded-xl border-2 border-[#B8860B] bg-[#FFF1B8] p-2" role="alert" data-testid="car-lane-full">
            <p className="text-sm font-bold">{t.laneFullTitle}</p>
            <p className="text-xs">{t.laneFullBody}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" onClick={() => onAct({ kind: 'drive' })} className={BTN_PRIMARY} data-testid="car-retry">
                {t.retry}
              </button>
              <button type="button" onClick={() => onAct({ kind: 'leave' })} className={BTN_PLAIN} data-testid="car-giveup">
                {t.giveUp}
              </button>
            </div>
          </div>
        )}

        {gate && !full && (
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => onAct({ kind: 'drive' })} className={BTN_PRIMARY} data-testid="car-drive" aria-keyshortcuts="1">
              {driveLabel}
            </button>
            {driveIn !== null && (
              <span className="text-[11px] text-[#5E463E]" data-testid="role-assist-in">
                {fmt(t.assistIn, { n: driveIn })}
              </span>
            )}
          </div>
        )}

        {atSpeaker && (
          <div className="rounded-xl border-2 border-[#241916] bg-[#2B2440] p-2 text-[#FFF4DE]" data-testid="car-board">
            <p className="text-xs font-bold uppercase tracking-wider">{t.menuBoard}</p>
            <div className="mt-1 rounded-lg bg-white text-[#241916] p-1">
              <MenuPicker lang={lang} selected={dish} onPick={setDish} options={options} onOptions={setOptions} drinkId={drink} onDrink={setDrink} allowAlcohol={false} layout={layout} />
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <button type="button" disabled={!dish} onClick={() => dish && onAct({ kind: 'choose_order', dishId: dish, dineIn: false, payment: null, ...(options ? { options } : {}), ...(drink ? { drinkId: drink } : {}) })} className={BTN_PRIMARY} data-testid="car-order">
                {t.placeOrder}
              </button>
              {orderIn !== null && (
                <span className="text-[11px]" data-testid="role-assist-in">
                  {fmt(t.assistIn, { n: orderIn })}
                </span>
              )}
            </div>
          </div>
        )}

        {atWindow && !guest.paid && (
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t.payNow} data-testid="car-pay">
            <span className="text-xs font-semibold">{t.payNow}</span>
            <button type="button" onClick={() => onAct({ kind: 'pay', payment: 'cash' })} className={BTN_PRIMARY} data-testid="car-pay-cash">
              {rolesContent.ui.cash[lang]}
            </button>
            <button type="button" onClick={() => onAct({ kind: 'pay', payment: 'card' })} className={BTN_PRIMARY} data-testid="car-pay-card">
              {rolesContent.ui.card[lang]}
            </button>
            {payIn !== null && (
              <span className="text-[11px] text-[#5E463E]" data-testid="role-assist-in">
                {fmt(t.assistIn, { n: payIn })}
              </span>
            )}
          </div>
        )}
      </div>
      <p className="px-3 py-2 text-[11px] text-[#5E463E]">{t.hint}</p>
    </SheetShell>
  );
};
