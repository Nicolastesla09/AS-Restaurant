import { dialogueContent, guestsContent } from '../content/index.ts';
import { MENU_ITEMS } from '../data/menuData.ts';
import { recipeFromMenuTiming } from '../sim/recipes.ts';
import { runScenario, type SimContent } from '../sim/engine.ts';
import { DEFAULT_SIM_INPUTS } from '../sim/scenario.ts';
import type { LimitingResourceId, SimInputs } from '../sim/types.ts';
import type {
  CustomerArchetype,
  LimitingResource,
  RehearsalArrival,
  RehearsalInputs,
  RehearsalRunResult,
  RehearsalTicketResult,
} from '../types/index.ts';

export const DEFAULT_REHEARSAL_INPUTS: RehearsalInputs = {
  guestCount: 8,
  arrivalWindowMin: 10,
  burnerCount: 2,
  breakDurationMin: 5,
  breakStartMin: 3,
  quotedWindowMin: 12,
  rehearsalBrbEnabled: false,
  preparedPortions: {
    baguettes: 10,
    claypotPortions: 6,
    porkPortions: 10,
    drinkPortions: 10,
  },
};

const ARCHETYPES: CustomerArchetype[] = [
  'ASU Student',
  'Downtown Tech Worker',
  'AZ Spice Lover',
  'Snowbird',
  'Vietnamese Expat',
];

const REHEARSAL_DISH_IDS = [
  'cn-thit-kho',
  'bm-bbq-pork',
  'cn-shaking-beef',
  'bm-saigon-classic',
  'cn-ca-kho-to',
  'ref-ca-phe-sua-da',
  'fav-bun-thit-nuong',
  'cn-thit-kho',
];

