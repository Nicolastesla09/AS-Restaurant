// Pure model of the role-play HUD: labels, the list of characters one can try, the cards of the bottom sheet and the log lines.
// No React, no DOM: node-tested in tests/story/roles.test.ts. Names and roles come from staff.json / roles.json only.
import { recipesContent, rolesContent, staffContent } from '../../../content/index.ts';
import { choiceLabel, guestRole, labelFor as labelForContent, roleWord, type LabelSubject } from '../../../content/roleLabels.ts';
import type {
  ControlTarget,
  PlayerAction,
  PlayerActionKind,
  PlayerPrompt,
  RejectReason,
  RoleId,
  SimEvent,
  SimSnapshot,
  SnapshotGuest,
  StaffId,
} from '../../../sim/types.ts';
import { DEFAULT_SIM_INPUTS } from '../../../sim/scenario.ts';
import { archetypeName, dishName, tableNumber } from '../activityLog.ts';
import { addSecondsToClock } from '../Hud/clockText.ts';
import { fmt, ROLE_TEXT } from './roleText.ts';

type L = 'vi' | 'en';

/** Who a label is for: a staff member by id (the name comes from staff.json) or a guest by channel. */
export type Subject = { kind: 'staff'; id: StaffId; role: RoleId } | { kind: 'guest'; channel: SnapshotGuest['channel'] };

/**
 * Text for lists and log lines where a person is picked or named: "<name> · <role>" for staff (the Thử vai list, the try-role
 * dialog, the role chip), the role word for guests, "Bạn · " in front of the character the player plays. The chip over a
 * character's head is different (name only, or role only while playing): see `labelFor` in content/roleLabels.ts.
 */
export function labelFor(subject: Subject, lang: L, opts: { played?: boolean } = {}): string {
  const base = subject.kind === 'staff' ? choiceLabel(rolesContent, staffContent.staff[subject.id].name, subject.role, lang) : labelForContent(rolesContent, subject satisfies LabelSubject, lang);
  return opts.played ? `${rolesContent.ui.you[lang]} · ${base}` : base;
}

export function roleOfGuest(g: Pick<SnapshotGuest, 'channel'>): RoleId {
  return guestRole(g.channel);
}

/** The role of a staff member or guest in this snapshot (staff roles follow their posts). */
export function roleOf(snapshot: SimSnapshot, target: ControlTarget): RoleId | null {
  if (target.kind === 'staff') return snapshot.staff[target.id]?.role ?? null;
  const g = snapshot.guests.find((x) => x.id === target.id);
  return g ? guestRole(g.channel) : null;
}

export function subjectOf(snapshot: SimSnapshot, target: ControlTarget): Subject | null {
  if (target.kind === 'staff') {
    const s = snapshot.staff[target.id];
    return s ? { kind: 'staff', id: target.id, role: s.role } : null;
  }
  const g = snapshot.guests.find((x) => x.id === target.id);
  return g ? { kind: 'guest', channel: g.channel } : null;
}

export function labelOfTarget(snapshot: SimSnapshot, target: ControlTarget, lang: L, played = false): string {
  const s = subjectOf(snapshot, target);
  return s ? labelFor(s, lang, { played }) : lang === 'vi' ? 'Khách' : 'Guest';
}

export const roleDescription = (role: RoleId, lang: L): string => (lang === 'vi' ? rolesContent.roles[role].descVi : rolesContent.roles[role].descEn);
export const roleName = (role: RoleId, lang: L): string => roleWord(rolesContent, role, lang);

export function rejectText(reason: RejectReason, lang: L): string {
  return rolesContent.reject[reason][lang];
}

// ---------- the Thử vai list ----------

export interface StaffEntry {
  id: StaffId;
  label: string;
  role: RoleId;
  /** The front role of the other person that is not live right now (they cook at the moment): offers Đổi ca ngay. */
  swap: { time: string | null } | null;
}
export interface GuestEntry {
  id: string;
  label: string;
  status: string;
  role: RoleId;
}
export interface NewGuestEntry {
  channel: 'on_foot' | 'drive_thru';
  label: string;
  role: RoleId;
}
export interface PanelEntries {
  staff: StaffEntry[];
  notLive: StaffEntry | null;
  guests: GuestEntry[];
  /** Khách mới: guests that do not exist yet (they start on the street). */
  newGuests: NewGuestEntry[];
}

const GUEST_ORDER: Record<string, number> = { ordering: 0, waiting_order: 1, waiting_seat: 2, waiting_food: 3, arriving: 4, eating: 5 };

