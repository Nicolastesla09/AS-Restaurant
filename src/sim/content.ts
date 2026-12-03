// Runtime validators that turn raw JSON from src/content into the typed content in types.ts.
// Each parser throws an Error naming the offending path.

import type {
  Channel,
  DialogueContent,
  DialogueLine,
  GuestArchetypeDef,
  GuestsContent,
  Lang,
  RecipeStep,
  RecipesContent,
  SceneConfig,
  StationId,
  StepRole,
} from './types.ts';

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

function parseStep(v: unknown, path: string): RecipeStep {
  const o = obj(v, path);
  return {
    name: str(o.name, `${path}.name`),
    role: oneOf(o.role, ROLES, `${path}.role`),
    station: o.station === null ? null : oneOf(o.station, STATIONS, `${path}.station`),
    handsSec: num(o.handsSec, `${path}.handsSec`),
    stationSec: num(o.stationSec, `${path}.stationSec`),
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
  return {
    version: num(o.version, 'recipes.version'),
    note: typeof o.note === 'string' ? o.note : undefined,
    dishes,
    service: {
      takeOrder: parseSteps(svc.takeOrder, 'recipes.service.takeOrder'),
      handoff: parseSteps(svc.handoff, 'recipes.service.handoff'),
      patioRun: parseSteps(svc.patioRun, 'recipes.service.patioRun'),
      bus: parseSteps(svc.bus, 'recipes.service.bus'),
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
    };
  });
  if (archetypes.length === 0) fail('guests.archetypes', 'must not be empty');
  return {
    version: num(o.version, 'guests.version'),
    note: typeof o.note === 'string' ? o.note : undefined,
    archetypes,
  };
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
