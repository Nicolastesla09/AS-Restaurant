// Guest generation, patience, satisfaction and compliments (plan 6.7, 4.5).
import { createRng, type Rng, type Streams } from './rng.ts';
import { BANHMI_DRAWS, defaultSpec, prefsFromDraws, profileFor } from './banhmi.ts';
import { DRINK_DRAWS, drinkWant, NO_DRINK } from './drinks.ts';
import type { GameMenuItem } from './menu.ts';
import { weatherWeight, type WeatherMods } from './weather.ts';
import type {
  ArrivalRate,
  BanhMiContent,
  BanhMiSpec,
  FillingId,
  GuestOrder,
  Channel,
  DialogueContent,
  Guest,
  GuestArchetypeDef,
  GuestsContent,
  Lang,
  Payment,
  ScheduledArrival,
  TableArea,
  SimInputs,
} from './types.ts';

export const CHANNELS: readonly Channel[] = ['drive_thru', 'walk_up', 'dine_in'];
export const LANGS: readonly Lang[] = ['vi', 'en', 'mix'];

export type GuestPhase =
  | 'arriving'
  | 'waiting_seat'
  | 'seating'
  | 'waiting_order'
  | 'ordering'
  | 'waiting_food'
  | 'eating'
  | 'done';

export interface GuestRecord extends Guest {
  arrivedAt: number;
  phase: GuestPhase;
  /** When the guest first could be greeted (counter reached, seated, or order point reached). */
  readyToOrderAt: number | null;
  ticketId: string | null;
  eatSec: number;
  /** Pre-drawn from the dialogue stream so later choices never depend on service order. */
  rolls: { compliment: number; line: number };
  /** Area a dine-in guest would rather sit in, drawn once from the seating stream. */
  prefersArea: TableArea;
  /** Seconds of patience the guest started with. */
  patienceStart: number;
  satisfaction: number | null;
  waitSec: number | null;
  /** A guest the player created: it never abandons and waits for `choose_order`. */
  manual: boolean;
  paid: boolean;
  payment: Payment | null;
  said: boolean;
  /** What auto-assist chooses for a player guest, drawn once from the `player` stream at creation. */
  assistRolls: { dish: number; dineIn: number; spec: number };
  /** What the guest wants (v6 3.2, 4.1). For a player guest it is filled in by `choose_order`. */
  order: GuestOrder;
  /** `needed` while an alcoholic drink waits for the ID check; `forgot` when the guest had no ID and took the fallback drink. */
  idCheck: 'none' | 'needed' | 'ok' | 'forgot';
  /** How the guest reacted to the bánh mì at the hand-off (v6 3.5). */
  reaction: 'perfect' | 'minor' | 'wrong' | null;
}

/** Arrivals per hour at a game-second, from piecewise rates. */
export function rateAt(rates: readonly ArrivalRate[], sec: number): number {
  for (const r of rates) if (sec >= r.fromSec && sec < r.toSec) return r.perHour;
  return 0;
}

export interface ArrivalOutcome {
  /** True when a guest arrives this tick. */
  arrives: boolean;
  scheduled?: ScheduledArrival;
}

/** One arrival decision per tick. Draws exactly one number per call when the rate process is active. */
export function decideArrival(
  inputs: Pick<SimInputs, 'arrivalRates' | 'scheduledArrivals'>,
  arrivals: Rng,
  now: number,
  scheduledCursor: { index: number },
  /** Weather (v6.1 4.4): arrivals per hour are scaled; undefined (clear) leaves the arithmetic untouched. */
  arrivalScale?: number
): ArrivalOutcome[] {
  if (inputs.scheduledArrivals) {
    const out: ArrivalOutcome[] = [];
    const list = inputs.scheduledArrivals;
    while (scheduledCursor.index < list.length && list[scheduledCursor.index].atSec <= now) {
      out.push({ arrives: true, scheduled: list[scheduledCursor.index] });
      scheduledCursor.index += 1;
    }
    return out;
  }
  const perHour = arrivalScale === undefined ? rateAt(inputs.arrivalRates, now) : rateAt(inputs.arrivalRates, now) * arrivalScale;
  const u = arrivals.next();
  return u < perHour / 3600 ? [{ arrives: true }] : [];
}