export function guestStatus(g: Pick<SnapshotGuest, 'channel' | 'phase'>, lang: L): string {
  const t = ROLE_TEXT[lang];
  if (g.channel === 'drive_thru') return (t.guestCar as Record<string, string>)[g.phase] ?? t.guestCar.other;
  return (t.guestWalk as Record<string, string>)[g.phase] ?? t.guestWalk.other;
}

export function panelEntries(snapshot: SimSnapshot | null, lang: L, maxGuests = 8): PanelEntries {
  if (!snapshot) return { staff: [], notLive: null, guests: [], newGuests: [] };
  const ids = Object.keys(staffContent.staff) as StaffId[];
  const staff: StaffEntry[] = [];
  for (const id of ids) {
    const s = snapshot.staff[id];
    if (!s || !s.present || s.onBreak) continue;
    staff.push({ id, label: labelFor({ kind: 'staff', id, role: s.role }, lang), role: s.role, swap: null });
  }
  // the person at the kitchen would be at the front after the swap: that front role is not live now
  const cook = ids.find((id) => snapshot.staff[id]?.post === 'kitchen' && snapshot.staff[id].present);
  let notLive: StaffEntry | null = null;
  if (cook && snapshot.rotation.mode !== 'off') {
    const role: RoleId = staffContent.staff[cook].owner ? 'owner' : 'cashier';
    const time = snapshot.rotation.nextAtSec !== null ? addSecondsToClock(snapshot.localTime, snapshot.rotation.nextAtSec - snapshot.now) : null;
    notLive = { id: cook, label: labelFor({ kind: 'staff', id: cook, role }, lang), role, swap: { time } };
  }
  const guests = [...snapshot.guests]
    .sort((a, b) => (GUEST_ORDER[a.phase] ?? 9) - (GUEST_ORDER[b.phase] ?? 9))
    .slice(0, maxGuests)
    .map((g) => ({ id: g.id, label: labelFor({ kind: 'guest', channel: g.channel }, lang), status: guestStatus(g, lang), role: roleOfGuest(g) }));
  const newGuests: NewGuestEntry[] = [
    { channel: 'on_foot', label: rolesContent.ui.newWalkGuest[lang], role: 'guest_walk' },
    { channel: 'drive_thru', label: rolesContent.ui.newCarGuest[lang], role: 'guest_car' },
  ];
  return { staff, notLive, guests, newGuests };
}

// ---------- cards ----------

export type CardNeeds = 'none' | 'greet' | 'menu' | 'seat' | 'waiting';
export type CardTab = 'order' | 'handoff' | 'main' | 'drinks';

export interface RoleCard {
  id: string;
  kind: PlayerActionKind;
  title: string;
  detail: string;
  ticketId: string | null;
  guestId: string | null;
  tableId: string | null;
  /** The one-tap action (null while the card needs a choice first: language, dish, table). */
  action: PlayerAction | null;
  needs: CardNeeds;
  tab: CardTab;
  /** Game seconds left in the crust grace (lantern-yellow card), or null. */
  urgentLeftSec: number | null;
  /** Game seconds until the AI helps (null while the character is busy or the task is not assisted). */
  assistInSec: number | null;
  /** The burner or grill the step needs has no free unit now (the tap would be rejected, no penalty). */
  stationBusy: boolean;
  /** The dish the guest says they want (cashier, after the greeting). */
  guestDishId: string | null;
  /** A toast step of a bánh mì: the cook picks the loaf with the tap (v6 3.5). */
  breadChoice: boolean;
  /** The guest ordered beer or wine and the cashier has not checked their ID yet (v6 4.3). */
  idNeeded: boolean;
}

export interface CardContext {
  /** The dish a guest asked for, learned from their arrival (the guest says it as a bubble too). */
  dishOfGuest: (guestId: string) => string | undefined;
}

const stepIndexOf = (p: PlayerPrompt): number => Number(p.id.split(':')[2] ?? 0);

export function stepLabel(stepName: string | null, dishId: string | null, lang: L): string {
  if (!stepName) return '';
  const dish = dishId ? recipesContent.dishes[dishId] : undefined;
  const fromDish = dish?.steps.find((s) => s.name === stepName)?.label;
  if (fromDish) return fromDish[lang];
  for (const list of Object.values(recipesContent.service)) {
    const hit = list.find((s) => s.name === stepName)?.label;
    if (hit) return hit[lang];
  }
  return stepName;
}

