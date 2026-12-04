// Bánh mì options model (v6 3): defaults, a guest's preferences from pre-drawn numbers, mismatches, penalties and verdicts.
// Pure: no randomness of its own (the caller passes the draws), no time, no I/O.
import type { BanhMiContent, BanhMiPart, BanhMiPrefs, BanhMiSpec, FillingId } from './types.ts';

/** Canonical order of the parts (the order of `BanhMiSpec`). */
export const PART_ORDER: readonly BanhMiPart[] = ['bread', 'pate', 'mayo', 'filling', 'egg', 'cucumber', 'pickles', 'herbs', 'chili', 'soy'];

/** Numbers the `banhmi` stream draws for every AI guest, whatever the dish or the channel. */
export const BANHMI_DRAWS = 10;

const defaultOf = (content: BanhMiContent, id: BanhMiPart) => content.parts.find((p) => p.id === id);

/** Parts that do not exist on this filling (no pâté or egg on the vegan bánh mì): fixed to false and hidden in the UI. */
export function notFor(content: BanhMiContent, filling: FillingId): BanhMiPart[] {
  return content.parts.filter((p) => p.notFor?.includes(filling)).map((p) => p.id);
}

/** The dish's own bánh mì: the filling follows the dish, every other part starts at its default. */
export function defaultSpec(filling: FillingId, content: BanhMiContent): BanhMiSpec {
  const bool = (id: BanhMiPart, fallback: boolean): boolean => {
    const p = defaultOf(content, id);
    if (p?.notFor?.includes(filling)) return false;
    if (p?.defaultBy) return p.defaultBy[filling] ?? p.defaultBy['*'] ?? fallback;
    return typeof p?.default === 'boolean' ? p.default : fallback;
  };
  const chili = defaultOf(content, 'chili')?.default;
  return {
    bread: 'regular',
    filling,
    pate: bool('pate', false),
    mayo: bool('mayo', true),
    egg: bool('egg', false),
    cucumber: bool('cucumber', true),
    pickles: bool('pickles', true),
    herbs: bool('herbs', true),
    chili: chili === 0 || chili === 1 || chili === 2 ? chili : 1,
    soy: bool('soy', true),
  };
}

/** The profile of an archetype: `prefs.default` with the archetype's own fields on top. */
export function profileFor(content: BanhMiContent, archetype: string): BanhMiPrefs {
  return { ...content.prefs.default, ...(content.prefs.byArchetype[archetype] ?? {}) };
}

/** Turns the ten pre-drawn numbers into the guest's own bánh mì. The tenth is a spare that keeps the stream aligned. */
export function prefsFromDraws(draws: readonly number[], profile: BanhMiPrefs, filling: FillingId, content: BanhMiContent): BanhMiSpec {
  const base = defaultSpec(filling, content);
  const gone = new Set(notFor(content, filling));
  const [dBig, dPate, dMayo, dEgg, dCuc, dPick, dHerb, dChili, dSoy] = draws;
  const chili: 0 | 1 | 2 = dChili < profile.chili[0] ? 0 : dChili < profile.chili[0] + profile.chili[1] ? 1 : 2;
  return {
    bread: dBig < profile.big ? 'big' : 'regular',
    filling,
    pate: gone.has('pate') ? false : dPate < profile.pateFlip ? !base.pate : base.pate,
    mayo: dMayo < profile.mayoOff ? false : base.mayo,
    egg: gone.has('egg') ? false : dEgg < profile.egg ? true : base.egg,
    cucumber: dCuc < profile.cucumberOff ? false : base.cucumber,
    pickles: dPick < profile.picklesOff ? false : base.pickles,
    herbs: dHerb < profile.herbsOff ? false : base.herbs,
    chili,
    soy: dSoy < profile.soyOff ? false : base.soy,
  };
}

/** Parts in which `built` differs from the ticket's spec, in canonical order. */
export function mismatches(want: BanhMiSpec, built: BanhMiSpec): BanhMiPart[] {
  return PART_ORDER.filter((p) => want[p] !== built[p]);
}

/** Satisfaction points lost: `wrongFilling`, `wrongBread`, `perPart` for each other part, capped at `maxPenalty`. */
export function penalty(miss: readonly BanhMiPart[], content: BanhMiContent): number {
  const s = content.scoring;
  let total = 0;
  for (const m of miss) total += m === 'filling' ? s.wrongFilling : m === 'bread' ? s.wrongBread : s.perPart;
  return Math.min(s.maxPenalty, total);
}

export function accuracy(miss: readonly BanhMiPart[], content: BanhMiContent): number {
  return 1 - penalty(miss, content) / content.scoring.maxPenalty;
}

export type BanhMiVerdict = 'perfect' | 'minor' | 'wrong';

/** `perfect` none, `minor` exactly one part that is not the filling, `wrong` the filling or two parts or more. */
export function verdict(miss: readonly BanhMiPart[]): BanhMiVerdict {
  if (miss.length === 0) return 'perfect';
  return miss.length === 1 && miss[0] !== 'filling' ? 'minor' : 'wrong';
}

/** Parts that differ from the dish defaults (what the AI cook has to do extra, and what the guest says out loud). */
export function nonDefaultParts(spec: BanhMiSpec, content: BanhMiContent): BanhMiPart[] {
  return mismatches(defaultSpec(spec.filling, content), spec).filter((p) => p !== 'filling');
}

/** Hands seconds of the AI cook's build: `handsSec` of the assemble step plus `perLayerSec` for every non-default part. */
export function buildHandsSec(baseHandsSec: number, spec: BanhMiSpec, content: BanhMiContent): number {
  return baseHandsSec + content.scoring.perLayerSec * nonDefaultParts(spec, content).length;
}

/** Price added by the options of a bánh mì (large loaf, fried egg), in dollars. */
export function priceAdd(spec: BanhMiSpec, content: BanhMiContent): number {
  let add = content.breads[spec.bread].priceAdd;
  if (spec.egg) add += content.parts.find((p) => p.id === 'egg')?.priceAdd ?? 0;
  return add;
}

/** The phrase key of a part value, or null when the value is the one nobody says out loud ("chili:1", "soy:true"). */
export function phraseKey(part: BanhMiPart, spec: BanhMiSpec): string | null {
  switch (part) {
    case 'bread':
      return spec.bread === 'big' ? 'big' : null;
    case 'filling':
      return null;
    case 'chili':
      return `chili:${spec.chili}`;
    default:
      return `${part}:${spec[part]}`;
  }
}
