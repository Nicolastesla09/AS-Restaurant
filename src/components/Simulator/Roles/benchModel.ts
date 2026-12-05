// Pure model of the bánh mì bench (v6 3.5): which layers the cook can set, in the order of the bench steps. No React.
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
