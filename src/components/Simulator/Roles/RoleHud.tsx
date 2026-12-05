import React, { useState } from 'react';
import { ArrowLeft, IdCard } from 'lucide-react';
import { banhMiContent, rolesContent } from '../../../content/index.ts';
import type { Lang as SimLang, Payment, PlayerAction, RoleId, SimSnapshot } from '../../../sim/types.ts';
import { ASSIST_CHOICES } from '../Hud/prefs.ts';
import { BTN_PLAIN, BTN_PRIMARY } from '../Hud/styles.ts';
import type { Lang } from '../Hud/text.ts';
import { MenuPicker } from './MenuPicker.tsx';
import { gameMenuItems } from '../../../content/index.ts';
import { defaultOptions, guestSaysText, type TrayOptions } from './orderTrayModel.ts';
import { dishName as dishNameOf } from '../activityLog.ts';
import { realSeconds, ROLE_SPEEDS, type RoleCard } from './roleModel.ts';
import { fmt, ROLE_TEXT } from './roleText.ts';

export interface Toast {
  key: number;
  text: string;
  kind: 'info' | 'good' | 'bad';
}

interface TopBarProps {
  lang: Lang;
  label: string;
  fs: boolean;
  toast: Toast | null;
  onExit: () => void;
}

/** Top-left "Về toàn cảnh" (always visible, 44 px), the role chip and the toast, drawn over the canvas. */
export const RoleTopBar: React.FC<TopBarProps> = ({ lang, label, fs, toast, onExit }) => {
  const t = ROLE_TEXT[lang];
  return (
    <div className={`absolute left-2 right-2 z-30 pointer-events-none flex flex-col gap-1.5 ${fs ? 'top-14' : 'top-2'}`} data-testid="role-topbar">
      <div className="flex items-center gap-2 flex-wrap">
        <button type="button" onClick={onExit} className={`${BTN_PRIMARY} pointer-events-auto shadow`} data-testid="role-exit">
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          {rolesContent.ui.exitRole[lang]}
        </button>
        <span className="pointer-events-auto rounded-full bg-[#2B2440]/90 text-[#FFF4DE] px-3 py-1.5 text-xs font-bold" data-testid="role-chip" aria-label={`${t.roleChip}: ${label}`}>
          {label}
        </span>
      </div>
      {toast && (
        <p
          key={toast.key}
          role="status"
          data-testid="role-toast"
          data-kind={toast.kind}
          className={`self-start rounded-xl px-3 py-1.5 text-sm font-bold shadow ${toast.kind === 'bad' ? 'bg-[#8E2A12] text-white' : toast.kind === 'good' ? 'bg-[#FFD27A] text-[#2B2440]' : 'bg-[#2B2440]/90 text-[#FFF4DE]'}`}
        >
          {toast.text}
        </p>
      )}
    </div>
  );
};

interface SheetProps {
  lang: Lang;
  fs: boolean;
  layout?: HudLayout;
  snapshot: SimSnapshot;
  role: RoleId;
  label: string;
  cards: RoleCard[];
  speed: number;
  assistSec: number;
  reducedMotion: boolean;
  /** Card id that was just rejected (shake, or a red outline with reduced motion). */
  rejected: { key: number; target: string | null } | null;
  onSpeed: (v: number) => void;
  onAssist: (sec: number) => void;
  onAct: (a: PlayerAction) => void;
  /** Đổi ca ngay: asks for the swap now (the same person ends up in the other role). */
  onSwap?: () => void;
  /** Content between the header and the cards (the owner's table plan). */
  belowHeader?: React.ReactNode;
  /** The party the owner is about to seat (its card is highlighted until a table is tapped). */
  seatFor?: string | null;
  onSeatFor?: (guestId: string | null) => void;
}

const LANGS: SimLang[] = ['vi', 'en', 'mix'];

/** Seconds a game-second count lasts on the clock at the current speed, as a short phrase. */
const realLeft = (gameSec: number, speed: number) => realSeconds(gameSec, speed);

const cardKey = (n: number) => (n < 9 ? n + 1 : null);

/** Where a role HUD is drawn: the v5 bottom sheet / inline block, or the phone drawer (v6 11.4; the drawer chrome lives in Hud/PhoneHud.tsx). */
export type HudLayout = 'desktop' | 'phone';

interface ShellProps {
  lang: Lang;
  fs: boolean;
  layout?: HudLayout;
  title: string;
  role: RoleId;
  speed: number;
  assistSec: number;
  onSpeed: (v: number) => void;
  onAssist: (sec: number) => void;
  /** Extra button next to the speed buttons (Đổi ca ngay). */
  extra?: React.ReactNode;
  children: React.ReactNode;
}

