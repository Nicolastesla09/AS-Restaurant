// Per-device HUD preferences (name tags, sound, quality). Stored in localStorage when it is available; the HUD works
// without it (private windows, blocked storage).
export type QualityPref = 'auto' | 'low' | 'medium' | 'high';

export interface Prefs {
  nameTags: boolean;
  /** Sound is allowed; it still stays silent until the first tap on the page. */
  soundOn: boolean;
  /** 0 to 1. */
  volume: number;
  quality: QualityPref;
}

export const DEFAULT_PREFS: Prefs = { nameTags: true, soundOn: true, volume: 0.6, quality: 'auto' };
export const PREFS_KEY = 'mini_phoenix_prefs_v1';

export function sanitizePrefs(raw: unknown): Prefs {
  const o = (typeof raw === 'object' && raw !== null ? raw : {}) as Partial<Record<keyof Prefs, unknown>>;
  const quality = o.quality === 'low' || o.quality === 'medium' || o.quality === 'high' || o.quality === 'auto' ? o.quality : DEFAULT_PREFS.quality;
  const volume = typeof o.volume === 'number' && Number.isFinite(o.volume) ? Math.min(1, Math.max(0, o.volume)) : DEFAULT_PREFS.volume;
  return {
    nameTags: typeof o.nameTags === 'boolean' ? o.nameTags : DEFAULT_PREFS.nameTags,
    soundOn: typeof o.soundOn === 'boolean' ? o.soundOn : DEFAULT_PREFS.soundOn,
    volume,
    quality,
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
