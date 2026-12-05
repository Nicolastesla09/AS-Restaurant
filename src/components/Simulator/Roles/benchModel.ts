// Pure model of the bánh mì bench (v6 3.5): which layers the cook can set, in the order of the bench steps. No React.
import { nonDefaultParts } from '../../../sim/banhmi.ts';
import { partPhrase } from '../../../diorama/feedback/orderPhrase.ts';
import type { BanhMiContent, BanhMiPart, BanhMiSpec, FillingId } from '../../../sim/types.ts';

export interface BenchLayer {
  part: BanhMiPart;
  kind: 'bool' | 'level' | 'filling';
  vi: string;
  en: string;
}

const FILLINGS: FillingId[] = ['thit_nuong', 'ga_xe', 'dac_biet', 'heo_quay', 'chay'];

/** The layers after the toast: pâté and mayo, filling, egg, veg, chili, soy (bread is chosen at the toast). */
export function benchLayers(banhmi: BanhMiContent): BenchLayer[] {
  const out: BenchLayer[] = [];
  for (const p of [...banhmi.parts].sort((a, b) => a.step - b.step)) {
    if (p.id === 'bread') continue;
    const names = p as unknown as { vi?: string | string[]; en?: string | string[] };
    out.push({
      part: p.id,
      kind: p.id === 'filling' ? 'filling' : p.id === 'chili' ? 'level' : 'bool',
      vi: p.id === 'filling' ? 'Nhân' : Array.isArray(names.vi) ? names.vi[1] : (names.vi ?? p.id),
      en: p.id === 'filling' ? 'Filling' : Array.isArray(names.en) ? names.en[1] : (names.en ?? p.id),
    });
  }
  return out;
}

/** The value the next tap on a layer sends: bool flips, chili cycles, filling cycles. `current` is undefined while untouched. */
export function nextValue(layer: BenchLayer, current: BanhMiSpec[BanhMiPart] | number | undefined): boolean | number | string {
  if (layer.kind === 'level') return (((typeof current === 'number' ? current : 0) + 1) % 3) as number;
  if (layer.kind === 'filling') {
    const i = typeof current === 'string' ? FILLINGS.indexOf(current as FillingId) : -1;
    return FILLINGS[(i + 1) % FILLINGS.length];
  }
  return current === true ? false : true;
}

export const fillingsList = (): readonly FillingId[] => FILLINGS;

// ---------- the stepper bench (v6 3.6) ----------

export type TrayValue = boolean | number | string;

/** One tray button of the bench: a part and the value a tap sends (bool trays flip, filling and chili trays set). */
export interface BenchTray {
  id: string;
  part: BanhMiPart;
  /** Bool trays flip the value; filling and chili trays send `value`. */
  toggle: boolean;
  value: TrayValue;
  vi: string;
  en: string;
}

const strip = (s: string): string => s.replace(/\s*\(.*\)\s*/g, '').trim();
const pick = (label: string | string[] | undefined, i: number): string => (Array.isArray(label) ? (label[i] ?? '') : (label ?? ''));

/** The trays of one step (2 to 6; step 1 is the toast and step 7 wraps): the order and grouping of `banhmi.json` steps. */
export function stepTrays(step: number, banhmi: BanhMiContent, filling: FillingId | null = null): BenchTray[] {
  const out: BenchTray[] = [];
  const gone = new Set(filling ? banhmi.parts.filter((p) => p.notFor?.includes(filling)).map((p) => p.id) : []);
  for (const p of banhmi.parts.filter((x) => x.step === step && x.id !== 'bread')) {
    const names = p as unknown as { vi?: string | string[]; en?: string | string[] };
    if (p.id === 'filling') {
      for (const f of FILLINGS) out.push({ id: `filling:${f}`, part: 'filling', toggle: false, value: f, vi: strip(banhmi.fillings[f].vi), en: strip(banhmi.fillings[f].en) });
    } else if (p.id === 'chili') {
      for (const v of [0, 1, 2]) out.push({ id: `chili:${v}`, part: 'chili', toggle: false, value: v, vi: pick(names.vi, v), en: pick(names.en, v) });
    } else if (!gone.has(p.id)) {
      out.push({ id: p.id, part: p.id, toggle: true, value: true, vi: strip(pick(names.vi, 0)), en: strip(pick(names.en, 0)) });
    }
  }
  return out;
}

/** Whether a tray is lit for the parts set so far. */
export function trayOn(tray: BenchTray, parts: Partial<BanhMiSpec>): boolean {
  const v = parts[tray.part];
  return tray.toggle ? v === true : v === tray.value;
}

