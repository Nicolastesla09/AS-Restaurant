// Mini Phoenix rehearsal form (M7): plain numbers a person types, turned into SimInputs for a separate sim session.
// Pure: no DOM, no storage. The story session never sees any of this.
import { staffContent, staffProfilesFromContent, weatherContent } from '../content/index.ts';
import { WEATHER_IDS, type WeatherId } from '../sim/weather.ts';
import { gameMenuItems } from '../content/index.ts';
import { menuDishMix } from '../sim/menu.ts';
import { DEFAULT_SIM_INPUTS } from '../sim/scenario.ts';
import type { Channel, RecipesContent, RotationPolicy, SimInputs, StaffId } from '../sim/types.ts';

export interface BreakForm {
  on: boolean;
  startMin: number;
  durationMin: number;
}

export interface RotationForm {
  mode: RotationPolicy['mode'];
  /** Swap every N game-minutes. */
  everyMin: number;
  /** Who holds the kitchen first. */
  firstCook: StaffId;
  /** Early swap when this many cook steps are waiting. */
  queueThreshold: number;
}

export interface RehearsalForm {
  /** Guests arriving per 10 minutes at the peak of the rush. */
  arrivalsPer10Min: number;
  /** Channel split in percent; normalised when the run starts. */
  split: Record<Channel, number>;
  burners: number;
  sonPresent: boolean;
  crossCover: boolean;
  breaks: Record<StaffId, BreakForm>;
  laneCapacity: number;
  quotedWindowMin: number;
  /** Claypot portions; the other ingredients scale with it. */
  portions: number;
  rotation: RotationForm;
  skill: {
    /** Son's kitchen hands-time multiplier (Loan Anh's is fixed by staff.json). Lower is faster. */
    sonKitchen: number;
  };
  /** How many guests add a drink, 1 = the default share (0 to 2). */
  drinkScale: number;
  /** The moments of Loan Anh and Sơn (v6 8); on by default in the rehearsal, off in DEFAULT_SIM_INPUTS. */
  couple: boolean;
  /** Weather of the run (v6.1 7.4): a state that holds all day. Clear is the default and changes nothing. */
  weather: WeatherId;
  seed: number;
  /** Game-seconds per real second while watching. */
  speed: number;
}

export const REHEARSAL_START_LOCAL_SEC = DEFAULT_SIM_INPUTS.startLocalSec;
export const DEFAULT_SEED = 2026;
export const SPEEDS = [15, 30, 60, 120, 300] as const;

/** Rate profile of the default scenario relative to its peak, so one number scales the whole rush. */
const PROFILE = [
  { fromMin: 0, toMin: 30, factor: 16 / 24 },
  { fromMin: 30, toMin: 90, factor: 1 },
  { fromMin: 90, toMin: 120, factor: 14 / 24 },
];
const DEFAULT_PEAK_PER_HOUR = 24;
const DEFAULT_CLAYPOT = DEFAULT_SIM_INPUTS.inventory.claypotPortions;

export const LIMITS = {
  arrivalsPer10Min: { min: 0, max: 12 },
  burners: { min: 1, max: 4 },
  laneCapacity: { min: 1, max: 10 },
  quotedWindowMin: { min: 5, max: 60 },
  portions: { min: 1, max: 120 },
  breakStartMin: { min: 0, max: 115 },
  breakDurationMin: { min: 1, max: 30 },
  recipeSec: { min: 0, max: 3600 },
  rotationEveryMin: { min: 15, max: 240 },
  queueThreshold: { min: 2, max: 20 },
  sonKitchen: { min: 1, max: 1.6 },
  drinkScale: { min: 0, max: 2 },
} as const;

export function defaultForm(): RehearsalForm {
  const anh = DEFAULT_SIM_INPUTS.breaks.find((b) => b.staff === 'anh');
  const son = DEFAULT_SIM_INPUTS.breaks.find((b) => b.staff === 'son');
  return {
    arrivalsPer10Min: DEFAULT_PEAK_PER_HOUR / 6,
    split: { drive_thru: 50, walk_up: 25, dine_in: 25 },
    burners: DEFAULT_SIM_INPUTS.burnerCount,
    sonPresent: true,
    crossCover: DEFAULT_SIM_INPUTS.crossCover,
    breaks: {
      anh: { on: true, startMin: (anh?.startSec ?? 3000) / 60, durationMin: (anh?.durationSec ?? 300) / 60 },
      son: { on: true, startMin: (son?.startSec ?? 4200) / 60, durationMin: (son?.durationSec ?? 300) / 60 },
    },
    laneCapacity: DEFAULT_SIM_INPUTS.laneCapacity,
    quotedWindowMin: DEFAULT_SIM_INPUTS.quotedWindowSec / 60,
    portions: DEFAULT_CLAYPOT,
    rotation: { mode: 'interval_or_queue', everyMin: DEFAULT_SIM_INPUTS.rotation.everySec / 60, firstCook: DEFAULT_SIM_INPUTS.rotation.firstCook, queueThreshold: DEFAULT_SIM_INPUTS.rotation.queueThreshold },
    skill: { sonKitchen: staffContent.staff.son.skill.kitchen },
    drinkScale: DEFAULT_SIM_INPUTS.drinks.addOnScale,
    couple: true,
    weather: 'clear',
    seed: DEFAULT_SEED,
    speed: 60,
  };
}

