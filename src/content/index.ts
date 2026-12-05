// Typed, validated access to the JSON content files.
import { MENU_ITEMS } from '../data/menuData.ts';
import { gameMenu } from '../sim/menu.ts';
import { parseBanhMi, parseCouple, parseDialogue, parseGuests, parseMenu, parseRecipes, parseRoles, parseSceneConfig, parseStaff, parseWeather } from '../sim/content.ts';
import type { StaffId, StaffProfile } from '../sim/types.ts';
import banhMiJson from './banhmi.json' with { type: 'json' };
import coupleJson from './couple.json' with { type: 'json' };
import dialogueJson from './dialogue.json' with { type: 'json' };
import guestsJson from './guests.json' with { type: 'json' };
import menuJson from './menu.json' with { type: 'json' };
import recipesJson from './recipes.json' with { type: 'json' };
import rolesJson from './roles.json' with { type: 'json' };
import sceneJson from './scene.config.json' with { type: 'json' };
import staffJson from './staff.json' with { type: 'json' };
import weatherJson from './weather.json' with { type: 'json' };

export const recipesContent = parseRecipes(recipesJson);
export const dialogueContent = parseDialogue(dialogueJson);
export const guestsContent = parseGuests(guestsJson);
export const sceneConfig = parseSceneConfig(sceneJson);
export const staffContent = parseStaff(staffJson);
export const rolesContent = parseRoles(rolesJson);
export const coupleContent = parseCouple(coupleJson);
export const weatherContent = parseWeather(weatherJson);
export const banhMiContent = parseBanhMi(banhMiJson);
export const menuContent = parseMenu(menuJson, new Set(MENU_ITEMS.map((m) => m.id)));
/** The game menu with the real items from menuData.ts and the game's own names (v6 2.1); the kiosk data is never touched. */
export const gameMenuItems = gameMenu(menuContent);

type DisplayLang = 'vi' | 'en';

/** The one place a person's display name comes from. Staff ids are code keys and are never shown. */
export function staffName(id: StaffId, _lang?: DisplayLang): string {
  return staffContent.staff[id].name;
}

/** How a person is addressed in a sentence ("chị Loan Anh" in Vietnamese). */
export function staffAddress(id: StaffId, lang: DisplayLang): string {
  return staffContent.staff[id].address[lang];
}

/** Sim staff profiles (owner flag and skills) from staff.json; DEFAULT_SIM_INPUTS keeps every skill at 1.0 instead. */
export function staffProfilesFromContent(): Record<StaffId, StaffProfile> {
  const make = (id: StaffId): StaffProfile => ({ owner: staffContent.staff[id].owner, skill: { ...staffContent.staff[id].skill } });
  return { anh: make('anh'), son: make('son') };
}
