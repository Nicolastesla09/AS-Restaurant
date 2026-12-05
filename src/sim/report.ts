// Rehearsal report (plan 6.8). The collector listens to the event log and to a few per-tick samples,
// and builds the report on demand. It never influences the simulation.
import type {
  Channel,
  ChannelWait,
  LimitingEntry,
  LimitingResourceId,
  PostId,
  BanhMiPart,
  BanhMiReport,
  CoupleReport,
  MenuReport,
  SimEvent,
  SimReport,
  StaffId,
  TableArea,
  StationId,
  TicketReport,
} from './types.ts';

const CHANNELS: readonly Channel[] = ['drive_thru', 'walk_up', 'dine_in'];

export interface TickSample {
  now: number;
  staffBusy: Record<StaffId, boolean>;
  /** The post each present person holds this tick (absent people are null). */
  posts: Record<StaffId, PostId | null>;
  /** Whether the holder of each post is busy (a post nobody holds counts as not busy). */
  postBusy: Record<PostId, boolean>;
  /** Units of each station that are running a step this tick. */
  stationBusy: Partial<Record<StationId, number>>;
  lane: number;
  counter: number;
  /** Seats with a guest and seats in total, per area. */
  seatsTaken: Record<TableArea, number>;
  seatsTotal: Record<TableArea, number>;
  openTickets: number;
}

interface GuestInfo {
  arrivedAt: number;
  channel: Channel;
  archetype: string;
  dishId: string;
}

interface TicketInfo {
  ticketId: string;
  guestId: string;
  dishId: string;
  placedAt: number | null;
  startedAt: number | null;
  readyAt: number | null;
  handedOffAt: number | null;
  stockedOut: boolean;
  limiting: LimitingResourceId | 'none';
}

export interface ReportCollector {
  onEvent(event: SimEvent): void;
  sample(sample: TickSample): void;
  /** A task has been waiting for `resource` since `since`; `detail` is only used the first time it matters. */
  blocked(args: {
    resource: LimitingResourceId;
    since: number;
    now: number;
    detail: () => string;
    ticketId?: string | null;
  }): void;
  /** One finished hand-over of `sec` seconds (walk plus talk). */
  handoff(sec: number): void;
  /** A crisp step lost its flag shortly after a rotation request. */
  crispLostNearRotation(): void;
  /** An instantaneous limit (lane full, stocked out). */
  limit(resource: LimitingResourceId, now: number, detail: string): void;
  build(now: number): Omit<SimReport, 'remainingInventory' | 'player' | 'weather'>;
}

