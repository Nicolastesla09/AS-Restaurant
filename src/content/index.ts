// Typed, validated access to the JSON content files.
import { parseDialogue, parseGuests, parseRecipes, parseSceneConfig } from '../sim/content.ts';
import dialogueJson from './dialogue.json' with { type: 'json' };
import guestsJson from './guests.json' with { type: 'json' };
import recipesJson from './recipes.json' with { type: 'json' };
import sceneJson from './scene.config.json' with { type: 'json' };

export const recipesContent = parseRecipes(recipesJson);
export const dialogueContent = parseDialogue(dialogueJson);
export const guestsContent = parseGuests(guestsJson);
export const sceneConfig = parseSceneConfig(sceneJson);