const clamp = (v: number, min: number, max: number, fallback: number): number => (Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback);
const whole = (v: number, min: number, max: number, fallback: number): number => Math.round(clamp(v, min, max, fallback));

/** Forces every field into its allowed range (typed text can be anything). */
export function sanitizeForm(f: RehearsalForm): RehearsalForm {
  const d = defaultForm();
  const breaks = (who: StaffId): BreakForm => ({
    on: !!f.breaks[who]?.on,
    startMin: whole(f.breaks[who]?.startMin, LIMITS.breakStartMin.min, LIMITS.breakStartMin.max, d.breaks[who].startMin),
    durationMin: whole(f.breaks[who]?.durationMin, LIMITS.breakDurationMin.min, LIMITS.breakDurationMin.max, d.breaks[who].durationMin),
  });
  return {
    arrivalsPer10Min: Math.round(clamp(f.arrivalsPer10Min, LIMITS.arrivalsPer10Min.min, LIMITS.arrivalsPer10Min.max, d.arrivalsPer10Min) * 10) / 10,
    split: {
      drive_thru: clamp(f.split.drive_thru, 0, 100, d.split.drive_thru),
      walk_up: clamp(f.split.walk_up, 0, 100, d.split.walk_up),
      dine_in: clamp(f.split.dine_in, 0, 100, d.split.dine_in),
    },
    burners: whole(f.burners, LIMITS.burners.min, LIMITS.burners.max, d.burners),
    sonPresent: !!f.sonPresent,
    crossCover: !!f.crossCover,
    breaks: { anh: breaks('anh'), son: breaks('son') },
    laneCapacity: whole(f.laneCapacity, LIMITS.laneCapacity.min, LIMITS.laneCapacity.max, d.laneCapacity),
    quotedWindowMin: whole(f.quotedWindowMin, LIMITS.quotedWindowMin.min, LIMITS.quotedWindowMin.max, d.quotedWindowMin),
    portions: whole(f.portions, LIMITS.portions.min, LIMITS.portions.max, d.portions),
    rotation: {
      mode: (['off', 'interval', 'interval_or_queue'] as const).includes(f.rotation?.mode) ? f.rotation.mode : d.rotation.mode,
      everyMin: whole(f.rotation?.everyMin, LIMITS.rotationEveryMin.min, LIMITS.rotationEveryMin.max, d.rotation.everyMin),
      firstCook: f.rotation?.firstCook === 'son' ? 'son' : 'anh',
      queueThreshold: whole(f.rotation?.queueThreshold, LIMITS.queueThreshold.min, LIMITS.queueThreshold.max, d.rotation.queueThreshold),
    },
    skill: { sonKitchen: Math.round(clamp(f.skill?.sonKitchen, LIMITS.sonKitchen.min, LIMITS.sonKitchen.max, d.skill.sonKitchen) * 20) / 20 },
    couple: f.couple !== false,
    weather: (WEATHER_IDS as readonly string[]).includes(f.weather) ? f.weather : 'clear',
    drinkScale: Math.round(clamp(f.drinkScale, LIMITS.drinkScale.min, LIMITS.drinkScale.max, d.drinkScale) * 10) / 10,
    seed: Math.abs(Math.trunc(Number.isFinite(f.seed) ? f.seed : d.seed)) % 2147483647,
    speed: SPEEDS.includes(f.speed as (typeof SPEEDS)[number]) ? f.speed : d.speed,
  };
}

/** A fresh seed that differs from the current one ("Seed mới"). Deterministic given a source of randomness. */
export function newSeed(current: number, random: () => number = Math.random): number {
  let next = current;
  for (let i = 0; i < 8 && next === current; i++) next = 1 + Math.floor(random() * 999999);
  return next === current ? current + 1 : next;
}

export const rehearsalDurationSec = (): number => PROFILE[PROFILE.length - 1].toMin * 60;

