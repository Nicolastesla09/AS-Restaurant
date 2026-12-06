// What the scene draws for the sim's weather (v6.1 5, 10): one pure function from the snapshot weather, the tier and the player's
// motion and flash choices to plain numbers. Clear weather returns the identity look, so clear frames stay as they were.
import type { SnapshotWeather } from '../../sim/types.ts';
import type { WeatherId } from '../../sim/weather.ts';
import type { QualitySettings } from '../quality.ts';
import type { SkyTint } from '../sky.ts';
import { skyTintFor } from '../weatherLook.ts';

/** The most flakes one snow mesh holds. */
export const SNOW_FLAKE_CAP = 1500;

export type FlashMode = 'soft' | 'full' | 'off';

export interface WeatherLook {
  sky: SkyTint | null;
  /** Rain streaks drawn (0 = the rain mesh is hidden). */
  rainCount: number;
  /** Metres a drop leans sideways over its fall. */
  rainSlant: number;
  /** 0..1 opacity of the wet-ground sheet and its puddle sheen. */
  wet: number;
  /** A haze laid over the picture (dust, cool morning, fine rain); opacity 0 hides it. */
  veil: { color: string; opacity: number };
  /** Lightning is possible now and in which mode. */
  lightning: FlashMode;
  /** Snowflakes drawn (0 = hidden) and the cover the ground and roofs ease toward (0..1). */
  snowCount: number;
  snowCover: number;
  /** Audio beds, 0..1. */
  bed: { rain: number; wind: number; dust: number; heat: number };
}

export const CLEAR_LOOK: WeatherLook = { sky: null, snowCount: 0, snowCover: 0, rainCount: 0, rainSlant: 0, wet: 0, veil: { color: '#FFFFFF', opacity: 0 }, lightning: 'off', bed: { rain: 0, wind: 0, dust: 0, heat: 0 } };

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** How much of each effect a state has at full intensity. */
const STATE: Record<WeatherId, { rain: number; slant: number; veil: string; veilOp: number; wind: number; dust: number; heat: number; storm: boolean; snow: number }> = {
  clear: { rain: 0, slant: 0, veil: '#FFFFFF', veilOp: 0, wind: 0, dust: 0, heat: 0, storm: false, snow: 0 },
  hot: { rain: 0, slant: 0, veil: '#FFE9B8', veilOp: 0.06, wind: 0.1, dust: 0, heat: 1, storm: false, snow: 0 },
  cloudy: { rain: 0, slant: 0, veil: '#FFFFFF', veilOp: 0, wind: 0.3, dust: 0, heat: 0, storm: false, snow: 0 },
  light_rain: { rain: 0.4, slant: 0.4, veil: '#9AA3B0', veilOp: 0.1, wind: 0.2, dust: 0, heat: 0, storm: false, snow: 0 },
  monsoon: { rain: 1, slant: 2.2, veil: '#4A4F66', veilOp: 0.14, wind: 0.8, dust: 0, heat: 0, storm: true, snow: 0 },
  dust: { rain: 0, slant: 0, veil: '#C99A5B', veilOp: 0.38, wind: 1, dust: 1, heat: 0, storm: false, snow: 0 },
  cool: { rain: 0, slant: 0, veil: '#DDE9F2', veilOp: 0.12, wind: 0.2, dust: 0, heat: 0, storm: false, snow: 0 },
  snow: { rain: 0, slant: 0, veil: '#E6EEF7', veilOp: 0.16, wind: 0.35, dust: 0, heat: 0, storm: false, snow: 1 },
};

export type WeatherTier = Pick<QualitySettings, 'weatherFx' | 'rainDrops'>;

/** The look for this weather. During a ramp the numbers blend between the two states by the ramp progress. */
export function weatherLook(w: Pick<SnapshotWeather, 'id' | 'from' | 't' | 'intensity' | 'wetness'>, tier: WeatherTier, reduced: boolean, flashes: FlashMode): WeatherLook {
  const to = STATE[w.id];
  const from = w.from && w.t < 1 ? STATE[w.from] : null;
  const t = clamp01(w.t);
  const i = clamp01(w.intensity);
  const mix = (a: (s: (typeof STATE)[WeatherId]) => number, scale: (s: (typeof STATE)[WeatherId]) => number) => (from ? lerp(a(from) * scale(from), a(to) * scale(to), t) : a(to) * scale(to));
  const full = (s: (typeof STATE)[WeatherId]) => (s === to ? i : 0.8);
  const rain = mix((s) => s.rain, full);
  const veilOp = mix((s) => s.veilOp, full);
  const veilFrom = from && t < 0.5 ? from.veil : to.veil;
  const wet = clamp01(w.wetness);
  const fx = tier.weatherFx;
  const out: WeatherLook = {
    sky: skyTintFor(w),
    rainCount: reduced || fx === 'min' ? 0 : Math.round(tier.rainDrops * clamp01(rain)),
    snowCount: reduced || fx === 'min' ? 0 : Math.min(SNOW_FLAKE_CAP, Math.round(tier.rainDrops * 1.5 * clamp01(mix((s) => s.snow, full)))),
    snowCover: clamp01(mix((s) => s.snow, full) * 1.25),
    rainSlant: mix((s) => s.slant, () => 1),
    wet: fx === 'min' ? 0 : wet * 0.32,
    veil: { color: veilFrom, opacity: Math.round(veilOp * 1000) / 1000 },
    lightning: reduced || fx === 'min' ? 'off' : to.storm ? flashes : 'off',
    bed: {
      rain: clamp01(rain),
      wind: clamp01(mix((s) => s.wind, full)),
      dust: clamp01(mix((s) => s.dust, full)),
      heat: clamp01(mix((s) => s.heat, full)),
    },
  };
  if (!out.sky && out.snowCover === 0 && out.snowCount === 0 && out.rainCount === 0 && out.wet === 0 && out.veil.opacity === 0 && out.bed.wind === 0 && out.bed.heat === 0) return CLEAR_LOOK;
  return out;
}