const channelWord = (ch: string | undefined, lang: L): string => {
  const t = ROLE_TEXT[lang];
  return ch === 'drive_thru' ? t.channelCar : ch === 'walk_up' ? t.channelWalk : ch === 'dine_in' ? t.channelDine : '';
};

/** Cards of the bottom sheet for the played staff member. Cook: urgent first, then continuations, then oldest. */
export function cardsFor(snapshot: SimSnapshot, lang: L, ctx: CardContext): RoleCard[] {
  const player = snapshot.player;
  if (!player || player.target.kind !== 'staff') return [];
  const t = ROLE_TEXT[lang];
  const free = snapshot.burners.busy + snapshot.burners.held < snapshot.burners.total;
  const greetFor = new Set(player.prompts.filter((p) => p.kind === 'greet' && p.guestId).map((p) => p.guestId!));
  const cards: RoleCard[] = [];
  const now = snapshot.now;
  for (const p of player.prompts) {
    const ticket = p.ticketId ? snapshot.tickets.find((x) => x.id === p.ticketId) : undefined;
    const guest = snapshot.guests.find((g) => g.id === (p.guestId ?? ticket?.guestId));
    const dishId = ticket?.dishId ?? null;
    const assistInSec = p.assistAt === null ? null : Math.max(0, p.assistAt - now);
    const base = { id: p.id, kind: p.kind, ticketId: p.ticketId, guestId: p.guestId, tableId: p.tableId, urgentLeftSec: null as number | null, assistInSec, stationBusy: false, guestDishId: null as string | null, breadChoice: false, idNeeded: false };
    const where = guest ? channelWord(guest.channel, lang) : '';
    const ticketText = p.ticketId ? `${fmt(t.ticket, { id: p.ticketId })}${dishId ? ` · ${dishName(dishId, lang)}` : ''}${where ? ` · ${where}` : ''}` : '';
    switch (p.kind) {
      case 'cook_step': {
        const cont = stepIndexOf(p) > 0;
        cards.push({
          ...base,
          title: stepLabel(p.step, dishId, lang),
          detail: ticketText,
          action: { kind: 'cook_step', ticketId: p.ticketId! },
          needs: 'none',
          tab: 'main',
          urgentLeftSec: p.urgentUntil !== null ? Math.max(0, p.urgentUntil - now) : null,
          stationBusy: p.station === 'burner' && !cont && !free,
          breadChoice: p.step === 'toast' && !!ticket?.spec,
        });
        break;
      }
      case 'service_step': {
        const label = stepLabel(p.step, dishId, lang);
        cards.push({ ...base, title: label, detail: ticketText, action: { kind: 'service_step', ticketId: p.ticketId! }, needs: 'none', tab: p.step === 'pack' || p.step === 'hand_off' ? 'handoff' : 'main' });
        break;
      }
      case 'drink_step':
        cards.push({ ...base, title: stepLabel(p.step, dishId, lang) || t.drinkStepTitle, detail: ticketText, action: { kind: 'drink_step', ticketId: p.ticketId! }, needs: 'none', tab: 'drinks' });
        break;
      case 'build_start':
        if (ticket?.build?.open) break; // the bench is open: it is the card now
        cards.push({ ...base, title: t.benchStart, detail: ticketText, action: { kind: 'build_start', ticketId: p.ticketId! }, needs: 'none', tab: 'main' });
        break;
      case 'greet': {
        // a greeting and the order of the same guest are one card: greet first, then the menu
        const hasOrder = player.prompts.some((q) => q.kind === 'take_order' && q.guestId === p.guestId);
        if (hasOrder) break;
        cards.push({ ...base, title: t.greet, detail: guest ? labelFor({ kind: 'guest', channel: guest.channel }, lang) : '', action: null, needs: 'greet', tab: 'order' });
        break;
      }
      case 'take_order': {
        const needsGreet = p.guestId !== null && greetFor.has(p.guestId);
        cards.push({
          ...base,
          title: stepLabel(p.step, null, lang),
          detail: guest ? labelFor({ kind: 'guest', channel: guest.channel }, lang) : '',
          action: null,
          needs: needsGreet ? 'greet' : 'menu',
          tab: 'order',
          guestDishId: needsGreet ? null : (ctx.dishOfGuest(p.guestId ?? '') ?? null),
          idNeeded: !needsGreet && guest?.idCheck === 'needed',
        });
        break;
      }
      case 'seat':
        cards.push({ ...base, title: stepLabel(p.step, null, lang), detail: guest ? `${guest.partySize} ${lang === 'vi' ? 'người' : guest.partySize === 1 ? 'guest' : 'guests'}` : '', action: null, needs: 'seat', tab: 'main' });
        break;
      case 'check_table':
      case 'bus':
        cards.push({ ...base, title: stepLabel(p.step, null, lang), detail: `${lang === 'vi' ? 'Bàn' : 'Table'} ${tableNumber(p.tableId)}`, action: { kind: p.kind, tableId: p.tableId! }, needs: 'none', tab: 'main' });
        break;
      default:
        break;
    }
  }
  const rank = (c: RoleCard): number => (c.urgentLeftSec !== null ? 0 : stepIndexOf(player.prompts.find((p) => p.id === c.id)!) > 0 ? 1 : 2);
  const since = (c: RoleCard): number => player.prompts.find((p) => p.id === c.id)!.since;
  return cards.sort((a, b) => rank(a) - rank(b) || (a.urgentLeftSec ?? 0) - (b.urgentLeftSec ?? 0) || since(a) - since(b) || (a.id < b.id ? -1 : 1));
}

