// Who adds a drink (v6 4.1): pure, from the four numbers the `drinks` stream draws for every AI guest.
import type { GameMenuItem } from './menu.ts';
import type { Channel, DrinksInputs, GuestArchetypeDef } from './types.ts';

/** Numbers the `drinks` stream draws for every AI guest: wants, class, item, forgotId. */
export const DRINK_DRAWS = 4;
export const DEFAULT_DRINK_CHANCE = 0.45;
export const DEFAULT_DRINK_MIX: Readonly<Record<string, number>> = { coffee: 0.4, tea_juice: 0.35, beer_wine: 0.25 };

export interface DrinkWant {
  /** The drink the guest wants along with the main dish, or null. Alcohol when the guest means to order it. */
  drinkId: string | null;
  /** Set only for an alcoholic drink whose guest forgot their ID: the non-alcoholic drink they take instead. */
  alcoholFallback: string | null;
}

export const NO_DRINK: DrinkWant = { drinkId: null, alcoholFallback: null };

function pickWeighted<T>(items: readonly T[], weight: (t: T) => number, u: number): T | null {
  const total = items.reduce((s, t) => s + weight(t), 0);
  if (total <= 0) return null;
  let acc = 0;
  let last: T | null = null;
  for (const it of items) {
    const w = weight(it);
    if (w <= 0) continue;
    acc += w;
    last = it;
    if (u * total < acc) return it;
  }
  return last;
}

/**
 * The drink add-on of one guest. Alcohol is for dine-in only (the beer_wine weight is zero for every other channel), never
 * on top of a drink as the main dish, and a guest who forgot their ID falls back to a non-alcoholic drink picked from the
 * same `item` draw. One drink per party.
 */
export function drinkWant(
  draws: readonly number[],
  archetype: Pick<GuestArchetypeDef, 'drinkChance' | 'drinkMix'>,
  channel: Channel,
  mainIsDrink: boolean,
  menu: readonly GameMenuItem[],
  inputs: DrinksInputs,
  /** Weather weights (v6.1 4.4); the plain item weight without it. */
  weightOf: (m: GameMenuItem) => number = (m) => m.weight
): DrinkWant {
  if (!inputs.enabled || mainIsDrink) return NO_DRINK;
  const chance = Math.min(1, (archetype.drinkChance ?? DEFAULT_DRINK_CHANCE) * inputs.addOnScale);
  const [wants, cls, item, forgot] = draws;
  if (!(wants < chance)) return NO_DRINK;
  const mix = archetype.drinkMix ?? DEFAULT_DRINK_MIX;
  const classes = Object.keys(DEFAULT_DRINK_MIX);
  const picked = pickWeighted(classes, (c) => (c === 'beer_wine' && channel !== 'dine_in' ? 0 : mix[c] ?? 0), cls);
  if (picked === null) return NO_DRINK;
  const drinks = menu.filter((m) => m.kind === 'drink' && m.class === picked);
  const chosen = pickWeighted(drinks, weightOf, item);
  if (!chosen) return NO_DRINK;
  if (chosen.alcohol && forgot < inputs.forgotIdShare) {
    const safe = pickWeighted(menu.filter((m) => m.kind === 'drink' && m.class === 'tea_juice'), weightOf, item);
    return { drinkId: chosen.id, alcoholFallback: safe?.id ?? null };
  }
  return { drinkId: chosen.id, alcoholFallback: null };
}
