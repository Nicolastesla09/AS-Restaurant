// Headless rehearsal run ("Chạy nhanh"): the pure sim in its own instance, so it can never touch the story session.
import { banhMiContent, coupleContent, dialogueContent, guestsContent, menuContent, recipesContent, staffContent, weatherContent } from '../content/index.ts';
import { runScenario, type SimContent } from '../sim/engine.ts';
import type { SimReport } from '../sim/types.ts';
import { applyRecipeEdits, formToInputs, rehearsalDurationSec, sanitizeForm, type RecipeEdits, type RehearsalForm } from './form.ts';

export function rehearsalContent(edits: RecipeEdits): SimContent {
  return { recipes: applyRecipeEdits(recipesContent, edits), dialogue: dialogueContent, guests: guestsContent, banhmi: banhMiContent, menu: menuContent, staff: staffContent, couple: coupleContent, weather: weatherContent };
}

export function runRehearsalReport(form: RehearsalForm, edits: RecipeEdits): SimReport {
  const f = sanitizeForm(form);
  const sim = runScenario(rehearsalContent(edits), formToInputs(f), f.seed, { closeAtSec: rehearsalDurationSec() });
  return sim.report();
}
