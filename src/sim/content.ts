// Runtime validators that turn raw JSON from src/content into the typed content in types.ts.
// Each parser throws an Error naming the offending path.

import type {
  BilingualText,
  CoupleContent,
  CoupleEffect,
  CoupleKind,
  CoupleLine,
  CoupleMomentCfg,
  Channel,
  DialogueContent,
  DialogueLine,
  GuestArchetypeDef,
  GuestsContent,
  BanhMiContent,
  BanhMiPartDef,
  BanhMiPart,
  BanhMiPrefs,
  FillingId,
  MenuContent,
  MenuItemDef,
  PortionKey,
  Lang,
  RecipeStep,
  RecipesContent,
  PostId,
  RejectReason,
  RoleId,
  RoleUiKey,
  RolesContent,
  SceneConfig,
  StaffContent,
  StaffId,
  StationId,
  StepRole,
} from './types.ts';
import { MENU_TAGS, SEASON_IDS, WEATHER_IDS, type MenuTag, type SeasonDef, type SeasonId, type WeatherContent, type WeatherId, type WeatherStateDef } from './weather.ts';

const LANGS: readonly Lang[] = ['vi', 'en', 'mix'];
const CHANNELS: readonly Channel[] = ['drive_thru', 'walk_up', 'dine_in'];
const ROLES: readonly StepRole[] = ['cook', 'window', 'any'];
const STATIONS: readonly StationId[] = [
  'burner',
  'grill',
  'banh_mi_board',
  'rolls',
  'drinks',
  'pack',
  'window',
  'counter',
  'oven',
  'soup',
  'fryer',
  'bar',
];

function fail(path: string, msg: string): never {
  throw new Error(`content: ${path} ${msg}`);
}

function obj(v: unknown, path: string): Record<string, unknown> {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) fail(path, 'must be an object');
  return v as Record<string, unknown>;
}

function arr(v: unknown, path: string): unknown[] {
  if (!Array.isArray(v)) fail(path, 'must be an array');
  return v;
}

function str(v: unknown, path: string): string {
  if (typeof v !== 'string' || v.length === 0) fail(path, 'must be a non-empty string');
  return v;
}

function num(v: unknown, path: string, min = 0): number {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < min) fail(path, `must be a number >= ${min}`);
  return v;
}

function oneOf<T extends string>(v: unknown, allowed: readonly T[], path: string): T {
  if (typeof v !== 'string' || !(allowed as readonly string[]).includes(v)) {
    fail(path, `must be one of ${allowed.join(', ')}`);
  }
  return v as T;
}

function weights<K extends string>(v: unknown, keys: readonly K[], path: string): Record<K, number> {
  const o = obj(v, path);
  const out = {} as Record<K, number>;
  let sum = 0;
  for (const k of keys) {
    out[k] = num(o[k], `${path}.${k}`);
    sum += out[k];
  }
  if (sum <= 0) fail(path, 'weights must not all be zero');
  return out;
}

function parseLabel(v: unknown, path: string): { vi: string; en: string } {
  const o = obj(v, path);
  return { vi: str(o.vi, `${path}.vi`), en: str(o.en, `${path}.en`) };
}

function parseStep(v: unknown, path: string): RecipeStep {
  const o = obj(v, path);
  return {
    name: str(o.name, `${path}.name`),
    role: oneOf(o.role, ROLES, `${path}.role`),
    station: o.station === null ? null : oneOf(o.station, STATIONS, `${path}.station`),
    handsSec: num(o.handsSec, `${path}.handsSec`),
    stationSec: num(o.stationSec, `${path}.stationSec`),
    ...(o.label === undefined ? {} : { label: parseLabel(o.label, `${path}.label`) }),
    ...(o.builder === true ? { builder: true } : {}),
  };
}

function parseSteps(v: unknown, path: string): RecipeStep[] {
  const steps = arr(v, path).map((s, i) => parseStep(s, `${path}[${i}]`));
  if (steps.length === 0) fail(path, 'must have at least one step');
  return steps;
}