function createSeededRng(seed: number): () => number {
  let state = (seed >>> 0) || 1;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function generateArrivalCohort(
  guestCount: number,
  arrivalWindowMin: number,
  seed = 2026
): RehearsalArrival[] {
  const rng = createSeededRng(seed);
  const count = Math.max(1, Math.min(24, Math.round(guestCount)));
  const windowLen = Math.max(1, arrivalWindowMin);

  const rawTimes: number[] = [];
  for (let i = 0; i < count; i++) {
    const base = (i / Math.max(1, count - 1)) * windowLen;
    const jitter = (rng() - 0.5) * (windowLen / count) * 0.7;
    const clamped = Math.max(0, Math.min(windowLen, Number((base + jitter).toFixed(1))));
    rawTimes.push(clamped);
  }
  rawTimes.sort((a, b) => a - b);

  return rawTimes.map((arrivalMin, idx) => {
    const dishId = REHEARSAL_DISH_IDS[(idx + (seed % 3)) % REHEARSAL_DISH_IDS.length];
    const dish = MENU_ITEMS.find((m) => m.id === dishId) ?? MENU_ITEMS[0];
    const archetype = ARCHETYPES[(idx + seed) % ARCHETYPES.length];
    return {
      guestIndex: idx + 1,
      guestLabel: `Guest ${idx + 1} (${archetype.split(' ')[0]})`,
      archetype,
      dishId: dish.id,
      dishName: dish.nameEn,
      category: dish.category,
      arrivalMin,
    };
  });
}

export function formatLimitingResource(res: LimitingResource): string {
  switch (res) {
    case 'claypot_burners':
      return 'Claypot burners (all burners occupied)';
    case 'anh_hands':
      return "Anh's hands (solo prep/finish queue)";
    case 'break_window':
      return 'Scheduled 5-min away break';
    case 'prepared_portions':
      return 'Prepared portions ran out';
    default:
      return 'None — service kept up smoothly';
  }
}

/**
 * Compatibility layer: the original rehearsal API, now backed by src/sim.
 *
 * The cohort is replayed as scheduled walk-up arrivals. Each dish uses the minute-based timing in
 * menuData (a burner dish needs a burner and Anh together to start and keeps the burner until it is
 * served, v2 rule). Order taking, pack and hand-off are instant here because the original model had no
 * window work; Son is present but never the limit. Patience is off, as it was in the original.
 */
const COMPAT_SEED = 2026;

function buildCompatContent(): SimContent {
  const dishes: SimContent['recipes']['dishes'] = {};
  for (const item of MENU_ITEMS) {
    if (item.timing) dishes[item.id] = recipeFromMenuTiming(item.timing);
  }
  const instant = (name: string, station: 'pack' | 'window' | null) => ({
    name,
    role: 'window' as const,
    station,
    handsSec: 0,
    stationSec: 0,
  });
  return {
    recipes: {
      version: 1,
      dishes,
      service: {
        takeOrder: [instant('take_order', null)],
        handoff: [instant('pack', 'pack'), instant('hand_off', 'window')],
        patioRun: [instant('run', null)],
        bus: [{ ...instant('bus', null), role: 'any' }],
      },
    },
    dialogue: dialogueContent,
    guests: guestsContent,
  };
}

function toLegacyResource(res: LimitingResourceId | 'none'): LimitingResource {
  switch (res) {
    case 'burner':
      return 'claypot_burners';
    case 'anh':
    case 'son':
      return 'anh_hands';
    case 'break':
      return 'break_window';
    case 'portions':
      return 'prepared_portions';
    default:
      return 'none';
  }
}

const round1 = (n: number) => Number(n.toFixed(1));

export function runLunchRushRehearsal(
  inputs: RehearsalInputs,
  cohort: RehearsalArrival[]
): RehearsalRunResult {
  const burnerCount = Math.max(1, Math.min(6, Math.round(inputs.burnerCount)));
  const breakStart = Math.max(0, inputs.breakStartMin);
  const sortedCohort = [...cohort].sort((a, b) => a.arrivalMin - b.arrivalMin);

  const simInputs: SimInputs = {
    ...DEFAULT_SIM_INPUTS,
    burnerCount,
    sonPresent: true,
    crossCover: false,
    breaks:
      inputs.breakDurationMin > 0
        ? [{ staff: 'anh', startSec: Math.round(breakStart * 60), durationSec: Math.round(inputs.breakDurationMin * 60) }]
        : [],
    arrivalRates: [],
    channelSplit: null,
    dishMix: null,
    scheduledArrivals: sortedCohort.map((g) => ({
      atSec: Math.round(g.arrivalMin * 60),
      dishId: g.dishId,
      archetype: g.archetype,
      channel: 'walk_up' as const,
    })),
    quotedWindowSec: Math.round(inputs.quotedWindowMin * 60),
    inventory: {
      baguettes: inputs.preparedPortions.baguettes,
      claypotPortions: inputs.preparedPortions.claypotPortions,
      porkPortions: inputs.preparedPortions.porkPortions,
      drinkPortions: inputs.preparedPortions.drinkPortions,
    },
    patienceEnabled: false,
    limitGraceSec: 1,
  };

  const sim = runScenario(buildCompatContent(), simInputs, COMPAT_SEED);
  const report = sim.report();

  // Guests are created in cohort order, so guest N is cohort entry N.
  const byGuest = new Map(report.tickets.map((t) => [t.guestId, t]));
  const tickets: RehearsalTicketResult[] = sortedCohort.map((guest, idx) => {
    const dish = MENU_ITEMS.find((m) => m.id === guest.dishId) ?? MENU_ITEMS[0];
    const t = byGuest.get(`G${String(idx + 1).padStart(3, '0')}`);
    const served = !!t && !t.stockedOut && t.readyAt !== null;
    const waitMin = served ? round1((t!.readyAt! - t!.arrivedAt) / 60) : null;
    return {
      guestIndex: guest.guestIndex,
      guestLabel: guest.guestLabel,
      dishName: dish.nameEn,
      category: dish.category,
      arrivalMin: guest.arrivalMin,
      startMin: served && t!.startedAt !== null ? round1(t!.startedAt / 60) : null,
      readyMin: served ? round1(t!.readyAt! / 60) : null,
      waitMin,
      quotedWindowMin: inputs.quotedWindowMin,
      withinQuoted: waitMin !== null && waitMin <= inputs.quotedWindowMin,
      stockedOut: !!t?.stockedOut,
      limitingFactor: t?.stockedOut ? 'prepared_portions' : toLegacyResource(t?.limiting ?? 'none'),
    };
  });

  const served = tickets.filter((t) => !t.stockedOut && t.waitMin !== null);
  const longestWaitMin = served.length > 0 ? Math.max(...served.map((t) => t.waitMin ?? 0)) : 0;
  const averageWaitMin =
    served.length > 0 ? round1(served.reduce((sum, t) => sum + (t.waitMin ?? 0), 0) / served.length) : 0;
  const first = report.limiting[0];

  return {
    simulated: true,
    inputs: { ...inputs, preparedPortions: { ...inputs.preparedPortions } },
    cohort: sortedCohort,
    tickets,
    longestWaitMin,
    averageWaitMin,
    withinQuotedCount: served.filter((t) => t.withinQuoted).length,
    servedCount: served.length,
    stockedOutCount: tickets.filter((t) => t.stockedOut).length,
    totalTickets: tickets.length,
    firstLimitingResource: toLegacyResource(report.firstLimitingResource),
    bottleneckDetail: first ? first.detail : 'All guests served smoothly without resource contention.',
    remainingPortions: {
      baguettes: report.remainingInventory.baguettes,
      claypotPortions: report.remainingInventory.claypotPortions,
      porkPortions: report.remainingInventory.porkPortions,
      drinkPortions: report.remainingInventory.drinkPortions,
    },
  };
}
