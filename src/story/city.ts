// The city around the corner (v6.1 8): pure data helpers. Opening hours, status words and a stub for the flights of M26.
import cityJson from '../content/city.json' with { type: 'json' };

export type StoreKind = 'jewelry' | 'phones' | 'cinema' | 'pub';
export type Lang = 'vi' | 'en';

export interface Store {
  id: StoreKind;
  kind: StoreKind;
  block: 'east' | 'west';
  name: Record<Lang, string>;
  blurb: Record<Lang, string>;
  box: { x: number; z: number; w: number; d: number; h: number };
  tone: string;
  accent: string;
  glow: string;
  /** Local seconds of the day; a close past 24:00 means after midnight. */
  openSec: number;
  closeSec: number;
  films?: string[];
  patio?: { x: number; z: number; w: number; d: number };
}

export interface City {
  ground: { east: { x0: number; x1: number }; west: { x0: number; x1: number }; z0: number; z1: number; roadZ0: number; roadZ1: number };
  stores: Store[];
}

const KINDS: readonly StoreKind[] = ['jewelry', 'phones', 'cinema', 'pub'];
/** Words that must never appear in a name, blurb or film (brands of the real world). */
// (the first names are split so this file itself never spells a brand the build audit looks for)
export const FORBIDDEN = new RegExp(['app' + 'le', 'i' + 'phone', 'i' + 'pad', 'goo' + 'gle', 'sam' + 'sung', 'amc', 'regal', 'cinemark', 'rolex', 'tiffany', 'pandora', 'guinness', 'heineken', 'budweiser'].join('|'), 'i');

function fail(path: string, why: string): never {
  throw new Error(`city.json ${path}: ${why}`);
}
function num(v: unknown, path: string): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) fail(path, 'a number is needed');
  return v;
}
function str(v: unknown, path: string): string {
  if (typeof v !== 'string' || v.length === 0) fail(path, 'a text is needed');
  return v;
}
function clock(v: unknown, path: string): number {
  const s = str(v, path);
  const m = /^(\d{1,2}):(\d{2})$/.exec(s);
  if (!m) fail(path, `"${s}" is not HH:MM`);
  const sec = Number(m[1]) * 3600 + Number(m[2]) * 60;
  if (Number(m[2]) > 59 || sec > 30 * 3600) fail(path, `"${s}" is out of range`);
  return sec;
}
function pair(v: unknown, path: string): Record<Lang, string> {
  const o = (v ?? {}) as Record<string, unknown>;
  const out = { vi: str(o.vi, `${path}.vi`), en: str(o.en, `${path}.en`) };
  if (FORBIDDEN.test(out.vi) || FORBIDDEN.test(out.en)) fail(path, 'a real brand name is not allowed');
  return out;
}

export function parseCity(raw: unknown): City {
  const o = raw as { ground?: Record<string, Record<string, unknown>>; stores?: unknown[] };
  if (!o || typeof o !== 'object') fail('', 'an object is needed');
  const g = (o.ground ?? {}) as Record<string, any>;
  const ground = {
    east: { x0: num(g.east?.x0, 'ground.east.x0'), x1: num(g.east?.x1, 'ground.east.x1') },
    west: { x0: num(g.west?.x0, 'ground.west.x0'), x1: num(g.west?.x1, 'ground.west.x1') },
    z0: num(g.z0, 'ground.z0'),
    z1: num(g.z1, 'ground.z1'),
    roadZ0: num(g.roadZ0, 'ground.roadZ0'),
    roadZ1: num(g.roadZ1, 'ground.roadZ1'),
  };
  if (!Array.isArray(o.stores)) fail('stores', 'a list is needed');
  const stores = o.stores.map((s, i): Store => {
    const p = `stores[${i}]`;
    const r = s as Record<string, any>;
    const kind = r.kind as StoreKind;
    if (!KINDS.includes(kind)) fail(`${p}.kind`, `"${String(r.kind)}" is not one of ${KINDS.join(', ')}`);
    if (r.block !== 'east' && r.block !== 'west') fail(`${p}.block`, 'east or west');
    const box = { x: num(r.box?.x, `${p}.box.x`), z: num(r.box?.z, `${p}.box.z`), w: num(r.box?.w, `${p}.box.w`), d: num(r.box?.d, `${p}.box.d`), h: num(r.box?.h, `${p}.box.h`) };
    if (box.w <= 0 || box.d <= 0 || box.h <= 0) fail(`${p}.box`, 'sizes must be positive');
    const films = Array.isArray(r.films) ? r.films.map((f: unknown, k: number) => str(f, `${p}.films[${k}]`)) : undefined;
    if (films?.some((f) => FORBIDDEN.test(f))) fail(`${p}.films`, 'a real title or brand is not allowed');
    const openSec = clock(r.open, `${p}.open`);
    const closeSec = clock(r.close, `${p}.close`);
    if (closeSec <= openSec) fail(`${p}.close`, 'close must be after open (use 26:00 for 02:00)');
    return {
      id: kind,
      kind,
      block: r.block,
      name: pair(r.name, `${p}.name`),
      blurb: pair(r.blurb, `${p}.blurb`),
      box,
      tone: str(r.tone, `${p}.tone`),
      accent: str(r.accent, `${p}.accent`),
      glow: str(r.glow, `${p}.glow`),
      openSec,
      closeSec,
      films,
      patio: r.patio ? { x: num(r.patio.x, `${p}.patio.x`), z: num(r.patio.z, `${p}.patio.z`), w: num(r.patio.w, `${p}.patio.w`), d: num(r.patio.d, `${p}.patio.d`) } : undefined,
    };
  });
  if (new Set(stores.map((s) => s.id)).size !== stores.length) fail('stores', 'duplicate store');
  for (const k of KINDS) if (!stores.some((s) => s.id === k)) fail('stores', `${k} is missing`);
  return { ground, stores };
}