export function createReportCollector(opts: {
  quotedWindowSec: number;
  stationCapacity: Partial<Record<StationId, number>>;
  graceSec: number;
  /** Item kinds for the menu block (drinks, alcohol); without it the block counts dishes only. */
  menu?: ReadonlyArray<{ id: string; kind: string; alcohol: boolean }>;
}): ReportCollector {
  const guests = new Map<string, GuestInfo>();
  const tickets = new Map<string, TicketInfo>();
  const ticketOrder: string[] = [];
  const limiting = new Map<LimitingResourceId, LimitingEntry>();
  const blockedSec = new Map<LimitingResourceId, number>();
  const waits: Record<Channel, number[]> = { drive_thru: [], walk_up: [], dine_in: [] };

  let balked = 0;
  let abandoned = 0;
  let stockedOut = 0;
  let compliments = 0;
  let satisfactionSum = 0;
  let satisfactionCount = 0;
  let longestHandoffWaitSec = 0;
  let ticks = 0;
  const staffBusySec: Record<StaffId, number> = { anh: 0, son: 0 };
  const postBusySec: Record<PostId, number> = { kitchen: 0, front: 0 };
  const staffPostSec: Record<StaffId, Record<PostId, number>> = { anh: { kitchen: 0, front: 0 }, son: { kitchen: 0, front: 0 } };
  const rotation = { count: 0, skipped: 0, deferred: 0, handoffSec: 0, crispLostNearRotation: 0 };
  const stationBusySec: Partial<Record<StationId, number>> = {};
  const queueByMinute: SimReport['queueByMinute'] = [];
  const seated: Record<TableArea, number> = { indoor: 0, patio: 0 };
  const occupancy: Record<TableArea, { taken: number; total: number }> = { indoor: { taken: 0, total: 0 }, patio: { taken: 0, total: 0 } };
  let tableChecks = 0;
  const menuKind = new Map((opts.menu ?? []).map((m) => [m.id, m]));
  /** What each placed order is worth once it is handed off. */
  const orderInfo = new Map<string, { dishId: string; drinkId: string | null; priceUsd: number }>();
  const menuBlock: MenuReport = { byDish: {}, drinks: 0, alcohol: 0, idChecks: 0, idForgot: 0, salesUsd: 0, avgTicketUsd: 0 };
  const banhMi: BanhMiReport = { built: 0, byPlayer: 0, perfect: 0, playerPerfect: 0, mismatchByPart: {}, reactions: { perfect: 0, minor: 0, wrong: 0 } };

  const couple: CoupleReport = { moments: 0, byKind: { help: 0, rest: 0, handoff: 0, quiet: 0, compliment: 0, closing: 0 }, helps: 0, rests: 0, declined: 0, wentHome: 0 };

  const ticketFor = (id: string): TicketInfo | undefined => tickets.get(id);

  const noteLimit = (resource: LimitingResourceId, now: number, detail: string) => {
    if (!limiting.has(resource)) {
      limiting.set(resource, { resource, firstAtSec: now, blockedSec: 0, detail });
    }
  };

  const collector: ReportCollector = {
    onEvent(e) {
      switch (e.type) {
        case 'couple_moment':
          couple.moments += 1;
          couple.byKind[e.kind] += 1;
          break;
        case 'couple_help':
          couple.helps += 1;
          break;
        case 'couple_reply':
          if (!e.accept) couple.declined += 1;
          else if (e.kind === 'rest') couple.rests += 1;
          break;
        case 'went_home':
          couple.wentHome += 1;
          break;
        case 'guest_arrived':
          guests.set(e.guestId, { arrivedAt: e.t, channel: e.channel, archetype: e.archetype, dishId: e.dishId });
          break;
        case 'car_balked':
          balked += 1;
          break;
        case 'order_placed':
          tickets.set(e.ticketId, {
            ticketId: e.ticketId,
            guestId: e.guestId,
            dishId: e.dishId,
            placedAt: e.t,
            startedAt: null,
            readyAt: null,
            handedOffAt: null,
            stockedOut: false,
            limiting: 'none',
          });
          ticketOrder.push(e.ticketId);
          orderInfo.set(e.ticketId, { dishId: e.dishId, drinkId: e.drinkId ?? null, priceUsd: e.priceUsd ?? 0 });
          break;
        case 'id_checked':
          menuBlock.idChecks += 1;
          if (!e.ok) menuBlock.idForgot += 1;
          break;
        case 'banh_mi_built':
          banhMi.built += 1;
          if (e.by === 'player') banhMi.byPlayer += 1;
          if (e.mismatches.length === 0) {
            banhMi.perfect += 1;
            if (e.by === 'player') banhMi.playerPerfect += 1;
          }
          for (const part of e.mismatches as BanhMiPart[]) banhMi.mismatchByPart[part] = (banhMi.mismatchByPart[part] ?? 0) + 1;
          break;
        case 'guest_reacted':
          banhMi.reactions[e.verdict] += 1;
          break;
        case 'order_stocked_out': {
          stockedOut += 1;
          const id = `stockout-${e.guestId}`;
          tickets.set(id, {
            ticketId: id,
            guestId: e.guestId,
            dishId: e.dishId,
            placedAt: null,
            startedAt: null,
            readyAt: null,
            handedOffAt: null,
            stockedOut: true,
            limiting: 'portions',
          });
          ticketOrder.push(id);
          break;
        }
        case 'step_started': {
          const t = e.ticketId ? ticketFor(e.ticketId) : undefined;
          if (t && t.startedAt === null) t.startedAt = e.t;
          break;
        }
        case 'ticket_ready': {
          const t = ticketFor(e.ticketId);
          if (t) t.readyAt = e.t;
          break;
        }
        case 'handed_off': {
          const t = ticketFor(e.ticketId);
          const g = guests.get(e.guestId);
          const sold = orderInfo.get(e.ticketId);
          if (sold) {
            menuBlock.byDish[sold.dishId] = (menuBlock.byDish[sold.dishId] ?? 0) + 1;
            const main = menuKind.get(sold.dishId);
            if (main?.kind === 'drink') {
              menuBlock.drinks += 1;
              if (main.alcohol) menuBlock.alcohol += 1;
            }
            if (sold.drinkId) {
              menuBlock.drinks += 1;
              if (menuKind.get(sold.drinkId)?.alcohol) menuBlock.alcohol += 1;
            }
            menuBlock.salesUsd += sold.priceUsd;
          }
          if (t) {
            t.handedOffAt = e.t;
            if (t.readyAt !== null) longestHandoffWaitSec = Math.max(longestHandoffWaitSec, e.t - t.readyAt);
          }
          if (g) waits[g.channel].push(e.t - g.arrivedAt);
          break;
        }
        case 'guest_finished':
          satisfactionSum += e.satisfaction;
          satisfactionCount += 1;
          break;
        case 'compliment':
          compliments += 1;
          break;
        case 'guest_abandoned':
          abandoned += 1;
          break;
        case 'guest_seated':
          seated[e.area] += 1;
          break;
        case 'table_checked':
          tableChecks += 1;
          break;
        case 'staff_rotated':
          rotation.count += 1;
          break;
        case 'rotation_skipped':
          rotation.skipped += 1;
          break;
        case 'rotation_deferred':
          rotation.deferred += 1;
          break;
        default:
          break;
      }
    },

    sample(s) {
      ticks += 1;
      for (const id of ['anh', 'son'] as const) {
        if (s.staffBusy[id]) staffBusySec[id] += 1;
        const post = s.posts[id];
        if (post) staffPostSec[id][post] += 1;
      }
      for (const post of ['kitchen', 'front'] as const) if (s.postBusy[post]) postBusySec[post] += 1;
      for (const area of ['indoor', 'patio'] as const) {
        occupancy[area].taken += s.seatsTaken[area];
        occupancy[area].total += s.seatsTotal[area];
      }
      for (const station in s.stationBusy) {
        const id = station as StationId;
        stationBusySec[id] = (stationBusySec[id] ?? 0) + (s.stationBusy[id] ?? 0);
      }
      if (s.now % 60 === 0) {
        queueByMinute.push({ minute: s.now / 60, lane: s.lane, counter: s.counter, openTickets: s.openTickets });
      }
    },

    handoff(sec) {
      rotation.handoffSec += sec;
    },

    crispLostNearRotation() {
      rotation.crispLostNearRotation += 1;
    },

    blocked({ resource, since, now, detail, ticketId }) {
      blockedSec.set(resource, (blockedSec.get(resource) ?? 0) + 1);
      if (now - since < opts.graceSec) return;
      noteLimit(resource, now, detail());
      if (ticketId) {
        const t = ticketFor(ticketId);
        if (t && t.limiting === 'none') t.limiting = resource;
      }
    },

    limit(resource, now, detail) {
      blockedSec.set(resource, (blockedSec.get(resource) ?? 0) + 1);
      noteLimit(resource, now, detail);
    },

    build(now) {
      const entries = [...limiting.values()]
        .map((e) => ({ ...e, blockedSec: blockedSec.get(e.resource) ?? 0 }))
        .sort((a, b) => a.firstAtSec - b.firstAtSec);

      const byChannel: ChannelWait[] = CHANNELS.map((channel) => {
        const list = waits[channel];
        const total = list.reduce((a, b) => a + b, 0);
        return {
          channel,
          count: list.length,
          longestWaitSec: list.length ? Math.max(...list) : 0,
          averageWaitSec: list.length ? Math.round((total / list.length) * 10) / 10 : 0,
        };
      });
      const allWaits = CHANNELS.flatMap((c) => waits[c]);

      const ticketReports: TicketReport[] = ticketOrder.map((id) => {
        const t = tickets.get(id)!;
        const g = guests.get(t.guestId)!;
        const waitSec = t.handedOffAt !== null ? t.handedOffAt - g.arrivedAt : null;
        return {
          ticketId: t.ticketId,
          guestId: t.guestId,
          dishId: t.dishId,
          channel: g.channel,
          archetype: g.archetype,
          arrivedAt: g.arrivedAt,
          placedAt: t.placedAt,
          startedAt: t.startedAt,
          readyAt: t.readyAt,
          handedOffAt: t.handedOffAt,
          waitSec,
          withinQuote: waitSec !== null && waitSec <= opts.quotedWindowSec,
          stockedOut: t.stockedOut,
          limiting: t.limiting,
        };
      });

      const stationUtilization: SimReport['stationUtilization'] = {};
      for (const [station, cap] of Object.entries(opts.stationCapacity) as [StationId, number][]) {
        const denom = Math.max(1, ticks) * Math.max(1, cap);
        stationUtilization[station] = Math.round(((stationBusySec[station] ?? 0) / denom) * 1000) / 1000;
      }
      const denom = Math.max(1, ticks);
      return {
        durationSec: now,
        quotedWindowSec: opts.quotedWindowSec,
        guests: guests.size,
        servedCount: allWaits.length,
        ticketsWithinQuote: allWaits.filter((w) => w <= opts.quotedWindowSec).length,
        balked,
        abandoned,
        stockedOut,
        compliments,
        averageSatisfaction: satisfactionCount ? Math.round((satisfactionSum / satisfactionCount) * 10) / 10 : 0,
        longestWaitByChannel: byChannel,
        longestWaitSec: allWaits.length ? Math.max(...allWaits) : 0,
        longestHandoffWaitSec,
        firstLimitingResource: entries.length ? entries[0].resource : 'none',
        limiting: entries,
        staffUtilization: {
          anh: Math.round((staffBusySec.anh / denom) * 1000) / 1000,
          son: Math.round((staffBusySec.son / denom) * 1000) / 1000,
        },
        postUtilization: {
          kitchen: Math.round((postBusySec.kitchen / denom) * 1000) / 1000,
          front: Math.round((postBusySec.front / denom) * 1000) / 1000,
        },
        staffPostSec: {
          anh: { ...staffPostSec.anh },
          son: { ...staffPostSec.son },
        },
        rotation: { ...rotation },
        seatsByArea: {
          indoor: { seated: seated.indoor, avgOccupancy: occupancy.indoor.total ? Math.round((occupancy.indoor.taken / occupancy.indoor.total) * 1000) / 1000 : 0 },
          patio: { seated: seated.patio, avgOccupancy: occupancy.patio.total ? Math.round((occupancy.patio.taken / occupancy.patio.total) * 1000) / 1000 : 0 },
        },
        tableChecks,
        stationUtilization,
        queueByMinute: [...queueByMinute],
        tickets: ticketReports,
        menu: {
          ...menuBlock,
          byDish: { ...menuBlock.byDish },
          salesUsd: Math.round(menuBlock.salesUsd * 100) / 100,
          avgTicketUsd: allWaits.length ? Math.round((menuBlock.salesUsd / allWaits.length) * 100) / 100 : 0,
        },
        couple: { ...couple, byKind: { ...couple.byKind } },
        banhMi: { ...banhMi, mismatchByPart: { ...banhMi.mismatchByPart }, reactions: { ...banhMi.reactions } },
      };
    },
  };
  return collector;
}