export function parseRecipes(raw: unknown): RecipesContent {
  const o = obj(raw, 'recipes');
  const dishesRaw = obj(o.dishes, 'recipes.dishes');
  const dishes: RecipesContent['dishes'] = {};
  for (const [id, d] of Object.entries(dishesRaw)) {
    dishes[id] = { steps: parseSteps(obj(d, `recipes.dishes.${id}`).steps, `recipes.dishes.${id}.steps`) };
  }
  const svc = obj(o.service, 'recipes.service');
  let extras: RecipesContent['extras'];
  if (o.extras !== undefined) {
    const ex = obj(o.extras, 'recipes.extras');
    extras = { egg: parseSteps(ex.egg, 'recipes.extras.egg'), bigBread: { toastSec: num(obj(ex.bigBread, 'recipes.extras.bigBread').toastSec, 'recipes.extras.bigBread.toastSec') } };
  }
  for (const [id, d] of Object.entries(dishes)) {
    const builders = d.steps.filter((x) => x.builder).length;
    if (builders > 1) fail(`recipes.dishes.${id}.steps`, 'has more than one builder step');
  }
  return {
    version: num(o.version, 'recipes.version'),
    note: typeof o.note === 'string' ? o.note : undefined,
    dishes,
    ...(extras ? { extras } : {}),
    service: {
      greet: parseSteps(svc.greet, 'recipes.service.greet'),
      takeOrder: parseSteps(svc.takeOrder, 'recipes.service.takeOrder'),
      seat: parseSteps(svc.seat, 'recipes.service.seat'),
      handoff: parseSteps(svc.handoff, 'recipes.service.handoff'),
      counterHandoff: parseSteps(svc.counterHandoff, 'recipes.service.counterHandoff'),
      checkTable: parseSteps(svc.checkTable, 'recipes.service.checkTable'),
      patioRun: parseSteps(svc.patioRun, 'recipes.service.patioRun'),
      bus: parseSteps(svc.bus, 'recipes.service.bus'),
      ...(svc.restock !== undefined ? { restock: parseSteps(svc.restock, 'recipes.service.restock') } : {}),
      ...(svc.checkId !== undefined ? { checkId: parseSteps(svc.checkId, 'recipes.service.checkId') } : {}),
    },
  };
}

export function parseDialogue(raw: unknown): DialogueContent {
  const o = obj(raw, 'dialogue');
  const seen = new Set<string>();
  const lines: DialogueLine[] = arr(o.lines, 'dialogue.lines').map((l, i) => {
    const p = `dialogue.lines[${i}]`;
    const lo = obj(l, p);
    const id = str(lo.id, `${p}.id`);
    if (seen.has(id)) fail(`${p}.id`, `duplicate id ${id}`);
    seen.add(id);
    return {
      id,
      lang: oneOf(lo.lang, LANGS, `${p}.lang`),
      text: str(lo.text, `${p}.text`),
      trigger: str(lo.trigger, `${p}.trigger`),
    };
  });
  return { version: num(o.version, 'dialogue.version'), lines };
}

export function parseGuests(raw: unknown): GuestsContent {
  const o = obj(raw, 'guests');
  const seen = new Set<string>();
  const archetypes: GuestArchetypeDef[] = arr(o.archetypes, 'guests.archetypes').map((a, i) => {
    const p = `guests.archetypes[${i}]`;
    const ao = obj(a, p);
    const id = str(ao.id, `${p}.id`);
    if (seen.has(id)) fail(`${p}.id`, `duplicate id ${id}`);
    seen.add(id);
    const pat = obj(ao.patienceSec, `${p}.patienceSec`);
    const party = obj(ao.partySize, `${p}.partySize`);
    const min = num(party.min, `${p}.partySize.min`, 1);
    const max = num(party.max, `${p}.partySize.max`, min);
    return {
      id,
      label: str(ao.label, `${p}.label`),
      kind: oneOf(ao.kind, ['existing', 'v4'] as const, `${p}.kind`),
      channelWeights: weights(ao.channelWeights, CHANNELS, `${p}.channelWeights`),
      langWeights: weights(ao.langWeights, LANGS, `${p}.langWeights`),
      patienceSec: {
        base: num(pat.base, `${p}.patienceSec.base`, 1),
        spread: num(pat.spread, `${p}.patienceSec.spread`),
      },
      partySize: { min, max },
      ...(ao.drinkChance !== undefined ? { drinkChance: Math.min(1, num(ao.drinkChance, `${p}.drinkChance`)) } : {}),
      ...(ao.drinkMix !== undefined ? { drinkMix: parseDrinkMix(ao.drinkMix, `${p}.drinkMix`) } : {}),
    };
  });
  if (archetypes.length === 0) fail('guests.archetypes', 'must not be empty');
  return {
    version: num(o.version, 'guests.version'),
    note: typeof o.note === 'string' ? o.note : undefined,
    archetypes,
  };
}

