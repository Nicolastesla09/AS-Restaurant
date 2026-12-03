// Text helpers for bubbles: dish names in the guest's language.
import { MENU_ITEMS } from '../../data/menuData.ts';
import type { Lang } from '../../sim/types.ts';

/** Dish name in the guest's language (mixed speakers say the Vietnamese name, as the dialogue lines are mixed). */
export function dishNameFor(dishId: string, lang: Lang): string {
  const item = MENU_ITEMS.find((m) => m.id === dishId);
  if (!item) return dishId;
  return lang === 'en' ? item.nameEn : item.nameVi;
}

export function dishPriceFor(dishId: string): number | null {
  const item = MENU_ITEMS.find((m) => m.id === dishId);
  return item ? item.price : null;
}