export interface GuestFactoryContext {
  guests: GuestsContent;
  dishIds: readonly string[];
  inputs: SimInputs;
  streams: Streams;
  banhmi: BanhMiContent;
  menu: readonly GameMenuItem[];
  /** Current weather modifiers, or null / absent when they are neutral (v6.1 4.4). */
  weather?: WeatherMods | null;
}

/** The guest's own bánh mì for a dish, or null for a dish that is not a bánh mì. */
export function specForDish(menu: readonly GameMenuItem[], banhmi: BanhMiContent, dishId: string, archetypeId: string, draws: readonly number[]): BanhMiSpec | null {
  const item = menu.find((m) => m.id === dishId);
  if (!item || item.builder !== 'banh_mi' || !item.filling) return null;
  return prefsFromDraws(draws, profileFor(banhmi, archetypeId), item.filling as FillingId, banhmi);
}

/** The bánh mì a player guest's auto-assist orders: the default profile on ten numbers derived from one `player` draw. */
export function assistSpec(menu: readonly GameMenuItem[], banhmi: BanhMiContent, dishId: string, roll: number): BanhMiSpec | null {
  const item = menu.find((m) => m.id === dishId);
  if (!item || item.builder !== 'banh_mi' || !item.filling) return null;
  const rng = createRng(Math.floor(roll * 4294967296));
  const draws = Array.from({ length: BANHMI_DRAWS }, () => rng.next());
  return prefsFromDraws(draws, banhmi.prefs.default, item.filling as FillingId, banhmi);
}

/** The default bánh mì of a dish (what a v5 caller gets without options), or null. */
export function plainSpec(menu: readonly GameMenuItem[], banhmi: BanhMiContent, dishId: string): BanhMiSpec | null {
  const item = menu.find((m) => m.id === dishId);
  return item && item.builder === 'banh_mi' && item.filling ? defaultSpec(item.filling as FillingId, banhmi) : null;
}

function pickArchetype(
  archetypes: readonly GuestArchetypeDef[],
  channel: Channel,
  orders: Rng
): GuestArchetypeDef {
  return archetypes[orders.weighted(archetypes.map((a) => a.channelWeights[channel]))];
}

