import { banhMiContent, coupleContent, dialogueContent, guestsContent, menuContent, recipesContent, staffContent, weatherContent } from '../../src/content/index.ts';
import type { SimContent } from '../../src/sim/engine.ts';
import { DEFAULT_SIM_INPUTS } from '../../src/sim/scenario.ts';
import type { ScheduledArrival, SimEvent, SimInputs } from '../../src/sim/types.ts';

export const content: SimContent = {
  recipes: recipesContent,
  dialogue: dialogueContent,
  guests: guestsContent,
  banhmi: banhMiContent,
  menu: menuContent,
  staff: staffContent,
  couple: coupleContent,
  weather: weatherContent,
};

/** The v6 menu content (every menu item has a recipe, toast, extras, builder, checkId): the default content since the M18 golden commit. */
export const contentV6: SimContent = content;

export const SEED = 2026;

/** A quiet scenario driven by an explicit arrival list, so tests control exactly who shows up. */
export function scripted(arrivals: ScheduledArrival[], patch: Partial<SimInputs> = {}): SimInputs {
  return {
    ...DEFAULT_SIM_INPUTS,
    breaks: [],
    arrivalRates: [],
    channelSplit: null,
    scheduledArrivals: arrivals,
    // the older tests count tickets and steps of the main dish only; the v6 tests switch drinks on themselves
    drinks: { ...DEFAULT_SIM_INPUTS.drinks, enabled: false },
    ...patch,
  };
}

type Of<T extends SimEvent['type']> = Extract<SimEvent, { type: T }>;

export function eventsOf<T extends SimEvent['type']>(log: readonly SimEvent[], type: T): Of<T>[] {
  return log.filter((e): e is Of<T> => e.type === type);
}

/** Hands-busy intervals per staff member, from step_started events. */
export function busyIntervals(log: readonly SimEvent[], staff: 'anh' | 'son'): [number, number][] {
  return eventsOf(log, 'step_started')
    .filter((e) => e.staff === staff)
    .map((e) => [e.t, e.t + e.handsSec] as [number, number]);
}

// ---------- player scripts ----------
import { createRng } from '../../src/sim/rng.ts';
import type { Sim } from '../../src/sim/engine.ts';
import type { PlayerAction, PlayerPrompt, SimCommand, StaffId } from '../../src/sim/types.ts';

export const dishOf = (sim: Sim, guestId: string): string => {
  const ev = eventsOf(sim.eventLog(), 'guest_arrived').find((e) => e.guestId === guestId);
  if (!ev) throw new Error(`no arrival for ${guestId}`);
  return ev.dishId;
};