/** What a tap on the tray sends as `build_add.value`. */
export function trayValue(tray: BenchTray, parts: Partial<BanhMiSpec>): TrayValue {
  return tray.toggle ? !(parts[tray.part] === true) : tray.value;
}

/** The step the stepper suggests: the first of 2 to 6 with a part nobody has decided yet, else 7 (wrap it). */
export function suggestedStep(parts: Partial<BanhMiSpec>, banhmi: BanhMiContent, filling: FillingId | null = null): number {
  for (let s = 2; s <= 6; s++) {
    const trays = stepTrays(s, banhmi, filling);
    if (trays.length === 0) continue;
    if (trays.some((t) => parts[t.part] === undefined)) return s;
  }
  return 7;
}

/** The tray the cook should touch next according to the phiếu: the first part whose current value differs from the wanted one. */
export function nextWrongTray(want: BanhMiSpec, parts: Partial<BanhMiSpec>, banhmi: BanhMiContent): BenchTray | null {
  for (let s = 2; s <= 6; s++) {
    for (const t of stepTrays(s, banhmi, want.filling)) {
      const cur = parts[t.part];
      const wanted = want[t.part];
      const lit = t.toggle ? wanted === true : wanted === t.value;
      if (lit && trayOn(t, parts)) continue;
      if (!lit && t.toggle && cur !== true) continue;
      if (!lit && !t.toggle) continue;
      return t;
    }
  }
  return null;
}

/** The chips of the phiếu strip: the filling, the loaf, then everything that differs from the dish, in the guest's words. */
export function phieuChips(want: BanhMiSpec, lang: 'vi' | 'en', banhmi: BanhMiContent): string[] {
  const chips = [strip(banhmi.fillings[want.filling][lang]), banhmi.breads[want.bread][lang]];
  for (const p of nonDefaultParts(want, banhmi)) if (p !== 'bread') chips.push(partPhrase(p, want, lang, banhmi));
  return chips.map((c) => c.charAt(0).toUpperCase() + c.slice(1));
}

/** Colours of the cross-section, in canonical layer order (inline SVG, no external art). */
export const LAYER_COLOURS: Record<Exclude<BanhMiPart, 'bread' | 'filling'> | FillingId, string> = {
  pate: '#8A5A44',
  mayo: '#FFE7A0',
  egg: '#FFF6D6',
  cucumber: '#7FB85F',
  pickles: '#F08A3C',
  herbs: '#3F8F45',
  chili: '#D13B2A',
  soy: '#4A2A1A',
  thit_nuong: '#8B4A24',
  ga_xe: '#E7C79A',
  dac_biet: '#C9776A',
  heo_quay: '#B8793A',
  chay: '#D8C77A',
};

/** The layers drawn so far, bottom to top (canonical order), for the SVG and the 3D board. */
export function drawnLayers(parts: Partial<BanhMiSpec>): { id: string; colour: string }[] {
  const out: { id: string; colour: string }[] = [];
  if (parts.pate) out.push({ id: 'pate', colour: LAYER_COLOURS.pate });
  if (parts.mayo) out.push({ id: 'mayo', colour: LAYER_COLOURS.mayo });
  if (parts.filling) out.push({ id: 'filling', colour: LAYER_COLOURS[parts.filling as FillingId] ?? '#8B4A24' });
  if (parts.egg) out.push({ id: 'egg', colour: LAYER_COLOURS.egg });
  if (parts.cucumber) out.push({ id: 'cucumber', colour: LAYER_COLOURS.cucumber });
  if (parts.pickles) out.push({ id: 'pickles', colour: LAYER_COLOURS.pickles });
  if (parts.herbs) out.push({ id: 'herbs', colour: LAYER_COLOURS.herbs });
  if (parts.chili) out.push({ id: 'chili', colour: LAYER_COLOURS.chili });
  if (parts.soy) out.push({ id: 'soy', colour: LAYER_COLOURS.soy });
  return out;
}

// ---------- contrast (WCAG 2.x) ----------

const lum = (hex: string): number => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
export const contrastRatio = (a: string, b: string): number => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

/** Bench chip and tray colours: lit and unlit, text on background (all must reach WCAG AA 4.5:1; the border 3:1 on the card). */
export const BENCH_COLOURS = {
  card: '#FFF8EC',
  lit: { bg: '#1E1633', fg: '#FFFFFF', ring: '#FFD27A' },
  unlit: { bg: '#FFFFFF', fg: '#3B2B26', ring: '#6B5148' },
  want: { bg: '#FFE9B0', fg: '#2A1C00' },
} as const;
