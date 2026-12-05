// Pure model of the order tray (v6 2.5) and of the Thực đơn panel: which classes, which items and in what order. No React.
import type { GameMenuItem } from '../../../sim/menu.ts';
import { prefsText } from '../../../diorama/feedback/orderPhrase.ts';
import type { BanhMiContent, BanhMiSpec, MenuContent, OrderSpec } from '../../../sim/types.ts';

export const CLASS_ORDER = ['banh_mi', 'com', 'bun_pho', 'small', 'coffee', 'tea_juice', 'beer_wine'] as const;
export const DRINK_CLASSES = ['coffee', 'tea_juice', 'beer_wine'] as const;

export interface TrayContext {
  /** Beer and wine are offered only to eat-in guests (cars and take-away never see them). */
  allowAlcohol: boolean;
}

export interface TrayClass {
  id: string;
  vi: string;
  en: string;
}

/** Items in menu order with the two signature bánh mì first inside their class. */
export function orderedMenu(items: readonly GameMenuItem[]): GameMenuItem[] {
  const rank = (c: string) => {
    const i = (CLASS_ORDER as readonly string[]).indexOf(c);
    return i < 0 ? CLASS_ORDER.length : i;
  };
  return items
    .map((m, i) => ({ m, i }))
    .sort((a, b) => rank(a.m.class) - rank(b.m.class) || Number(b.m.signature) - Number(a.m.signature) || a.i - b.i)
    .map((x) => x.m);
}

/** The tabs of the main grid: food classes and the non-alcoholic drink classes (a drink can be a whole order). */
export function trayClasses(menu: MenuContent): TrayClass[] {
  return CLASS_ORDER.filter((c) => c !== 'beer_wine' && menu.classes[c]).map((c) => ({ id: c, vi: menu.classes[c].vi, en: menu.classes[c].en }));
}

/** What the main grid lists for a tab (`all` lists everything that can be a main order: no beer or wine). */
export function trayItems(items: readonly GameMenuItem[], classId: string): GameMenuItem[] {
  return orderedMenu(items).filter((m) => !m.alcohol && (classId === 'all' || m.class === classId));
}

/** The "+ Nước" row: coffee, tea and juice, plus beer and wine for guests who eat in. */
export function trayDrinks(items: readonly GameMenuItem[], ctx: TrayContext): GameMenuItem[] {
  return orderedMenu(items).filter((m) => m.kind === 'drink' && (ctx.allowAlcohol || !m.alcohol));
}

/** Whether the tray shows the read-only bánh mì options row for this item. */
export const hasOptionsRow = (item: GameMenuItem | undefined): boolean => item?.builder === 'banh_mi';

/** Items of the Thực đơn panel by class tab; the signature bánh mì are listed first and flagged. */
export function menuByClass(items: readonly GameMenuItem[], menu: MenuContent): { id: string; vi: string; en: string; items: GameMenuItem[] }[] {
  const sorted = orderedMenu(items);
  return CLASS_ORDER.filter((c) => menu.classes[c]).map((c) => ({ id: c, vi: menu.classes[c].vi, en: menu.classes[c].en, items: sorted.filter((m) => m.class === c) }));
}

/** The signature items, in menu order (the "Món đặc trưng / House specials" strip). */
export const signatureItems = (items: readonly GameMenuItem[]): GameMenuItem[] => orderedMenu(items).filter((m) => m.signature);

/** "Bánh Mì Thịt Nướng Than, ổ lớn, nhiều ớt · + Trà Đá": what the guest said, for the cashier's "Khách nói" chip. */
export function guestSaysText(
  order: OrderSpec,
  lang: 'vi' | 'en',
  deps: { name: (id: string) => string; banhmi: BanhMiContent }
): string {
  const prefs = prefsText(order.spec, lang, deps.banhmi);
  const main = prefs ? `${deps.name(order.dishId)}, ${prefs}` : deps.name(order.dishId);
  return order.drinkId ? `${main} · + ${deps.name(order.drinkId)}` : main;
}

/** The options the cashier sets on a bánh mì order (everything but the filling, which is the dish itself). */
export type TrayOptions = Omit<BanhMiSpec, 'filling'>;

/** The default options of a bánh mì dish (v6 3): regular bread, mayo and the veg on, no egg, pâté only for the special. */
export function defaultOptions(banhmi: BanhMiContent, dishId: string): TrayOptions {
  const special = dishId.includes('dac-biet');
  const d = (id: string) => banhmi.parts.find((p) => p.id === id);
  const b = (id: string, fallback: boolean) => {
    const def = d(id) as unknown as { default?: boolean } | undefined;
    return def?.default ?? fallback;
  };
  return { bread: 'regular', pate: special, mayo: b('mayo', true), egg: false, cucumber: b('cucumber', true), pickles: b('pickles', true), herbs: b('herbs', true), chili: 1, soy: b('soy', true) };
}

export const BOOL_OPTIONS = ['pate', 'mayo', 'egg', 'cucumber', 'pickles', 'herbs', 'soy'] as const;
export type BoolOption = (typeof BOOL_OPTIONS)[number];

/** One toggle: bool options flip, chili cycles 0, 1, 2, bread flips between regular and large. */
export function toggleOption(o: TrayOptions, key: BoolOption | 'chili' | 'bread'): TrayOptions {
  if (key === 'chili') return { ...o, chili: ((o.chili + 1) % 3) as 0 | 1 | 2 };
  if (key === 'bread') return { ...o, bread: o.bread === 'regular' ? 'big' : 'regular' };
  return { ...o, [key]: !o[key] };
}
