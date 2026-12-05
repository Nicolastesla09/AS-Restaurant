// Weather in the simulation (v6.1 3, 4). Pure: no clock, no fetch, no Math.random. `clear` is the identity, so the default run executes
// the same arithmetic as before. Live data only enters as a `set_weather` command mapped by `fromObservation`.
import type { Rng } from './rng.ts';
import type { Channel } from './types.ts';

export type WeatherId = 'clear' | 'hot' | 'cloudy' | 'light_rain' | 'monsoon' | 'dust' | 'cool' | 'snow';
export type SeasonId = 'summer_monsoon' | 'summer_dry' | 'winter' | 'spring';
export const WEATHER_IDS: readonly WeatherId[] = ['clear', 'hot', 'cloudy', 'light_rain', 'monsoon', 'dust', 'cool', 'snow'];
export const SEASON_IDS: readonly SeasonId[] = ['summer_monsoon', 'summer_dry', 'winter', 'spring'];
export const MENU_TAGS = ['iced', 'juice', 'hot_drink', 'soup', 'beer', 'hearty', 'light'] as const;
export type MenuTag = (typeof MENU_TAGS)[number];

/** A scheduled change (`atSec`: game-seconds since the run started). */
export interface WeatherPoint {
  atSec: number;
  id: WeatherId;
  intensity: number;
  tempF: number;
}

export interface WeatherInput {
  mode: 'fixed' | 'timeline' | 'seasonal';
  start: { id: WeatherId; intensity: number; tempF: number };
  timeline: WeatherPoint[];
  season: SeasonId | null;
  horizonSec: number;
  rampSec: number;
}

export interface WeatherObservation {
  code: number;
  tempF: number;
  windMph: number;
  humidity: number;
  source: 'live' | 'cached';
  /** Display only. */
  observedAt: string;
}

export type WeatherCommand =
  | { kind: 'fixed'; id: WeatherId; intensity?: number; tempF?: number; rampSec?: number }
  | { kind: 'live'; obs: WeatherObservation; rampSec?: number }
  | { kind: 'seasonal'; season: SeasonId; horizonSec?: number }
  | { kind: 'timeline'; points: WeatherPoint[] };

export const DEFAULT_WEATHER_INPUT: WeatherInput = {
  mode: 'fixed',
  start: { id: 'clear', intensity: 0, tempF: 85 },
  timeline: [],
  season: null,
  horizonSec: 7200,
  rampSec: 300,
};

// ---------- content ----------

export interface WeatherStateDef {
  vi: string;
  en: string;
  patio: 'open' | 'closed';
  /** What a player pick uses when it names no temperature or intensity. */
  defaultTempF: number;
  defaultIntensity: number;
  arrivalScale: number;
  channelScale: Record<Channel, number>;
  indoorShift: number;
  tagScale: Partial<Record<MenuTag, number>>;
  weightBy: Partial<Record<MenuTag, number>>;
  drinkChanceScale: number;
  /** Every this-many iced / juice / beer drinks served make one restock task; 0 = never. */
  restockEvery: number;
}
export interface SeasonSegment {
  id: WeatherId;
  at: [number, number];
  intensity: [number, number];
  tempF: [number, number];
  gate?: number;
}
export interface SeasonDef {
  vi: string;
  en: string;
  draws: number;
  rampSec: number;
  segments: SeasonSegment[];
}
export interface WeatherContent {
  version: number;
  states: Record<WeatherId, WeatherStateDef>;
  live: { hotF: number; hotOffF: number; coolF: number; coolOffF: number; dustWindMph: number; dustHumidityPct: number };
  wetness: { riseSec: number; fallSec: number; lightCap: number; monsoonCap: number; patioReopenBelow: number };
  rampSec: { player: number; live: number };
  seasons: Record<SeasonId, SeasonDef>;
}

// ---------- modifiers ----------

export interface WeatherMods {
  arrivalScale: number;
  channelScale: Record<Channel, number>;
  indoorShift: number;
  tagScale: Partial<Record<MenuTag, number>>;
  weightBy: Partial<Record<MenuTag, number>>;
  drinkChanceScale: number;
  restockEvery: number;
}

export const WEATHER_IDENTITY: WeatherMods = {
  arrivalScale: 1,
  channelScale: { drive_thru: 1, walk_up: 1, dine_in: 1 },
  indoorShift: 0,
  tagScale: {},
  weightBy: { hot_drink: 0 },
  drinkChanceScale: 1,
  restockEvery: 0,
};

