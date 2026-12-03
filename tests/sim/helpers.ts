import { dialogueContent, guestsContent, recipesContent, staffContent } from '../../src/content/index.ts';
import type { SimContent } from '../../src/sim/engine.ts';
import { DEFAULT_SIM_INPUTS } from '../../src/sim/scenario.ts';
import type { ScheduledArrival, SimEvent, SimInputs } from '../../src/sim/types.ts';

export const content: SimContent = {
  recipes: recipesContent,
  dialogue: dialogueContent,
  guests: guestsContent,
  staff: staffContent,
};

export const SEED = 2026;

/** A quiet scenario driven by an explicit arrival list, so tests control exactly who shows up. */
export function scripted(arrivals: ScheduledArrival[], patch: Partial<SimInputs> = {}): SimInputs {
  return {
    ...DEFAULT_SIM_INPUTS,
    breaks: [],
    arrivalRates: [],
    channelSplit: null,
    scheduledArrivals: arrivals,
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
