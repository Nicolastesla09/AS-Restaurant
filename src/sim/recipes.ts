// Recipes as task graphs (plan 6.5). Step numbers come from src/content/recipes.json.
import { MENU_ITEMS } from '../data/menuData.ts';
import type { Channel, DishRecipe, Inventory, RecipesContent, RecipeStep } from './types.ts';

export interface RecipeBook {
  dishes: Record<string, DishRecipe>;
  service: RecipesContent['service'];
}

export const MENU_DISH_IDS: ReadonlySet<string> = new Set(MENU_ITEMS.map((m) => m.id));

/** Throws when a recipe uses an ID that is not a dish in src/data/menuData.ts. */
export function buildRecipeBook(content: RecipesContent): RecipeBook {
  for (const id of Object.keys(content.dishes)) {
    if (!MENU_DISH_IDS.has(id)) {
      throw new Error(`recipes: "${id}" is not a dish ID in src/data/menuData.ts`);
    }
  }
  return { dishes: content.dishes, service: content.service };
}

export interface TicketStepPlan {
  step: RecipeStep;
  /** True for steps that belong to the dish; false for order-taking-free service steps (pack, hand-off, run). */
  phase: 'cook' | 'service';
}

export function stepsForDish(book: RecipeBook, dishId: string, channel: Channel): TicketStepPlan[] {
  const recipe = book.dishes[dishId];
  if (!recipe) throw new Error(`recipes: no recipe for dish "${dishId}"`);
  // cars are handed their bag at the window, take-away guests at the cashier counter, dine-in food is brought to the table
  const service = channel === 'dine_in' ? book.service.patioRun : channel === 'walk_up' ? book.service.counterHandoff : book.service.handoff;
  return [
    ...recipe.steps.map((step) => ({ step, phase: 'cook' as const })),
    ...service.map((step) => ({ step, phase: 'service' as const })),
  ];
}

/** Which prepared portions a dish consumes (same rules as the original rehearsal engine). */
export function portionsFor(dishId: string): (keyof Inventory)[] {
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