export function modsFor(content: WeatherContent, id: WeatherId): WeatherMods {
  const s = content.states[id];
  return {
    arrivalScale: s.arrivalScale,
    channelScale: { ...s.channelScale },
    indoorShift: s.indoorShift,
    tagScale: { ...s.tagScale },
    weightBy: { ...s.weightBy },
    drinkChanceScale: s.drinkChanceScale,
    restockEvery: s.restockEvery,
  };
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** `a + (b - a) * t` for every number. `restockEvery` follows the destination from the middle of the ramp on. */
export function blendMods(a: WeatherMods, b: WeatherMods, t: number): WeatherMods {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const tags = (x: Partial<Record<MenuTag, number>>, y: Partial<Record<MenuTag, number>>, neutral: number) => {
    const out: Partial<Record<MenuTag, number>> = {};
    for (const k of MENU_TAGS) {
      if (x[k] === undefined && y[k] === undefined) continue;
      out[k] = lerp(x[k] ?? neutral, y[k] ?? neutral, t);
    }
    return out;
  };
  return {
    arrivalScale: lerp(a.arrivalScale, b.arrivalScale, t),
    channelScale: {
      drive_thru: lerp(a.channelScale.drive_thru, b.channelScale.drive_thru, t),
      walk_up: lerp(a.channelScale.walk_up, b.channelScale.walk_up, t),
      dine_in: lerp(a.channelScale.dine_in, b.channelScale.dine_in, t),
    },
    indoorShift: lerp(a.indoorShift, b.indoorShift, t),
    tagScale: tags(a.tagScale, b.tagScale, 1),
    weightBy: tags(a.weightBy, b.weightBy, 0),
    drinkChanceScale: lerp(a.drinkChanceScale, b.drinkChanceScale, t),
    restockEvery: t >= 0.5 ? b.restockEvery : a.restockEvery,
  };
}

/** True when every modifier is neutral (the helpers then return their input unchanged). */
export function isIdentity(m: WeatherMods): boolean {
  if (m.arrivalScale !== 1 || m.indoorShift !== 0 || m.drinkChanceScale !== 1 || m.restockEvery !== 0) return false;
  if (m.channelScale.drive_thru !== 1 || m.channelScale.walk_up !== 1 || m.channelScale.dine_in !== 1) return false;
  for (const k of MENU_TAGS) if (m.tagScale[k] !== undefined && m.tagScale[k] !== 1) return false;
  for (const k of MENU_TAGS) if (m.weightBy[k] !== undefined && m.weightBy[k] !== 0) return false;
  return true;
}

// ---------- the current weather ----------

export interface WeatherLook {
  id: WeatherId;
  intensity: number;
  tempF: number;
}
export interface WeatherRun {
  /** Where the current ramp started from (null: no change yet). */
  from: WeatherLook | null;
  to: WeatherLook;
  /** Game-second the ramp started and its length. */
  rampStart: number;
  rampSec: number;
}

/** The ramp position 0..1 at `now`. */
export function rampProgress(run: WeatherRun, now: number): number {
  if (run.from === null || run.rampSec <= 0) return 1;
  return Math.min(1, Math.max(0, (now - run.rampStart) / run.rampSec));
}

/** Current id (the destination once a ramp passes its middle, the source before), the source and the progress. */
export function currentWeather(run: WeatherRun, now: number): { id: WeatherId; from: WeatherId | null; t: number; intensity: number; tempF: number } {
  const t = rampProgress(run, now);
  const intensity = run.from ? lerp(run.from.intensity, run.to.intensity, t) : run.to.intensity;
  const tempF = run.from ? Math.round(lerp(run.from.tempF, run.to.tempF, t)) : run.to.tempF;
  return { id: run.to.id, from: run.from && t < 1 ? run.from.id : null, t, intensity: Math.round(intensity * 100) / 100, tempF };
}

/** Wetness 0..1: up while it rains, down otherwise (v6.1 4.7). */
export function wetnessStep(wetness: number, state: WeatherId, dtSec: number, cfg: WeatherContent['wetness']): number {
  if (state === 'light_rain') return wetness < cfg.lightCap ? Math.min(cfg.lightCap, wetness + dtSec / cfg.riseSec) : Math.max(cfg.lightCap, wetness - dtSec / cfg.fallSec);
  if (state === 'monsoon') return Math.min(cfg.monsoonCap, wetness + dtSec / cfg.riseSec);
  return Math.max(0, wetness - dtSec / cfg.fallSec);
}

// ---------- live observation (v6.1 3.3) ----------

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const r2 = (x: number) => Math.round(x * 100) / 100;

/** Maps an open-meteo observation to a state, first rule wins. `prev` gives the hot / cool hysteresis. */
export function fromObservation(obs: Pick<WeatherObservation, 'code' | 'tempF' | 'windMph' | 'humidity'>, prev: WeatherId, cfg: WeatherContent['live']): { id: WeatherId; intensity: number } {
  const { code, tempF, windMph, humidity } = obs;
  const out = (id: WeatherId, intensity: number) => ({ id, intensity: r2(intensity) });
  if (code === 95) return out('monsoon', 0.8);
  if (code === 96 || code === 99) return out('monsoon', 1);
  if (code === 65 || code === 82 || ((code === 63 || code === 81) && windMph >= 20)) return out('monsoon', 0.7);
  if (code === 61) return out('light_rain', 0.4);
  if (code === 63) return out('light_rain', 0.6);
  if (code === 80) return out('light_rain', 0.4);
  if (code === 81) return out('light_rain', 0.6);
  if (code === 51) return out('light_rain', 0.2);
  if (code === 53 || code === 56) return out('light_rain', 0.3);
  if (code === 55 || code === 57) return out('light_rain', 0.4);
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return out('snow', code === 75 || code === 86 ? 0.9 : code === 73 || code === 77 ? 0.6 : 0.4);
  if (code === 66 || code === 67) return out('light_rain', 0.5);
  if (code < 51 && windMph >= cfg.dustWindMph && humidity <= cfg.dustHumidityPct) return out('dust', clamp((windMph - 25) / 20, 0.3, 1));
  if (code === 45 || code === 48) return out('cloudy', 0.8);
  if (code <= 3 && tempF >= (prev === 'hot' ? cfg.hotOffF : cfg.hotF)) return out('hot', clamp((tempF - 95) / 20, 0.3, 1));
  if (code <= 3 && tempF <= (prev === 'cool' ? cfg.coolOffF : cfg.coolF)) return out('cool', clamp((65 - tempF) / 20, 0.3, 1));
  if (code === 3) return out('cloudy', 0.8);
  if (code === 2) return out('cloudy', 0.4);
  return out('clear', 0);
}

// ---------- seasons (v6.1 3.2) ----------

/**
 * Turns a template into points over `horizonSec`. Consumes exactly `template.draws` numbers from `rng`, whatever is gated off:
 * three per segment (start jitter, intensity, gate). The first segment always starts at 0.
 */
export function seasonalTimeline(template: SeasonDef, rng: Rng, nowSec: number, horizonSec: number): WeatherPoint[] {
  const out: WeatherPoint[] = [];
  template.segments.forEach((seg, i) => {
    const uStart = rng.next();
    const uInt = rng.next();
    const uGate = rng.next();
    if (seg.gate !== undefined && !(uGate < seg.gate)) return;
    const frac = i === 0 ? 0 : lerp(seg.at[0], seg.at[1], uStart);
    out.push({
      atSec: nowSec + Math.round(horizonSec * frac),
      id: seg.id,
      intensity: r2(lerp(seg.intensity[0], seg.intensity[1], uInt)),
      tempF: Math.round(lerp(seg.tempF[0], seg.tempF[1], uInt)),
    });
  });
  return out.sort((a, b) => a.atSec - b.atSec);
}

/** Weights of one menu item under the weather: tag scales multiply a base weight; a zero base uses `weightBy` of its tags. */
export function weatherWeight(base: number, alt: number, tags: readonly MenuTag[], mods: WeatherMods | null): number {
  if (mods === null) return base;
  let scale = 1;
  let by: number | null = null;
  for (const t of tags) {
    const s = mods.tagScale[t];
    if (s !== undefined) scale *= s;
    const w = mods.weightBy[t];
    if (w !== undefined) by = by === null ? w : by * w;
  }
  if (base > 0) return base * scale;
  return alt > 0 && by !== null ? alt * by : 0;
}