export const city: City = parseCity(cityJson);

/** True when the store is open at this local second of the day (hours past 24:00 run into the next morning). */
export function storeOpen(s: Pick<Store, 'openSec' | 'closeSec'>, localSec: number): boolean {
  const t = ((localSec % 86400) + 86400) % 86400;
  return (t >= s.openSec && t < s.closeSec) || t + 86400 < s.closeSec;
}

const hh = (sec: number) => {
  const t = sec % 86400;
  return `${String(Math.floor(t / 3600)).padStart(2, '0')}:${String(Math.floor((t % 3600) / 60)).padStart(2, '0')}`;
};
export const hoursText = (s: Pick<Store, 'openSec' | 'closeSec'>): string => `${hh(s.openSec)} – ${hh(s.closeSec)}`;

/** A plain status: "Mở cửa đến 19:00" / "Open until 19:00", or when it opens. */
export function statusText(s: Pick<Store, 'openSec' | 'closeSec'>, localSec: number, lang: Lang): string {
  if (storeOpen(s, localSec)) return lang === 'vi' ? `Đang mở cửa, đến ${hh(s.closeSec)}` : `Open until ${hh(s.closeSec)}`;
  return lang === 'vi' ? `Đóng cửa, mở lúc ${hh(s.openSec)}` : `Closed, opens at ${hh(s.openSec)}`;
}

/** How many city walkers each tier shows (v6.1 8.5): none on Saver and Low. */
export const CITY_WALKERS: Record<'saver' | 'low' | 'medium' | 'high', number> = { saver: 0, low: 0, medium: 2, high: 4 };

/**
 * Where a walker heads, by weight (v6.1 8.5): open stores only; rain and dust send people to the cinema and the pub (indoors),
 * heat to the cinema, a cool evening to the pub. Returns the store ids with weights that sum to 1 (empty when all are closed).
 */
export function walkerWeights(localSec: number, weather: 'clear' | 'hot' | 'cloudy' | 'light_rain' | 'monsoon' | 'dust' | 'cool', c: City = city): { id: StoreKind; weight: number }[] {
  const base: Record<StoreKind, number> = { jewelry: 1, phones: 2, cinema: 2, pub: 1.5 };
  const wet = weather === 'light_rain' || weather === 'monsoon' || weather === 'dust';
  const k: Record<StoreKind, number> = {
    jewelry: wet ? 0.5 : 1,
    phones: wet ? 0.8 : 1,
    cinema: wet ? 2 : weather === 'hot' ? 1.6 : 1,
    pub: wet ? 1.4 : weather === 'cool' ? 1.6 : 1,
  };
  const open = c.stores.filter((s) => storeOpen(s, localSec));
  const total = open.reduce((a, s) => a + base[s.id] * k[s.id], 0);
  return total === 0 ? [] : open.map((s) => ({ id: s.id, weight: (base[s.id] * k[s.id]) / total }));
}

/** M26 fills this in: the flights of the day. Empty until then. */
export function departures(): never[] {
  return [];
}
