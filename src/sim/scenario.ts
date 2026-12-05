// Default scenario (the "v3 default scenario": two people, two burners, six-car lane, lunch rush).
import { normalizeTables } from './tables.ts';
import { DEFAULT_WEATHER_INPUT } from './weather.ts';
import type { Channel, RotationPolicy, SimInputs, SimInputsPatch, StaffProfile, StationId } from './types.ts';

export const DEFAULT_STATION_CAPACITY: Record<StationId, number> = {
  burner: 2,
  grill: 2,
  banh_mi_board: 1,
  rolls: 1,
  drinks: 4,
  pack: 1,
  'window': 1,
  counter: 1,
  oven: 2,
  soup: 2,
  fryer: 1,
  bar: 2,
};

export const DEFAULT_CHANNEL_SPLIT: Record<Channel, number> = {
  drive_thru: 0.5,
  walk_up: 0.25,
  dine_in: 0.25,
};

export const DEFAULT_ROTATION: RotationPolicy = {
  mode: 'off',
  firstCook: 'anh',
  everySec: 3600,
  queueThreshold: 6,
  minStintSec: 1200,
  walkSec: 20,
  handoffSec: 10,
  maxDeferSec: 120,
};

/** All skills 1.0 keeps the M2 numbers and the golden log; the app builds real skills from staff.json. */
export const DEFAULT_STAFF_PROFILES: Record<'anh' | 'son', StaffProfile> = {
  anh: { skill: { kitchen: 1, front: 1 }, owner: true },
  son: { skill: { kitchen: 1, front: 1 }, owner: false },
};

import coupleJson from '../content/couple.json' with { type: 'json' };
import { parseCouple } from './content.ts';

function coupleJsonPolicy(): Omit<SimInputs['couple'], 'enabled'> {
  const c = parseCouple(coupleJson);
  return { ...c.policy, moments: c.moments };
}

export const DEFAULT_SIM_INPUTS: SimInputs = {
  weather: DEFAULT_WEATHER_INPUT,
  startLocalSec: 11 * 3600,
  staffProfiles: DEFAULT_STAFF_PROFILES,
  rotation: DEFAULT_ROTATION,
  burnerCount: 2,
  stationCapacity: {
    grill: 2,
    banh_mi_board: 1,
    rolls: 1,
    drinks: 4,
    pack: 1,
    'window': 1,
    oven: 2,
    soup: 2,
    fryer: 1,
    bar: 2,
  },
  sonPresent: true,
  crossCover: false,
  crossCoverPenalty: 1.4,
  breaks: [
    { staff: 'anh', startSec: 50 * 60, durationSec: 5 * 60 },
    { staff: 'son', startSec: 70 * 60, durationSec: 5 * 60 },
  ],
  laneCapacity: 6,
  arrivalRates: [
    { fromSec: 0, toSec: 30 * 60, perHour: 16 },
    { fromSec: 30 * 60, toSec: 90 * 60, perHour: 24 },
    { fromSec: 90 * 60, toSec: 120 * 60, perHour: 14 },
  ],
  channelSplit: { ...DEFAULT_CHANNEL_SPLIT },
  dishMix: {
    'cn-thit-kho': 0.2,
    'bm-bbq-pork': 0.3,
    'fav-goi-cuon': 0.15,
    'ref-ca-phe-sua-da': 0.35,
  },
  scheduledArrivals: null,
  quotedWindowSec: 20 * 60,
  tables: normalizeTables([2, 2, 4, 4]),
  indoorShare: 0.6,
  checkTableAfterSec: 90,
  checkTableBonus: 5,
  eatSec: { base: 600, spread: 240 },
  inventory: { baguettes: 60, claypotPortions: 40, porkPortions: 80, drinkPortions: 60, chickenPortions: 40, noodlePortions: 40, barUnits: 48 },
  patienceEnabled: true,
  ackWithinSec: 30,
  ackBonusSec: 60,
  crustGraceSec: 45,
  limitGraceSec: 20,
  complimentThreshold: 85,
  complimentChance: 0.7,
  assistAfterSec: 90,
  mistakePenaltySec: 8,
  drinks: { enabled: true, addOnScale: 1, forgotIdShare: 0.12 },
  roam: { holdSec: 20, returnSec: { same: 0, near: 4, far: 10 } },
  // v6 8: the moments' numbers come from couple.json; `enabled` stays false so the default golden does not change
  couple: { enabled: false, ...coupleJsonPolicy() },
};

export function withoutSon(inputs: SimInputs): SimInputs {
  return { ...inputs, sonPresent: false, breaks: inputs.breaks.filter((b) => b.staff !== 'son') };
}

export const ASSIST_AFTER_RANGE = { min: 30, max: 300 } as const;

export function mergeInputs(base: SimInputs, patch: SimInputsPatch): SimInputs {
  const assist = patch.assistAfterSec ?? base.assistAfterSec ?? DEFAULT_SIM_INPUTS.assistAfterSec;
  return {
    ...base,
    ...patch,
    assistAfterSec: Math.min(ASSIST_AFTER_RANGE.max, Math.max(ASSIST_AFTER_RANGE.min, Math.round(assist))),
    mistakePenaltySec: patch.mistakePenaltySec ?? base.mistakePenaltySec ?? DEFAULT_SIM_INPUTS.mistakePenaltySec,
    tables: normalizeTables(patch.tables ?? base.tables),
    stationCapacity: { ...base.stationCapacity, ...(patch.stationCapacity ?? {}) },
    inventory: { ...base.inventory, ...(patch.inventory ?? {}) },
    drinks: { ...base.drinks, ...(patch.drinks ?? {}) },
    roam: { ...base.roam, ...(patch.roam ?? {}), returnSec: { ...base.roam.returnSec, ...(patch.roam?.returnSec ?? {}) } },
    couple: { ...base.couple, ...(patch.couple ?? {}) },
    weather: { ...base.weather, ...(patch.weather ?? {}) },
    rotation: { ...base.rotation, ...(patch.rotation ?? {}) },
    staffProfiles: {
      anh: mergeProfile(base.staffProfiles.anh, patch.staffProfiles?.anh),
      son: mergeProfile(base.staffProfiles.son, patch.staffProfiles?.son),
    },
  };
}

function mergeProfile(base: StaffProfile, patch: { owner?: boolean; skill?: Partial<StaffProfile['skill']> } | undefined): StaffProfile {
  return { ...base, ...(patch ?? {}), skill: { ...base.skill, ...(patch?.skill ?? {}) } };
}