/** Turn a prompt into the action that answers it (a test-local RNG picks table and language; `wrong` picks a wrong dish). */
export function actionFor(sim: Sim, prompt: PlayerPrompt, rng: { next(): number }, wrong = false): PlayerAction | null {
  const snap = sim.snapshot();
  switch (prompt.kind) {
    case 'cook_step':
    case 'service_step':
    case 'drink_step':
    case 'build_start':
      return { kind: prompt.kind, ticketId: prompt.ticketId! };
    case 'take_order': {
      const right = dishOf(sim, prompt.guestId!);
      const dishId = wrong ? ['cn-thit-kho', 'bm-bbq-pork', 'fav-goi-cuon', 'ref-ca-phe-sua-da'].find((d) => d !== right)! : right;
      const payment = rng.next() < 0.5 ? 'cash' : 'card';
      // v6: the options and the drink the guest said (a pâté flip now and then is an option mistake), the ID first for alcohol
      const g = snap.guests.find((x) => x.id === prompt.guestId);
      if (g?.idCheck === 'needed' && rng.next() < 0.8) return { kind: 'check_id', guestId: prompt.guestId! };
      if (g?.order && !wrong) {
        const spec = g.order.spec;
        const options = spec ? (({ filling: _f, ...rest }) => (rng.next() < 0.15 ? { ...rest, pate: !rest.pate } : rest))(spec) : undefined;
        return { kind: 'take_order', guestId: prompt.guestId!, dishId, payment, ...(options ? { options } : {}), drinkId: g.order.drinkId };
      }
      return { kind: 'take_order', guestId: prompt.guestId!, dishId, payment };
    }
    case 'greet':
      return { kind: 'greet', guestId: prompt.guestId!, lang: (['vi', 'en', 'mix'] as const)[Math.floor(rng.next() * 3)] };
    case 'seat': {
      const t = snap.tables[Math.floor(rng.next() * snap.tables.length)];
      return { kind: 'seat', guestId: prompt.guestId!, tableId: t.id };
    }
    case 'check_table':
    case 'bus':
      return { kind: prompt.kind, tableId: prompt.tableId! };
    case 'choose_order': {
      const car = snap.guests.find((g) => g.id === prompt.guestId)?.carState != null;
      const dishId = ['cn-thit-kho', 'bm-bbq-pork', 'fav-goi-cuon', 'ref-ca-phe-sua-da'][Math.floor(rng.next() * 4)];
      const dineIn = rng.next() < 0.5;
      return { kind: 'choose_order', dishId, dineIn: car ? false : dineIn, payment: car ? null : rng.next() < 0.5 ? 'cash' : 'card' };
    }
    case 'pay':
      return { kind: 'pay', payment: rng.next() < 0.5 ? 'cash' : 'card' };
    case 'drive':
      return { kind: 'drive' };
    default:
      return null;
  }
}

/**
 * A scripted session: the controlled person acts on a random prompt about every `every` seconds, some actions are
 * wrong on purpose, and the role changes with rotate_now and take_control. Everything random comes from a test-local seeded RNG.
 */
export function playSession(sim: Sim, rngSeed: number, untilSec: number, targets: [number, StaffId | 'release' | 'rotate' | 'walk' | 'car'][] = []): void {
  const rng = createRng(rngSeed);
  const plan = [...targets].sort((a, b) => a[0] - b[0]);
  sim.command({ type: 'open_shop' });
  while (sim.now < untilSec) {
    while (plan.length > 0 && plan[0][0] <= sim.now) {
      const [, what] = plan.shift()!;
      const cmd: SimCommand =
        what === 'release'
          ? { type: 'release_control' }
          : what === 'rotate'
            ? { type: 'rotate_now' }
            : what === 'walk'
              ? { type: 'spawn_player_guest', channel: 'on_foot' }
              : what === 'car'
                ? { type: 'spawn_player_guest', channel: 'drive_thru' }
                : { type: 'take_control', target: { kind: 'staff', id: what } };
      sim.command(cmd);
    }
    if (sim.now % 5 === 2) {
      // an open build is worked part by part, wrapped now and then, sometimes wrongly
      const open = sim.snapshot().tickets.find((t) => t.build !== null);
      if (open && sim.snapshot().player?.role === 'cook' && rng.next() < 0.7) {
        const r = rng.next();
        const spec = open.spec!;
        const part = (['pate', 'mayo', 'filling', 'egg', 'cucumber', 'pickles', 'herbs', 'chili', 'soy'] as const)[Math.floor(rng.next() * 9)];
        const value = part === 'filling' ? (r < 0.8 ? spec.filling : 'chay') : part === 'chili' ? Math.floor(rng.next() * 3) : rng.next() < 0.8 ? spec[part] : !spec[part];
        sim.command({ type: 'player', action: r < 0.12 ? { kind: 'build_done', ticketId: open.id } : { kind: 'build_add', ticketId: open.id, part, value } });
      }
    }
    if (sim.now % 7 === 0) {
      const p = sim.snapshot().player;
      if (p && p.prompts.length > 0 && rng.next() < 0.6) {
        const prompt = p.prompts[Math.floor(rng.next() * p.prompts.length)];
        const action = actionFor(sim, prompt, rng, rng.next() < 0.1);
        if (action) sim.command({ type: 'player', action });
      }
    }
    sim.step(1);
  }
}