function parseDrinkMix(v: unknown, path: string): Record<string, number> {
  const o = obj(v, path);
  const out: Record<string, number> = {};
  for (const k of ['coffee', 'tea_juice', 'beer_wine']) out[k] = num(o[k], `${path}.${k}`);
  return out;
}

export function parseSceneConfig(raw: unknown): SceneConfig {
  const o = obj(raw, 'scene');
  return {
    lat: num(o.lat, 'scene.lat', -90),
    lon: num(o.lon, 'scene.lon', -180),
    radius_m: num(o.radius_m, 'scene.radius_m', 1),
    rotation_deg: num(o.rotation_deg, 'scene.rotation_deg', -360),
    name: str(o.name, 'scene.name'),
  };
}

const STAFF_IDS: readonly StaffId[] = ['anh', 'son'];
const POSTS: readonly PostId[] = ['kitchen', 'front'];
const ROLE_IDS: readonly RoleId[] = ['owner', 'cashier', 'cook', 'guest_walk', 'guest_car'];

export function parseStaff(raw: unknown): StaffContent {
  const o = obj(raw, 'staff');
  const staff = obj(o.staff, 'staff.staff');
  for (const k of Object.keys(staff)) if (!(STAFF_IDS as readonly string[]).includes(k)) fail(`staff.staff.${k}`, 'is not a staff id (anh, son)');
  const out = {} as StaffContent['staff'];
  let owners = 0;
  for (const id of STAFF_IDS) {
    const p = `staff.staff.${id}`;
    const e = obj(staff[id], p);
    const addr = obj(e.address, `${p}.address`);
    const skill = obj(e.skill, `${p}.skill`);
    const sk = {} as Record<PostId, number>;
    for (const post of POSTS) {
      const v = num(skill[post], `${p}.skill.${post}`, 0.5);
      if (v > 2) fail(`${p}.skill.${post}`, 'must be a number <= 2');
      sk[post] = v;
    }
    if (typeof e.owner !== 'boolean') fail(`${p}.owner`, 'must be true or false');
    if (e.owner) owners++;
    out[id] = {
      name: str(e.name, `${p}.name`),
      owner: e.owner,
      address: { vi: str(addr.vi, `${p}.address.vi`), en: str(addr.en, `${p}.address.en`) },
      skill: sk,
      apron: str(e.apron, `${p}.apron`),
    };
  }
  if (owners !== 1) fail('staff.staff', 'must have exactly one owner');
  return { version: num(o.version, 'staff.version'), note: typeof o.note === 'string' ? o.note : undefined, staff: out };
}

export function parseRoles(raw: unknown): RolesContent {
  const o = obj(raw, 'roles');
  const roles = obj(o.roles, 'roles.roles');
  const out = {} as RolesContent['roles'];
  for (const id of ROLE_IDS) {
    const p = `roles.roles.${id}`;
    const r = obj(roles[id], p);
    out[id] = { vi: str(r.vi, `${p}.vi`), en: str(r.en, `${p}.en`), descVi: str(r.descVi, `${p}.descVi`), descEn: str(r.descEn, `${p}.descEn`) };
  }
  const ui = {} as RolesContent['ui'];
  const uiRaw = obj(o.ui, 'roles.ui');
  for (const k of ROLE_UI_KEYS) ui[k] = bilingual(uiRaw[k], `roles.ui.${k}`);
  const reject = {} as RolesContent['reject'];
  const rejRaw = obj(o.reject, 'roles.reject');
  for (const k of REJECT_REASONS) reject[k] = bilingual(rejRaw[k], `roles.reject.${k}`);
  return { version: num(o.version, 'roles.version'), roles: out, ui, reject };
}

function bilingual(raw: unknown, path: string): BilingualText {
  const r = obj(raw, path);
  return { vi: str(r.vi, `${path}.vi`), en: str(r.en, `${path}.en`) };
}

export const ROLE_UI_KEYS: readonly RoleUiKey[] = [
  'tryRole', 'tryYes', 'tryNo', 'assistHint', 'exitRole', 'you', 'rotateNow', 'nextShift', 'swapSoon', 'newWalkGuest', 'newCarGuest',
  'eatIn', 'takeAway', 'cash', 'card', 'drive', 'liftNow', 'crispy', 'soggy', 'assisted',
];