/** Creates one guest. Draws a fixed number of values from each stream, whatever the inputs are. */
export function createGuest(
  ctx: GuestFactoryContext,
  id: string,
  now: number,
  scheduled?: ScheduledArrival
): GuestRecord {
  const { orders, patience, dialogue, seating } = ctx.streams;
  const archetypes = ctx.guests.archetypes;

  let archetype: GuestArchetypeDef;
  let channel: Channel;
  const wx = ctx.weather ?? null;
  if (ctx.inputs.channelSplit) {
    channel = CHANNELS[orders.weighted(CHANNELS.map((c) => (wx ? ctx.inputs.channelSplit![c] * wx.channelScale[c] : ctx.inputs.channelSplit![c])))];
    archetype = pickArchetype(archetypes, channel, orders);
  } else {
    archetype = archetypes[orders.weighted(archetypes.map(() => 1))];
    channel = CHANNELS[orders.weighted(CHANNELS.map((c) => (wx ? archetype.channelWeights[c] * wx.channelScale[c] : archetype.channelWeights[c])))];
  }
  const language = LANGS[orders.weighted(LANGS.map((l) => archetype.langWeights[l]))];
  // v6: with drinks on, the default mix of main dishes comes from menu.json (`mix`); before that every recipe weighs the same
  const menuWeight = (d: string): number => {
    const it = ctx.menu.find((m) => m.id === d);
    return it ? it.mix : 1;
  };
  const baseWeight = (d: string): number => ctx.inputs.dishMix?.[d] ?? (ctx.inputs.dishMix ? 0 : ctx.inputs.drinks.enabled ? menuWeight(d) : 1);
  // weather: tag scales on the base weight of a dish (a no-op without weather)
  const dishWeight = (d: string): number => {
    const base = baseWeight(d);
    if (!wx) return base;
    const it = ctx.menu.find((m) => m.id === d);
    return it ? weatherWeight(base, it.kind === 'drink' ? it.weatherWeight / 100 : 0, it.tags, wx) : base;
  };
  const dishIndex = orders.weighted(ctx.dishIds.map(dishWeight));
  const party = archetype.partySize;
  const partySize = party.min + orders.int(party.max - party.min + 1);
  const eatSec = Math.max(60, Math.round(ctx.inputs.eatSec.base + orders.range(-1, 1) * ctx.inputs.eatSec.spread));
  const patienceStart = Math.max(
    30,
    Math.round(archetype.patienceSec.base + patience.range(-1, 1) * archetype.patienceSec.spread)
  );
  const rolls = { compliment: dialogue.next(), line: dialogue.next() };
  // one draw per guest, whatever the channel, so the other streams never shift
  const indoorShare = wx ? Math.min(1, Math.max(0, ctx.inputs.indoorShare + wx.indoorShift)) : ctx.inputs.indoorShare;
  const prefersArea: TableArea = seating.next() < indoorShare ? 'indoor' : 'patio';
  // v6: exactly ten and four draws for every AI guest, whatever the dish or the channel
  const banhmiDraws = Array.from({ length: BANHMI_DRAWS }, () => ctx.streams.banhmi.next());
  const drinkDraws = Array.from({ length: DRINK_DRAWS }, () => ctx.streams.drinks.next());

  if (scheduled) {
    if (scheduled.archetype) {
      const forced = archetypes.find((a) => a.id === scheduled.archetype);
      if (forced) archetype = forced;
    }
    if (scheduled.channel) channel = scheduled.channel;
  }

  const dishId = scheduled?.dishId ?? ctx.dishIds[dishIndex];
  const main = ctx.menu.find((m) => m.id === dishId);
  const drinksIn = wx ? { ...ctx.inputs.drinks, addOnScale: ctx.inputs.drinks.addOnScale * wx.drinkChanceScale } : ctx.inputs.drinks;
  const want = main ? drinkWant(drinkDraws, archetype, channel, main.kind === 'drink', ctx.menu, drinksIn, wx ? (m) => weatherWeight(m.weight, m.weatherWeight, m.tags, wx) : undefined) : NO_DRINK;
  const wantItem = want.drinkId ? ctx.menu.find((m) => m.id === want.drinkId) : undefined;
  const order: GuestOrder = {
    dishId,
    spec: specForDish(ctx.menu, ctx.banhmi, dishId, archetype.id, banhmiDraws),
    drinkId: want.drinkId,
    alcoholFallback: want.alcoholFallback,
  };

  return {
    id,
    archetype: archetype.id,
    language,
    channel,
    partySize: channel === 'dine_in' ? partySize : 1,
    patience: patienceStart,
    dishId,
    order,
    idCheck: wantItem?.alcohol ? 'needed' : 'none',
    reaction: null,
    acknowledged: false,
    vehicleId: null,
    seatId: null,
    arrivedAt: now,
    phase: 'arriving',
    readyToOrderAt: null,
    ticketId: null,
    eatSec,
    rolls,
    prefersArea,
    patienceStart,
    satisfaction: null,
    waitSec: null,
    manual: false,
    paid: false,
    payment: null,
    said: false,
    assistRolls: { dish: 0, dineIn: 0, spec: 0 },
  };
}

/**
 * A guest for the player (v5 9.3). Draws only from the `player` stream, so the AI guests of the run never change.
 * The dish stays empty until `choose_order`; the party is always one person.
 */
