import { MENU_ITEMS } from '../data/menuData.ts';
import type {
  CustomerArchetype,
  LimitingResource,
  RehearsalArrival,
  RehearsalInputs,
  RehearsalPreparedPortions,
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

function nextHandsSlot(
  earliestStart: number,
  duration: number,
  breakStart: number,
  breakEnd: number
): { start: number; delayedByBreak: boolean } {
  let start = earliestStart;
  let delayedByBreak = false;

  if (breakEnd > breakStart) {
    // If hands action starts inside the break or overlaps the break window, wait until break ends
    if (start < breakEnd && start + duration > breakStart) {
      start = breakEnd;
      delayedByBreak = true;
    }
  }

  return { start, delayedByBreak };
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

export function runLunchRushRehearsal(
  inputs: RehearsalInputs,
  cohort: RehearsalArrival[]
): RehearsalRunResult {
  const burnerCount = Math.max(1, Math.min(6, Math.round(inputs.burnerCount)));
  const burnerFreeAt = Array.from({ length: burnerCount }, () => 0);
  let anhFreeAt = 0;

  const breakStart = Math.max(0, inputs.breakStartMin);
  const breakEnd =
    inputs.breakDurationMin > 0 ? breakStart + inputs.breakDurationMin : breakStart;

  const remaining: RehearsalPreparedPortions = { ...inputs.preparedPortions };
  const sortedCohort = [...cohort].sort((a, b) => a.arrivalMin - b.arrivalMin);

  let firstLimitingResource: LimitingResource = 'none';
  let firstLimitingAt = Number.POSITIVE_INFINITY;
  let bottleneckDetail = 'All guests served smoothly without resource contention.';

  const recordBottleneck = (
    resource: LimitingResource,
    atMin: number,
    detail: string
  ) => {
    if (resource === 'none') return;
    if (atMin < firstLimitingAt) {
      firstLimitingAt = atMin;
      firstLimitingResource = resource;
      bottleneckDetail = detail;
    }
  };

  const tickets: RehearsalTicketResult[] = [];

  for (const guest of sortedCohort) {
    const dish = MENU_ITEMS.find((m) => m.id === guest.dishId) ?? MENU_ITEMS[0];

    // Check prepared portions before scheduling
    let missingPortion = false;
    if (dish.category === 'banh_mi' && (remaining.baguettes <= 0 || remaining.porkPortions <= 0)) {
      missingPortion = true;
    } else if (dish.category === 'com_nieu' && remaining.claypotPortions <= 0) {
      missingPortion = true;
    } else if (dish.category === 'refreshers' && remaining.drinkPortions <= 0) {
      missingPortion = true;
    } else if (dish.category === 'favorites' && remaining.porkPortions <= 0) {
      missingPortion = true;
    }

    if (missingPortion) {
      recordBottleneck(
        'prepared_portions',
        guest.arrivalMin,
        `${guest.guestLabel} could not get ${dish.nameEn} at ${guest.arrivalMin.toFixed(1)}m because prepared portions reached 0.`
      );
      tickets.push({
        guestIndex: guest.guestIndex,
        guestLabel: guest.guestLabel,
        dishName: dish.nameEn,
        category: dish.category,
        arrivalMin: guest.arrivalMin,
        startMin: null,
        readyMin: null,
        waitMin: null,
        quotedWindowMin: inputs.quotedWindowMin,
        withinQuoted: false,
        stockedOut: true,
        limitingFactor: 'prepared_portions',
      });
      continue;
    }

    // Consume prepared portions
    if (dish.category === 'banh_mi') {
      remaining.baguettes -= 1;
      remaining.porkPortions -= 1;
    } else if (dish.category === 'com_nieu') {
      remaining.claypotPortions -= 1;
    } else if (dish.category === 'refreshers') {
      remaining.drinkPortions -= 1;
    } else {
      remaining.porkPortions -= 1;
    }

    const { handsPrepMin, burnerMin, handsFinishMin } = dish.timing;
    let ticketLimiter: LimitingResource = 'none';

    if (burnerMin > 0) {
      // Claypot requires BOTH an available burner AND Anh's hands to begin
      let earliestBurnerIdx = 0;
      for (let i = 1; i < burnerFreeAt.length; i++) {
        if (burnerFreeAt[i] < burnerFreeAt[earliestBurnerIdx]) {
          earliestBurnerIdx = i;
        }
      }
      const burnerReady = burnerFreeAt[earliestBurnerIdx];
      const bothReady = Math.max(guest.arrivalMin, anhFreeAt, burnerReady);

      const prepSlot = nextHandsSlot(bothReady, handsPrepMin, breakStart, breakEnd);
      const startMin = prepSlot.start;
      const prepEnd = startMin + handsPrepMin;
      anhFreeAt = prepEnd;

      if (burnerReady > guest.arrivalMin && burnerReady >= anhFreeAt - handsPrepMin) {
        ticketLimiter = 'claypot_burners';
        recordBottleneck(
          'claypot_burners',
          guest.arrivalMin,
          `All ${burnerCount} claypot burners were busy when ${guest.guestLabel} ordered ${dish.nameEn} at ${guest.arrivalMin.toFixed(1)}m.`
        );
      } else if (prepSlot.delayedByBreak) {
        ticketLimiter = 'break_window';
        recordBottleneck(
          'break_window',
          bothReady,
          `${guest.guestLabel}'s ${dish.nameEn} waited for Anh's ${inputs.breakDurationMin}-min break (${breakStart}–${breakEnd}m).`
        );
      } else if (anhFreeAt - handsPrepMin > guest.arrivalMin) {
        ticketLimiter = 'anh_hands';
        recordBottleneck(
          'anh_hands',
          guest.arrivalMin,
          `Anh's hands were busy with another order when ${guest.guestLabel} arrived at ${guest.arrivalMin.toFixed(1)}m.`
        );
      }

      const cookDone = prepEnd + burnerMin;
      // Burner remains occupied until Anh's hands lift the lid & finish serving
      const finishSlot = nextHandsSlot(Math.max(cookDone, anhFreeAt), handsFinishMin, breakStart, breakEnd);
      const readyMin = Number((finishSlot.start + handsFinishMin).toFixed(1));
      anhFreeAt = readyMin;
      burnerFreeAt[earliestBurnerIdx] = readyMin;

      if (finishSlot.delayedByBreak && ticketLimiter === 'none') {
        ticketLimiter = 'break_window';
        recordBottleneck(
          'break_window',
          cookDone,
          `Claypot lid lift for ${guest.guestLabel} waited for Anh to return from her break at ${breakEnd}m.`
        );
      }

      const waitMin = Number((readyMin - guest.arrivalMin).toFixed(1));
      tickets.push({
        guestIndex: guest.guestIndex,
        guestLabel: guest.guestLabel,
        dishName: dish.nameEn,
        category: dish.category,
        arrivalMin: guest.arrivalMin,
        startMin: Number(startMin.toFixed(1)),
        readyMin,
        waitMin,
        quotedWindowMin: inputs.quotedWindowMin,
        withinQuoted: waitMin <= inputs.quotedWindowMin,
        stockedOut: false,
        limitingFactor: ticketLimiter,
      });
    } else {
      const totalHands = handsPrepMin + handsFinishMin;
      const earliest = Math.max(guest.arrivalMin, anhFreeAt);
      const slot = nextHandsSlot(earliest, totalHands, breakStart, breakEnd);

      if (slot.delayedByBreak) {
        ticketLimiter = 'break_window';
        recordBottleneck(
          'break_window',
          earliest,
          `${guest.guestLabel}'s ${dish.nameEn} paused until Anh returned from break at ${breakEnd}m.`
        );
      } else if (anhFreeAt > guest.arrivalMin) {
        ticketLimiter = 'anh_hands';
        recordBottleneck(
          'anh_hands',
          guest.arrivalMin,
          `Anh's hands were occupied when ${guest.guestLabel} arrived at ${guest.arrivalMin.toFixed(1)}m.`
        );
      }

      const readyMin = Number((slot.start + totalHands).toFixed(1));
      anhFreeAt = readyMin;
      const waitMin = Number((readyMin - guest.arrivalMin).toFixed(1));

      tickets.push({
        guestIndex: guest.guestIndex,
        guestLabel: guest.guestLabel,
        dishName: dish.nameEn,
        category: dish.category,
        arrivalMin: guest.arrivalMin,
        startMin: Number(slot.start.toFixed(1)),
        readyMin,
        waitMin,
        quotedWindowMin: inputs.quotedWindowMin,
        withinQuoted: waitMin <= inputs.quotedWindowMin,
        stockedOut: false,
        limitingFactor: ticketLimiter,
      });
    }
  }

  const servedTickets = tickets.filter((t) => !t.stockedOut && t.waitMin !== null);
  const longestWaitMin =
    servedTickets.length > 0
      ? Math.max(...servedTickets.map((t) => t.waitMin ?? 0))
      : 0;
  const averageWaitMin =
    servedTickets.length > 0
      ? Number(
          (
            servedTickets.reduce((sum, t) => sum + (t.waitMin ?? 0), 0) /
            servedTickets.length
          ).toFixed(1)
        )
      : 0;
  const withinQuotedCount = servedTickets.filter((t) => t.withinQuoted).length;

  return {
    simulated: true,
    inputs: {
      ...inputs,
      preparedPortions: { ...inputs.preparedPortions },
    },
    cohort: sortedCohort,
    tickets,
    longestWaitMin,
    averageWaitMin,
    withinQuotedCount,
    servedCount: servedTickets.length,
    stockedOutCount: tickets.filter((t) => t.stockedOut).length,
    totalTickets: tickets.length,
    firstLimitingResource,
    bottleneckDetail,
    remainingPortions: remaining,
  };
}