export const REJECT_REASONS: readonly RejectReason[] = [
  'no_control', 'wrong_role', 'unknown_target', 'not_ready', 'busy', 'rotating', 'station_busy', 'already_done', 'wrong_dish',
  'table_dirty', 'table_occupied', 'table_too_small', 'invalid_line', 'on_break',
  'wrong_option', 'id_needed', 'no_alcohol', 'not_building', 'invalid_part', 'not_walkable', 'no_moment', 'nothing_to_help', 'nothing_to_restock',
];

const PORTION_KEYS: readonly PortionKey[] = ['baguettes', 'claypotPortions', 'porkPortions', 'drinkPortions', 'chickenPortions', 'noodlePortions', 'barUnits'];
export const MENU_BOARD_MAX = 12;

/**
 * Game menu (v6 2.2). `knownIds` are the ids of src/data/menuData.ts (passed in so the parser stays free of the data file):
 * an item either exists there or has a g- id with names, a price and `placeholder: true`. Errors name the path.
 */
export function parseMenu(raw: unknown, knownIds: ReadonlySet<string>): MenuContent {
  const o = obj(raw, 'menu');
  const classesRaw = obj(o.classes, 'menu.classes');
  const classes: MenuContent['classes'] = {};
  for (const k of Object.keys(classesRaw)) classes[k] = parseLabel(classesRaw[k], `menu.classes.${k}`);
  const seen = new Set<string>();
  const items: MenuItemDef[] = arr(o.items, 'menu.items').map((it, i) => {
    const p = `menu.items[${i}]`;
    const r = obj(it, p);
    const id = str(r.id, `${p}.id`);
    if (seen.has(id)) fail(`${p}.id`, `"${id}" is listed twice`);
    seen.add(id);
    const game = id.startsWith('g-');
    if (!game && !knownIds.has(id)) fail(`${p}.id`, `"${id}" is neither in menuData nor a g- item`);
    const kind = oneOf(r.kind, ['main', 'drink'] as const, `${p}.kind`);
    const cls = str(r.class, `${p}.class`);
    if (!classes[cls]) fail(`${p}.class`, `"${cls}" is not a key of menu.classes`);
    const item: MenuItemDef = {
      id,
      kind,
      class: cls,
      portions: arr(r.portions, `${p}.portions`).map((x, j) => oneOf(x, PORTION_KEYS, `${p}.portions[${j}]`)),
      board: r.board === true,
    };
    if (game) {
      item.nameVi = str(r.nameVi, `${p}.nameVi`);
      item.nameEn = str(r.nameEn, `${p}.nameEn`);
      const price = num(r.priceUsd, `${p}.priceUsd`, 0.01);
      if (Math.round(price * 100) !== price * 100) fail(`${p}.priceUsd`, 'must have at most two decimals');
      item.priceUsd = price;
      if (r.placeholder !== true) fail(`${p}.placeholder`, 'must be true on every g- item');
      item.placeholder = true;
    } else {
      if (r.priceUsd !== undefined) fail(`${p}.priceUsd`, 'must not be set for a menuData item (the price is read from menuData.ts)');
      if (r.nameVi !== undefined) item.nameVi = str(r.nameVi, `${p}.nameVi`);
      if (r.nameEn !== undefined) item.nameEn = str(r.nameEn, `${p}.nameEn`);
    }
    if (r.builder !== undefined) {
      item.builder = oneOf(r.builder, ['banh_mi'] as const, `${p}.builder`);
      if (cls !== 'banh_mi') fail(`${p}.builder`, 'is only for banh_mi items');
      item.filling = str(r.filling, `${p}.filling`);
    }
    if (r.alcohol !== undefined) {
      if (r.alcohol !== true && r.alcohol !== false) fail(`${p}.alcohol`, 'must be a boolean');
      if (r.alcohol && cls !== 'beer_wine') fail(`${p}.alcohol`, 'is only allowed in class beer_wine');
      if (r.alcohol) item.alcohol = true;
    }
    if (r.tags !== undefined) {
      item.tags = arr(r.tags, `${p}.tags`).map((x, j) => oneOf(x, MENU_TAGS, `${p}.tags[${j}]`));
    }
    if (r.weatherWeight !== undefined) item.weatherWeight = num(r.weatherWeight, `${p}.weatherWeight`);
    if (r.signature === true) item.signature = true;
    if (r.mix !== undefined) {
      if (kind !== 'main') fail(`${p}.mix`, 'is only for mains');
      item.mix = num(r.mix, `${p}.mix`);
    }
    if (r.weight !== undefined) {
      if (kind !== 'drink') fail(`${p}.weight`, 'is only for drinks');
      item.weight = num(r.weight, `${p}.weight`);
    }
    return item;
  });
  if (items.filter((x) => x.board).length > MENU_BOARD_MAX) fail('menu.items', `more than ${MENU_BOARD_MAX} items are on the board`);
  return { version: num(o.version, 'menu.version'), note: typeof o.note === 'string' ? o.note : undefined, currency: str(o.currency, 'menu.currency'), classes, items };
}