/** Form to sim inputs. The Son toggle also drops his break; a break toggled off is simply not scheduled. */
export function formToInputs(form: RehearsalForm): SimInputs {
  const f = sanitizeForm(form);
  const peakPerHour = f.arrivalsPer10Min * 6;
  const total = f.split.drive_thru + f.split.walk_up + f.split.dine_in;
  const split: Record<Channel, number> | null = total > 0 ? { drive_thru: f.split.drive_thru / total, walk_up: f.split.walk_up / total, dine_in: f.split.dine_in / total } : null;
  const scale = f.portions / DEFAULT_CLAYPOT;
  const base = DEFAULT_SIM_INPUTS.inventory;
  const breaks = (['anh', 'son'] as const)
    .filter((who) => f.breaks[who].on && (who === 'anh' || f.sonPresent))
    .map((who) => ({ staff: who, startSec: f.breaks[who].startMin * 60, durationSec: f.breaks[who].durationMin * 60 }));
  const profiles = staffProfilesFromContent();
  profiles.son = { ...profiles.son, skill: { ...profiles.son.skill, kitchen: f.skill.sonKitchen } };
  return {
    ...DEFAULT_SIM_INPUTS,
    staffProfiles: profiles,
    rotation: { ...DEFAULT_SIM_INPUTS.rotation, mode: f.rotation.mode, everySec: f.rotation.everyMin * 60, firstCook: f.rotation.firstCook, queueThreshold: f.rotation.queueThreshold },
    burnerCount: f.burners,
    sonPresent: f.sonPresent,
    crossCover: f.crossCover,
    breaks,
    laneCapacity: f.laneCapacity,
    arrivalRates: PROFILE.map((p) => ({ fromSec: p.fromMin * 60, toSec: p.toMin * 60, perHour: Math.round(peakPerHour * p.factor * 100) / 100 })),
    channelSplit: split,
    dishMix: menuDishMix(gameMenuItems),
    drinks: { ...DEFAULT_SIM_INPUTS.drinks, addOnScale: f.drinkScale },
    couple: { ...DEFAULT_SIM_INPUTS.couple, enabled: f.couple },
    quotedWindowSec: f.quotedWindowMin * 60,
    weather: f.weather === 'clear' ? DEFAULT_SIM_INPUTS.weather : { ...DEFAULT_SIM_INPUTS.weather, start: { id: f.weather, intensity: weatherContent.states[f.weather].defaultIntensity, tempF: weatherContent.states[f.weather].defaultTempF } },
    inventory: {
      baguettes: Math.max(1, Math.round(base.baguettes * scale)),
      claypotPortions: f.portions,
      porkPortions: Math.max(1, Math.round(base.porkPortions * scale)),
      drinkPortions: Math.max(1, Math.round(base.drinkPortions * scale)),
      chickenPortions: Math.max(1, Math.round(base.chickenPortions * scale)),
      noodlePortions: Math.max(1, Math.round(base.noodlePortions * scale)),
      barUnits: Math.max(1, Math.round(base.barUnits * scale)),
    },
  };
}

// ---------- recipe step editor ----------

/** Edits by dish ID then step index: only the two numbers the editor offers. */
export type RecipeEdits = Record<string, Record<number, { handsSec: number; stationSec: number }>>;

export function hasEdits(edits: RecipeEdits): boolean {
  return Object.values(edits).some((steps) => Object.keys(steps).length > 0);
}

/** Recipes with the edits laid over the shipped ones; the shipped object is never mutated. */
export function applyRecipeEdits(base: RecipesContent, edits: RecipeEdits): RecipesContent {
  const dishes: RecipesContent['dishes'] = {};
  for (const [id, recipe] of Object.entries(base.dishes)) {
    const e = edits[id];
    dishes[id] = {
      ...recipe,
      steps: recipe.steps.map((step, i) => {
        const edit = e?.[i];
        if (!edit) return { ...step };
        return {
          ...step,
          handsSec: whole(edit.handsSec, LIMITS.recipeSec.min, LIMITS.recipeSec.max, step.handsSec),
          stationSec: whole(edit.stationSec, LIMITS.recipeSec.min, LIMITS.recipeSec.max, step.stationSec),
        };
      }),
    };
  }
  return { ...base, dishes };
}

/** Sets one number of one step; a value equal to the shipped one removes the edit ("Khôi phục mặc định" per field). */
export function setRecipeValue(base: RecipesContent, edits: RecipeEdits, dishId: string, step: number, field: 'handsSec' | 'stationSec', value: number): RecipeEdits {
  const orig = base.dishes[dishId]?.steps[step];
  if (!orig) return edits;
  const current = edits[dishId]?.[step] ?? { handsSec: orig.handsSec, stationSec: orig.stationSec };
  const next = { ...current, [field]: whole(value, LIMITS.recipeSec.min, LIMITS.recipeSec.max, orig[field]) };
  const copy: RecipeEdits = { ...edits, [dishId]: { ...(edits[dishId] ?? {}) } };
  if (next.handsSec === orig.handsSec && next.stationSec === orig.stationSec) delete copy[dishId][step];
  else copy[dishId][step] = next;
  if (Object.keys(copy[dishId]).length === 0) delete copy[dishId];
  return copy;
}

/** "Khôi phục mặc định": no edits at all. */
export const resetRecipeEdits = (): RecipeEdits => ({});

/** Session phase of a rehearsal: the host closes the shop at the end of the rush; it is finished once the shop is empty. */
export function rehearsalPhase(snap: { now: number; open: boolean; guests: unknown[] }): 'running' | 'closing' | 'finished' {
  if (snap.now < rehearsalDurationSec()) return 'running';
  return snap.open || snap.guests.length > 0 ? 'closing' : 'finished';
}
