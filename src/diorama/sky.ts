// Day and night (plan 7.3, spec/tasks/M6.md step 7). The sun comes from suncalc at the configured latitude and longitude
// and the sim's game time in America/Phoenix (UTC-7 all year, no daylight saving). Pure functions first, then the three.js
// controller that moves the sun, tints the sky gradient and fades the lights.
import * as SunCalcNs from 'suncalc';
import { Color, DataTexture, DirectionalLight, HemisphereLight, LinearFilter, RGBAFormat, SRGBColorSpace, type PointLight, type Scene } from 'three';
import { PHOENIX_UTC_OFFSET_SEC } from '../sim/clock.ts';
import { PALETTE } from './materials/toon.ts';

type SunCalcApi = { getPosition(date: Date, lat: number, lng: number): { altitude: number; azimuth: number }; getTimes(date: Date, lat: number, lng: number): { sunrise: Date; sunset: Date } };
const SunCalc: SunCalcApi = ((SunCalcNs as unknown as { default?: SunCalcApi }).default ?? (SunCalcNs as unknown as SunCalcApi));

/** Calendar date in Phoenix local time. */
export interface PhoenixDate {
  year: number;
  /** 1-12 */
  month: number;
  day: number;
}

const rad2deg = (r: number) => (r * 180) / Math.PI;
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** The UTC instant of a Phoenix local second-of-day (may exceed 86400 for times after midnight). Fixed UTC-7: no DST. */
export function phoenixToUtcMs(date: PhoenixDate, secOfDay: number): number {
  return Date.UTC(date.year, date.month - 1, date.day) + (secOfDay - PHOENIX_UTC_OFFSET_SEC) * 1000;
}

export interface SunState {
  /** Degrees above the horizon (negative at night). */
  altitudeDeg: number;
  /** Compass bearing in degrees, 0 = north, 90 = east. */
  bearingDeg: number;
  /** Unit vector from the ground toward the sun in three space (north is -Z, east +X, up +Y). */
  direction: [number, number, number];
  /** 1 in full daylight, 0 once the sun is well below the horizon. */
  daylight: number;
  /** 0 in the day, 1 at night: how far the neon, string lights and head lamps are on. */
  lights: number;
}

/** Sun position and light amounts for a game time. `rotationDeg` is the scene's rotation against north (scene.config.json). */
export function sunStateAt(lat: number, lon: number, date: PhoenixDate, secOfDay: number, rotationDeg = 0): SunState {
  const pos = SunCalc.getPosition(new Date(phoenixToUtcMs(date, secOfDay)), lat, lon);
  const altitudeDeg = rad2deg(pos.altitude);
  // suncalc measures azimuth from the south toward the west
  const bearingDeg = (((rad2deg(pos.azimuth) + 180 - rotationDeg) % 360) + 360) % 360;
  const b = (bearingDeg * Math.PI) / 180;
  const cosAlt = Math.cos(pos.altitude);
  return {
    altitudeDeg,
    bearingDeg,
    direction: [Math.sin(b) * cosAlt, Math.sin(pos.altitude), -Math.cos(b) * cosAlt],
    daylight: smooth(-6, 14, altitudeDeg),
    lights: 1 - smooth(-6, 4, altitudeDeg),
  };
}

/** Sunrise and sunset as Phoenix local seconds of the day (for tests and the camera ease). */
export function sunTimesLocalSec(lat: number, lon: number, date: PhoenixDate): { sunrise: number; sunset: number } {
  // suncalc takes the date at local noon to pick the right day; Phoenix noon is 19:00 UTC
  const t = SunCalc.getTimes(new Date(phoenixToUtcMs(date, 12 * 3600)), lat, lon);
  const toLocal = (d: Date) => Math.round((d.getTime() - Date.UTC(date.year, date.month - 1, date.day)) / 1000 + PHOENIX_UTC_OFFSET_SEC);
  return { sunrise: toLocal(t.sunrise), sunset: toLocal(t.sunset) };
}