const FILLINGS: readonly FillingId[] = ['thit_nuong', 'ga_xe', 'dac_biet', 'heo_quay', 'chay'];
const PART_IDS: readonly BanhMiPart[] = ['bread', 'pate', 'mayo', 'filling', 'egg', 'cucumber', 'pickles', 'herbs', 'chili', 'soy'];

function prob(v: unknown, path: string): number {
  const n = num(v, path);
  if (n > 1) fail(path, 'must be a probability between 0 and 1');
  return n;
}

function parsePrefs(v: unknown, path: string, partial: boolean): Partial<BanhMiPrefs> {
  const o = obj(v, path);
  const out: Partial<BanhMiPrefs> = {};
  for (const k of ['big', 'pateFlip', 'mayoOff', 'egg', 'cucumberOff', 'picklesOff', 'herbsOff', 'soyOff'] as const) {
    if (o[k] === undefined) {
      if (!partial) fail(`${path}.${k}`, 'is required');
      continue;
    }
    out[k] = prob(o[k], `${path}.${k}`);
  }
  if (o.chili === undefined) {
    if (!partial) fail(`${path}.chili`, 'is required');
  } else {
    const c = arr(o.chili, `${path}.chili`);
    if (c.length !== 3) fail(`${path}.chili`, 'must have 3 weights');
    out.chili = [prob(c[0], `${path}.chili[0]`), prob(c[1], `${path}.chili[1]`), prob(c[2], `${path}.chili[2]`)];
    if (out.chili[0] + out.chili[1] + out.chili[2] <= 0) fail(`${path}.chili`, 'weights must not all be zero');
  }
  return out;
}