/** The frame every role HUD shares: title, speed buttons, the assist delay and the scrolling content (bottom sheet in full screen). */
export const SheetShell: React.FC<ShellProps> = ({ lang, fs, layout = 'desktop', title, role, speed, assistSec, onSpeed, onAssist, extra, children }) => {
  const t = ROLE_TEXT[lang];
  return (
    <section
      aria-label={title}
      data-testid="role-sheet"
      data-role={role}
      className={layout === 'phone' ? 'pb-2' : fs ? 'absolute inset-x-0 bottom-0 z-40 max-h-[45%] overflow-auto rounded-t-2xl border-t-2 border-[#2B2440]/30 bg-[#FFFDF9] pb-[max(0.5rem,env(safe-area-inset-bottom))]' : 'border-t border-[#5E463E]/15 bg-[#FFFDF9]'}
    >
      <div className="px-3 pt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
        <h3 className="font-display text-base font-bold text-[#241916] mr-auto">{title}</h3>
        <div role="group" aria-label={t.speedLabel} className="flex items-center gap-1" data-testid="role-speed">
          {ROLE_SPEEDS.map((v) => (
            <button key={v} type="button" aria-pressed={speed === v} onClick={() => onSpeed(v)} data-speed={v} className={`min-h-[44px] min-w-[44px] px-2 rounded-lg border text-sm font-bold ${speed === v ? 'bg-[#2B2440] text-[#FFF4DE] border-[#2B2440]' : 'bg-white text-[#5E463E] border-[#5E463E]/25'}`}>
              {v === 0 ? t.speedPause : `×${v}`}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-xs font-semibold text-[#5E463E]">
          {t.assistLabel}
          <select value={assistSec} onChange={(e) => onAssist(Number(e.target.value))} className="min-h-[44px] rounded-lg border border-[#5E463E]/25 bg-white px-1" data-testid="role-assist">
            {ASSIST_CHOICES.map((n) => (
              <option key={n} value={n}>
                {fmt(t.assistValue, { n })}
              </option>
            ))}
          </select>
        </label>
        {extra}
      </div>
      {children}
    </section>
  );
};

/** Bottom sheet of the staff role HUDs: the cards (cook, cashier and owner share it). */
export const RoleSheet: React.FC<SheetProps> = ({ lang, fs, layout, snapshot, role, label, cards, speed, assistSec, reducedMotion, rejected, onSpeed, onAssist, onAct, onSwap, belowHeader, seatFor, onSeatFor }) => {
  const t = ROLE_TEXT[lang];
  const [chosenTab, setTab] = useState<'order' | 'handoff' | 'drinks'>('order');
  const isCashier = role === 'cashier';
  const title = role === 'cook' ? t.cookSheet : role === 'cashier' ? t.cashierSheet : t.ownerSheet;
  const counts = { order: cards.filter((c) => c.tab === 'order').length, handoff: cards.filter((c) => c.tab === 'handoff').length, drinks: cards.filter((c) => c.tab === 'drinks').length };
  // a cashier with nothing to order but bags to hand over sees the hand-off tab, and the other way round
  const tab: 'order' | 'handoff' | 'drinks' = chosenTab !== 'order' && counts[chosenTab] === 0 && counts.order > 0 ? 'order' : chosenTab === 'order' && counts.order === 0 ? (counts.drinks > 0 ? 'drinks' : counts.handoff > 0 ? 'handoff' : 'order') : chosenTab;
  const shown = isCashier ? cards.filter((c) => c.tab === tab) : cards;
  const index = (c: RoleCard) => cards.indexOf(c);
  const swap = onSwap && snapshot.rotation.mode !== 'off' ? (
    <button type="button" onClick={onSwap} className={BTN_PLAIN} data-testid="role-swap-sheet">
      {t.rotateSheet}
    </button>
  ) : null;
  return (
    <SheetShell lang={lang} fs={fs} layout={layout} title={title} role={role} speed={speed} assistSec={assistSec} onSpeed={onSpeed} onAssist={onAssist} extra={swap}>
      {belowHeader}
      {isCashier && (
        <div role="tablist" aria-label={title} className="px-3 pt-2 flex gap-2">
          {(['order', 'handoff', 'drinks'] as const).filter((k) => k !== 'drinks' || counts.drinks > 0 || tab === 'drinks').map((k) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} data-testid={`role-tab-${k}`} className={`${BTN_PLAIN} ${tab === k ? '!bg-[#2B2440] !text-[#FFF4DE]' : ''}`}>
              {k === 'order' ? t.tabOrder : k === 'handoff' ? t.tabHandoff : t.tabDrinks}
              <span className="rounded-full bg-[#C24522] text-white text-[11px] px-1.5 min-w-[1.25rem] text-center">{counts[k]}</span>
            </button>
          ))}
        </div>
      )}

      <ul aria-label={t.tasks} className="px-3 py-2 flex flex-col gap-2" data-testid="role-cards">
        {shown.length === 0 && <li className="text-sm text-[#5E463E] py-2">{t.noTasks}</li>}
        {shown.map((c) => (
          <CardView key={c.id} card={c} n={index(c)} lang={lang} role={role} speed={speed} reducedMotion={reducedMotion} rejected={rejected && (rejected.target === c.ticketId || rejected.target === c.guestId || rejected.target === c.tableId) ? rejected.key : null} snapshot={snapshot} layout={layout} onAct={onAct} seatFor={seatFor ?? null} onSeatFor={onSeatFor} />
        ))}
      </ul>
      <p className="px-3 pb-2 text-[11px] text-[#5E463E]">{t.hint}</p>
      <span className="sr-only">{label}</span>
    </SheetShell>
  );
};

interface CardProps {
  card: RoleCard;
  n: number;
  lang: Lang;
  role: RoleId;
  speed: number;
  reducedMotion: boolean;
  rejected: number | null;
  snapshot: SimSnapshot;
  layout?: HudLayout;
  onAct: (a: PlayerAction) => void;
  seatFor: string | null;
  onSeatFor?: (guestId: string | null) => void;
}

const CardView: React.FC<CardProps> = ({ card, n, lang, speed, reducedMotion, rejected, snapshot, layout, onAct, seatFor, onSeatFor }) => {
  const t = ROLE_TEXT[lang];
  const [dish, setDish] = useState<string | null>(null);
  const [drink, setDrink] = useState<string | null>(null);
  const [options, setOptions] = useState<TrayOptions | null>(null);
  const pickDish = (id: string) => {
    setDish(id);
    setOptions(gameMenuItems.find((m) => m.id === id)?.builder === 'banh_mi' ? defaultOptions(banhMiContent, id) : null);
  };
  const urgent = card.urgentLeftSec !== null;
  const guest = snapshot.guests.find((g) => g.id === card.guestId);
  const key = cardKey(n);
  const pay = (payment: Payment) => {
    if (!dish || !card.guestId) return;
    // a drink is sent only when the cashier picked one; otherwise the guest's own order stands (v6 3.4, lenient)
    onAct({ kind: 'take_order', guestId: card.guestId, dishId: dish, payment, ...(options ? { options } : {}), ...(drink ? { drinkId: drink } : {}) });
    setDish(null);
    setOptions(null);
    setDrink(null);
  };
  return (
    <li
      data-testid="role-card"
      data-kind={card.kind}
      data-urgent={urgent ? 'true' : 'false'}
      data-ticket={card.ticketId ?? undefined}
      data-guest={card.guestId ?? undefined}
      // a new key after a rejection remounts the card, which restarts the shake
      key={`${card.id}:${rejected ?? 0}`}
      className={`rounded-xl border-2 p-2 ${urgent ? 'border-[#B8860B] bg-[#FFF1B8]' : 'border-[#5E463E]/25 bg-white'} ${rejected !== null ? (reducedMotion ? 'outline outline-2 outline-[#C0341D]' : 'mp-shake') : ''}`}
    >
      <div className="flex items-start gap-2">
        {key && (
          <span aria-hidden="true" className="shrink-0 w-6 h-6 rounded-md bg-[#2B2440] text-[#FFF4DE] text-xs font-bold flex items-center justify-center">
            {key}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-[#241916] leading-tight">{urgent ? t.liftNow : card.title}</p>
          {urgent && <p className="text-xs font-semibold text-[#5E463E]">{card.title}</p>}
          {card.detail && <p className="text-xs text-[#5E463E]">{card.detail}</p>}
          <p className="text-[11px] text-[#5E463E] mt-0.5 flex flex-wrap gap-x-2">
            {urgent && <span className="font-bold text-[#7A4B00]" data-testid="role-grace">{fmt(t.graceLeft, { n: realLeft(card.urgentLeftSec ?? 0, speed) })}</span>}
            {card.stationBusy && <span className="font-bold text-[#8E2A12]">{t.stationBusy}</span>}
            {card.assistInSec !== null && <span data-testid="role-assist-in">{fmt(t.assistIn, { n: realLeft(card.assistInSec, speed) })}</span>}
          </p>
        </div>
        {card.action && card.breadChoice && (
          <div className="shrink-0 flex flex-col gap-1" role="group" aria-label={t.breadPick}>
            {(['regular', 'big'] as const).map((b) => (
              <button key={b} type="button" onClick={() => onAct({ kind: 'cook_step', ticketId: card.ticketId!, bread: b })} className={`${BTN_PRIMARY} min-w-[72px] justify-center`} data-testid="role-do" data-bread={b}>
                {b === 'regular' ? t.optBreadRegular : t.optBreadLarge}
              </button>
            ))}
          </div>
        )}
        {card.action && !card.breadChoice && (
          <button type="button" onClick={() => onAct(card.action!)} className={`${BTN_PRIMARY} shrink-0 min-w-[72px] justify-center`} data-testid="role-do" aria-keyshortcuts={key ? String(key) : undefined}>
            {card.kind === 'cook_step' ? t.doIt : card.title}
          </button>
        )}
      </div>

      {card.needs === 'greet' && card.guestId && (
        <div className="mt-2">
          <p className="text-xs text-[#5E463E]">{t.greetFirst}{guest ? ` (${t.greetLang[guest.language as SimLang]})` : ''}</p>
          <div className="mt-1 flex flex-wrap gap-2">
            {LANGS.map((l) => (
              <button key={l} type="button" onClick={() => onAct({ kind: 'greet', guestId: card.guestId!, lang: l })} className={BTN_PLAIN} data-testid={`role-greet-${l}`}>
                {t.greet} · {t.greetLang[l]}
              </button>
            ))}
          </div>
        </div>
      )}

      {card.needs === 'menu' && card.guestId && (
        <div className="mt-2">
          {card.guestDishId ? (
            <p className="sticky top-0 z-10 rounded-xl px-2 py-1 text-xs font-semibold border border-[#B8860B]/60" style={{ background: '#FFE9B0', color: '#2A1C00' }} data-testid="role-guest-says">
              <span className="font-extrabold">{t.guestSaysChip}:</span> “{guest?.order ? guestSaysText(guest.order, lang, { name: (id) => dishNameOf(id, lang), banhmi: banhMiContent }) : dishNameOf(card.guestDishId, lang)}”
            </p>
          ) : (
            <p className="text-xs text-[#5E463E]">{t.guestChoosing}</p>
          )}
          {guest?.idCheck === 'needed' && (
            <div className="mt-1 rounded-xl border-2 border-[#C24522] bg-[#FFF1E6] p-2 flex flex-wrap items-center gap-2" data-testid="role-id-card">
              <IdCard className="w-5 h-5 text-[#8E2A12]" aria-hidden="true" />
              <span className="text-xs font-bold text-[#241916] flex-1 min-w-[8rem]">{t.idFirst}</span>
              <button type="button" onClick={() => onAct({ kind: 'check_id', guestId: card.guestId! })} className={BTN_PRIMARY} data-testid="role-check-id">
                {t.checkIdBtn}
              </button>
            </div>
          )}
          <div className="mt-1">
            <MenuPicker lang={lang} selected={dish} onPick={pickDish} options={options} onOptions={setOptions} drinkId={drink} onDrink={setDrink} allowAlcohol={guest?.channel === 'dine_in'} layout={layout} />
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold">{t.pay}</span>
            <button type="button" disabled={!dish} onClick={() => pay('cash')} className={BTN_PRIMARY} data-testid="role-pay-cash">
              {rolesContent.ui.cash[lang]}
            </button>
            <button type="button" disabled={!dish} onClick={() => pay('card')} className={BTN_PRIMARY} data-testid="role-pay-card">
              {rolesContent.ui.card[lang]}
            </button>
          </div>
        </div>
      )}

      {card.needs === 'seat' && card.guestId && (
        <div className="mt-2">
          <button
            type="button"
            aria-pressed={seatFor === card.guestId}
            onClick={() => onSeatFor?.(seatFor === card.guestId ? null : card.guestId)}
            className={`${BTN_PLAIN} ${seatFor === card.guestId ? '!bg-[#2B2440] !text-[#FFF4DE]' : ''}`}
            data-testid="role-seat-pick"
          >
            {seatFor === card.guestId ? t.seatCancel : fmt(t.seatPick, { size: card.detail })}
          </button>
        </div>
      )}
    </li>
  );
};
