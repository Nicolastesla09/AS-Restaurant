// Ambient story shop: the busier default of the gift scene (src/content/ambient.json) layered over the sim defaults.
// Pure TypeScript. The rehearsal never uses it: rehearsal inputs come from the form and DEFAULT_SIM_INPUTS.
import ambientJson from '../content/ambient.json' with { type: 'json' };
import { DEFAULT_SIM_INPUTS, mergeInputs } from '../sim/scenario.ts';
import type { Channel, SimInputs } from '../sim/types.ts';

export interface AmbientContent {
  arrivals: { fromMin: number; toMin: number; perHour: number }[];
  channelSplit: Record<Channel, number>;
  tables: number[];
}

export function parseAmbient(raw: unknown): AmbientContent {
  const o = raw as Partial<AmbientContent> | null;
  if (!o || !Array.isArray(o.arrivals) || o.arrivals.length === 0) throw new Error('content: ambient.json needs arrivals');
  for (const a of o.arrivals) {
    if (![a.fromMin, a.toMin, a.perHour].every((n) => typeof n === 'number' && Number.isFinite(n) && n >= 0) || a.toMin <= a.fromMin) {
      throw new Error('content: ambient.json arrivals must be { fromMin < toMin, perHour >= 0 }');
    }
  }
  const split = o.channelSplit;
  if (!split || !(['drive_thru', 'walk_up', 'dine_in'] as const).every((c) => typeof split[c] === 'number' && split[c] >= 0)) {
    throw new Error('content: ambient.json channelSplit needs drive_thru, walk_up and dine_in');
  }
  if (!Array.isArray(o.tables) || o.tables.length === 0 || o.tables.some((n) => !Number.isInteger(n) || n < 1)) {
    throw new Error('content: ambient.json tables must be a list of seat counts');
  }
  return { arrivals: o.arrivals, channelSplit: split, tables: o.tables };
}

export const ambientContent = parseAmbient(ambientJson);

/** The ambient patch starting at game-second `nowSec` (arrival windows are relative to the start of the shop day). */
export function ambientPatch(nowSec = 0, content: AmbientContent = ambientContent): Partial<SimInputs> {
  return {
    arrivalRates: content.arrivals.map((a) => ({ fromSec: nowSec + a.fromMin * 60, toSec: nowSec + a.toMin * 60, perHour: a.perHour })),
    channelSplit: { ...content.channelSplit },
    tables: [...content.tables],
  };
}

/** Sim defaults with the ambient shop on top: the story session of the Mini Phoenix scene after the first visit. */
export function ambientInputs(base: SimInputs = DEFAULT_SIM_INPUTS): SimInputs {
  return mergeInputs(base, ambientPatch(0));
}