/** Bánh mì options (v6 3.1). Every part of BanhMiSpec exactly once; probabilities in 0..1; a phrase for every non-default value. */
export function parseBanhMi(raw: unknown): BanhMiContent {
  const o = obj(raw, 'banhmi');
  const breadsRaw = obj(o.breads, 'banhmi.breads');
  const bread = (k: 'regular' | 'big') => {
    const b = obj(breadsRaw[k], `banhmi.breads.${k}`);
    return { vi: str(b.vi, `banhmi.breads.${k}.vi`), en: str(b.en, `banhmi.breads.${k}.en`), priceAdd: num(b.priceAdd, `banhmi.breads.${k}.priceAdd`) };
  };
  const fillRaw = obj(o.fillings, 'banhmi.fillings');
  const fillings = {} as BanhMiContent['fillings'];
  for (const f of FILLINGS) {
    const r = obj(fillRaw[f], `banhmi.fillings.${f}`);
    fillings[f] = { vi: str(r.vi, `banhmi.fillings.${f}.vi`), en: str(r.en, `banhmi.fillings.${f}.en`), tray: str(r.tray, `banhmi.fillings.${f}.tray`), ...(r.vegan === true ? { vegan: true } : {}) };
  }
  const seen = new Set<string>();
  const parts: BanhMiPartDef[] = arr(o.parts, 'banhmi.parts').map((x, i) => {
    const p = `banhmi.parts[${i}]`;
    const r = obj(x, p);
    const id = oneOf(r.id, PART_IDS, `${p}.id`);
    if (seen.has(id)) fail(`${p}.id`, `"${id}" is listed twice`);
    seen.add(id);
    const def: BanhMiPartDef = { id, type: oneOf(r.type, ['choice', 'bool', 'filling', 'level'] as const, `${p}.type`), step: num(r.step, `${p}.step`, 1) };
    if (r.vi !== undefined) def.vi = r.vi as string | string[];
    if (r.en !== undefined) def.en = r.en as string | string[];
    if (r.values !== undefined) def.values = r.values as (string | number)[];
    if (r.default !== undefined) def.default = r.default as boolean | number | string;
    if (r.defaultBy !== undefined) def.defaultBy = r.defaultBy as Record<string, boolean>;
    if (r.notFor !== undefined) def.notFor = arr(r.notFor, `${p}.notFor`).map((f, j) => oneOf(f, FILLINGS, `${p}.notFor[${j}]`));
    if (r.priceAdd !== undefined) def.priceAdd = num(r.priceAdd, `${p}.priceAdd`);
    if (r.veganLabel !== undefined) def.veganLabel = parseLabel(r.veganLabel, `${p}.veganLabel`);
    return def;
  });
  for (const id of PART_IDS) if (!seen.has(id)) fail('banhmi.parts', `is missing the part "${id}"`);
  const steps = arr(o.steps, 'banhmi.steps').map((x, i) => {
    const r = obj(x, `banhmi.steps[${i}]`);
    return { n: num(r.n, `banhmi.steps[${i}].n`, 1), vi: str(r.vi, `banhmi.steps[${i}].vi`), en: str(r.en, `banhmi.steps[${i}].en`) };
  });
  const prefsRaw = obj(o.prefs, 'banhmi.prefs');
  const byRaw = obj(prefsRaw.byArchetype, 'banhmi.prefs.byArchetype');
  const byArchetype: Record<string, Partial<BanhMiPrefs>> = {};
  for (const k of Object.keys(byRaw)) byArchetype[k] = parsePrefs(byRaw[k], `banhmi.prefs.byArchetype.${k}`, true);
  const phrasesRaw = obj(o.phrases, 'banhmi.phrases');
  const phrases: BanhMiContent['phrases'] = {};
  for (const k of Object.keys(phrasesRaw)) {
    const r = obj(phrasesRaw[k], `banhmi.phrases.${k}`);
    phrases[k] = { vi: str(r.vi, `banhmi.phrases.${k}.vi`), en: str(r.en, `banhmi.phrases.${k}.en`), mix: str(r.mix, `banhmi.phrases.${k}.mix`) };
  }
  // every value that differs from some default has a phrase in all three languages
  for (const need of ['big', 'pate:true', 'pate:false', 'mayo:false', 'egg:true', 'cucumber:false', 'pickles:false', 'herbs:false', 'chili:0', 'chili:2', 'soy:false']) {
    if (!phrases[need]) fail('banhmi.phrases', `is missing "${need}"`);
  }
  const sc = obj(o.scoring, 'banhmi.scoring');
  return {
    version: num(o.version, 'banhmi.version'),
    note: typeof o.note === 'string' ? o.note : undefined,
    breads: { regular: bread('regular'), big: bread('big') },
    fillings,
    parts,
    steps,
    prefs: { default: parsePrefs(prefsRaw.default, 'banhmi.prefs.default', false) as BanhMiPrefs, byArchetype },
    phrases,
    scoring: {
      perfectBonus: num(sc.perfectBonus, 'banhmi.scoring.perfectBonus'),
      perPart: num(sc.perPart, 'banhmi.scoring.perPart'),
      wrongFilling: num(sc.wrongFilling, 'banhmi.scoring.wrongFilling'),
      wrongBread: num(sc.wrongBread, 'banhmi.scoring.wrongBread'),
      maxPenalty: num(sc.maxPenalty, 'banhmi.scoring.maxPenalty', 1),
      minBuildSec: num(sc.minBuildSec, 'banhmi.scoring.minBuildSec'),
      perLayerSec: num(sc.perLayerSec, 'banhmi.scoring.perLayerSec'),
    },
  };
}

// ---------- couple.json (v6 8.3) ----------

const COUPLE_KINDS: readonly CoupleKind[] = ['help', 'rest', 'handoff', 'quiet', 'compliment', 'closing'];
const COUPLE_EFFECTS: readonly CoupleEffect[] = ['help', 'rest', 'none', 'share_drink', 'walk_home'];
/** The numbers each kind needs besides `cooldownSec`, `effect` and `emote`. */
const COUPLE_NUMBERS: Record<CoupleKind, readonly (keyof CoupleMomentCfg)[]> = {
  help: ['backlog', 'busySec', 'idleSec'],
  rest: ['busyStretchSec', 'busyShare', 'backlogMax', 'breakSec', 'acceptShare'],
  handoff: ['chance'],
  quiet: ['emptySec', 'shareSec'],
  compliment: ['chance'],
  closing: ['walkHomeSec', 'reofferSec'],
};

