// Opening sequence state machine (plan 7.1, spec/tasks/M6.md step 4). Pure TypeScript: it reads sim events and snapshots
// and answers with effects (commands, speed, pause) that the host applies. It never touches the sim directly.
import type { RecipesContent, SimCommand, SimEvent, SimInputs, SimInputsPatch, SimSnapshot } from '../sim/types.ts';
import { DEFAULT_SIM_INPUTS } from '../sim/scenario.ts';
import { ambientPatch } from './ambient.ts';

export type OpeningPhase = 'closed' | 'ordering' | 'cooking' | 'lid_ready' | 'serving' | 'complimenting' | 'done';

export interface OpeningConfig {
  /** Dish of the first guest: cơm niêu with a crispy crust (a dish id from src/data/menuData.ts). */
  dishId: string;
  /** Recipe step at which the lid comes off (the second burner step of the dish, read from recipes.json). */
  lidStep: string;
}

export interface OpeningState {
  phase: OpeningPhase;
  guestId: string | null;
  ticketId: string | null;
  complimentLineId: string | null;
  /** The first guest has finished; a compliment, if one is earned, arrives in the same tick, so the next snapshot ends the story. */
  guestFinished: boolean;
  /** Ticket #001 is on the counter and tappable. */
  ticketVisible: boolean;
  /** Rehearsal and the other controls are available. */
  unlocked: boolean;
}

export type OpeningInput =
  | { type: 'press_open' }
  | { type: 'press_lid' }
  | { type: 'skip' }
  | { type: 'event'; event: SimEvent }
  | { type: 'snapshot'; snapshot: SimSnapshot };

export type OpeningLog = 'opened' | 'first_order' | 'lid_ready' | 'lid_lifted' | 'handed_off' | 'compliment' | 'ticket';

export type OpeningEffect =
  | { type: 'command'; command: SimCommand }
  | { type: 'speed'; value: number }
  | { type: 'lift_lid'; ticketId: string }
  | { type: 'log'; key: OpeningLog }
  | { type: 'complete'; skipped: boolean };

/** Game-speed while the opening plays (the first order takes about 18 game minutes). */
export const OPENING_SPEED = 30;
/** Speed that applies after the opening, and for returning visits (plan 6.2). */
export const SHOP_SPEED = 15;
/** The scene opens at 09:55 with the sign closed (plan 7.1). */
export const OPENING_START_LOCAL_SEC = 9 * 3600 + 55 * 60;

export function initialOpening(): OpeningState {
  return { phase: 'closed', guestId: null, ticketId: null, complimentLineId: null, guestFinished: false, ticketVisible: false, unlocked: false };
}

/** The state of a returning visit: straight to the open shop with ticket #001 on the counter. */
export function skippedOpening(): OpeningState {
  return { phase: 'done', guestId: null, ticketId: null, complimentLineId: null, guestFinished: false, ticketVisible: true, unlocked: true };
}

/** Reads the dish and the lid step from the recipe content (no step numbers in code). */
export function openingConfigFromRecipes(recipes: RecipesContent, dishId = 'cn-thit-kho'): OpeningConfig {
  const steps = recipes.dishes[dishId]?.steps ?? [];
  const burnerSteps = steps.filter((s) => s.station === 'burner');
  const lid = burnerSteps[1] ?? burnerSteps[0];
  if (!lid) throw new Error(`recipes: dish "${dishId}" has no burner step, so the opening has no lid to lift`);
  return { dishId, lidStep: lid.name };
}

export type OpeningMode = 'opening' | 'skip';

/** First visit plays the opening; returning visits skip it. `?opening=skip` and `?opening=replay` override (tests, dev). */
export function openingModeFor(firstVisitDone: boolean, query: string): OpeningMode {
  const v = new URLSearchParams(query.startsWith('?') ? query.slice(1) : query).get('opening');
  if (v === 'skip') return 'skip';
  if (v === 'replay') return 'opening';
  return firstVisitDone ? 'skip' : 'opening';
}

/** Inputs of the story session: 09:55, shop not yet open, exactly one scheduled guest, a compliment guaranteed. */
export function openingSessionInputs(base: SimInputs, config: OpeningConfig): SimInputs {
  return {
    ...base,
    startLocalSec: OPENING_START_LOCAL_SEC,
    scheduledArrivals: [{ atSec: 6, dishId: config.dishId, channel: 'drive_thru', archetype: 'Vietnamese Expat' }],
    complimentChance: 1,
    complimentThreshold: 0,
    // the first guest should never leave: this is a gift, not a stress test
    patienceEnabled: false,
    breaks: [],
    // the opening is a scene of its own: nobody swaps posts until it is over
    rotation: { ...base.rotation, mode: 'off' },
  };
}

