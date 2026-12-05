// Game menu (v6 2.1): menu.json merged with src/data/menuData.ts. Pure. Prices of menuData items are read from menuData.ts and
// never copied into JSON; g- items carry their own (placeholder) prices.
import { MENU_ITEMS } from '../data/menuData.ts';
import type { MenuTag } from './weather.ts';
import type { MenuContent, MenuItemKind, PortionKey } from './types.ts';

export interface GameMenuItem {
  id: string;
  nameVi: string;
  nameEn: string;
  priceUsd: number;
  kind: MenuItemKind;
  class: string;
  alcohol: boolean;
  signature: boolean;
  placeholder: boolean;
  portions: PortionKey[];
  builder: 'banh_mi' | null;
  filling: string | null;
  board: boolean;
  mix: number;
  weight: number;
  tags: MenuTag[];
  weatherWeight: number;
}

const BY_ID = new Map(MENU_ITEMS.map((m) => [m.id, m]));

export function gameMenu(content: MenuContent): GameMenuItem[] {
  return content.items.map((it) => {
    const real = BY_ID.get(it.id);
    const nameVi = it.nameVi ?? real?.nameVi;
    const nameEn = it.nameEn ?? real?.nameEn;
    const priceUsd = it.priceUsd ?? real?.price;
    if (nameVi === undefined || nameEn === undefined || priceUsd === undefined) throw new Error(`menu: "${it.id}" has no name or price`);
    return {
      id: it.id,
      nameVi,
      nameEn,
      priceUsd,
      kind: it.kind,
      class: it.class,
      alcohol: it.alcohol === true,
      signature: it.signature === true,
      placeholder: it.placeholder === true,
      portions: it.portions,
      builder: it.builder ?? null,
      filling: it.filling ?? null,
      board: it.board,
      mix: it.mix ?? 0,
      weight: it.weight ?? 0,
      tags: it.tags ? [...it.tags] : [],
      weatherWeight: it.weatherWeight ?? 0,
    };
  });
}

/** Board items in column order (v6 10.4): bánh mì, then rice and noodles, then drinks. */
export const BOARD_COLUMNS: ReadonlyArray<{ key: 'banh_mi' | 'com_pho' | 'nuoc'; classes: readonly string[] }> = [
  { key: 'banh_mi', classes: ['banh_mi'] },
  { key: 'com_pho', classes: ['com', 'bun_pho', 'small'] },
  { key: 'nuoc', classes: ['coffee', 'tea_juice', 'beer_wine'] },
];

/** Default order mix of the whole game menu (v6 2.1): main dishes by `mix`, non-alcoholic drinks as a main by `weight / 100` (beer and wine never as a main). */
export function menuDishMix(items: readonly GameMenuItem[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const m of items) {
    if (m.kind === 'drink') {
      if (!m.alcohol) out[m.id] = Math.round(m.weight) / 100;
    } else out[m.id] = m.mix;
  }
  return out;
}