export function parseCouple(raw: unknown): CoupleContent {
  const o = obj(raw, 'couple');
  const pol = obj(o.policy, 'couple.policy');
  const weights = obj(pol.langWeights, 'couple.policy.langWeights');
  const policy: CoupleContent['policy'] = {
    minGapSec: num(pol.minGapSec, 'couple.policy.minGapSec', 1),
    maxPerDay: num(pol.maxPerDay, 'couple.policy.maxPerDay', 1),
    replyWindowSec: num(pol.replyWindowSec, 'couple.policy.replyWindowSec', 1),
    replyDelaySec: num(pol.replyDelaySec, 'couple.policy.replyDelaySec', 0),
    langWeights: { vi: num(weights.vi, 'couple.policy.langWeights.vi'), mix: num(weights.mix, 'couple.policy.langWeights.mix') },
  };
  const rawMoments = obj(o.moments, 'couple.moments');
  const moments = {} as CoupleContent['moments'];
  for (const k of COUPLE_KINDS) {
    const p = `couple.moments.${k}`;
    const m = obj(rawMoments[k], p);
    const cfg: CoupleMomentCfg = {
      cooldownSec: num(m.cooldownSec, `${p}.cooldownSec`),
      effect: oneOf(m.effect, COUPLE_EFFECTS, `${p}.effect`),
      emote: oneOf(m.emote, ['heart', 'cup'] as const, `${p}.emote`),
    };
    for (const key of COUPLE_NUMBERS[k]) (cfg as unknown as Record<string, number>)[key] = num(m[key], `${p}.${key}`);
    if (typeof m.clip === 'string') cfg.clip = m.clip;
    if (Array.isArray(m.clips)) cfg.clips = m.clips.map((c, i) => str(c, `${p}.clips.${i}`));
    if (m.noReplyWindow === true) cfg.noReplyWindow = true;
    moments[k] = cfg;
  }
  const seen = new Set<string>();
  const lines: CoupleLine[] = arr(o.lines, 'couple.lines').map((raw, i) => {
    const p = `couple.lines.${i}`;
    const l = obj(raw, p);
    const id = str(l.id, `${p}.id`);
    if (seen.has(id)) fail(`${p}.id`, `"${id}" is used twice`);
    seen.add(id);
    const line: CoupleLine = {
      id,
      moment: oneOf(l.moment, COUPLE_KINDS, `${p}.moment`),
      part: oneOf(l.part, ['open', 'reply', 'decline'] as const, `${p}.part`),
      speaker: oneOf(l.speaker, STAFF_IDS, `${p}.speaker`),
      vi: str(l.vi, `${p}.vi`),
      en: str(l.en, `${p}.en`),
      mix: str(l.mix, `${p}.mix`),
    };
    if (l.accept === true) line.accept = true;
    return line;
  });
  const count = (kind: CoupleKind, part: string, who: StaffId) => lines.filter((l) => l.moment === kind && l.part === part && l.speaker === who).length;
  for (const k of COUPLE_KINDS) {
    for (const who of STAFF_IDS) {
      if (count(k, 'open', who) < 3) fail(`couple.lines`, `${k} needs at least 3 open lines for ${who}`);
      if (count(k, 'reply', who) < 3) fail(`couple.lines`, `${k} needs at least 3 reply lines for ${who}`);
      if ((k === 'rest' || k === 'closing') && count(k, 'decline', who) < 2) fail(`couple.lines`, `${k} needs at least 2 decline lines for ${who}`);
    }
  }
  const day = obj(o.dayEnd, 'couple.dayEnd');
  const dayEnd = { title: bilingual(day.title, 'couple.dayEnd.title'), newDay: bilingual(day.newDay, 'couple.dayEnd.newDay'), report: bilingual(day.report, 'couple.dayEnd.report'), stay: bilingual(day.stay, 'couple.dayEnd.stay') };
  return { version: num(o.version, 'couple.version'), note: typeof o.note === 'string' ? o.note : undefined, policy, moments, lines, dayEnd };
}

// ---------- weather (v6.1 3, 4) ----------

const rangePair = (v: unknown, path: string, lo: number, hi: number): [number, number] => {
  const a = arr(v, path);
  if (a.length !== 2) fail(path, 'must be [min, max]');
  const x = num(a[0], `${path}[0]`, lo);
  const y = num(a[1], `${path}[1]`, lo);
  if (x > y || y > hi) fail(path, `must be ascending and at most ${hi}`);
  return [x, y];
};

function tagMap(v: unknown, path: string): Partial<Record<MenuTag, number>> {
  const o = obj(v, path);
  const out: Partial<Record<MenuTag, number>> = {};
  for (const k of Object.keys(o)) out[oneOf(k, MENU_TAGS, `${path}.${k}`)] = num(o[k], `${path}.${k}`);
  return out;
}

