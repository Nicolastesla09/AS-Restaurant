// Guest generation, patience, satisfaction and compliments (plan 6.7, 4.5).
import type { Rng, Streams } from './rng.ts';
import type {
  ArrivalRate,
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
  assistRolls: { dish: number; dineIn: number };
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
  scheduledCursor: { index: number }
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
  const perHour = rateAt(inputs.arrivalRates, now);
  const u = arrivals.next();
  return u < perHour / 3600 ? [{ arrives: true }] : [];
}

export interface GuestFactoryContext {
  guests: GuestsContent;
  dishIds: readonly string[];
  inputs: SimInputs;
  streams: Streams;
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
  if (ctx.inputs.channelSplit) {
    channel = CHANNELS[orders.weighted(CHANNELS.map((c) => ctx.inputs.channelSplit![c]))];
    archetype = pickArchetype(archetypes, channel, orders);
  } else {
    archetype = archetypes[orders.weighted(archetypes.map(() => 1))];
    channel = CHANNELS[orders.weighted(CHANNELS.map((c) => archetype.channelWeights[c]))];
  }
  const language = LANGS[orders.weighted(LANGS.map((l) => archetype.langWeights[l]))];
  const dishIndex = orders.weighted(ctx.dishIds.map((d) => ctx.inputs.dishMix?.[d] ?? (ctx.inputs.dishMix ? 0 : 1)));
  const party = archetype.partySize;
  const partySize = party.min + orders.int(party.max - party.min + 1);
  const eatSec = Math.max(60, Math.round(ctx.inputs.eatSec.base + orders.range(-1, 1) * ctx.inputs.eatSec.spread));
  const patienceStart = Math.max(
    30,
    Math.round(archetype.patienceSec.base + patience.range(-1, 1) * archetype.patienceSec.spread)
  );
  const rolls = { compliment: dialogue.next(), line: dialogue.next() };
  // one draw per guest, whatever the channel, so the other streams never shift
  const prefersArea: TableArea = seating.next() < ctx.inputs.indoorShare ? 'indoor' : 'patio';

  if (scheduled) {
    if (scheduled.archetype) {
      const forced = archetypes.find((a) => a.id === scheduled.archetype);
      if (forced) archetype = forced;
    }
    if (scheduled.channel) channel = scheduled.channel;
  }

  return {
    id,
    archetype: archetype.id,
    language,
    channel,
    partySize: channel === 'dine_in' ? partySize : 1,
    patience: patienceStart,
    dishId: scheduled?.dishId ?? ctx.dishIds[dishIndex],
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
    assistRolls: { dish: 0, dineIn: 0 },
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
  const assistRolls = { dish: rng.next(), dineIn: rng.next() };
  const prefersArea: TableArea = rng.next() < ctx.inputs.indoorShare ? 'indoor' : 'patio';
  return {
    id,
    archetype: archetype.id,
    language,
    channel: channel === 'drive_thru' ? 'drive_thru' : 'walk_up',
    partySize: 1,
    patience: patienceStart,
    dishId: '',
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