/** Local seconds at which the evening golden hour starts (sun about 10 degrees up), searched minute by minute after noon. */
export function goldenHourStartSec(lat: number, lon: number, date: PhoenixDate, rotationDeg = 0): number | null {
  for (let s = 12 * 3600; s < 23 * 3600; s += 60) {
    if (sunStateAt(lat, lon, date, s, rotationDeg).altitudeDeg <= 10) return s;
  }
  return null;
}

export interface SkyLook {
  top: string;
  horizon: string;
  sunColor: string;
  sunIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  castShadow: boolean;
}

const lerpHex = (a: string, b: string, t: number) => new Color(a).lerp(new Color(b), clamp01(t));

/** The weather's pull on the sky (v6.1 5.2): a colour the sky and fill light move toward, and how much of the sun is left. */
export interface SkyTint {
  color: string;
  /** 0..1 how far the sky and fill light move toward `color`. */
  amount: number;
  /** Multiplier of the sun's intensity (shadows soften as it drops). */
  sun: number;
}

/** Sky gradient, sun and ambient light for a sun altitude: warm day, orange and violet dusk, Night ink night. */
export function skyLookFor(sun: Pick<SunState, 'altitudeDeg'>, tint?: SkyTint | null): SkyLook {
  const alt = sun.altitudeDeg;
  const day = smooth(6, 26, alt);
  const dusk = smooth(-9, 0, alt) * (1 - smooth(6, 26, alt)); // peaks near the horizon
  const night = 1 - smooth(-9, 0, alt);
  const top = new Color(PALETTE.nightInk);
  const horizon = new Color('#3A3050');
  // blend dusk then day over the night colours
  top.lerp(new Color(PALETTE.skyDusk2), clamp01(dusk * 1.4)).lerp(new Color('#F6E3C2'), day);
  horizon.lerp(new Color(PALETTE.skyDusk1), clamp01(dusk * 1.4)).lerp(new Color(PALETTE.cream), day);
  const sunColor = lerpHex('#9FB0FF', '#FFB36B', 1 - night).lerp(new Color('#FFF1D6'), day);
  const sunIntensity = night > 0.5 ? 0.75 : 0.75 + (2.4 - 0.75) * smooth(-4, 22, alt);
  const hemiSky = lerpHex('#8C92D6', PALETTE.skyDusk1, 1 - night).lerp(new Color(PALETTE.cream), day);
  const hemiGround = lerpHex('#4B4670', PALETTE.skyDusk2, 1 - night).lerp(new Color(PALETTE.adobe), day);
  let sunK = 1;
  if (tint && tint.amount > 0) {
    // a night stays a night: the tint acts in the day and the dusk only
    const k = clamp01(tint.amount) * (1 - night * 0.85);
    const c = new Color(tint.color);
    top.lerp(c, k);
    horizon.lerp(c, k);
    hemiSky.lerp(c, k * 0.6);
    hemiGround.lerp(c, k * 0.3);
    sunColor.lerp(c, k * 0.5);
    sunK = 1 + (clamp01(tint.sun) - 1) * (1 - night);
  }
  return {
    top: `#${top.getHexString()}`,
    horizon: `#${horizon.getHexString()}`,
    sunColor: `#${sunColor.getHexString()}`,
    sunIntensity: sunIntensity * sunK,
    hemiSky: `#${hemiSky.getHexString()}`,
    hemiGround: `#${hemiGround.getHexString()}`,
    hemiIntensity: 0.95 + 0.2 * smooth(-4, 22, alt),
    castShadow: alt > 2,
  };
}

/** Today in Phoenix, read once from the wall clock (the game has no calendar of its own). */
export function phoenixToday(nowMs: number): PhoenixDate {
  const d = new Date(nowMs + PHOENIX_UTC_OFFSET_SEC * 1000);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
}

/** Moves the game date forward by whole days (for a game clock that passes midnight). */
export function addDays(date: PhoenixDate, days: number): PhoenixDate {
  const d = new Date(Date.UTC(date.year, date.month - 1, date.day + days));
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
}