export function parseWeather(raw: unknown): WeatherContent {
  const o = obj(raw, 'weather');
  const statesRaw = obj(o.states, 'weather.states');
  const states = {} as Record<WeatherId, WeatherStateDef>;
  for (const id of WEATHER_IDS) {
    const p = `weather.states.${id}`;
    const r = obj(statesRaw[id], p);
    states[id] = {
      vi: str(r.vi, `${p}.vi`),
      en: str(r.en, `${p}.en`),
      patio: oneOf(r.patio, ['open', 'closed'] as const, `${p}.patio`),
      defaultTempF: num(r.defaultTempF, `${p}.defaultTempF`, -20),
      defaultIntensity: num(r.defaultIntensity, `${p}.defaultIntensity`),
      arrivalScale: num(r.arrivalScale, `${p}.arrivalScale`),
      channelScale: weights(r.channelScale, CHANNELS, `${p}.channelScale`),
      indoorShift: (() => {
        const n = r.indoorShift;
        if (typeof n !== 'number' || !Number.isFinite(n) || n < -1 || n > 1) fail(`${p}.indoorShift`, 'must be a number between -1 and 1');
        return n;
      })(),
      tagScale: tagMap(r.tagScale, `${p}.tagScale`),
      weightBy: tagMap(r.weightBy, `${p}.weightBy`),
      drinkChanceScale: num(r.drinkChanceScale, `${p}.drinkChanceScale`),
      restockEvery: Math.round(num(r.restockEvery, `${p}.restockEvery`)),
    };
  }
  if (states.clear.patio !== 'open') fail('weather.states.clear.patio', 'must be open');
  const live = obj(o.live, 'weather.live');
  const wet = obj(o.wetness, 'weather.wetness');
  const ramp = obj(o.rampSec, 'weather.rampSec');
  const seasonsRaw = obj(o.seasons, 'weather.seasons');
  const seasons = {} as Record<SeasonId, SeasonDef>;
  for (const id of SEASON_IDS) {
    const p = `weather.seasons.${id}`;
    const r = obj(seasonsRaw[id], p);
    const segments = arr(r.segments, `${p}.segments`).map((sg, i) => {
      const q = `${p}.segments[${i}]`;
      const sr = obj(sg, q);
      const seg: SeasonDef['segments'][number] = {
        id: oneOf(sr.id, WEATHER_IDS, `${q}.id`),
        at: rangePair(sr.at, `${q}.at`, 0, 1),
        intensity: rangePair(sr.intensity, `${q}.intensity`, 0, 1),
        tempF: rangePair(sr.tempF, `${q}.tempF`, -20, 140),
      };
      if (sr.gate !== undefined) seg.gate = num(sr.gate, `${q}.gate`);
      return seg;
    });
    if (segments.length === 0) fail(`${p}.segments`, 'must not be empty');
    const draws = Math.round(num(r.draws, `${p}.draws`));
    if (draws !== 3 * segments.length) fail(`${p}.draws`, `must be 3 per segment (${3 * segments.length})`);
    seasons[id] = { vi: str(r.vi, `${p}.vi`), en: str(r.en, `${p}.en`), draws, rampSec: num(r.rampSec, `${p}.rampSec`, 1), segments };
  }
  return {
    version: num(o.version, 'weather.version'),
    states,
    live: {
      hotF: num(live.hotF, 'weather.live.hotF'),
      hotOffF: num(live.hotOffF, 'weather.live.hotOffF'),
      coolF: num(live.coolF, 'weather.live.coolF'),
      coolOffF: num(live.coolOffF, 'weather.live.coolOffF'),
      dustWindMph: num(live.dustWindMph, 'weather.live.dustWindMph'),
      dustHumidityPct: num(live.dustHumidityPct, 'weather.live.dustHumidityPct'),
    },
    wetness: {
      riseSec: num(wet.riseSec, 'weather.wetness.riseSec', 1),
      fallSec: num(wet.fallSec, 'weather.wetness.fallSec', 1),
      lightCap: num(wet.lightCap, 'weather.wetness.lightCap'),
      monsoonCap: num(wet.monsoonCap, 'weather.wetness.monsoonCap'),
      patioReopenBelow: num(wet.patioReopenBelow, 'weather.wetness.patioReopenBelow'),
    },
    rampSec: { player: num(ramp.player, 'weather.rampSec.player', 1), live: num(ramp.live, 'weather.rampSec.live', 1) },
    seasons,
  };
}
