// Ambient story shop: the busier default of the gift scene (src/content/ambient.json) layered over the sim defaults.
// Pure TypeScript. The rehearsal never uses it: rehearsal inputs come from the form and DEFAULT_SIM_INPUTS.
import ambientJson from '../content/ambient.json' with { type: 'json' };
import { gameMenuItems, staffProfilesFromContent } from '../content/index.ts';
import { menuDishMix } from '../sim/menu.ts';
import { DEFAULT_SIM_INPUTS, mergeInputs } from '../sim/scenario.ts';
import type { Channel, RotationPolicy, SimInputs, SimInputsPatch, TableSpec } from '../sim/types.ts';

export interface AmbientContent {
  arrivals: { fromMin: number; toMin: number; perHour: number }[];
  channelSplit: Record<Channel, number>;
  tables: TableSpec[];
  /** Staff swap posts in the story shop; skills come from staff.json. */
  rotation: { mode: RotationPolicy['mode']; everyMin: number };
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
  if (!Array.isArray(o.tables) || o.tables.length === 0 || o.tables.some((t) => !t || !Number.isInteger(t.seats) || t.seats < 1 || (t.area !== 'patio' && t.area !== 'indoor'))) {
    throw new Error('content: ambient.json tables must be a list of { seats, area: patio | indoor }');
  }
  const r = o.rotation;
  if (!r || !(['off', 'interval', 'interval_or_queue'] as const).includes(r.mode) || typeof r.everyMin !== 'number' || r.everyMin < 15 || r.everyMin > 240) {
    throw new Error('content: ambient.json rotation needs a mode (off, interval, interval_or_queue) and everyMin 15..240');
  }
  return { arrivals: o.arrivals, channelSplit: split, tables: o.tables, rotation: { mode: r.mode, everyMin: r.everyMin } };
}

export const ambientContent = parseAmbient(ambientJson);

/** The ambient patch starting at game-second `nowSec` (arrival windows are relative to the start of the shop day). */
export function ambientPatch(nowSec = 0, content: AmbientContent = ambientContent): SimInputsPatch {
  return {
    staffProfiles: staffProfilesFromContent(),
    rotation: { mode: content.rotation.mode, everySec: content.rotation.everyMin * 60 },
    arrivalRates: content.arrivals.map((a) => ({ fromSec: nowSec + a.fromMin * 60, toSec: nowSec + a.toMin * 60, perHour: a.perHour })),
    channelSplit: { ...content.channelSplit },
    dishMix: menuDishMix(gameMenuItems),
    tables: content.tables.map((t) => ({ ...t })),
    // v6 8: the story shop has the moments of Loan Anh and Sơn (the rehearsal form defaults to on as well; DEFAULT_SIM_INPUTS stays off)
    couple: { enabled: true },
  };
}

/** Sim defaults with the ambient shop on top: the story session of the Mini Phoenix scene after the first visit. */
export function ambientInputs(base: SimInputs = DEFAULT_SIM_INPUTS): SimInputs {
  return mergeInputs(base, ambientPatch(0));
}