export function createPlayerGuest(
  ctx: GuestFactoryContext,
  id: string,
  now: number,
  channel: 'on_foot' | 'drive_thru'
): GuestRecord {
  const rng = ctx.streams.player;
  const archetypes = ctx.guests.archetypes;
  const weightKey: Channel = channel === 'drive_thru' ? 'drive_thru' : 'walk_up';
  const archetype = archetypes[rng.weighted(archetypes.map((a) => a.channelWeights[weightKey]))];
  const language = LANGS[rng.weighted(LANGS.map((l) => archetype.langWeights[l]))];
  const patienceStart = Math.max(30, Math.round(archetype.patienceSec.base + rng.range(-1, 1) * archetype.patienceSec.spread));
  const eatSec = Math.max(60, Math.round(ctx.inputs.eatSec.base + rng.range(-1, 1) * ctx.inputs.eatSec.spread));
  const rolls = { compliment: rng.next(), line: rng.next() };
  const assistRolls = { dish: rng.next(), dineIn: rng.next(), spec: 0 };
  const prefersArea: TableArea = rng.next() < ctx.inputs.indoorShare ? 'indoor' : 'patio';
  assistRolls.spec = rng.next();
  return {
    id,
    archetype: archetype.id,
    language,
    channel: channel === 'drive_thru' ? 'drive_thru' : 'walk_up',
    partySize: 1,
    patience: patienceStart,
    dishId: '',
    order: { dishId: '', spec: null, drinkId: null, alcoholFallback: null },
    idCheck: 'none',
    reaction: null,
    acknowledged: false,
    vehicleId: null,
    seatId: null,
    arrivedAt: now,
    phase: 'arriving',
    readyToOrderAt: null,
    ticketId: null,
    eatSec,
    rolls,
    prefersArea,
    patienceStart,
    satisfaction: null,
    waitSec: null,
    manual: true,
    paid: false,
    payment: null,
    said: false,
    assistRolls,
  };
}

/** Phases in which patience drains. Being served or eating does not. */
export function patienceDrains(phase: GuestPhase): boolean {
  return phase === 'waiting_seat' || phase === 'waiting_order' || phase === 'waiting_food';
}

/**
 * Satisfaction 0-100 from the wait against the quoted window and quality flags.
 * Up to half the quote is free, then 50 points are lost per full quote of extra waiting.
 */
export function satisfactionScore(
  waitSec: number,
  quotedWindowSec: number,
  crispyCrust: boolean | null
): number {
  const quote = Math.max(1, quotedWindowSec);
  const over = Math.min(2, Math.max(0, (waitSec - 0.5 * quote) / quote));
  let score = 100 - 50 * over;
  if (crispyCrust === true) score += 10;
  if (crispyCrust === false) score -= 15;
  return Math.max(0, Math.min(100, Math.round(score)));
}

/** Choose a compliment line for the guest's language from the dialogue stream rolls. */
export function pickComplimentLine(
  dialogue: DialogueContent,
  guest: Pick<GuestRecord, 'language' | 'rolls'>
): { id: string; lang: Lang } | null {
  const all = dialogue.lines.filter((l) => l.trigger === 'compliment');
  if (all.length === 0) return null;
  const sameLang = all.filter((l) => l.lang === guest.language);
  const pool = sameLang.length > 0 ? sameLang : all;
  const line = pool[Math.min(pool.length - 1, Math.floor(guest.rolls.line * pool.length))];
  return { id: line.id, lang: line.lang };
}

export function earnsCompliment(
  satisfaction: number,
  guest: Pick<GuestRecord, 'rolls'>,
  inputs: Pick<SimInputs, 'complimentThreshold' | 'complimentChance'>
): boolean {
  return satisfaction >= inputs.complimentThreshold && guest.rolls.compliment < inputs.complimentChance;
}
