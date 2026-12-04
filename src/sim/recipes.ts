// Recipes as task graphs (plan 6.5). Step numbers come from src/content/recipes.json.
import { MENU_ITEMS } from '../data/menuData.ts';
import { buildHandsSec } from './banhmi.ts';
import type { GameMenuItem } from './menu.ts';
import type { BanhMiContent, BanhMiSpec, Channel, DishRecipe, Inventory, RecipesContent, RecipeStep } from './types.ts';

export interface RecipeBook {
  dishes: Record<string, DishRecipe>;
  service: RecipesContent['service'];
  extras?: RecipesContent['extras'];
  banhmi?: BanhMiContent;
}

export const MENU_DISH_IDS: ReadonlySet<string> = new Set(MENU_ITEMS.map((m) => m.id));

/** Throws when a recipe uses an ID that is neither a dish in src/data/menuData.ts nor an item of the game menu (menu.json). */
export function buildRecipeBook(content: RecipesContent, banhmi?: BanhMiContent, menu: readonly GameMenuItem[] = []): RecipeBook {
  const known = new Set<string>([...MENU_DISH_IDS, ...menu.map((m) => m.id)]);
  for (const id of Object.keys(content.dishes)) {
    if (!known.has(id)) {
      throw new Error(`recipes: "${id}" is not a dish ID in src/data/menuData.ts or menu.json`);
    }
  }
  return { dishes: content.dishes, service: content.service, ...(content.extras ? { extras: content.extras } : {}), ...(banhmi ? { banhmi } : {}) };
}

export interface TicketStepPlan {
  step: RecipeStep;
  /** True for steps that belong to the dish; false for order-taking-free service steps (pack, hand-off, run). */
  phase: 'cook' | 'service';
}

/** What the order changes in the recipe (v6 2.4): `spec` is the bánh mì of the ticket, absent for every other dish. */
export interface StepOrder {
  spec: BanhMiSpec | null;
}

/** The cook-phase steps of a dish. With no options (or no `extras` in the content) this is exactly the recipe. */
export function cookStepsFor(book: RecipeBook, dishId: string, order?: StepOrder): RecipeStep[] {
  const recipe = book.dishes[dishId];
  if (!recipe) throw new Error(`recipes: no recipe for dish "${dishId}"`);
  const spec = order?.spec ?? null;
  const extras = book.extras;
  if (!spec || !extras) return recipe.steps;
  const out: RecipeStep[] = [];
  for (const step of recipe.steps) {
    if (step.name === 'toast' && spec.bread === 'big') out.push({ ...step, stationSec: extras.bigBread.toastSec });
    else if (step.builder) {
      if (spec.egg) out.push(...extras.egg);
      out.push(book.banhmi ? { ...step, handsSec: buildHandsSec(step.handsSec, spec, book.banhmi) } : step);
    } else out.push(step);
  }
  return out;
}

export function stepsForDish(book: RecipeBook, dishId: string, channel: Channel, order?: StepOrder): TicketStepPlan[] {
  // cars are handed their bag at the window, take-away guests at the cashier counter, dine-in food is brought to the table
  const service = channel === 'dine_in' ? book.service.patioRun : channel === 'walk_up' ? book.service.counterHandoff : book.service.handoff;
  return [
    ...cookStepsFor(book, dishId, order).map((step) => ({ step, phase: 'cook' as const })),
    ...service.map((step) => ({ step, phase: 'service' as const })),
  ];
}

/** A drink add-on's steps: only the cook phase, the main ticket carries it out (v6 4.2). */
export function companionStepsFor(book: RecipeBook, drinkId: string): TicketStepPlan[] {
  return cookStepsFor(book, drinkId).map((step) => ({ step, phase: 'cook' as const }));
}

/** Which prepared portions a dish consumes: menu.json `portions` for every game item, the v5 category rule as the fallback. */
export function portionsFor(dishId: string, menu: readonly GameMenuItem[] = []): (keyof Inventory)[] {
  const listed = menu.find((m) => m.id === dishId);
  if (listed) return listed.portions as (keyof Inventory)[];
  const item = MENU_ITEMS.find((m) => m.id === dishId);
  switch (item?.category) {
    case 'banh_mi':
      return ['baguettes', 'porkPortions'];
    case 'com_nieu':
      return ['claypotPortions'];
    case 'refreshers':
      return ['drinkPortions'];
    default:
      return ['porkPortions'];
  }
}