/** Real seconds that `gameSec` lasts at a game speed (0 = paused: the game seconds themselves). */
export const realSeconds = (gameSec: number, speed: number): number => (speed > 0 ? Math.ceil(gameSec / speed) : Math.ceil(gameSec));

/** One line that summarises the new cards for the screen reader ("2 việc mới: Gọi món, Giao món"), or null. */
export function newCardsSummary(prev: readonly RoleCard[], next: readonly RoleCard[], lang: L): string | null {
  const known = new Set(prev.map((c) => c.id));
  const fresh = next.filter((c) => !known.has(c.id));
  if (fresh.length === 0) return null;
  const titles = [...new Set(fresh.map((c) => c.title))].slice(0, 3).join(', ');
  return fmt(ROLE_TEXT[lang].newTasks, { n: fresh.length, list: titles });
}

// ---------- log lines ----------

export interface LogContext {
  snapshot: SimSnapshot | null;
  archetypeOf: (guestId: string) => string | undefined;
  dishOfGuest: (guestId: string) => string | undefined;
}

const targetLabel = (target: ControlTarget, role: RoleId | null, lang: L, ctx: LogContext): string => {
  if (target.kind === 'staff') return labelFor({ kind: 'staff', id: target.id, role: role ?? ctx.snapshot?.staff[target.id]?.role ?? 'cook' }, lang);
  const g = ctx.snapshot?.guests.find((x) => x.id === target.id);
  return g ? labelFor({ kind: 'guest', channel: g.channel }, lang) : roleName(role ?? 'guest_walk', lang);
};

/** Lines for the activity log about role play (control, actions, rejections, mistakes, assists). */
export function describeRoleEvent(e: SimEvent, lang: L, ctx: LogContext): string | null {
  const t = ROLE_TEXT[lang];
  switch (e.type) {
    case 'control_taken':
      return fmt(t.logTaken, { label: targetLabel(e.target, e.role, lang, ctx) });
    case 'control_released':
      return fmt(e.reason === 'guest_done' ? t.logReleasedDone : t.logReleased, { label: targetLabel(e.target, null, lang, ctx) });
    case 'control_rejected':
      return fmt(t.logRejected, { reason: rejectText(e.reason, lang) });
    case 'player_action': {
      const a = e.action;
      if (a.kind === 'cook_step' || a.kind === 'service_step') {
        const ticket = ctx.snapshot?.tickets.find((x) => x.id === a.ticketId);
        const step = ticket?.step ?? null;
        return `${fmt(t.actionDone[a.kind], { task: stepLabel(step, ticket?.dishId ?? null, lang) })} · ${a.ticketId}`;
      }
      if (a.kind === 'move_to') return `${t.actionDone.move_to}: ${t.zoneNames[a.target.zone]}`;
      return fmt(t.actionDone[a.kind], { task: '' });
    }
    case 'player_action_rejected':
      return fmt(t.logRejected, { reason: rejectText(e.reason, lang) });
    case 'order_mistake':
      return fmt(t.logMistake, { dish: dishName(e.dishId, lang), n: DEFAULT_SIM_INPUTS.mistakePenaltySec });
    case 'auto_assist':
      return `${fmt(t.logAssist, { task: stepLabel(e.task, null, lang) || e.task })}${e.ticketId ? ` · ${e.ticketId}` : ''}${e.tableId ? ` · ${lang === 'vi' ? 'bàn' : 'table'} ${tableNumber(e.tableId)}` : ''}`;
    case 'guest_greeted': {
      const who = archetypeName(ctx.archetypeOf(e.guestId) ?? '', lang) || (lang === 'vi' ? 'Khách' : 'A guest');
      return fmt(t.logGreeted, { who, lang: ROLE_TEXT[lang].greetLang[e.lang], match: e.matched ? t.matchFull : t.matchHalf });
    }
    default:
      return null;
  }
}