/** What changes when the opening is over: ambient guests arrive, normal compliment odds, patience on. */
export function afterOpeningInputs(nowSec: number): SimInputsPatch {
  const d = DEFAULT_SIM_INPUTS;
  return {
    scheduledArrivals: null,
    complimentChance: d.complimentChance,
    complimentThreshold: d.complimentThreshold,
    patienceEnabled: d.patienceEnabled,
    breaks: d.breaks.map((b) => ({ ...b, startSec: nowSec + b.startSec })),
    // the busier ambient shop (src/content/ambient.json); tables come with the session inputs, they cannot change mid-session
    ...ambientPatch(nowSec),
  };
}

export interface OpeningStep {
  state: OpeningState;
  effects: OpeningEffect[];
}

export function stepOpening(state: OpeningState, input: OpeningInput, config: OpeningConfig): OpeningStep {
  const effects: OpeningEffect[] = [];
  const next: OpeningState = { ...state };
  const finish = (skipped: boolean) => {
    next.phase = 'done';
    next.ticketVisible = true;
    next.unlocked = true;
    effects.push({ type: 'complete', skipped }, { type: 'speed', value: SHOP_SPEED });
    if (!skipped) effects.push({ type: 'log', key: 'ticket' });
  };

  if (input.type === 'skip') {
    if (state.phase !== 'done') {
      if (state.phase === 'closed') effects.push({ type: 'command', command: { type: 'open_shop' } });
      finish(true);
    }
    return { state: next, effects };
  }

  // Once the first guest has ordered, their hand-off, compliment and finish move the story on from any phase, so a sim
  // that ran a little ahead of the screen (a slow frame, a paused tab) can never leave the story waiting for an event it missed.
  const midStory = state.phase === 'cooking' || state.phase === 'lid_ready' || state.phase === 'serving' || state.phase === 'complimenting';
  if (midStory && input.type === 'event' && 'guestId' in input.event && input.event.guestId === state.guestId) {
    const e = input.event;
    if (e.type === 'handed_off' && state.phase !== 'complimenting') {
      next.phase = 'complimenting';
      if (state.phase === 'lid_ready') effects.push({ type: 'speed', value: OPENING_SPEED }); // the sim got ahead of a paused screen: carry on
      effects.push({ type: 'log', key: 'handed_off' });
      return { state: next, effects };
    }
    if (e.type === 'compliment') {
      next.complimentLineId = e.lineId;
      effects.push({ type: 'log', key: 'compliment' });
      finish(false);
      return { state: next, effects };
    }
    if (e.type === 'guest_finished') {
      next.guestFinished = true;
      next.phase = state.phase === 'complimenting' ? 'complimenting' : state.phase;
      return { state: next, effects };
    }
  }
  if (state.phase === 'complimenting' && input.type === 'snapshot' && state.guestFinished) {
    finish(false); // no compliment was earned: the story still moves on
    return { state: next, effects };
  }

  switch (state.phase) {
    case 'closed':
      if (input.type === 'press_open') {
        next.phase = 'ordering';
        effects.push({ type: 'command', command: { type: 'open_shop' } }, { type: 'speed', value: OPENING_SPEED }, { type: 'log', key: 'opened' });
      }
      break;
    case 'ordering':
      if (input.type === 'event' && input.event.type === 'order_placed' && input.event.dishId === config.dishId) {
        next.phase = 'cooking';
        next.guestId = input.event.guestId;
        next.ticketId = input.event.ticketId;
        effects.push({ type: 'log', key: 'first_order' });
      }
      break;
    case 'cooking':
      if (input.type === 'snapshot') {
        const t = input.snapshot.tickets.find((x) => x.id === state.ticketId);
        const reachedLid = t ? t.step === config.lidStep : true; // the ticket left the snapshot: do not stall the story
        if (reachedLid) {
          next.phase = 'lid_ready';
          effects.push({ type: 'speed', value: 0 }, { type: 'log', key: 'lid_ready' });
        }
      }
      break;
    case 'lid_ready':
      if (input.type === 'press_lid' && state.ticketId) {
        next.phase = 'serving';
        effects.push(
          // the host's liftLid plays the animation and steam and sends the sim command
          { type: 'lift_lid', ticketId: state.ticketId },
          { type: 'speed', value: OPENING_SPEED },
          { type: 'log', key: 'lid_lifted' }
        );
      }
      break;
    case 'serving':
    case 'complimenting':
      break; // handled by the guest events above
    case 'done':
      break;
  }
  return { state: next, effects };
}
