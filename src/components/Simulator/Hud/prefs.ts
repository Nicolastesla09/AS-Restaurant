// Per-device HUD preferences (name tags, sound, quality). Stored in localStorage when it is available; the HUD works
// without it (private windows, blocked storage).
export type QualityPref = 'auto' | 'saver' | 'low' | 'medium' | 'high';
import type { NameMode } from '../../../diorama/labels.ts';
import type { RoleId } from '../../../sim/types.ts';
import { SEASON_IDS, WEATHER_IDS, type SeasonId, type WeatherId } from '../../../sim/weather.ts';
export type { NameMode };
export const ASSIST_CHOICES = [30, 60, 90, 180] as const;

export interface Prefs {
  /** Who gets a name and role label: everyone, only the staff, or nobody (the played character always keeps one). */
  nameMode: NameMode;
  /** Seconds an idle played character waits before the AI helps (30, 60, 90 or 180). */
  assistSec: number;
  /** Sound is allowed; it still stays silent until the first tap on the page. */
  soundOn: boolean;
  /** 0 to 1. */
  volume: number;
  quality: QualityPref;
  /** Phone mode (v6 11.2): null = not asked yet on this device. */
  phoneMode: 'on' | 'off' | null;
  /** Story guidance (v6 6.4): auto = story hints plus help when stuck, story = objective hints only, stuck = only when idle or confused, off = none. */
  guidance: 'auto' | 'story' | 'stuck' | 'off';
  /** Finished story objective ids per role (v6 6.7); nothing else about a story is stored. Cleared by Chơi lại cốt truyện. */
  storyDone: Partial<Record<RoleId, string[]>>;
  /** Weather of the story shop (v6.1 7.3): live Phoenix data, clear, a season day or a picked look. */
  weatherMode: 'clear' | 'live' | 'seasonal' | 'pick';
  weatherPick: WeatherId;
  weatherSeason: SeasonId;
  tempUnit: 'auto' | 'C' | 'F';
  /** Lightning flashes: soft (default), full or off; reduced motion forces off. */
  flashes: 'soft' | 'full' | 'off';
}

export const DEFAULT_PREFS: Prefs = { nameMode: 'all', assistSec: 90, soundOn: true, volume: 0.6, quality: 'auto', phoneMode: null, guidance: 'auto', storyDone: {}, weatherMode: 'live', weatherPick: 'clear', weatherSeason: 'summer_monsoon', tempUnit: 'auto', flashes: 'soft' };
export const PREFS_KEY = 'mini_phoenix_prefs_v1';

const ROLES: readonly RoleId[] = ['cook', 'cashier', 'owner', 'guest_walk', 'guest_car'];
function sanitizeStoryDone(raw: unknown): Prefs['storyDone'] {
  const out: Prefs['storyDone'] = {};
  if (typeof raw !== 'object' || raw === null) return out;
  for (const role of ROLES) {
    const v = (raw as Record<string, unknown>)[role];
    if (Array.isArray(v)) out[role] = v.filter((x): x is string => typeof x === 'string' && x.length <= 40).slice(0, 40);
  }
  return out;
}

export function sanitizePrefs(raw: unknown): Prefs {
  const o = (typeof raw === 'object' && raw !== null ? raw : {}) as Partial<Record<keyof Prefs | 'nameTags', unknown>>;
  const quality = o.quality === 'saver' || o.quality === 'low' || o.quality === 'medium' || o.quality === 'high' || o.quality === 'auto' ? o.quality : DEFAULT_PREFS.quality;
  const volume = typeof o.volume === 'number' && Number.isFinite(o.volume) ? Math.min(1, Math.max(0, o.volume)) : DEFAULT_PREFS.volume;
  return {
    nameMode:
      o.nameMode === 'all' || o.nameMode === 'staff' || o.nameMode === 'off'
        ? o.nameMode
        : o.nameTags === false // the v4 on/off switch
          ? 'off'
          : DEFAULT_PREFS.nameMode,
    assistSec: typeof o.assistSec === 'number' && (ASSIST_CHOICES as readonly number[]).includes(o.assistSec) ? o.assistSec : DEFAULT_PREFS.assistSec,
    soundOn: typeof o.soundOn === 'boolean' ? o.soundOn : DEFAULT_PREFS.soundOn,
    volume,
    quality,
    phoneMode: o.phoneMode === 'on' || o.phoneMode === 'off' ? o.phoneMode : null,
    guidance: o.guidance === 'story' || o.guidance === 'stuck' || o.guidance === 'off' ? o.guidance : 'auto',
    storyDone: sanitizeStoryDone(o.storyDone),
    weatherMode: o.weatherMode === 'clear' || o.weatherMode === 'seasonal' || o.weatherMode === 'pick' || o.weatherMode === 'live' ? o.weatherMode : DEFAULT_PREFS.weatherMode,
    weatherPick: (WEATHER_IDS as readonly unknown[]).includes(o.weatherPick) ? (o.weatherPick as WeatherId) : DEFAULT_PREFS.weatherPick,
    weatherSeason: (SEASON_IDS as readonly unknown[]).includes(o.weatherSeason) ? (o.weatherSeason as SeasonId) : DEFAULT_PREFS.weatherSeason,
    tempUnit: o.tempUnit === 'C' || o.tempUnit === 'F' ? o.tempUnit : 'auto',
    flashes: o.flashes === 'full' || o.flashes === 'off' ? o.flashes : 'soft',
  };
}

export function loadPrefs(storage: Pick<Storage, 'getItem'> | null = safeStorage()): Prefs {
  try {
    const raw = storage?.getItem(PREFS_KEY);
    return sanitizePrefs(raw ? JSON.parse(raw) : null);
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function savePrefs(prefs: Prefs, storage: Pick<Storage, 'setItem'> | null = safeStorage()): void {
  try {
    storage?.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // storage is best effort
  }
}

function safeStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}