export interface SkyOptions {
  scene: Scene;
  sun: DirectionalLight;
  hemi: HemisphereLight;
  /** Ground point the sun's shadow camera is centred on. */
  center: { x: number; z: number };
  lat: number;
  lon: number;
  rotationDeg: number;
  date: PhoenixDate;
  /** Warm point lights placed at LIGHT_* markers; their intensity follows the night amount. */
  lamps?: readonly PointLight[];
  /** Called with the night amount (0-1) whenever the sky changes: drives glow materials. */
  onLights?(lights: number): void;
  /** Called with the sky's look and the sun state whenever the sky changes: drives things that fade into the horizon (the far skyline). */
  onLook?(look: SkyLook, state: SunState): void;
}

export interface Sky {
  /** Sets the game time as Phoenix local seconds since the start of `date` (may exceed 86400). Returns the new sun state. */
  setLocalSec(sec: number): SunState;
  readonly state: SunState;
  /** The weather's tint (null = none, the look is then exactly the clear one). Re-lights at the current time. */
  setTint(tint: SkyTint | null): void;
  dispose(): void;
}

const GRADIENT_ROWS = 64;

/** A 1 x N vertical gradient texture used as the scene background (screen space, so it never needs a skybox). */
function makeGradient(): DataTexture {
  const data = new Uint8Array(GRADIENT_ROWS * 4);
  const tex = new DataTexture(data, 1, GRADIENT_ROWS, RGBAFormat);
  tex.colorSpace = SRGBColorSpace;
  tex.magFilter = LinearFilter;
  tex.minFilter = LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

export function createSky(opts: SkyOptions): Sky {
  const gradient = makeGradient();
  opts.scene.background = gradient;
  const top = new Color();
  const hor = new Color();
  const px = new Color();
  const writeGradient = (look: SkyLook) => {
    top.set(look.top);
    hor.set(look.horizon);
    const data = gradient.image.data as Uint8Array;
    for (let i = 0; i < GRADIENT_ROWS; i++) {
      // row 0 is the bottom of the screen in texture space: horizon colour at the bottom, sky colour at the top
      px.copy(hor).lerp(top, i / (GRADIENT_ROWS - 1));
      const c = px.clone().convertLinearToSRGB();
      data[i * 4] = Math.round(c.r * 255);
      data[i * 4 + 1] = Math.round(c.g * 255);
      data[i * 4 + 2] = Math.round(c.b * 255);
      data[i * 4 + 3] = 255;
    }
    gradient.needsUpdate = true;
  };
  let state = sunStateAt(opts.lat, opts.lon, opts.date, 12 * 3600, opts.rotationDeg);
  let tint: SkyTint | null = null;
  let lastSec = 12 * 3600;
  const sky: Sky = {
    get state() {
      return state;
    },
    setLocalSec(sec) {
      lastSec = sec;
      state = sunStateAt(opts.lat, opts.lon, opts.date, sec, opts.rotationDeg);
      const look = skyLookFor(state, tint);
      writeGradient(look);
      // keep the light from dropping under 12 degrees so the shadow frustum stays tight; a moon light takes over at night
      const dir = state.altitudeDeg > 2 ? state.direction : [-0.45, 0.72, 0.52];
      const k = state.altitudeDeg > 2 && state.altitudeDeg < 12 ? 12 : 0;
      const lift = k ? Math.sin((k * Math.PI) / 180) : dir[1];
      const horiz = Math.hypot(dir[0], dir[2]) || 1;
      const hs = k ? Math.cos((k * Math.PI) / 180) / horiz : 1;
      opts.sun.position.set(opts.center.x + dir[0] * hs * 200, lift * 200, opts.center.z + dir[2] * hs * 200);
      opts.sun.color.set(look.sunColor);
      opts.sun.intensity = look.sunIntensity;
      opts.sun.castShadow = look.castShadow;
      opts.hemi.color.set(look.hemiSky);
      opts.hemi.groundColor.set(look.hemiGround);
      opts.hemi.intensity = look.hemiIntensity;
      for (const lamp of opts.lamps ?? []) lamp.intensity = 14 * state.lights;
      opts.onLights?.(state.lights);
      opts.onLook?.(look, state);
      return state;
    },
    setTint(next) {
      tint = next;
      this.setLocalSec(lastSec);
    },
    dispose() {
      if (opts.scene.background === gradient) opts.scene.background = null;
      gradient.dispose();
    },
  };
  return sky;
}