/** Game speeds the role HUD offers: 4 / 8 / 15 / pause (the default while playing is 8). */
export const ROLE_SPEEDS = [4, 8, 15, 0] as const;

// ---------- phone dock (v6 11.5) ----------

export type DockIcon = 'flame' | 'hand' | 'order' | 'seat' | 'serve' | 'ask' | 'clean' | 'step' | 'id' | 'cup';

export interface DockAction {
  id: string;
  icon: DockIcon;
  /** One short word per language for the 56 px dock row. */
  short: { vi: string; en: string };
  /** Sent as it is; null when the card needs input (greeting language, the order, a table) and the dock opens the drawer. */
  action: PlayerAction | null;
  urgent: boolean;
  /** `bread`: the toast button opens the two-loaf choice first (v6 3.5); null: a plain action or the drawer. */
  needs: 'bread' | null;
  /** The ticket of a bread choice. */
  ticketId?: string;
}

export const DOCK_MAX = 3;

const firstWord = (s: string): string => s.trim().split(/\s+/)[0] ?? s;

/**
 * The (at most three) primary actions for the phone dock: urgent first, then the order `cardsFor` already gives (continuations,
 * then oldest). Cards keep their sort order, so this only picks and labels.
 */
export function dockActions(cards: readonly RoleCard[], role: RoleId | null): DockAction[] {
  const out: DockAction[] = [];
  const urgent = [...cards.filter((c) => c.urgentLeftSec !== null), ...cards.filter((c) => c.urgentLeftSec === null)];
  for (const c of urgent) {
    if (out.length >= DOCK_MAX) break;
    const isUrgent = c.urgentLeftSec !== null;
    let icon: DockIcon = 'step';
    let short = { vi: firstWord(c.title), en: firstWord(c.title) };
    switch (c.kind) {
      case 'cook_step':
        icon = isUrgent ? 'flame' : 'step';
        if (isUrgent) short = { vi: 'Nhấc nắp!', en: 'Lift lid!' };
        else if (c.breadChoice) {
          icon = 'flame';
          short = { vi: 'Nướng', en: 'Toast' };
        }
        break;
      case 'build_start':
        icon = 'step';
        short = { vi: 'Kẹp', en: 'Build' };
        break;
      case 'drink_step':
        icon = 'cup';
        short = { vi: 'Nước', en: 'Drinks' };
        break;
      case 'service_step':
        icon = 'serve';
        short = { vi: c.tab === 'handoff' ? 'Giao' : firstWord(c.title), en: c.tab === 'handoff' ? 'Hand off' : firstWord(c.title) };
        break;
      case 'greet':
        icon = 'hand';
        short = { vi: 'Chào', en: 'Greet' };
        break;
      case 'take_order':
        if (c.idNeeded && c.guestId && out.length < DOCK_MAX) out.push({ id: `${c.id}:id`, icon: 'id', short: { vi: 'Xem ID', en: 'Check ID' }, action: { kind: 'check_id', guestId: c.guestId }, urgent: false, needs: null });
        icon = 'order';
        short = { vi: c.needs === 'greet' ? 'Chào' : 'Gọi món', en: c.needs === 'greet' ? 'Greet' : 'Order' };
        break;
      case 'seat':
        icon = 'seat';
        short = { vi: 'Xếp bàn', en: 'Seat' };
        break;
      case 'check_table':
        icon = 'ask';
        short = { vi: 'Hỏi thăm', en: 'Check' };
        break;
      case 'bus':
        icon = 'clean';
        short = { vi: 'Dọn', en: 'Clear' };
        break;
      default:
        break;
    }
    // a cook never gets floor or cashier prompts on the dock
    if (role === 'cook' && c.kind !== 'cook_step' && c.kind !== 'service_step' && c.kind !== 'build_start') continue;
    const bread = c.kind === 'cook_step' && c.breadChoice && !isUrgent;
    out.push({ id: c.id, icon, short, action: bread ? null : c.action, urgent: isUrgent, needs: bread ? 'bread' : null, ...(bread && c.ticketId ? { ticketId: c.ticketId } : {}) });
  }
  return out;
}
