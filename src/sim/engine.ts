// Simulation engine: createSim(content, inputs, seed) with step, snapshot, drainEvents and command.
// Pure TypeScript. Time advances only through clock.ts, randomness only through rng.ts.
import { createClock, formatGameTime } from './clock.ts';
import {
  createGuest,
  createPlayerGuest,
  decideArrival,
  earnsCompliment,
  patienceDrains,
  pickComplimentLine,
  satisfactionScore,
  type GuestRecord,
} from './guests.ts';
import { createLane, type LaneModel, type LaneNotice } from './lane.ts';
import { buildRecipeBook, companionStepsFor, portionsFor, stepsForDish, type RecipeBook } from './recipes.ts';
import { accuracy, mismatches, notFor, PART_ORDER, penalty, priceAdd, verdict } from './banhmi.ts';
import { gameMenu, type GameMenuItem } from './menu.ts';
import { assistSpec, plainSpec } from './guests.ts';
import { createReportCollector, type ReportCollector } from './report.ts';
import { createStreams, type Streams } from './rng.ts';
import { COUPLE_STAFF, createCoupleState, dayOf, detect, helpCondition, openMoment, partnerOf, pickLang, pickLine, restCondition, sample as sampleCouple, type CoupleView, type OpenMoment, type Proposal } from './couple.ts';
import { canSeat, chooseTable, createTables, type TableRec } from './tables.ts';
import { DEFAULT_STATION_CAPACITY, mergeInputs } from './scenario.ts';
import { compareTasks, schedule, skilledHands, type Assignment, type Blocked, type SchedTask, type StationGate } from './scheduler.ts';
import {
  buildPrompts,
  createControl,
  dueOrder,
  emptyStats,
  inScope,
  PROMPT_KIND,
  roleAllows,
  sameTarget,
  type ControlState,
  type PromptSource,
  type ScopeKind,
} from './player.ts';
import { checkTarget, holdExpired, returnSecFor, roundPoint, zoneOfSlot } from './roam.ts';
import { createRotation, isReserved, noteOpened, requestCommand, updateRotation, type RotationState } from './rotation.ts';
import {
  addBreak,
  createStaff,
  endActiveBreak,
  canStartTask,
  HANDOFF_SLOT,
  homeSlotFor,
  OFFSTAGE_SLOT,
  updateBreaks,
  wouldCrossBreak,
  type StaffState,
} from './staff.ts';
import type {
  SnapshotWeather,
  WeatherCause,
  WeatherReport,
  CoupleContent,
  BanhMiContent,
  BanhMiPart,
  BanhMiSpec,
  FillingId,
  GuestOrder,
  MenuContent,
  DialogueContent,
  GuestsContent,
  Lang,
  ControlTarget,
  RoamTarget,
  WalkZone,
  LimitingResourceId,
  PlayerAction,
  PlayerPrompt,
  PlayerReport,
  PostId,
  StepRole,
  RejectReason,
  RoleId,
  RecipeStep,
  RecipesContent,
  ScheduledArrival,
  SimCommand,
  SimEvent,
  SimInputs,
  SimInputsPatch,
  SimReport,
  SimSnapshot,
  SnapshotPlayer,
  SnapshotStaff,
  SnapshotTable,
  StaffContent,
  StaffId,
  Station,
  StationId,
  TicketStatus,
  VehicleState,
} from './types.ts';

import {
  blendMods,
  currentWeather,
  fromObservation,
  isIdentity,
  modsFor,
  rampProgress,
  seasonalTimeline,
  wetnessStep,
  type WeatherCommand,
  type WeatherId,
  type WeatherContent,
  type WeatherMods,
  type WeatherPoint,
  type WeatherRun,
} from './weather.ts';

export interface SimContent {
  /** Weather content (v6.1); without it the weather stays clear whatever the inputs say. */
  weather?: WeatherContent;
  recipes: RecipesContent;
  dialogue: DialogueContent;
  guests: GuestsContent;
  /** Bánh mì options and preference profiles (v6 3.1). */
  banhmi: BanhMiContent;
  /** The game menu (v6 2.1): kinds, classes, alcohol flags, portions and mix. */
  menu: MenuContent;
  /** Loan Anh & Sơn lines (v6 8); without it moments never happen. */
  couple?: CoupleContent;
  /** Display names and the owner flag, as data (the sim never hard-codes a person's name). */
  staff: StaffContent;
}

export interface CommandLogEntry {
  /** Game-second the command was applied at (before that tick was processed). */
  t: number;
  seq: number;
  cmd: SimCommand;
}

export interface Sim {
  readonly now: number;
  step(n?: number): void;
  snapshot(): SimSnapshot;
  /** Events since the last drain. */
  drainEvents(): SimEvent[];
  /** Every event since the start, for determinism checks and reports. */
  eventLog(): readonly SimEvent[];
  command(cmd: SimCommand): void;
  /** Every command applied so far, in order (v5 9.1). */
  commandLog(): readonly CommandLogEntry[];
  report(): SimReport;
  /** True when nobody is in the shop, the lane or the patio and nothing is running. */
  isIdle(): boolean;
}

interface TicketStep {
  step: RecipeStep;
  phase: 'cook' | 'service';
  state: 'pending' | 'running' | 'done';
  eligibleAt: number;
}

interface TicketRec {
  id: string;
  guestId: string;
  dishId: string;
  channel: GuestRecord['channel'];
  status: TicketStatus;
  steps: TicketStep[];
  cursor: number;
  placedAt: number;
  cookCount: number;
  held: { station: StationId; unit: number } | null;
  cancelled: boolean;
  urgent: boolean;
  crispy: boolean | null;
  running: boolean;
  /** The bánh mì this ticket makes (null for every other dish and for a drink add-on). */
  spec: BanhMiSpec | null;
  drinkId: string | null;
  /** v6 4.2: a drink add-on points at its main ticket; a main ticket lists its add-ons. */
  companionOf: string | null;
  companions: string[];
  priceUsd: number;
  /** What was built at the bench: the ticket's own spec for an AI build (set when the builder step ends). */
  built: BanhMiSpec | null;
  builtBy: 'ai' | 'player' | 'assist' | null;
  /** The bread chosen at the toast step (v6 3.5): what the sandwich is built on. Null until the toast step starts. */
  toastBread: 'regular' | 'big' | null;
  /** An open player-paced build at the bench (v6 3.5); null otherwise. */
  build: { staff: StaffId; parts: Partial<BanhMiSpec>; startedAt: number; lastAddAt: number } | null;
}

/** A player-paced build has no end of its own: its job finishes when the player wraps it (or the assist does). */
const OPEN_END = 1e9;

type Job =
  | { id: number; kind: 'step'; finishAt: number; staff: StaffId | null; ticket: TicketRec; stepIndex: number; unit: number | null }
  | { id: number; kind: 'take_order'; finishAt: number; staff: StaffId; guestId: string }
  | { id: number; kind: 'bus'; finishAt: number; staff: StaffId; tableIndex: number }
  | { id: number; kind: 'restock'; finishAt: number; staff: StaffId; by: 'ai' | 'player' | 'assist' }
  | { id: number; kind: 'seat'; finishAt: number; staff: StaffId; guestId: string; tableIndex: number }
  | { id: number; kind: 'check'; finishAt: number; staff: StaffId; guestId: string; tableIndex: number }
  | { id: number; kind: 'greet'; finishAt: number; staff: StaffId; guestId: string }
  | { id: number; kind: 'check_id'; finishAt: number; staff: StaffId; guestId: string };

type EngineTask = SchedTask & {
  kind: 'step' | 'take_order' | 'bus' | 'seat' | 'check' | 'restock';
  waitingSince: number;
  ticket?: TicketRec;
  guestId?: string;
  tableIndex?: number;
  continuation?: boolean;
  step: RecipeStep;
};

const SLOT_FOR_STATION: Record<StationId, string> = {
  burner: 'SPOT_burner',
  grill: 'SPOT_grill',
  banh_mi_board: 'SPOT_board',
  rolls: 'SPOT_rolls',
  drinks: 'SPOT_drinks',
  pack: 'SPOT_pack',
  'window': 'SPOT_window',
  counter: 'SPOT_counter_staff',
  oven: 'SPOT_oven',
  soup: 'SPOT_soup',
  fryer: 'SPOT_fryer',
  bar: 'SPOT_bar',
};

const pad = (n: number, width = 3) => String(n).padStart(width, '0');
/** Snapshot numbers keep three decimals: it is a view, and it keeps the message small. */
const round3 = (x: number): number => Math.round(x * 1000) / 1000;

export function createSim(content: SimContent, initialInputs: SimInputs, seed: number): Sim {
  const menu: GameMenuItem[] = gameMenu(content.menu);
  const menuById = new Map(menu.map((m) => [m.id, m]));
  const book: RecipeBook = buildRecipeBook(content.recipes, content.banhmi, menu);
  const dishIds = Object.keys(book.dishes).sort();
  const takeOrderStep = book.service.takeOrder[0];
  const busStep = book.service.bus[0];
  const seatStep = book.service.seat[0];
  const checkStep = book.service.checkTable[0];
  const greetStep = book.service.greet[0];
  const checkIdStep = book.service.checkId?.[0] ?? null;

  let inputs: SimInputs = mergeInputs(initialInputs, {});
  const clock = createClock(inputs.startLocalSec);
  const streams: Streams = createStreams(seed);
  const collector: ReportCollector = createReportCollector({
    quotedWindowSec: inputs.quotedWindowSec,
    stationCapacity: stationCapacities(inputs),
    graceSec: inputs.limitGraceSec,
    menu,
  });

  const log: SimEvent[] = [];
  const cmdLog: CommandLogEntry[] = [];
  let pending: SimEvent[] = [];
  const emit = (e: SimEvent) => {
    log.push(e);
    pending.push(e);
    collector.onEvent(e);
  };

  const firstCook = inputs.rotation.firstCook;
  const postFor = (id: StaffId): PostId => (id === firstCook ? 'kitchen' : 'front');
  const staff: Record<StaffId, StaffState> = {
    anh: createStaff('anh', true, inputs.breaks, postFor('anh')),
    son: createStaff('son', inputs.sonPresent, inputs.breaks, postFor('son')),
  };
  let rotation: RotationState = createRotation();
  /** Game-second of the last rotation request, for the crisp-lost-near-rotation count. */
  let lastRotationRequestAt: number | null = null;

  const stations = new Map<StationId, Station>();
  for (const [id, cap] of Object.entries(stationCapacities(inputs)) as [StationId, number][]) {
    stations.set(id, { id, capacity: cap, units: Array.from({ length: cap }, () => ({ busyUntil: 0, heldBy: null })) });
  }

  const lane: LaneModel = createLane({ capacity: inputs.laneCapacity });
  const tables: TableRec[] = createTables(inputs.tables);

  const guests = new Map<string, GuestRecord>();

  // ---------- weather (v6.1 3, 4) ----------
  // `clear` is the identity: wMods stays null, so every helper below returns its input and the default run is unchanged.
  const wc: WeatherContent | null = content.weather ?? null;
  const restockStep = book.service.restock?.[0] ?? null;
  let wRun: WeatherRun = {
    from: null,
    to: { id: inputs.weather.start.id, intensity: inputs.weather.start.intensity, tempF: inputs.weather.start.tempF },
    rampStart: 0,
    rampSec: 0,
  };
  let wCause: SnapshotWeather['cause'] = 'start';
  let wSchedule: WeatherPoint[] = [];
  let wScheduleCause: WeatherCause = 'timeline';
  let wScheduleRamp = inputs.weather.rampSec;
  let wetness = 0;
  let patioOpen = true;
  let wMods: WeatherMods | null = null;
  const wSteady = new Map<WeatherId, WeatherMods | null>();
  const wTimeline: { atSec: number; id: WeatherId; cause: string }[] = [{ atSec: 0, id: inputs.weather.start.id, cause: 'start' }];
  const wSecondsBy: Partial<Record<WeatherId, number>> = {};
  let patioClosedSec = 0;
  let restocksDone = 0;
  let restockOpen = false;
  let restockBusy = false;
  let restockSince = 0;
  let restockCounter = 0;
  let restockMark: 'player' | null = null;
  const drinksByTag = { iced: 0, juice: 0, hot_drink: 0, beer: 0 };
  let soups = 0;
  const tickets = new Map<string, TicketRec>();
  const jobs: Job[] = [];
  const inventory = { ...inputs.inventory };
  const cursor = { index: 0 };
  const counts = { arrived: 0, served: 0, balked: 0, abandoned: 0, compliments: 0 };
  let open = false;
  let nextGuest = 1;
  let nextCar = 1;
  let nextPlayerGuest = 1;
  let nextTicket = 1;
  let nextJob = 1;
  /** The played character (one per session) and the run-wide totals of the player's work. */
  let control: ControlState | null = null;
  // tap to move (v6 7.3): player-only state; nothing here exists in a run without a `move_to`
  interface RoamRec {
    target: RoamTarget;
    since: number;
    /** Game-second the oldest held task started waiting (hold bookkeeping), or null. */
    heldSince: number | null;
    /** A walk-in guest outside: the game-second they walk in (null until they tap into the floor zone). */
    joinAt?: number | null;
    /** A take-away guest: the game-second the bag was first ready. */
    readySince?: number | null;
  }
  const roams = new Map<string, RoamRec>();
  const queuedMove = new Map<StaffId, RoamTarget>();
  /** The zone a staff member left behind when roaming ended: the first task afterwards pays the way back. */
  const returnFrom = new Map<StaffId, WalkZone>();
  let playerMoves = 0;
  // Loan Anh & Sơn moments (v6 8): nothing here exists in a run with `couple.enabled` false
  const couple = createCoupleState();
  let shopClosed = false;
  const homeStaff = new Set<StaffId>();
  /** Staff whose granted rest has not started yet (the break event then says why). */
  const coupleBreakPending = new Map<StaffId, number>();
  let blockedBacklog: Record<PostId, number> = { kitchen: 0, front: 0 };
  let coupleOffers = { help: false, rest: false, home: false };
  let controlPrompts: SnapshotPlayer['prompts'] = [];
  const playerTotals = { used: false, ...emptyStats() };

  function stationCapacities(inp: SimInputs): Record<StationId, number> {
    const caps: Record<StationId, number> = { ...DEFAULT_STATION_CAPACITY, ...inp.stationCapacity, burner: inp.burnerCount };
    for (const k of Object.keys(caps) as StationId[]) caps[k] = Math.max(1, Math.round(caps[k]));
    return caps;
  }

  // ---------- helpers ----------

  const NEXT_GATE: Partial<Record<VehicleState, VehicleState>> = { approach: 'enter_lane', queue: 'order_point', creep: 'window', 'window': 'exit' };
  const nextGateState = (state: string): VehicleState => NEXT_GATE[state as VehicleState] ?? 'exit';
  const GATE_INDEX: Partial<Record<VehicleState, number>> = { approach: 0, queue: 1, creep: 2, 'window': 3 };
  const carOf = (g: GuestRecord) => (g.vehicleId ? lane.get(g.vehicleId) : undefined);

  const holderOf = (post: PostId): StaffId => (staff.anh.post === post ? 'anh' : 'son');
  const nameOf = (id: StaffId): string => content.staff.staff[id].name;

  function resourceForStation(task: EngineTask, station: StationId): LimitingResourceId {
    if (station === 'burner' || station === 'oven' || station === 'soup' || station === 'fryer' || station === 'bar') return station;
    return task.step.role === 'cook' ? 'cook' : 'front';
  }

  function releaseUnit(ticket: TicketRec) {
    if (ticket.held) {
      const unit = stations.get(ticket.held.station)?.units[ticket.held.unit];
      if (unit && unit.heldBy === ticket.id) unit.heldBy = null;
      ticket.held = null;
    }
  }

  function finishGuestVisit(g: GuestRecord, now: number) {
    g.phase = 'done';
    emit({ t: now, type: 'guest_finished', guestId: g.id, satisfaction: g.satisfaction ?? 0, waitSec: g.waitSec ?? 0 });
    if (!g.manual && g.satisfaction !== null && earnsCompliment(g.satisfaction, g, inputs)) {
      const line = pickComplimentLine(content.dialogue, g);
      if (line) {
        counts.compliments += 1;
        emit({ t: now, type: 'compliment', guestId: g.id, lineId: line.id, lang: line.lang });
      }
    }
    if (g.channel === 'dine_in') releaseSeats(g, now, true);
  }

  function releaseSeats(g: GuestRecord, now: number, dirty: boolean) {
    for (const t of tables) {
      const mine = t.seats.filter((s2) => s2.guestId === g.id);
      if (mine.length === 0 && t.guestId !== g.id) continue;
      for (const s2 of mine) s2.guestId = null;
      t.guestId = null;
      t.servedAt = null;
      t.checked = false;
      if (dirty) {
        t.dirty = true;
        t.dirtySince = now;
      }
    }
  }

  function applyLaneNotices(notices: LaneNotice[], now: number) {
    for (const n of notices) {
      const g = guests.get(n.car.guestId);
      if (!g) continue;
      if (n.kind === 'balked') {
        counts.balked += 1;
        g.phase = 'done';
        emit({ t: now, type: 'car_balked', carId: n.car.id, guestId: g.id });
        collector.limit('lane', now, `Lane was full (${lane.config.capacity} queued + 1 at the window) when ${g.id} arrived; the car drove past.`);
        continue;
      }
      if (n.kind === 'waiting') {
        emit({ t: now, type: 'car_waiting_driver', carId: n.car.id, guestId: g.id, next: nextGateState(n.car.state) });
        continue;
      }
      if (n.kind === 'entered') {
        emit({ t: now, type: 'car_entered_lane', carId: n.car.id, guestId: g.id });
      }
      emit({ t: now, type: 'car_state_changed', carId: n.car.id, guestId: g.id, state: n.car.state });
      if (n.car.state === 'queue' && g.phase === 'arriving') g.phase = 'waiting_order';
      if (n.car.state === 'order_point') g.readyToOrderAt = now;
    }
  }

  function cancelTicket(t: TicketRec) {
    t.cancelled = true;
    t.status = 'abandoned';
    if (!t.running) releaseUnit(t);
    // a cancelled main ticket cancels its drink add-ons (v6 4.2)
    for (const id of t.companions) {
      const c = tickets.get(id);
      if (c && !c.cancelled && c.status !== 'closed') cancelTicket(c);
    }
  }

  function abandon(g: GuestRecord, now: number) {
    const reason = g.phase === 'waiting_seat' ? 'seats' : 'patience';
    counts.abandoned += 1;
    emit({ t: now, type: 'guest_abandoned', guestId: g.id, reason });
    if (g.ticketId) {
      const t = tickets.get(g.ticketId);
      if (t) cancelTicket(t);
    }
    g.phase = 'done';
    releaseSeats(g, now, false);
    const car = carOf(g);
    if (car) applyLaneNotices(lane.leave(car.id, now), now);
  }

  // ---------- weather ----------

  /** The blended modifiers now, or null when they are neutral. Steady states are cached; ramps blend per tick. */
  function weatherMods(now: number): WeatherMods | null {
    if (!wc) return null;
    const t = rampProgress(wRun, now);
    if (wRun.from === null || t >= 1) {
      const id = wRun.to.id;
      if (!wSteady.has(id)) {
        const m = modsFor(wc, id);
        wSteady.set(id, isIdentity(m) ? null : m);
      }
      return wSteady.get(id) ?? null;
    }
    const m = blendMods(modsFor(wc, wRun.from.id), modsFor(wc, wRun.to.id), t);
    return isIdentity(m) ? null : m;
  }

  function changeWeather(look: { id: WeatherId; intensity: number; tempF: number }, rampSec: number, cause: WeatherCause, now: number) {
    if (!wc) return;
    const cur = currentWeather(wRun, now);
    if (cur.id === look.id && cur.from === null && Math.abs(cur.intensity - look.intensity) < 1e-9 && cur.tempF === look.tempF) return; // identical: silent
    const source = cur.t >= 0.5 || !wRun.from ? { id: wRun.to.id, intensity: cur.intensity, tempF: cur.tempF } : { id: wRun.from.id, intensity: cur.intensity, tempF: cur.tempF };
    emit({ t: now, type: 'weather_changed', from: cur.id, to: look.id, intensity: look.intensity, tempF: look.tempF, rampSec, cause });
    wRun = { from: source, to: look, rampStart: now, rampSec };
    wCause = cause;
    wTimeline.push({ atSec: now, id: look.id, cause });
    wMods = weatherMods(now);
  }

  function applyDuePoints(now: number) {
    while (wSchedule.length > 0 && wSchedule[0].atSec <= now) {
      const p = wSchedule.shift()!;
      changeWeather({ id: p.id, intensity: p.intensity, tempF: p.tempF }, wScheduleRamp, wScheduleCause, now);
    }
  }

  /** Tick step 3a: the schedule, the ramp, wetness and the patio. */
  function updateWeather(now: number) {
    if (!wc) return;
    applyDuePoints(now);
    const id = wRun.to.id;
    wSecondsBy[id] = (wSecondsBy[id] ?? 0) + 1;
    wetness = wetnessStep(wetness, id, 1, wc.wetness);
    const wantClosed = wc.states[id].patio === 'closed';
    if (patioOpen && wantClosed) {
      patioOpen = false;
      emit({ t: now, type: 'patio_closed' });
    } else if (!patioOpen && !wantClosed && wetness < wc.wetness.patioReopenBelow) {
      patioOpen = true;
      emit({ t: now, type: 'patio_opened' });
    }
    if (!patioOpen) patioClosedSec += 1;
    wMods = weatherMods(now);
  }

  function setWeather(cmd: WeatherCommand, now: number) {
    if (!wc) return;
    switch (cmd.kind) {
      case 'fixed': {
        const def = wc.states[cmd.id];
        wSchedule = [];
        changeWeather({ id: cmd.id, intensity: cmd.intensity ?? def.defaultIntensity, tempF: Math.round(cmd.tempF ?? def.defaultTempF) }, cmd.rampSec ?? wc.rampSec.player, 'player', now);
        break;
      }
      case 'live': {
        const mapped = fromObservation(cmd.obs, wRun.to.id, wc.live);
        wSchedule = [];
        changeWeather({ id: mapped.id, intensity: mapped.intensity, tempF: Math.round(cmd.obs.tempF) }, cmd.rampSec ?? wc.rampSec.live, 'live', now);
        break;
      }
      case 'seasonal': {
        const tpl = wc.seasons[cmd.season];
        wSchedule = seasonalTimeline(tpl, streams.weather, now, cmd.horizonSec ?? inputs.weather.horizonSec);
        wScheduleCause = 'seasonal';
        wScheduleRamp = tpl.rampSec;
        applyDuePoints(now);
        break;
      }
      case 'timeline':
        wSchedule = [...cmd.points].sort((a, b) => a.atSec - b.atSec);
        wScheduleCause = 'timeline';
        wScheduleRamp = inputs.weather.rampSec;
        applyDuePoints(now);
        break;
    }
    wMods = weatherMods(now);
  }

  /** What the run starts with: a fixed state, a scripted timeline or a season day (which draws from the `weather` stream here). */
  function initWeather() {
    if (!wc) return;
    const w = inputs.weather;
    if (w.mode === 'timeline') {
      wSchedule = [...w.timeline].sort((a, b) => a.atSec - b.atSec);
      wScheduleCause = 'timeline';
    } else if (w.mode === 'seasonal' && w.season) {
      const tpl = wc.seasons[w.season];
      const pts = seasonalTimeline(tpl, streams.weather, 0, w.horizonSec);
      const first = pts.shift();
      if (first) {
        wRun = { from: null, to: { id: first.id, intensity: first.intensity, tempF: first.tempF }, rampStart: 0, rampSec: 0 };
        wTimeline[0] = { atSec: 0, id: first.id, cause: 'seasonal' };
        wCause = 'seasonal';
      }
      wSchedule = pts;
      wScheduleCause = 'seasonal';
      wScheduleRamp = tpl.rampSec;
    }
    wMods = weatherMods(0);
  }
  initWeather();

  /** The tables the AI may offer: the patio is closed to new parties in rain, storms and dust. */
  const offerable = (list: readonly TableRec[]): readonly TableRec[] => (patioOpen ? list : list.filter((t) => t.area !== 'patio'));

  /** A served order counts toward the weather report, and iced / juice / beer drinks toward the cooler restock (v6.1 4.6). */
  function noteWeatherOrder(g: GuestRecord, now: number) {
    const ids = [g.order.drinkId, menuById.get(g.dishId)?.kind === 'drink' ? g.dishId : null];
    for (const id of ids) {
      const it = id ? menuById.get(id) : undefined;
      if (!it) continue;
      let cools = false;
      for (const tag of it.tags) {
        if (tag === 'iced' || tag === 'juice' || tag === 'hot_drink' || tag === 'beer') drinksByTag[tag] += 1;
        if (tag === 'iced' || tag === 'juice' || tag === 'beer') cools = true;
      }
      if (cools && wMods && wMods.restockEvery > 0 && restockStep) {
        restockCounter += 1;
        if (restockCounter >= wMods.restockEvery && !restockOpen && !restockBusy) {
          restockOpen = true;
          restockSince = now;
          restockCounter = 0;
        }
      }
    }
    if (menuById.get(g.dishId)?.tags.includes('soup')) soups += 1;
  }

  function weatherReport(): WeatherReport {
    return { timeline: wTimeline.map((x) => ({ ...x })), secondsBy: { ...wSecondsBy }, patioClosedSec, restocks: restocksDone, drinksByTag: { ...drinksByTag }, soups };
  }

  function snapshotWeather(now: number): SnapshotWeather {
    const cur = currentWeather(wRun, now);
    return {
      id: cur.id,
      from: cur.from,
      t: Math.round(cur.t * 1000) / 1000,
      intensity: cur.intensity,
      tempF: cur.tempF,
      target: { intensity: wRun.to.intensity, tempF: wRun.to.tempF },
      cause: wCause,
      wetness: Math.round(wetness * 1000) / 1000,
      patioOpen,
      next: wSchedule.length > 0 ? { atSec: wSchedule[0].atSec, id: wSchedule[0].id } : null,
      restockOpen: restockOpen || restockBusy,
    };
  }

  // ---------- arrivals ----------

  function spawnGuest(now: number, scheduled?: ScheduledArrival) {
    const id = `G${pad(nextGuest++)}`;
    const g = createGuest({ guests: content.guests, dishIds, inputs, streams, banhmi: content.banhmi, menu, weather: wMods }, id, now, scheduled);
    guests.set(id, g);
    counts.arrived += 1;
    emit({
      t: now,
      type: 'guest_arrived',
      guestId: id,
      archetype: g.archetype,
      channel: g.channel,
      language: g.language,
      dishId: g.dishId,
      partySize: g.partySize,
    });
    if (g.channel === 'drive_thru') {
      const car = lane.spawn(`C${pad(nextCar++)}`, id, now);
      g.vehicleId = car.id;
    } else {
      // on foot (take-away or eat in): everyone joins the cashier line and orders before any seat is offered
      g.phase = 'waiting_order';
      g.readyToOrderAt = now;
    }
  }

  function updatePatience(now: number) {
    if (!inputs.patienceEnabled) return;
    for (const g of guests.values()) {
      if (!patienceDrains(g.phase)) continue;
      const car = carOf(g);
      if (g.channel === 'drive_thru' && !(car && ['queue', 'order_point', 'creep', 'window'].includes(car.state))) continue;
      g.patience = Math.max(0, g.patience - 1);
      if (g.patience > 0 || g.manual) continue; // a player guest never abandons
      // Only the last car in the lane may leave; everyone else waits at zero patience.
      if (g.channel === 'drive_thru' && !(car && lane.isLast(car.id))) continue;
      abandon(g, now);
    }
  }

  // ---------- tasks ----------

  function buildTasks(): EngineTask[] {
    const out: EngineTask[] = [];
    for (const t of tickets.values()) {
      if (t.cancelled || t.running || t.cursor >= t.steps.length) continue;
      const ts = t.steps[t.cursor];
      if (ts.state !== 'pending') continue;
      const g = guests.get(t.guestId)!;
      // the first service step waits until every drink add-on is ready: one bag, one tray (v6 4.2)
      if (ts.phase === 'service' && t.companions.some((id) => tickets.get(id)?.status !== 'ready')) continue;
      // a take-away guest who is wandering gets the bag when they are back (v6 7.3)
      if (ts.phase === 'service' && ts.step.name === 'hand_off' && roams.has(g.id)) continue;
      // food is carried out only to a guest who has a table
      if (g.channel === 'dine_in' && ts.phase === 'service' && ts.step.name === 'run' && g.seatId === null) continue;
      if (g.channel === 'drive_thru' && ts.phase === 'service' && ts.step.station === 'window') {
        const car = carOf(g);
        if (!car || car.state !== 'window') continue;
        if (car.manual && !g.paid) continue; // a player car pays first
      }
      const continuation = t.held !== null && ts.step.station === t.held.station;
      const priority = t.urgent || continuation ? 1 : ts.phase === 'service' ? 2 : 3;
      out.push({
        key: `step:${t.id}:${t.cursor}`,
        kind: 'step',
        priority,
        since: priority === 3 ? t.placedAt : ts.eligibleAt,
        waitingSince: ts.eligibleAt,
        role: ts.step.role,
        handsSec: ts.step.handsSec,
        station: ts.step.station,
        ticket: t,
        continuation,
        step: ts.step,
      });
    }
    for (const g of guests.values()) {
      if (g.phase !== 'waiting_order' || g.readyToOrderAt === null || g.dishId === '') continue;
      out.push({
        key: `order:${g.id}`,
        kind: 'take_order',
        priority: 2,
        since: g.readyToOrderAt,
        waitingSince: g.readyToOrderAt,
        role: takeOrderStep.role,
        // an alcoholic drink adds the ID check to the same job (v6 4.3)
        handsSec: takeOrderStep.handsSec + (checkIdStep && g.idCheck === 'needed' ? checkIdStep.handsSec : 0),
        station: null,
        guestId: g.id,
        step: takeOrderStep,
      });
    }
    // seat: the longest-waiting dine-in guests first, each with the table the AI would choose (never the same one twice)
    const claimedTables = new Set<string>();
    const waitingSeat: GuestRecord[] = [];
    for (const x of guests.values()) if (x.phase === 'waiting_seat') waitingSeat.push(x);
    if (waitingSeat.length > 1) waitingSeat.sort((a, b) => a.arrivedAt - b.arrivedAt || (a.id < b.id ? -1 : 1));
    for (const g of waitingSeat) {
      const table = chooseTable(
        offerable(tables).filter((t) => !claimedTables.has(t.id)),
        g.partySize,
        g.prefersArea
      );
      if (!table) continue;
      claimedTables.add(table.id);
      out.push({
        key: `seat:${g.id}`,
        kind: 'seat',
        priority: 2,
        since: g.readyToOrderAt ?? g.arrivedAt,
        waitingSince: g.arrivedAt,
        role: seatStep.role,
        handsSec: seatStep.handsSec,
        station: null,
        guestId: g.id,
        tableIndex: tables.indexOf(table),
        step: seatStep,
      });
    }
    // check_table: once per party, a while after the food arrived
    tables.forEach((tb, ti) => {
      if (tb.guestId === null || tb.servedAt === null || tb.checked) return;
      const g = guests.get(tb.guestId);
      if (!g || g.phase !== 'eating') return;
      const dueAt = tb.servedAt + inputs.checkTableAfterSec;
      if (clock.now < dueAt) return;
      out.push({
        key: `check:${tb.id}`,
        kind: 'check',
        priority: 4,
        since: dueAt,
        waitingSince: dueAt,
        role: checkStep.role,
        handsSec: checkStep.handsSec,
        station: null,
        guestId: g.id,
        tableIndex: ti,
        step: checkStep,
      });
    });
    tables.forEach((tb, ti) => {
      if (!tb.dirty || tb.bussingBy) return;
      out.push({
        key: `bus:${tb.id}`,
        kind: 'bus',
        priority: 4,
        since: tb.dirtySince,
        waitingSince: tb.dirtySince,
        role: busStep.role,
        handsSec: busStep.handsSec,
        station: null,
        tableIndex: ti,
        step: busStep,
      });
    });
    // the cooler restock beat of hot weather: one open task, the lowest priority (v6.1 4.6)
    if (restockOpen && !restockBusy && restockStep) {
      out.push({
        key: 'restock',
        kind: 'restock',
        priority: 4,
        since: restockSince,
        waitingSince: restockSince,
        role: restockStep.role,
        handsSec: restockStep.handsSec,
        station: null,
        step: restockStep,
      });
    }
    return out;
  }

  function freeUnit(station: StationId, now: number): number {
    const st = stations.get(station);
    if (!st) return -1;
    return st.units.findIndex((u) => u.heldBy === null && u.busyUntil <= now);
  }

  function slotFor(task: EngineTask): string {
    if (task.station) return SLOT_FOR_STATION[task.station];
    if (task.kind === 'take_order') {
      const g = guests.get(task.guestId!)!;
      // cars are served at the window, everyone on foot at the cashier counter (dine-in guests order inside from M12)
      return g.channel === 'drive_thru' ? 'SPOT_window' : 'SPOT_counter_staff';
    }
    if (task.kind === 'restock') return SLOT_FOR_STATION.bar;
    if (task.kind === 'seat') return 'SPOT_host';
    if (task.kind === 'check' || task.kind === 'bus') return `SPOT_table_${task.tableIndex! + 1}`;
    // carrying food out: to the table the guest sits at
    const seated = task.ticket ? guests.get(task.ticket.guestId)?.seatId : null;
    const m = seated ? /^SEAT_T(\d+)_/.exec(seated) : null;
    return m ? `SPOT_table_${m[1]}` : 'SPOT_dining';
  }

  /** The cashier looks at the ID: an alcoholic drink stays, or (the guest forgot it) becomes the non-alcoholic fallback. */
  function runIdCheck(g: GuestRecord, who: StaffId, now: number) {
    const ok = g.order.alcoholFallback === null;
    g.idCheck = ok ? 'ok' : 'forgot';
    if (!ok) g.order = { ...g.order, drinkId: g.order.alcoholFallback };
    emit({ t: now, type: 'id_checked', guestId: g.id, staff: who, ok, drinkId: g.order.drinkId ?? '' });
  }

  function startAssignment(a0: Assignment<EngineTask>, unitChosen: number | null, now: number, open = false) {
    let a = a0;
    const from = returnFrom.get(a.staff);
    if (from) {
      // coming back from a walk (v6 7.3): the first task pays the way back
      returnFrom.delete(a.staff);
      const ret = returnSecFor(from, zoneOfSlot(slotFor(a.task), areaOfTable) ?? from, inputs.roam);
      if (ret > 0) a = { ...a, handsSec: a.handsSec + ret };
    }
    const task = a.task;
    const person = staff[a.staff];
    person.busyUntil = open ? now + OPEN_END : now + a.handsSec;
    person.busySec += open ? 0 : a.handsSec;
    person.at = slotFor(task);
    person.task = task.step.name;
    person.taskTicket = task.ticket?.id ?? null;
    if (task.kind === 'take_order') {
      const g = guests.get(task.guestId!)!;
      g.phase = 'ordering';
      if (checkIdStep && g.idCheck === 'needed') runIdCheck(g, a.staff, now);
      if (!g.acknowledged) {
        const waited = now - (g.readyToOrderAt ?? now);
        const within = waited <= inputs.ackWithinSec;
        g.acknowledged = true;
        if (within) g.patience = Math.min(g.patienceStart, g.patience + inputs.ackBonusSec);
        emit({ t: now, type: 'guest_acknowledged', guestId: g.id, withinWindow: within });
      }
      emit({ t: now, type: 'step_started', ticketId: null, guestId: g.id, step: task.step.name, staff: a.staff, station: null, unit: null, handsSec: a.handsSec, penalized: a.penalized });
      jobs.push({ id: nextJob++, kind: 'take_order', finishAt: now + a.handsSec, staff: a.staff, guestId: g.id });
      return;
    }
    if (task.kind === 'seat') {
      const g = guests.get(task.guestId!)!;
      const tb = tables[task.tableIndex!];
      // the table is reserved from now on; the guest is seated (and the event fires) when the job ends
      tb.guestId = g.id;
      for (const st of tb.seats.slice(0, g.partySize)) st.guestId = g.id;
      g.phase = 'seating';
      emit({ t: now, type: 'step_started', ticketId: null, guestId: g.id, step: task.step.name, staff: a.staff, station: null, unit: null, handsSec: a.handsSec, penalized: a.penalized });
      jobs.push({ id: nextJob++, kind: 'seat', finishAt: now + a.handsSec, staff: a.staff, guestId: g.id, tableIndex: task.tableIndex! });
      return;
    }
    if (task.kind === 'check') {
      const g = guests.get(task.guestId!)!;
      const tb = tables[task.tableIndex!];
      tb.checked = true;
      emit({ t: now, type: 'step_started', ticketId: null, guestId: g.id, step: task.step.name, staff: a.staff, station: null, unit: null, handsSec: a.handsSec, penalized: a.penalized });
      jobs.push({ id: nextJob++, kind: 'check', finishAt: now + a.handsSec, staff: a.staff, guestId: g.id, tableIndex: task.tableIndex! });
      return;
    }
    if (task.kind === 'restock') {
      restockBusy = true;
      restockOpen = false;
      const by = restockMark ?? (controlledStaffId() === a.staff ? 'assist' : 'ai');
      restockMark = null;
      emit({ t: now, type: 'restock_started', staff: a.staff });
      jobs.push({ id: nextJob++, kind: 'restock', finishAt: now + a.handsSec, staff: a.staff, by });
      return;
    }
    if (task.kind === 'bus') {
      const tb = tables[task.tableIndex!];
      tb.bussingBy = true;
      emit({ t: now, type: 'step_started', ticketId: null, guestId: null, step: task.step.name, staff: a.staff, station: null, unit: null, handsSec: a.handsSec, penalized: a.penalized });
      jobs.push({ id: nextJob++, kind: 'bus', finishAt: now + a.handsSec, staff: a.staff, tableIndex: task.tableIndex! });
      return;
    }
    startStep(task, a.staff, a.handsSec, a.penalized, unitChosen, now, open);
  }

  function startStep(task: EngineTask, who: StaffId | null, handsSec: number, penalized: boolean, unit: number | null, now: number, open = false) {
    const t = task.ticket!;
    const ts = t.steps[t.cursor];
    if (ts.step.name === 'toast' && t.spec) t.toastBread ??= t.spec.bread;
    ts.state = 'running';
    t.running = true;
    t.urgent = false;
    if (t.status === 'placed' || t.status === 'accepted') t.status = 'in_progress';
    if (task.continuation && ts.phase === 'cook') {
      const late = now - ts.eligibleAt;
      const wasCrispy = t.crispy !== false;
      t.crispy = wasCrispy && late <= inputs.crustGraceSec;
      if (wasCrispy && !t.crispy && lastRotationRequestAt !== null && now - lastRotationRequestAt <= inputs.rotation.walkSec + inputs.rotation.handoffSec + inputs.crustGraceSec) {
        collector.crispLostNearRotation();
      }
    }
    const duration = open ? OPEN_END : Math.max(handsSec, ts.step.stationSec);
    if (task.station && unit !== null) {
      const u = stations.get(task.station)!.units[unit];
      u.heldBy = t.id;
      u.busyUntil = now + duration;
      t.held = { station: task.station, unit };
    }
    emit({ t: now, type: 'step_started', ticketId: t.id, guestId: t.guestId, step: ts.step.name, staff: who, station: ts.step.station, unit, handsSec, penalized });
    jobs.push({ id: nextJob++, kind: 'step', finishAt: now + duration, staff: who, ticket: t, stepIndex: t.cursor, unit });
    if (open && who) {
      t.build = { staff: who, parts: {}, startedAt: now, lastAddAt: now };
      openBuilds.add(t);
      emit({ t: now, type: 'build_opened', ticketId: t.id, staff: who });
    }
  }

  const openBuilds = new Set<TicketRec>();

  /** What is on the bread when nothing has been added yet: the toasted bread, nothing else. */
  function builtSpec(t: TicketRec, parts: Partial<BanhMiSpec>): BanhMiSpec {
    return {
      bread: t.toastBread ?? t.spec!.bread,
      filling: (parts.filling ?? '') as FillingId,
      pate: parts.pate ?? false,
      mayo: parts.mayo ?? false,
      egg: parts.egg ?? false,
      cucumber: parts.cucumber ?? false,
      pickles: parts.pickles ?? false,
      herbs: parts.herbs ?? false,
      chili: parts.chili ?? 0,
      soy: parts.soy ?? false,
    };
  }

  /** Wraps an open build: the player's parts stay, `assist` fills in what is missing from the ticket (v6 3.5). */
  function finishBuild(t: TicketRec, by: 'player' | 'assist', now: number) {
    const b = t.build;
    if (!b || !t.spec) return;
    const parts: Partial<BanhMiSpec> = { ...b.parts };
    if (by === 'assist') {
      for (const part of PART_ORDER) {
        if (part === 'bread' || parts[part] !== undefined) continue;
        (parts as Record<string, unknown>)[part] = t.spec[part];
      }
    }
    const built = builtSpec(t, parts);
    const handsSec = Math.max(content.banhmi.scoring.minBuildSec, now - b.startedAt);
    const finishAt = b.startedAt + handsSec;
    const job = jobs.find((j) => j.kind === 'step' && j.ticket === t);
    if (job) job.finishAt = finishAt;
    staff[b.staff].busyUntil = finishAt;
    staff[b.staff].busySec += handsSec;
    if (t.held) {
      const unit = stations.get(t.held.station)?.units[t.held.unit];
      if (unit && unit.heldBy === t.id) unit.busyUntil = finishAt;
    }
    t.built = built;
    t.builtBy = by;
    t.build = null;
    openBuilds.delete(t);
    const miss = mismatches(t.spec, built);
    emit({ t: now, type: 'banh_mi_built', ticketId: t.id, by, spec: built, mismatches: miss, accuracy: accuracy(miss, content.banhmi) });
    buildStats.n += 1;
    buildStats.sum += accuracy(miss, content.banhmi);
  }

  const buildStats = { n: 0, sum: 0 };

  const claimedUnits = new Map<string, number>();
  const gate: StationGate<EngineTask> = {
    canClaim(task) {
      if (!task.station) return true;
      if (task.ticket?.held?.station === task.station) return true;
      return freeUnit(task.station, clock.now) >= 0;
    },
    claim(task) {
      // Record the unit now; startAssignment turns the reservation into the real hold.
      if (!task.station) return;
      const held = task.ticket?.held;
      if (held && held.station === task.station) {
        claimedUnits.set(task.key, held.unit);
        return;
      }
      claimedUnits.set(task.key, freeUnit(task.station, clock.now));
      // Reserve right away so a second task in the same tick cannot take the same unit.
      const idx = claimedUnits.get(task.key)!;
      const u = stations.get(task.station)!.units[idx];
      u.heldBy = `reserved:${task.key}`;
    },
  };

  // ---------- job completion ----------

  const v6Events = book.extras !== undefined;

  function makeTicket(
    g: GuestRecord,
    dishId: string,
    plan: ReturnType<typeof stepsForDish>,
    now: number,
    extra: { spec: BanhMiSpec | null; drinkId: string | null; priceUsd: number }
  ): TicketRec {
    return {
      id: `T${pad(nextTicket++)}`,
      guestId: g.id,
      dishId,
      channel: g.channel,
      status: 'placed',
      steps: plan.map((p) => ({ step: p.step, phase: p.phase, state: 'pending', eligibleAt: now })),
      cursor: 0,
      placedAt: now,
      cookCount: plan.filter((p) => p.phase === 'cook').length,
      held: null,
      cancelled: false,
      urgent: false,
      crispy: null,
      running: false,
      spec: extra.spec,
      drinkId: extra.drinkId,
      companionOf: null,
      companions: [],
      priceUsd: extra.priceUsd,
      built: null,
      builtBy: null,
      toastBread: null,
      build: null,
    };
  }

  function completeJob(job: Job, now: number) {
    if (job.kind === 'take_order') {
      const g = guests.get(job.guestId)!;
      if (g.phase === 'done') return;
      emit({ t: now, type: 'step_finished', ticketId: null, guestId: g.id, step: takeOrderStep.name });
      const order = g.order;
      const needs = portionsFor(g.dishId, menu);
      if (needs.some((k) => inventory[k] <= 0)) {
        emit({ t: now, type: 'order_stocked_out', guestId: g.id, dishId: g.dishId });
        collector.limit('portions', now, `${g.id} could not get ${g.dishId} because prepared portions reached 0.`);
        g.phase = 'done';
        releaseSeats(g, now, false);
        const car = carOf(g);
        if (car) applyLaneNotices(lane.leave(car.id, now), now);
        return;
      }
      // a drink add-on whose portions ran out is simply left off
      let drinkId = order.drinkId;
      if (drinkId && portionsFor(drinkId, menu).some((k) => inventory[k] <= 0)) drinkId = null;
      for (const k of needs) inventory[k] -= 1;
      if (drinkId) for (const k of portionsFor(drinkId, menu)) inventory[k] -= 1;
      const spec = order.spec;
      const mainItem = menuById.get(g.dishId);
      const mainPrice = mainItem ? mainItem.priceUsd + (spec ? priceAdd(spec, content.banhmi) : 0) : 0;
      const plan = stepsForDish(book, g.dishId, g.channel, { spec });
      const ticket = makeTicket(g, g.dishId, plan, now, { spec, drinkId, priceUsd: mainPrice });
      tickets.set(ticket.id, ticket);
      g.ticketId = ticket.id;
      let companion: TicketRec | null = null;
      if (drinkId) {
        const drinkItem = menuById.get(drinkId);
        companion = makeTicket(g, drinkId, companionStepsFor(book, drinkId), now, { spec: null, drinkId: null, priceUsd: drinkItem?.priceUsd ?? 0 });
        companion.companionOf = ticket.id;
        ticket.companions.push(companion.id);
        tickets.set(companion.id, companion);
      }
      // dine-in guests now wait for a table (the kitchen already has the ticket); everyone else waits for food
      g.phase = g.channel === 'dine_in' ? 'waiting_seat' : 'waiting_food';
      emit({
        t: now,
        type: 'order_placed',
        ticketId: ticket.id,
        guestId: g.id,
        dishId: g.dishId,
        // the v6 fields appear with the v6 recipes, so a log made with older content stays byte-identical
        ...(v6Events ? { ...(spec ? { spec } : {}), ...(drinkId ? { drinkId } : {}), ...(companion ? { companionId: companion.id } : {}), priceUsd: mainPrice + (companion?.priceUsd ?? 0) } : {}),
      });
      const car = carOf(g);
      if (car) lane.markOrdered(car.id);
      return;
    }
    if (job.kind === 'seat') {
      const g = guests.get(job.guestId)!;
      const tb = tables[job.tableIndex];
      if (g.phase !== 'seating') return; // the guest left while being shown the way
      g.seatId = tb.seats[0].id;
      g.phase = 'waiting_food';
      emit({ t: now, type: 'step_finished', ticketId: null, guestId: g.id, step: seatStep.name });
      emit({ t: now, type: 'guest_seated', guestId: g.id, seatIds: tb.seats.slice(0, g.partySize).map((x) => x.id), tableId: tb.id, area: tb.area });
      return;
    }
    if (job.kind === 'greet') {
      emit({ t: now, type: 'step_finished', ticketId: null, guestId: job.guestId, step: greetStep.name });
      return;
    }
    if (job.kind === 'check_id') {
      emit({ t: now, type: 'step_finished', ticketId: null, guestId: job.guestId, step: checkIdStep?.name ?? 'check_id' });
      return;
    }
    if (job.kind === 'check') {
      const g = guests.get(job.guestId)!;
      const tb = tables[job.tableIndex];
      emit({ t: now, type: 'step_finished', ticketId: null, guestId: g.id, step: checkStep.name });
      if (g.phase === 'eating' && g.satisfaction !== null) g.satisfaction = Math.min(100, g.satisfaction + inputs.checkTableBonus);
      emit({ t: now, type: 'table_checked', tableId: tb.id, guestId: g.id, staff: job.staff });
      return;
    }
    if (job.kind === 'restock') {
      restockBusy = false;
      restocksDone += 1;
      emit({ t: now, type: 'restock_done', staff: job.staff, by: job.by });
      return;
    }
    if (job.kind === 'bus') {
      const tb = tables[job.tableIndex];
      tb.dirty = false;
      tb.bussingBy = false;
      emit({ t: now, type: 'step_finished', ticketId: null, guestId: null, step: busStep.name });
      emit({ t: now, type: 'table_bussed', tableId: tb.id });
      return;
    }
    // Dish or service step.
    const t = job.ticket;
    const ts = t.steps[job.stepIndex];
    ts.state = 'done';
    t.running = false;
    const next = t.steps[job.stepIndex + 1];
    if (t.cancelled) {
      releaseUnit(t);
      return;
    }
    if (ts.step.station && !(next && next.step.station === ts.step.station)) releaseUnit(t);
    emit({ t: now, type: 'step_finished', ticketId: t.id, guestId: t.guestId, step: ts.step.name });
    t.cursor = job.stepIndex + 1;
    if (next) next.eligibleAt = now;
    const g = guests.get(t.guestId)!;
    if (ts.step.builder && t.spec && t.built === null) {
      // the AI cook builds exactly what the ticket says (v6 3.5); a played build sets `built` itself
      t.built = t.spec;
      t.builtBy = 'ai';
      emit({ t: now, type: 'banh_mi_built', ticketId: t.id, by: 'ai', spec: t.spec, mismatches: [], accuracy: 1 });
    }
    if (t.companionOf) {
      // a drink add-on has no hand-off of its own: it is ready for the main ticket's bag or tray
      if (job.stepIndex + 1 === t.steps.length) t.status = 'ready';
      return;
    }
    if (job.stepIndex + 1 === t.cookCount) {
      t.status = 'ready';
      emit({ t: now, type: 'ticket_ready', ticketId: t.id, guestId: g.id });
      const readyCar = carOf(g);
      if (readyCar) lane.markReady(readyCar.id);
    }
    if (job.stepIndex + 1 === t.steps.length) {
      t.status = 'handed_off';
      for (const id of t.companions) {
        const c = tickets.get(id);
        if (c) c.status = 'closed'; // carried out together with the main ticket
      }
      emit({ t: now, type: 'handed_off', ticketId: t.id, guestId: g.id, staff: job.staff });
      g.waitSec = now - g.arrivedAt;
      g.satisfaction = satisfactionScore(g.waitSec, inputs.quotedWindowSec, t.crispy);
      if (t.spec && t.steps.some((x) => x.step.builder)) {
        // v6 3.5: every bánh mì hand-off carries a reaction; only a played perfect build earns the bonus
        const miss = mismatches(t.spec, t.built ?? t.spec);
        const v = verdict(miss);
        const delta = v === 'perfect' ? (t.builtBy === 'player' ? content.banhmi.scoring.perfectBonus : 0) : -penalty(miss, content.banhmi);
        g.satisfaction = Math.max(0, Math.min(100, g.satisfaction + delta));
        g.reaction = v;
        emit({ t: now, type: 'guest_reacted', guestId: g.id, ticketId: t.id, verdict: v, mismatches: miss, delta });
      }
      counts.served += 1;
      noteWeatherOrder(g, now);
      const car = carOf(g);
      if (car) lane.markHandedOff(car.id);
      if (g.channel === 'dine_in') {
        g.phase = 'eating';
        t.status = 'eating';
        const tb = tables.find((x) => x.guestId === g.id);
        if (tb) tb.servedAt = now;
      } else {
        t.status = 'closed';
        finishGuestVisit(g, now);
      }
    }
  }

  /** Complete every job whose finish time has arrived. Returns true when at least one completed. */
  function completeDueJobs(now: number): boolean {
    const due = jobs.filter((j) => j.finishAt <= now).sort((a, b) => a.finishAt - b.finishAt || a.id - b.id);
    for (const job of due) {
      jobs.splice(jobs.indexOf(job), 1);
      completeJob(job, now);
    }
    return due.length > 0;
  }

  function finishEating(now: number) {
    for (const g of guests.values()) {
      if (g.phase !== 'eating') continue;
      const t = tickets.get(g.ticketId!)!;
      const handedAt = g.arrivedAt + (g.waitSec ?? 0);
      if (now - handedAt >= g.eatSec) {
        t.status = 'closed';
        finishGuestVisit(g, now);
      }
    }
  }

  // ---------- rotation ----------

  function kitchenBacklog(): number {
    let n = 0;
    for (const t of tickets.values()) {
      if (t.cancelled || t.running || t.cursor >= t.steps.length) continue;
      const ts = t.steps[t.cursor];
      if (ts.state === 'pending' && ts.step.role === 'cook' && ts.step.handsSec > 0) n += 1;
    }
    return n;
  }

  /** Seconds until a held burner needs a pair of hands for its next step (0 when it already does), null when none does. */
  function continuationDueIn(now: number): number | null {
    let best: number | null = null;
    for (const t of tickets.values()) {
      if (t.cancelled || t.held === null) continue;
      let due: number | null = null;
      if (!t.running) {
        const ts = t.steps[t.cursor];
        if (ts && ts.state === 'pending' && ts.step.station === t.held.station) due = 0;
      } else {
        const job = jobs.find((j) => j.kind === 'step' && j.ticket === t);
        const next = t.steps[t.cursor + 1];
        if (job && next && next.step.station === t.held.station) due = Math.max(0, job.finishAt - now);
      }
      if (due !== null && (best === null || due < best)) best = due;
    }
    return best;
  }

  function updateRotationState(now: number) {
    const view = (id: StaffId) => ({ present: staff[id].present, onBreak: staff[id].onBreak, busyUntil: staff[id].busyUntil, post: staff[id].post });
    const upd = updateRotation(rotation, {
      now,
      open,
      policy: inputs.rotation,
      staff: { anh: view('anh'), son: view('son') },
      kitchenSkill: { anh: inputs.staffProfiles.anh.skill.kitchen, son: inputs.staffProfiles.son.skill.kitchen },
      kitchenBacklog: kitchenBacklog(),
      continuationDueIn: continuationDueIn(now),
    });
    rotation = upd.state;
    if (upd.request) {
      lastRotationRequestAt = now;
      emit({ t: now, type: 'rotation_requested', reason: upd.request });
    }
    if (upd.skip) emit({ t: now, type: 'rotation_skipped', reason: upd.skip });
    if (upd.defer) emit({ t: now, type: 'rotation_deferred', untilSec: upd.defer.untilSec });
    if (upd.start) {
      const sec = upd.start.endsAt - now;
      for (const id of ['anh', 'son'] as const) {
        staff[id].busyUntil = upd.start.endsAt;
        staff[id].busySec += sec;
        staff[id].at = HANDOFF_SLOT;
        staff[id].task = 'rotate';
        staff[id].taskTicket = null;
      }
      collector.handoff(sec);
    }
    if (upd.finish) {
      for (const id of ['anh', 'son'] as const) {
        staff[id].post = upd.finish.posts[id];
        staff[id].at = homeSlotFor(staff[id].post);
        staff[id].task = null;
        staff[id].taskTicket = null;
      }
      emit({ t: now, type: 'staff_rotated', posts: { ...upd.finish.posts }, reason: upd.finish.reason });
    }
    const reserved = isReserved(rotation);
    staff.anh.reserved = reserved;
    staff.son.reserved = reserved;
  }

  // ---------- Loan Anh & Sơn (v6 8, v6.1 2.2) ----------

  const postOfRole = (role: StepRole): PostId => (role === 'cook' ? 'kitchen' : 'front');

  function coupleView(now: number, eventsFrom: number): CoupleView {
    const sv = (id: StaffId) => ({
      present: staff[id].present,
      onBreak: staff[id].onBreak,
      busy: staff[id].busyUntil > now,
      reserved: staff[id].reserved,
      post: staff[id].post,
      breakSoon: wouldCrossBreak(staff[id], now, 120),
    });
    let guestsIn = 0;
    for (const g of guests.values()) if (g.phase !== 'done') guestsIn += 1;
    let openTickets = 0;
    for (const t of tickets.values()) if (!t.cancelled && t.status !== 'closed') openTickets += 1;
    const w = controlledStaffId();
    return {
      now,
      day: dayOf(inputs.startLocalSec, now),
      open,
      closed: shopClosed,
      idle: jobs.length === 0 && guestsIn === 0 && lane.cars.length === 0 && !tables.some((t) => t.dirty) && openTickets === 0,
      guests: guestsIn,
      openTickets,
      swapping: rotation.phase === 'swapping',
      staff: { anh: sv('anh'), son: sv('son') },
      backlog: { ...blockedBacklog },
      played: w && staff[w].present ? w : null,
      events: log.slice(eventsFrom),
    };
  }

  /** The oldest task of the partner's post that `helper` could start now (no cross-cover penalty). */
  function findHelpTask(helper: StaffId, to: StaffId, now: number): { task: EngineTask; plan: { hands: number; unit: number | null } } | null {
    const post = staff[to].post;
    const tasks = buildTasks()
      .filter((t) => t.handsSec > 0 && postOfRole(t.role === 'any' ? 'window' : t.role) === post)
      .sort(compareTasks);
    for (const task of tasks) {
      const plan = planStart(task, helper, now);
      if (plan) return { task, plan };
    }
    return null;
  }

  function doHelp(m: OpenMoment, now: number): boolean {
    const found = findHelpTask(m.speaker, m.to, now);
    if (!found) return false;
    const { task, plan } = found;
    endRoam(m.speaker, 'player', now);
    tryStart(task, m.speaker, now, plan);
    emit({ t: now, type: 'couple_help', momentId: m.id, helper: m.speaker, to: m.to, task: task.step.name, ticketId: task.ticket?.id ?? null });
    return true;
  }

  function applyEffect(m: OpenMoment, now: number) {
    const cfg = inputs.couple.moments[m.kind];
    if (m.effect === 'help') doHelp(m, now);
    else if (m.effect === 'rest') {
      const sec = cfg.breakSec ?? 120;
      addBreak(staff[m.to], { staff: m.to, startSec: now, durationSec: sec });
      coupleBreakPending.set(m.to, sec);
    } else if (m.effect === 'share_drink' || m.effect === 'walk_home') {
      const sec = m.effect === 'share_drink' ? (cfg.shareSec ?? 20) : (cfg.walkHomeSec ?? 60);
      for (const id of COUPLE_STAFF) {
        if (!staff[id].present) continue;
        endRoam(id, 'player', now);
        staff[id].busyUntil = Math.max(staff[id].busyUntil, now + sec);
        staff[id].busySec += sec;
        staff[id].at = HANDOFF_SLOT;
        staff[id].task = 'couple';
        staff[id].taskTicket = null;
      }
      if (m.effect === 'walk_home') {
        couple.walkHomeAt = now + sec;
        couple.closingDay = dayOf(inputs.startLocalSec, now);
        couple.closingPending = false;
      }
    }
  }

  /** Opens a moment (events and counters). Returns null when its effect cannot happen (a help with nothing to take). */
  function startMoment(p: Proposal, now: number, view: CoupleView, byPlayer: boolean, lineId?: string): OpenMoment | null {
    const content_ = content.couple!;
    const policy = inputs.couple;
    const effect = policy.moments[p.kind].effect;
    const rng = streams.couple;
    if (effect === 'help' && !findHelpTask(p.speaker, p.to, now)) return null;
    const lang = pickLang(policy, rng);
    const line = lineId ? content_.lines.find((l) => l.id === lineId)! : pickLine(content_, p.kind, 'open', p.speaker, rng);
    const awaitPlayer = !byPlayer && view.played === p.to;
    const m = openMoment(couple, view, policy, p, line.id, lang, awaitPlayer, byPlayer);
    emit({ t: now, type: 'couple_moment', momentId: m.id, kind: m.kind, speaker: m.speaker, to: m.to, lineId: line.id, lang, effect, awaitPlayer, byPlayer });
    if (!awaitPlayer && (effect === 'help' || effect === 'share_drink')) {
      if (!doHelpOrShare(m, now)) {
        /* a help whose task vanished between the check and here: nothing to undo, the moment just closes */
      }
    }
    return m;
  }

  function doHelpOrShare(m: OpenMoment, now: number): boolean {
    applyEffect(m, now);
    return true;
  }

  /** A reply ends the moment: the answer, the effect when accepted, the bookkeeping. */
  function replyMoment(m: OpenMoment, accept: boolean, by: 'ai' | 'player', lineId: string, now: number) {
    const replier = m.to;
    emit({ t: now, type: 'couple_reply', momentId: m.id, kind: m.kind, staff: by === 'player' ? replier : replier, lineId, lang: m.lang, accept, by });
    if (accept) {
      if (m.effect === 'rest' || m.effect === 'walk_home' || (m.awaitPlayer && (m.effect === 'help' || m.effect === 'share_drink'))) applyEffect(m, now);
    } else if (m.kind === 'closing') {
      couple.closingOfferAt = now + (inputs.couple.moments.closing.reofferSec ?? 600);
      couple.closingPending = true;
    }
    couple.open = null;
  }

  function aiReply(m: OpenMoment, now: number) {
    const content_ = content.couple!;
    const cfg = inputs.couple.moments[m.kind];
    let accept = true;
    if (m.kind === 'rest') {
      const sp = staff[m.speaker];
      accept = streams.couple.next() < (cfg.acceptShare ?? 0.7) && sp.present && !sp.onBreak && staff[m.to].present;
    }
    const part = accept ? 'reply' : 'decline';
    const line = pickLine(content_, m.kind, part, m.to, streams.couple);
    replyMoment(m, accept, 'ai', line.id, now);
  }

  function updateCouple(now: number, blocked: Blocked<EngineTask>[], eventsFrom: number) {
    blockedBacklog = { kitchen: 0, front: 0 };
    for (const b of blocked) if (b.task.handsSec > 0) blockedBacklog[postOfRole(b.task.role === 'any' ? 'window' : b.task.role)] += 1;
    const view = coupleView(now, eventsFrom);
    sampleCouple(couple, view, inputs.couple);
    // the walk home ends: both are home
    if (couple.walkHomeAt !== null && now >= couple.walkHomeAt) {
      couple.walkHomeAt = null;
      for (const id of COUPLE_STAFF) if (staff[id].present) homeStaff.add(id);
      emit({ t: now, type: 'went_home', staff: COUPLE_STAFF.filter((id) => staff[id].present) });
    }
    const m = couple.open;
    if (m) {
      if (m.awaitPlayer && view.played !== m.to) {
        // the played person left the role: the AI answers as it would for anyone
        m.awaitPlayer = false;
        m.until = null;
        m.replyAt = now + inputs.couple.replyDelaySec;
      }
      if (m.awaitPlayer && m.until !== null && now >= m.until) {
        emit({ t: now, type: 'couple_closed', momentId: m.id, kind: m.kind, reason: 'no_reply' });
        couple.open = null;
      } else if (!m.awaitPlayer && m.replyAt !== null && now >= m.replyAt) aiReply(m, now);
    } else {
      const proposal = detect(couple, view, inputs.couple, streams.couple);
      if (proposal) startMoment(proposal, now, view, false);
    }
    // what the played person may start with a tap (the HUD offers)
    const w = view.played;
    if (w) {
      const partner = partnerOf(w);
      const free = !couple.open && !view.swapping && !staff[w].onBreak && staff[partner].present && !staff[partner].onBreak;
      const today = couple.dayKey === view.day ? couple.dayCount : 0;
      const gated = now - couple.lastAt >= inputs.couple.minGapSec && today < inputs.couple.maxPerDay;
      coupleOffers = {
        help: free && gated && helpCondition(couple, view, inputs.couple, w),
        rest: free && gated && staff[w].busyUntil <= now && restCondition(couple, view, inputs.couple, partner),
        home: homeOffer(),
      };
    } else coupleOffers = { help: false, rest: false, home: false };
  }

  const homeOffer = () => couple.closingPending && !couple.open && couple.walkHomeAt === null && shopClosed && controlledStaffId() !== null;

  /** `couple_say` and `help_partner` from the played person (v6 8.5). Returns a reject reason or null when handled. */
  function coupleAction(action: PlayerAction, id: StaffId, now: number): RejectReason | null {
    const content_ = content.couple;
    if (!content_ || !inputs.couple.enabled) return 'no_moment';
    const view = coupleView(now, log.length);
    const partner = partnerOf(id);
    if (action.kind === 'help_partner') {
      if (couple.open || !helpCondition(couple, view, inputs.couple, id)) return 'nothing_to_help';
      if (!findHelpTask(id, partner, now)) return 'nothing_to_help';
      return null;
    }
    if (action.kind !== 'couple_say') return 'no_moment';
    const line = content_.lines.find((l) => l.id === action.lineId);
    const m = couple.open;
    if (action.momentId === 'new') {
      if (!line || line.speaker !== id || line.part !== 'open' && !(line.moment === 'closing' && line.part === 'reply')) return 'invalid_line';
      if (m) return 'no_moment';
      if (line.moment === 'rest' && line.part === 'open') return restCondition(couple, view, inputs.couple, partner) && staff[id].busyUntil <= now ? null : 'no_moment';
      if (line.moment === 'closing' && line.part === 'reply') return homeOffer() ? null : 'no_moment';
      return 'invalid_line';
    }
    if (!m || m.id !== action.momentId || !m.awaitPlayer || m.to !== id) return 'no_moment';
    if (!line || line.moment !== m.kind || line.speaker !== id || line.part === 'open') return 'invalid_line';
    return null;
  }

  function coupleAct(action: PlayerAction, id: StaffId, now: number) {
    const view = coupleView(now, log.length);
    const partner = partnerOf(id);
    const content_ = content.couple!;
    if (action.kind === 'help_partner') {
      startMoment({ kind: 'help', speaker: id, to: partner }, now, view, true);
      return;
    }
    if (action.kind !== 'couple_say') return;
    const line = content_.lines.find((l) => l.id === action.lineId)!;
    if (action.momentId === 'new') {
      if (line.moment === 'closing') startMoment({ kind: 'closing', speaker: id, to: partner }, now, view, true, pickLine(content_, 'closing', 'open', id, streams.couple).id);
      else startMoment({ kind: line.moment, speaker: id, to: partner }, now, view, true, line.id);
      return;
    }
    const m = couple.open!;
    replyMoment(m, line.part === 'reply', 'player', line.id, now);
  }

  // ---------- tick ----------

  function tickOnce() {
    const now = clock.now;
    const eventsFrom = log.length;

    // 1. Complete jobs that finish now.
    completeDueJobs(now);
    finishEating(now);

    // 2. Staff: return home when free, breaks.
    for (const id of ['anh', 'son'] as const) {
      const p = staff[id];
      if (p.present && !p.onBreak && p.busyUntil <= now) {
        p.at = homeSlotFor(p.post);
        p.task = null;
        p.taskTicket = null;
      }
      for (const tr of updateBreaks(p, now)) {
        const rest = tr.kind === 'started' ? coupleBreakPending.get(tr.staff) : undefined;
        if (rest !== undefined) {
          coupleBreakPending.delete(tr.staff);
          couple.rest = { staff: tr.staff, until: now + rest };
          // the rest is taken at the hand-over spot, with a cup (v6 8.7), not offstage
          p.at = HANDOFF_SLOT;
          emit({ t: now, type: 'staff_break_started', staff: tr.staff, reason: 'couple' });
        } else {
          emit({ t: now, type: tr.kind === 'started' ? 'staff_break_started' : 'staff_break_ended', staff: tr.staff });
        }
        if (tr.kind === 'ended' && couple.rest?.staff === tr.staff) couple.rest = null;
      }
    }

    // 2b. Rotation: request, reserve, swap.
    updateRotationState(now);

    // 3a. Weather: the schedule, the ramp, wetness and the patio (v6.1 4.3).
    updateWeather(now);

    // 3. Arrivals.
    if (open) {
      for (const a of decideArrival(inputs, streams.arrivals, now, cursor, wMods?.arrivalScale)) spawnGuest(now, a.scheduled);
    }

    // 4. Lane.
    applyLaneNotices(lane.tick(now), now);

    // 5. Patience.
    updatePatience(now);

    // 5b. The played character: prompts, idle time, auto-assist (before the scheduler so assist wins its own scope).
    if (openBuilds.size > 0) for (const t of [...openBuilds]) if (t.build && controlledStaffId() !== t.build.staff) finishBuild(t, 'assist', now);
    updateRoam(now);
    updatePlayer(now);

    // 6. Scheduling. Work that takes no time (instant steps) can unlock more work in the same tick.
    let blockedNow: Blocked<EngineTask>[] = [];
    for (let round = 0; round < 8; round++) {
      const progressed = dispatch(now);
      blockedNow = progressed.blocked;
      if (!progressed.changed) break;
    }
    reportBlocked(blockedNow, now);

    // 7. Loan Anh & Sơn (v6 8.6)
    if (inputs.couple.enabled && content.couple) updateCouple(now, blockedNow, eventsFrom);

    // 8. Samples.
    const stationBusy: Partial<Record<StationId, number>> = {};
    for (const st of stations.values()) {
      let busy = 0;
      for (const u of st.units) if (u.busyUntil > now) busy += 1;
      stationBusy[st.id] = busy;
    }
    let counter = 0;
    for (const g of guests.values()) if (g.channel !== 'drive_thru' && g.phase !== 'done' && g.phase !== 'eating' && g.phase !== 'arriving') counter += 1;
    let openTickets = 0;
    for (const t of tickets.values()) if (!t.cancelled && t.status !== 'closed' && t.status !== 'eating') openTickets += 1;
    const seatsTaken = { indoor: 0, patio: 0 };
    const seatsTotal = { indoor: 0, patio: 0 };
    for (const t of tables) {
      seatsTotal[t.area] += t.seats.length;
      seatsTaken[t.area] += t.seats.filter((x) => x.guestId !== null).length;
    }
    collector.sample({
      now,
      staffBusy: { anh: staff.anh.busyUntil > now, son: staff.son.busyUntil > now },
      posts: { anh: staff.anh.present ? staff.anh.post : null, son: staff.son.present ? staff.son.post : null },
      postBusy: {
        kitchen: staff[holderOf('kitchen')].present && staff[holderOf('kitchen')].busyUntil > now,
        front: staff[holderOf('front')].present && staff[holderOf('front')].busyUntil > now,
      },
      stationBusy,
      lane: lane.occupancy(),
      counter,
      seatsTaken,
      seatsTotal,
      openTickets,
    });

    clock.tick();
  }

  function dispatch(now: number): { changed: boolean; blocked: Blocked<EngineTask>[] } {
    let changed = false;
    const tasks = buildTasks();
    // Steps with no hands time need no staff, only their station.
    const timed: EngineTask[] = [];
    for (const task of tasks) {
      if (!(task.kind === 'step' && task.handsSec === 0)) {
        timed.push(task);
        continue;
      }
      let unit: number | null = null;
      if (task.station) {
        if (task.ticket?.held?.station === task.station) unit = task.ticket.held.unit;
        else {
          unit = freeUnit(task.station, now);
          if (unit < 0) continue;
        }
      }
      startStep(task, null, 0, false, unit, now);
      changed = true;
    }
    claimedUnits.clear();
    const result = schedule(timed, staff, { now, crossCover: inputs.crossCover, penalty: inputs.crossCoverPenalty, skill: skillTable(), skip: skipForPlayer }, gate);
    for (const a of result.assignments) {
      const unit = claimedUnits.get(a.task.key);
      if (unit !== undefined && a.task.station) {
        // Convert the temporary reservation made by the gate into the real hold.
        const u = stations.get(a.task.station)!.units[unit];
        if (u.heldBy === `reserved:${a.task.key}`) u.heldBy = null;
      }
      startAssignment(a, unit ?? null, now);
      changed = true;
    }
    if (completeDueJobs(now)) changed = true;
    return { changed, blocked: result.blocked };
  }

  function reportBlocked(blocked: Blocked<EngineTask>[], now: number) {
    for (const b of blocked) {
      const task = b.task;
      let resource: LimitingResourceId;
      switch (b.reason.kind) {
        case 'station':
          resource = resourceForStation(task, b.reason.station);
          break;
        case 'staff_busy':
          resource = staff[b.reason.staff].post === 'kitchen' ? 'cook' : 'front';
          break;
        case 'staff_rotation':
          resource = 'rotation';
          break;
        case 'staff_break':
          resource = 'break';
          break;
        default:
          resource = task.role === 'cook' ? 'cook' : 'front';
      }
      const what = task.ticket
        ? `${task.ticket.id} (${task.ticket.dishId}) step ${task.step.name}`
        : task.kind === 'seat'
          ? `${task.guestId} being seated`
          : task.kind === 'restock'
            ? 'restocking the drinks cooler'
          : task.kind === 'check'
            ? `table ${task.tableIndex! + 1} check`
            : task.guestId
              ? `${task.guestId} ordering`
              : `table ${task.tableIndex! + 1} bussing`;
      collector.blocked({
        resource,
        since: task.waitingSince,
        now,
        ticketId: task.ticket?.id ?? null,
        detail: () => describe(resource, what, now),
      });
    }
    for (const g of guests.values()) {
      // a waiting guest is limited by seats only when no table fits the party (a free one is offered as soon as the front is free)
      if (g.phase === 'waiting_seat' && chooseTable(offerable(tables), g.partySize, g.prefersArea) === null) {
        const sameArea = tables.filter((t) => t.area === g.prefersArea && t.seats.length >= g.partySize).length === 0;
        const where = sameArea ? 'any table' : g.prefersArea === 'indoor' ? 'any indoor or patio table' : 'any patio or indoor table';
        collector.blocked({
          resource: 'seats',
          since: g.readyToOrderAt ?? g.arrivedAt,
          now,
          detail: () => `Hết bàn: no free ${g.prefersArea === 'indoor' ? 'indoor' : 'patio'} table (and none elsewhere) for ${g.id}, a party of ${g.partySize} (${where}), at ${formatGameTime(inputs.startLocalSec, now)}.`,
        });
      }
    }
  }

  function describe(resource: LimitingResourceId, what: string, now: number): string {
    const at = formatGameTime(inputs.startLocalSec, now);
    switch (resource) {
      case 'burner':
        return `All ${inputs.burnerCount} burners were busy when ${what} needed one (${at}).`;
      case 'cook':
        return `The kitchen post (${nameOf(holderOf('kitchen'))}) was busy when ${what} needed it (${at}).`;
      case 'front':
        return `The front post (${nameOf(holderOf('front'))}) was busy when ${what} needed it (${at}).`;
      case 'oven':
        return `Lò nướng bánh: both toaster-oven slots were busy when ${what} needed one (${at}).`;
      case 'soup':
        return `Nồi nước dùng: both stockpots were busy when ${what} needed one (${at}).`;
      case 'fryer':
        return `Bếp chiên: the fryer was busy when ${what} needed it (${at}).`;
      case 'bar':
        return `Quầy bia & nước: the bar was busy when ${what} needed it (${at}).`;
      case 'rotation':
        return `${what} waited for the shift swap (${at}).`;
      case 'break':
        return `${what} waited for a staff break to end (${at}).`;
      default:
        return `${what} waited for ${resource} (${at}).`;
    }
  }

  // ---------- player control (v5 9) ----------

  const skillTable = () => ({ anh: inputs.staffProfiles.anh.skill, son: inputs.staffProfiles.son.skill });
  const roleOfStaff = (id: StaffId): RoleId => (staff[id].post === 'kitchen' ? 'cook' : inputs.staffProfiles[id].owner ? 'owner' : 'cashier');
  const controlledStaffId = (): StaffId | null => (control && control.target.kind === 'staff' ? control.target.id : null);

  /** What kind of work a task is, for scoping. Null for work that always stays with the AI (drinks, instant steps). */
  function scopeKindOf(task: EngineTask): ScopeKind | null {
    switch (task.kind) {
      case 'take_order':
        return 'take_order';
      case 'seat':
        return 'seat';
      case 'check':
        return 'check';
      case 'bus':
        return 'bus';
      case 'restock':
        return 'restock';
      default: {
        const t = task.ticket!;
        const ts = t.steps[t.cursor];
        if (ts.phase === 'cook') {
          if (task.step.role === 'cook') return task.handsSec > 0 ? 'cook_step' : null;
          // the cashier makes the drinks (v6 5.3); every other 'any' step stays with the AI
          return task.step.role === 'any' && (task.station === 'drinks' || task.station === 'bar') && task.handsSec > 0 ? 'drink_step' : null;
        }
        return t.channel === 'dine_in' ? 'run' : 'pack_handoff';
      }
    }
  }

  /** In-scope tasks wait for the player: the scheduler never gives them to the controlled person. */
  const skipForPlayer = (task: EngineTask, id: StaffId): boolean => {
    const who = controlledStaffId();
    if (who === null) return false;
    const k = scopeKindOf(task);
    // while a cashier is played, the drinks wait for the player (the AI cook does not take them), until the assist makes them
    if (k === 'drink_step' && roleOfStaff(who) === 'cashier' && staff[who].present && !staff[who].onBreak) return true;
    const mine = who === id && k !== null && inScope(roleOfStaff(id), k);
    const away = who === id ? roams.get(id) : undefined;
    if (away) {
      // a roaming person takes no AI work: what is out of their scope is held (at most `roam.holdSec`), what is theirs waits for the player
      if (!mine) away.heldSince = Math.min(away.heldSince ?? Infinity, Math.max(task.waitingSince, away.since));
      return true;
    }
    return mine;
  };

  function promptSources(id: StaffId): { source: PromptSource; task: EngineTask | null }[] {
    const role = roleOfStaff(id);
    const out: { source: PromptSource; task: EngineTask | null }[] = [];
    for (const g of guests.values()) {
      if (g.phase !== 'waiting_order' || g.readyToOrderAt === null || g.acknowledged) continue;
      if (role === 'cashier' || (role === 'owner' && g.channel !== 'drive_thru')) {
        out.push({
          source: { kind: 'greet', ticketId: null, guestId: g.id, tableId: null, step: greetStep.name, stepIndex: 0, station: null, eligibleAt: g.readyToOrderAt, urgentUntil: null, assistable: false },
          task: null,
        });
      }
    }
    const all = buildTasks();
    if (inScope(role, 'seat')) {
      // every party waiting for a table is a prompt, even when no table is free yet (the AI would only act once one is)
      const waiting = [...guests.values()].filter((g) => g.phase === 'waiting_seat').sort((x, y) => x.arrivedAt - y.arrivedAt || (x.id < y.id ? -1 : 1));
      for (const g of waiting) {
        out.push({
          source: { kind: 'seat', ticketId: null, guestId: g.id, tableId: null, step: seatStep.name, stepIndex: 0, station: null, eligibleAt: g.arrivedAt, urgentUntil: null, assistable: true },
          task: all.find((x) => x.key === `seat:${g.id}`) ?? null,
        });
      }
    }
    for (const task of all) {
      const k = scopeKindOf(task);
      if (k === null || k === 'seat' || !inScope(role, k)) continue;
      const t = task.ticket;
      const ts = t ? t.steps[t.cursor] : null;
      out.push({
        source: {
          kind: k === 'cook_step' && task.step.builder ? 'build_start' : PROMPT_KIND[k],
          ticketId: t?.id ?? null,
          guestId: task.guestId ?? t?.guestId ?? null,
          tableId: task.tableIndex !== undefined ? tables[task.tableIndex].id : null,
          step: task.step.name,
          stepIndex: t ? t.cursor : 0,
          station: task.station,
          eligibleAt: task.waitingSince,
          urgentUntil: t && ts && task.continuation && ts.phase === 'cook' ? ts.eligibleAt + inputs.crustGraceSec : null,
          assistable: true,
        },
        task,
      });
    }
    return out;
  }

  let lastScoped: { source: PromptSource; task: EngineTask | null }[] = [];
  function refreshPrompts(now: number) {
    const id = controlledStaffId();
    if (control && control.target.kind === 'guest') {
      control.idleSince = control.idleSince ?? now;
      const g = guests.get(control.target.id);
      lastScoped = g ? guestPromptSources(g) : [];
      controlPrompts = buildPrompts(control, lastScoped.map((x) => x.source), now, inputs.assistAfterSec);
      return;
    }
    if (!control || id === null) {
      controlPrompts = [];
      lastScoped = [];
      return;
    }
    control.idleSince = staffIdle(id, now) ? (control.idleSince ?? now) : null;
    lastScoped = promptSources(id);
    controlPrompts = buildPrompts(control, lastScoped.map((x) => x.source), now, inputs.assistAfterSec);
  }

  const staffIdle = (id: StaffId, now: number) => staff[id].present && !staff[id].onBreak && staff[id].busyUntil <= now;

  const guestRoleOf = (g: GuestRecord): RoleId => (g.channel === 'drive_thru' ? 'guest_car' : 'guest_walk');
  const controlRole = (): RoleId | null => {
    if (!control) return null;
    if (control.target.kind === 'staff') return roleOfStaff(control.target.id);
    const g = guests.get(control.target.id);
    return g ? guestRoleOf(g) : null;
  };

  /** What auto-assist would choose for a player guest (pre-drawn from the `player` stream). */
  const mainDishIds = dishIds.filter((d) => menuById.get(d)?.kind !== 'drink');
  function assistChoice(g: GuestRecord): { dishId: string; dineIn: boolean; payment: 'card'; spec: BanhMiSpec | null } {
    const pool = mainDishIds.length > 0 ? mainDishIds : dishIds;
    const dishId = pool[Math.min(pool.length - 1, Math.floor(g.assistRolls.dish * pool.length))];
    return { dishId, dineIn: g.assistRolls.dineIn < 0.5, payment: 'card', spec: assistSpec(menu, content.banhmi, dishId, g.assistRolls.spec) };
  }

  const optionsOf = (spec: BanhMiSpec): Omit<BanhMiSpec, 'filling'> => {
    const { filling: _filling, ...rest } = spec;
    return rest;
  };

  /** What a `choose_order` becomes: absent options are the dish's defaults, an absent drink is none (v6 3.4 leniency). */
  function orderFromChoice(dishId: string, options: Omit<BanhMiSpec, 'filling'> | undefined, drinkId: string | null | undefined): GuestOrder {
    const base = plainSpec(menu, content.banhmi, dishId);
    const spec = base ? (options ? { ...options, filling: base.filling } : base) : null;
    return { dishId, spec, drinkId: drinkId ?? null, alcoholFallback: null };
  }

  /** The player leaves a guest that is still in the shop: the AI carries on with it. */
  function handBack(g: GuestRecord) {
    g.manual = false;
    const car = carOf(g);
    if (car) lane.setManual(car.id, false);
    if (g.channel === 'drive_thru') {
      g.paid = true;
      g.payment ??= 'card';
    }
    if (g.dishId === '') {
      const c = assistChoice(g);
      g.dishId = c.dishId;
      g.order = { dishId: c.dishId, spec: c.spec, drinkId: null, alcoholFallback: null };
      if (g.channel !== 'drive_thru') g.channel = c.dineIn ? 'dine_in' : 'walk_up';
    }
  }

  function releaseControl(reason: 'player' | 'guest_done' | 'session_end', now: number) {
    if (!control) return;
    // a bánh mì left half built is finished by the AI at once (v6 3.5)
    if (control.target.kind === 'staff') for (const t of [...openBuilds]) if (t.build?.staff === control.target.id) finishBuild(t, 'assist', now);
    if (control.target.kind === 'guest') {
      const g = guests.get(control.target.id);
      if (g && g.phase !== 'done') handBack(g);
      else if (g) {
        g.manual = false;
        const car = carOf(g);
        if (car) lane.setManual(car.id, false);
      }
    }
    if (control.target.kind === 'staff') {
      queuedMove.delete(control.target.id);
      if (roams.has(control.target.id)) endRoam(control.target.id, 'player', now);
    } else roams.delete(control.target.id);
    emit({ t: now, type: 'control_released', target: control.target, reason });
    control = null;
    controlPrompts = [];
    lastScoped = [];
  }

  function takeControl(target: ControlTarget, now: number) {
    if (target.kind === 'guest') {
      const g = guests.get(target.id);
      if (!g || g.phase === 'done') {
        emit({ t: now, type: 'control_rejected', target, reason: 'unknown_target' });
        return;
      }
      if (control) {
        if (sameTarget(control.target, target)) return;
        releaseControl('player', now);
      }
      beginGuestControl(g, now);
      return;
    }
    const p = staff[target.id];
    if (!p || !p.present) {
      emit({ t: now, type: 'control_rejected', target, reason: 'unknown_target' });
      return;
    }
    if (p.onBreak) {
      emit({ t: now, type: 'control_rejected', target, reason: 'on_break' });
      return;
    }
    if (control) {
      if (sameTarget(control.target, target)) return;
      releaseControl('player', now);
    }
    control = createControl(target, now, staffIdle(target.id, now));
    playerTotals.used = true;
    emit({ t: now, type: 'control_taken', target, role: roleOfStaff(target.id) });
    refreshPrompts(now);
  }

  function beginGuestControl(g: GuestRecord, now: number) {
    g.manual = true;
    const car = carOf(g);
    if (car) lane.setManual(car.id, true);
    control = createControl({ kind: 'guest', id: g.id }, now, true);
    playerTotals.used = true;
    emit({ t: now, type: 'control_taken', target: control.target, role: guestRoleOf(g) });
    refreshPrompts(now);
  }

  function spawnPlayerGuest(channel: 'on_foot' | 'drive_thru', now: number) {
    if (control) releaseControl('player', now);
    // own id sequences, so the ids of the AI guests and cars never shift when a player guest appears
    const id = `P${pad(nextPlayerGuest++)}`;
    const g = createPlayerGuest({ guests: content.guests, dishIds, inputs, streams, banhmi: content.banhmi, menu }, id, now, channel);
    guests.set(id, g);
    counts.arrived += 1;
    emit({ t: now, type: 'guest_arrived', guestId: id, archetype: g.archetype, channel: g.channel, language: g.language, dishId: '', partySize: 1, player: true });
    if (channel === 'drive_thru') {
      const car = lane.spawn(`PC${pad(nextPlayerGuest - 1)}`, id, now, true);
      g.vehicleId = car.id;
    } else if ((inputs.roam.arriveHoldSec ?? 0) > 0) {
      // stays outside until the player taps into the floor zone (or the hold runs out); the render walks the guest to the door
      g.phase = 'arriving';
    } else {
      g.phase = 'waiting_order';
      g.readyToOrderAt = now;
    }
    beginGuestControl(g, now);
  }

  /** On-foot guests order one at a time: only the head of the cashier line may choose now (same order as the snapshot's cashierQueue). */
  function atCounterHead(g: GuestRecord): boolean {
    const line = [...guests.values()]
      .filter((x) => x.channel !== 'drive_thru' && (x.phase === 'waiting_order' || x.phase === 'ordering'))
      .sort((a, b) => (a.readyToOrderAt ?? a.arrivedAt) - (b.readyToOrderAt ?? b.arrivedAt) || (a.id < b.id ? -1 : 1));
    return line.length > 0 && line[0].id === g.id;
  }

  /** The prompts of a controlled guest: the next thing the guest has to do. */
  function guestPromptSources(g: GuestRecord): { source: PromptSource; task: EngineTask | null }[] {
    const base = { ticketId: null, guestId: g.id, tableId: null, station: null, eligibleAt: 0, urgentUntil: null, assistable: true } as const;
    const out: { source: PromptSource; task: EngineTask | null }[] = [];
    const car = carOf(g);
    if (g.dishId === '' && g.phase === 'waiting_order' && g.readyToOrderAt !== null && (car ? car.state === 'order_point' : atCounterHead(g))) {
      out.push({ source: { ...base, kind: 'choose_order', step: 'choose_order', stepIndex: 0, eligibleAt: g.readyToOrderAt }, task: null });
    }
    if (car && car.manual && car.state === 'window' && !g.paid && g.dishId !== '') {
      out.push({ source: { ...base, kind: 'pay', step: 'pay', stepIndex: 0, eligibleAt: car.since }, task: null });
    }
    if (car && car.manual && !car.go && car.notified === car.state) {
      out.push({ source: { ...base, kind: 'drive', step: 'drive', stepIndex: GATE_INDEX[car.state as VehicleState] ?? 0, eligibleAt: car.since }, task: null });
    }
    return out;
  }

  /** Why a guest action cannot happen now, or null. Order: target exists, it is the current phase, domain checks. */
  function guestVerdict(g: GuestRecord, action: PlayerAction, now: number): RejectReason | null {
    const car = carOf(g);
    switch (action.kind) {
      case 'choose_order': {
        if (g.dishId !== '') return 'already_done';
        if (g.phase !== 'waiting_order' || g.readyToOrderAt === null || (car ? car.state !== 'order_point' : !atCounterHead(g))) return 'not_ready';
        if (!dishIds.includes(action.dishId)) return 'unknown_target';
        if (action.drinkId) {
          const drink = menuById.get(action.drinkId);
          if (!drink || drink.kind !== 'drink' || !dishIds.includes(action.drinkId)) return 'unknown_target';
          if (menuById.get(action.dishId)?.kind === 'drink') return 'wrong_option';
          if (drink.alcohol && (car || !action.dineIn)) return 'no_alcohol';
        }
        return null;
      }
      case 'move_to': {
        const bad = checkTarget('guest_walk', action.target);
        if (bad) return bad;
        return g.phase === 'arriving' || (g.channel === 'walk_up' && g.phase === 'waiting_food') ? null : 'not_ready';
      }
      case 'pay': {
        if (!car || car.state !== 'window' || g.dishId === '') return 'not_ready';
        return g.paid ? 'already_done' : null;
      }
      case 'drive': {
        if (!car || !car.manual) return 'not_ready';
        if (car.go) return 'already_done';
        if (car.notified !== car.state) return 'not_ready';
        if (car.state === 'approach' && lane.isFull()) return 'busy';
        return null;
      }
      case 'say': {
        if (g.phase !== 'eating') return 'not_ready';
        if (g.said) return 'already_done';
        const line = content.dialogue.lines.find((l) => l.id === action.lineId);
        if (!line || (line.trigger !== 'compliment' && line.trigger !== 'farewell')) return 'invalid_line';
        return null;
      }
      case 'leave': {
        if (car) return car.state === 'approach' && lane.isFull() ? null : 'not_ready';
        if (g.phase !== 'eating') return 'not_ready';
        return now - (g.arrivedAt + (g.waitSec ?? 0)) >= 0.5 * g.eatSec ? null : 'not_ready';
      }
      default:
        return 'wrong_role';
    }
  }

  function guestPerform(g: GuestRecord, action: PlayerAction, now: number) {
    const car = carOf(g);
    switch (action.kind) {
      case 'move_to': {
        const to: RoamTarget = { zone: action.target.zone, x: roundPoint(action.target.x), z: roundPoint(action.target.z) };
        playerMoves += 1;
        const prev = roams.get(g.id);
        // outside before the line: walking into the floor zone (the door or inside) brings the guest in after `returnSec.near`
        const joinAt = g.phase === 'arriving' && to.zone === 'floor' ? now + inputs.roam.returnSec.near : null;
        roams.set(g.id, { target: to, since: now, heldSince: null, joinAt, readySince: prev?.readySince ?? null });
        emit({ t: now, type: 'player_moved', target: { kind: 'guest', id: g.id }, to });
        break;
      }
      case 'choose_order':
        g.dishId = action.dishId;
        if (!car) g.channel = action.dineIn ? 'dine_in' : 'walk_up';
        g.order = orderFromChoice(action.dishId, action.options, action.drinkId);
        // a guest who plays always has their ID: the check happens and passes
        g.idCheck = g.order.drinkId && menuById.get(g.order.drinkId)?.alcohol ? 'needed' : 'none';
        g.payment = action.payment ?? (car ? null : 'card');
        if (!car && g.channel === 'walk_up') g.partySize = 1;
        break;
      case 'pay':
        g.paid = true;
        g.payment = action.payment;
        break;
      case 'drive':
        lane.drive(car!.id);
        break;
      case 'say': {
        const line = content.dialogue.lines.find((l) => l.id === action.lineId)!;
        g.said = true;
        emit({ t: now, type: 'guest_said', guestId: g.id, lineId: line.id, lang: line.lang });
        break;
      }
      case 'leave':
        if (car) {
          counts.balked += 1;
          g.phase = 'done';
          emit({ t: now, type: 'car_balked', carId: car.id, guestId: g.id });
          collector.limit('lane', now, `Lane was full (${lane.config.capacity} queued + 1 at the window) when ${g.id} arrived; the car drove past.`);
          applyLaneNotices(lane.leave(car.id, now), now);
        } else {
          const t = g.ticketId ? tickets.get(g.ticketId) : undefined;
          if (t) t.status = 'closed';
          finishGuestVisit(g, now);
        }
        break;
      default:
        break;
    }
  }

  /** Auto-assist for a guest: the same code path as the player's action, echoed as `auto_assist`. */
  function guestAssist(g: GuestRecord, prompt: PlayerPrompt, now: number): boolean {
    let action: PlayerAction;
    switch (prompt.kind) {
      case 'choose_order': {
        const c = assistChoice(g);
        action = { kind: 'choose_order', dishId: c.dishId, dineIn: g.channel === 'drive_thru' ? false : c.dineIn, payment: g.channel === 'drive_thru' ? null : c.payment, ...(c.spec ? { options: optionsOf(c.spec) } : {}) };
        break;
      }
      case 'pay':
        action = { kind: 'pay', payment: 'card' };
        break;
      case 'drive':
        action = { kind: 'drive' };
        break;
      default:
        return false;
    }
    if (guestVerdict(g, action, now) !== null) return false;
    control!.stats.autoAssists += 1;
    playerTotals.autoAssists += 1;
    emit({ t: now, type: 'auto_assist', target: control!.target, task: prompt.kind, ticketId: null, guestId: g.id, tableId: null });
    guestPerform(g, action, now);
    return true;
  }

  /** A guest's visit is over when it is done and its car (if any) has left the lane. */
  function endGuestControlIfOver(now: number) {
    if (!control || control.target.kind !== 'guest') return;
    const g = guests.get(control.target.id);
    if (!g) return releaseControl('guest_done', now);
    if (g.phase !== 'done') return;
    const car = carOf(g);
    if (!car || car.state === 'exit' || car.state === 'despawned') releaseControl('guest_done', now);
  }

  /** What starting `task` for the controlled person now would take, or null when hands or a station are not free. */
  function planStart(task: EngineTask, id: StaffId, now: number): { hands: number; unit: number | null } | null {
    const person = staff[id];
    const hands = skilledHands(task.handsSec, task.role, person, skillTable());
    if (!canStartTask(person, now, hands)) return null;
    let unit: number | null = null;
    if (task.station) {
      if (task.ticket?.held?.station === task.station) unit = task.ticket.held.unit;
      else {
        unit = freeUnit(task.station, now);
        if (unit < 0) return null;
      }
    }
    return { hands, unit };
  }

  /** Start `task` for the controlled person exactly as the scheduler would (same startAssignment path). */
  function tryStart(task: EngineTask, id: StaffId, now: number, plan = planStart(task, id, now), open = false): boolean {
    if (!plan) return false;
    startAssignment({ task, staff: id, handsSec: plan.hands, penalized: false }, plan.unit, now, open);
    return true;
  }

  // ---------- tap to move (v6 7.3) ----------

  const areaOfTable = (n: number): 'indoor' | 'patio' => tables[n - 1]?.area ?? 'indoor';

  function startRoam(id: StaffId, target: RoamTarget, now: number) {
    roams.set(id, { target, since: now, heldSince: null });
    emit({ t: now, type: 'player_moved', target: { kind: 'staff', id }, to: target });
  }

  /** Roaming ends: the zone left behind is remembered, so the first task afterwards pays `returnSec`. */
  function endRoam(id: StaffId, reason: 'player' | 'work' | 'phase', now: number) {
    const r = roams.get(id);
    if (!r) return;
    roams.delete(id);
    returnFrom.set(id, r.target.zone);
    emit({ t: now, type: 'roam_ended', target: { kind: 'staff', id }, reason });
  }

  /** A job the player's action started without going through `startAssignment` (greeting, ID check): the way back goes on it now. */
  function settleReturn(id: StaffId, now: number) {
    const from = returnFrom.get(id);
    if (!from || staff[id].busyUntil <= now || staff[id].busyUntil >= OPEN_END / 2) return;
    returnFrom.delete(id);
    const ret = returnSecFor(from, zoneOfSlot(staff[id].at, areaOfTable) ?? from, inputs.roam);
    if (ret <= 0) return;
    staff[id].busyUntil += ret;
    staff[id].busySec += ret;
    for (let i = jobs.length - 1; i >= 0; i--) {
      const j = jobs[i];
      if ('staff' in j && j.staff === id) {
        j.finishAt += ret;
        break;
      }
    }
  }

  function updateRoam(now: number) {
    if (!control) return;
    if (control.target.kind === 'staff') {
      const id = control.target.id;
      const queued = queuedMove.get(id);
      if (queued && staffIdle(id, now) && !staff[id].reserved && ![...openBuilds].some((t) => t.build?.staff === id)) {
        queuedMove.delete(id);
        startRoam(id, queued, now);
      }
      const r = roams.get(id);
      if (r && (!staff[id].present || staff[id].onBreak || staff[id].reserved || holdExpired(r.heldSince, now, inputs.roam))) endRoam(id, 'work', now);
      return;
    }
    const g = guests.get(control.target.id);
    if (!g) return;
    const r = roams.get(g.id);
    if (g.phase === 'arriving' && g.channel !== 'drive_thru') {
      const hold = inputs.roam.arriveHoldSec ?? 0;
      const idleSince = r ? r.since : g.arrivedAt;
      const walkIn = (r?.joinAt ?? null) !== null && now >= (r!.joinAt as number);
      const idle = now - idleSince >= (r ? inputs.assistAfterSec : hold);
      if (walkIn || idle) {
        if (idle && !walkIn && r && control) {
          control.stats.autoAssists += 1;
          playerTotals.autoAssists += 1;
          emit({ t: now, type: 'auto_assist', target: control.target, task: 'enter', ticketId: null, guestId: g.id, tableId: null });
        }
        g.phase = 'waiting_order';
        g.readyToOrderAt = now;
        if (r) {
          roams.delete(g.id);
          emit({ t: now, type: 'roam_ended', target: control.target, reason: 'phase' });
        }
      }
      return;
    }
    if (r && g.channel === 'walk_up' && g.phase === 'waiting_food') {
      const ticket = g.ticketId ? tickets.get(g.ticketId) : undefined;
      if (ticket && ticket.status === 'ready' && r.readySince == null) r.readySince = now;
      if (r.readySince != null && now - r.readySince >= inputs.roam.holdSec) {
        roams.delete(g.id);
        emit({ t: now, type: 'roam_ended', target: control.target, reason: 'phase' });
      }
    } else if (r && g.phase !== 'waiting_food' && g.phase !== 'arriving') {
      roams.delete(g.id);
      emit({ t: now, type: 'roam_ended', target: control.target, reason: 'phase' });
    }
  }

  function updatePlayer(now: number) {
    if (!control) return;
    const id = controlledStaffId();
    if (control.target.kind === 'guest') {
      endGuestControlIfOver(now);
      if (!control) return;
      const g = guests.get(control.target.id)!;
      const role = guestRoleOf(g);
      playerTotals.secByRole[role] = (playerTotals.secByRole[role] ?? 0) + 1;
      control.stats.secByRole[role] = (control.stats.secByRole[role] ?? 0) + 1;
      refreshPrompts(now);
      for (const prompt of dueOrder(controlPrompts, now)) {
        if (guestAssist(g, prompt, now)) break;
      }
      return;
    }
    if (id === null) return;
    if (!staff[id].present) {
      releaseControl('session_end', now);
      return;
    }
    const role = roleOfStaff(id);
    playerTotals.secByRole[role] = (playerTotals.secByRole[role] ?? 0) + 1;
    control.stats.secByRole[role] = (control.stats.secByRole[role] ?? 0) + 1;
    refreshPrompts(now);
    // an open build has its own idle timer: no layer for `assistAfterSec` and the AI wraps it up, keeping the player's parts
    for (const t of openBuilds) {
      if (t.build?.staff !== id || now - t.build.lastAddAt < inputs.assistAfterSec) continue;
      control.stats.autoAssists += 1;
      playerTotals.autoAssists += 1;
      emit({ t: now, type: 'auto_assist', target: control.target, task: 'build', ticketId: t.id, guestId: t.guestId, tableId: null });
      finishBuild(t, 'assist', now);
      return;
    }
    // one assist per tick, the oldest due prompt first
    for (const prompt of dueOrder(controlPrompts, now)) {
      const entry = lastScoped.find((x) => x.task && promptIdOf(x.source) === prompt.id);
      if (!entry || !entry.task) continue;
      const task = entry.task;
      const plan = planStart(task, id, now);
      if (!plan) continue;
      endRoam(id, 'player', now); // an assist ends a walk like any work (v6 7.3)
      control.stats.autoAssists += 1;
      playerTotals.autoAssists += 1;
      emit({
        t: now,
        type: 'auto_assist',
        target: control.target,
        task: task.step.name,
        ticketId: task.ticket?.id ?? null,
        guestId: task.guestId ?? task.ticket?.guestId ?? null,
        tableId: task.tableIndex !== undefined ? tables[task.tableIndex].id : null,
      });
      tryStart(task, id, now, plan);
      break;
    }
  }

  const promptIdOf = (s: PromptSource) => `${s.kind}:${s.ticketId ?? s.guestId ?? s.tableId ?? 'none'}:${s.stepIndex}`;

  function actorBlock(id: StaffId, now: number, hands: number): RejectReason | null {
    const p = staff[id];
    if (!p.present) return 'unknown_target';
    if (p.onBreak) return 'on_break';
    if (p.busyUntil > now) return p.task === 'rotate' ? 'rotating' : 'busy';
    if (p.reserved) return 'rotating';
    if (wouldCrossBreak(p, now, hands)) return 'on_break';
    return null;
  }

  function startGreet(id: StaffId, g: GuestRecord, lang: Lang, now: number, hands: number) {
    const person = staff[id];
    person.busyUntil = now + hands;
    person.busySec += hands;
    person.at = g.channel === 'drive_thru' ? 'SPOT_window' : roleOfStaff(id) === 'owner' ? 'SPOT_host' : 'SPOT_counter_staff';
    person.task = greetStep.name;
    person.taskTicket = null;
    const matched = lang === g.language;
    const within = now - (g.readyToOrderAt ?? now) <= inputs.ackWithinSec;
    g.acknowledged = true;
    if (within) g.patience = Math.min(g.patienceStart, g.patience + (matched ? inputs.ackBonusSec : Math.floor(inputs.ackBonusSec / 2)));
    emit({ t: now, type: 'guest_acknowledged', guestId: g.id, withinWindow: within });
    emit({ t: now, type: 'guest_greeted', guestId: g.id, staff: id, lang, matched });
    emit({ t: now, type: 'step_started', ticketId: null, guestId: g.id, step: greetStep.name, staff: id, station: null, unit: null, handsSec: hands, penalized: false });
    jobs.push({ id: nextJob++, kind: 'greet', finishAt: now + hands, staff: id, guestId: g.id });
  }

  /** The first part of the order that differs from what the guest wants (`drink` for the drink), or null. */
  function optionMistake(g: GuestRecord, options: Omit<BanhMiSpec, 'filling'> | undefined, drinkId: string | null | undefined): BanhMiPart | 'drink' | null {
    const want = g.order.spec;
    if (options && want) {
      for (const part of PART_ORDER) {
        if (part === 'filling') continue;
        if (options[part] !== want[part]) return part;
      }
    }
    if (drinkId !== undefined && (drinkId ?? null) !== (g.order.drinkId ?? null)) return 'drink';
    return null;
  }

  function playerAction(action: PlayerAction, now: number) {
    const refuse = (reason: RejectReason) => {
      if (control) {
        control.stats.rejected += 1;
        playerTotals.rejected += 1;
      }
      emit({ t: now, type: 'player_action_rejected', action, reason });
    };
    const id = controlledStaffId();
    if (!control) return refuse('no_control');
    const accept = () => {
      control!.stats.actions += 1;
      playerTotals.actions += 1;
      emit({ t: now, type: 'player_action', action });
      // any work ends a walk (v6 7.3); the way back is added to the job that starts next
      if (action.kind !== 'move_to' && id !== null) {
        queuedMove.delete(id);
        endRoam(id, 'player', now);
      }
    };
    if (control.target.kind === 'guest') {
      const g = guests.get(control.target.id);
      if (!g) return refuse('unknown_target');
      if (!roleAllows(guestRoleOf(g), action.kind)) return refuse('wrong_role');
      const why = guestVerdict(g, action, now);
      if (why) return refuse(why);
      accept();
      guestPerform(g, action, now);
      return;
    }
    if (id === null) return refuse('no_control');
    const role = roleOfStaff(id);
    if (!roleAllows(role, action.kind)) return refuse('wrong_role');
    const stationFree = (task: EngineTask) =>
      !task.station || task.ticket?.held?.station === task.station || freeUnit(task.station, now) >= 0;

    switch (action.kind) {
      case 'move_to': {
        const bad = checkTarget(role, action.target);
        if (bad) return refuse(bad);
        const p = staff[id];
        if (p.onBreak) return refuse('on_break');
        if (p.reserved || (p.busyUntil > now && p.task === 'rotate')) return refuse('rotating');
        if ([...openBuilds].some((t) => t.build?.staff === id)) return refuse('busy');
        const to: RoamTarget = { zone: action.target.zone, x: roundPoint(action.target.x), z: roundPoint(action.target.z) };
        accept();
        playerMoves += 1;
        if (p.busyUntil > now) queuedMove.set(id, to); // starts when the job ends (only the latest is kept)
        else startRoam(id, to, now);
        return;
      }
      case 'cook_step':
      case 'drink_step':
      case 'build_start':
      case 'service_step': {
        const t = tickets.get(action.ticketId);
        if (!t || t.cancelled || t.cursor >= t.steps.length) return refuse('unknown_target');
        const key = `step:${t.id}:${t.cursor}`;
        const task = buildTasks().find((x) => x.key === key);
        if (!task) return refuse(t.running || t.steps[t.cursor].state === 'running' ? 'already_done' : 'not_ready');
        const k = scopeKindOf(task);
        const wantKind = action.kind === 'drink_step' ? 'drink_step' : action.kind === 'service_step' ? null : 'cook_step';
        if (k === null || (wantKind !== null ? k !== wantKind : k === 'cook_step' || k === 'drink_step')) return refuse('not_ready');
        if (action.kind === 'service_step' && !inScope(role, k)) return refuse('wrong_role');
        const isBuilder = task.step.builder === true && t.spec !== null;
        if (action.kind === 'build_start' && !isBuilder) return refuse('not_ready');
        const bread = action.kind === 'cook_step' ? action.bread : undefined;
        if (bread !== undefined && (task.step.name !== 'toast' || !t.spec || (bread !== 'regular' && bread !== 'big'))) return refuse('invalid_part');
        const block = actorBlock(id, now, skilledHands(task.handsSec, task.role, staff[id], skillTable()));
        if (block) return refuse(block);
        if (!stationFree(task)) return refuse('station_busy');
        accept();
        if (bread !== undefined && t.spec) {
          // the chosen bread sets the toast time; a different bread than the ticket's is allowed (it is a mismatch at the bench)
          t.toastBread = bread;
          const base = book.dishes[t.dishId]?.steps.find((x) => x.name === 'toast');
          const toastSec = bread === 'big' ? (book.extras?.bigBread.toastSec ?? base?.stationSec ?? 0) : (base?.stationSec ?? 0);
          t.steps[t.cursor].step = { ...t.steps[t.cursor].step, stationSec: toastSec };
          task.step = t.steps[t.cursor].step;
        }
        // a played cook's builder step is open-ended (the cook_step alias of build_start)
        tryStart(task, id, now, undefined, isBuilder);
        return;
      }
      case 'build_add': {
        const t = tickets.get(action.ticketId);
        if (!t || t.cancelled) return refuse('unknown_target');
        if (!t.build || t.build.staff !== id || !t.spec) return refuse('not_building');
        const part = action.part;
        if (!PART_ORDER.includes(part) || part === 'bread') return refuse('invalid_part');
        const v = action.value;
        if (part === 'filling') {
          if (typeof v !== 'string' || !(v in content.banhmi.fillings)) return refuse('invalid_part');
        } else if (part === 'chili') {
          if (v !== 0 && v !== 1 && v !== 2) return refuse('invalid_part');
        } else if (typeof v !== 'boolean' || (v && notFor(content.banhmi, t.spec.filling).includes(part))) return refuse('invalid_part');
        accept();
        (t.build.parts as Record<string, unknown>)[part] = v;
        t.build.lastAddAt = now;
        emit({ t: now, type: 'banh_mi_layer', ticketId: t.id, part, value: v });
        return;
      }
      case 'build_done': {
        const t = tickets.get(action.ticketId);
        if (!t || t.cancelled) return refuse('unknown_target');
        if (!t.build || t.build.staff !== id) return refuse('not_building');
        accept();
        finishBuild(t, 'player', now);
        return;
      }
      case 'greet': {
        const g = guests.get(action.guestId);
        if (!g || g.phase === 'done') return refuse('unknown_target');
        if (role === 'owner' && g.channel === 'drive_thru') return refuse('wrong_role');
        if (g.acknowledged) return refuse('already_done');
        if (!(g.phase === 'waiting_order' && g.readyToOrderAt !== null)) return refuse('not_ready');
        const hands = skilledHands(greetStep.handsSec, greetStep.role, staff[id], skillTable());
        const block = actorBlock(id, now, hands);
        if (block) return refuse(block);
        accept();
        startGreet(id, g, action.lang, now, hands);
        return;
      }
      case 'take_order': {
        const g = guests.get(action.guestId);
        if (!g || g.phase === 'done') return refuse('unknown_target');
        if (g.phase === 'ordering') return refuse('already_done');
        const task = buildTasks().find((x) => x.key === `order:${g.id}`);
        if (!task) return refuse('not_ready');
        const hands = skilledHands(task.handsSec, task.role, staff[id], skillTable());
        const block = actorBlock(id, now, hands);
        if (block) return refuse(block);
        if (action.dishId !== g.dishId) {
          // the one rejection with a cost: the guest corrects the order and the cashier loses a few seconds
          refuse('wrong_dish');
          control.stats.mistakes += 1;
          playerTotals.mistakes += 1;
          const person = staff[id];
          person.busyUntil = now + inputs.mistakePenaltySec;
          person.busySec += inputs.mistakePenaltySec;
          person.at = slotFor(task);
          person.task = 'order_mistake';
          person.taskTicket = null;
          emit({ t: now, type: 'order_mistake', guestId: g.id, wrongDishId: action.dishId, dishId: g.dishId });
          return;
        }
        // v6: options and drink are optional (absent: the guest's own order); present ones are checked part by part
        const drinkAsked = action.drinkId;
        if (drinkAsked && menuById.get(drinkAsked)?.alcohol) {
          if (g.channel !== 'dine_in') return refuse('no_alcohol');
          if (g.idCheck === 'needed') return refuse('id_needed');
        }
        const wrongPart = optionMistake(g, action.options, drinkAsked);
        if (wrongPart) {
          refuse('wrong_option');
          control.stats.mistakes += 1;
          playerTotals.mistakes += 1;
          const person = staff[id];
          const penaltySec = Math.round(inputs.mistakePenaltySec / 2);
          person.busyUntil = now + penaltySec;
          person.busySec += penaltySec;
          person.at = slotFor(task);
          person.task = 'order_mistake';
          person.taskTicket = null;
          emit({ t: now, type: 'order_mistake', guestId: g.id, wrongDishId: action.dishId, dishId: g.dishId, part: wrongPart });
          return;
        }
        accept();
        tryStart(task, id, now);
        return;
      }
      case 'check_id': {
        const g = guests.get(action.guestId);
        if (!g || g.phase === 'done') return refuse('unknown_target');
        if (g.idCheck === 'ok' || g.idCheck === 'forgot') return refuse('already_done');
        if (g.idCheck !== 'needed' || !checkIdStep || g.phase !== 'waiting_order' || g.readyToOrderAt === null) return refuse('not_ready');
        const hands = skilledHands(checkIdStep.handsSec, checkIdStep.role, staff[id], skillTable());
        const block = actorBlock(id, now, hands);
        if (block) return refuse(block);
        accept();
        const person = staff[id];
        person.busyUntil = now + hands;
        person.busySec += hands;
        person.at = g.channel === 'drive_thru' ? 'SPOT_window' : 'SPOT_counter_staff';
        person.task = checkIdStep.name;
        person.taskTicket = null;
        runIdCheck(g, id, now);
        emit({ t: now, type: 'step_started', ticketId: null, guestId: g.id, step: checkIdStep.name, staff: id, station: null, unit: null, handsSec: hands, penalized: false });
        jobs.push({ id: nextJob++, kind: 'check_id', finishAt: now + hands, staff: id, guestId: g.id });
        return;
      }
      case 'seat': {
        const g = guests.get(action.guestId);
        if (!g || g.phase === 'done') return refuse('unknown_target');
        if (g.phase === 'seating') return refuse('already_done');
        if (g.phase !== 'waiting_seat') return refuse('not_ready');
        const ti = tables.findIndex((x) => x.id === action.tableId);
        if (ti < 0) return refuse('unknown_target');
        const hands = skilledHands(seatStep.handsSec, seatStep.role, staff[id], skillTable());
        const block = actorBlock(id, now, hands);
        if (block) return refuse(block);
        const verdict = canSeat(tables[ti], g.partySize);
        if (verdict !== 'ok') return refuse(verdict === 'dirty' ? 'table_dirty' : verdict === 'occupied' ? 'table_occupied' : 'table_too_small');
        accept();
        const task: EngineTask = {
          key: `seat:${g.id}`,
          kind: 'seat',
          priority: 2,
          since: g.readyToOrderAt ?? g.arrivedAt,
          waitingSince: g.arrivedAt,
          role: seatStep.role,
          handsSec: seatStep.handsSec,
          station: null,
          guestId: g.id,
          tableIndex: ti,
          step: seatStep,
        };
        tryStart(task, id, now);
        return;
      }
      case 'check_table':
      case 'bus': {
        const ti = tables.findIndex((x) => x.id === action.tableId);
        if (ti < 0) return refuse('unknown_target');
        const tb = tables[ti];
        if (action.kind === 'check_table') {
          if (tb.checked) return refuse('already_done');
        } else {
          if (tb.bussingBy) return refuse('already_done');
        }
        const task = buildTasks().find((x) => x.key === `${action.kind === 'bus' ? 'bus' : 'check'}:${tb.id}`);
        if (!task) return refuse('not_ready');
        const block = actorBlock(id, now, skilledHands(task.handsSec, task.role, staff[id], skillTable()));
        if (block) return refuse(block);
        accept();
        tryStart(task, id, now);
        return;
      }
      case 'restock': {
        if (!restockOpen || restockBusy) return refuse('nothing_to_restock');
        const task = buildTasks().find((x) => x.key === 'restock');
        if (!task) return refuse('nothing_to_restock');
        const block = actorBlock(id, now, skilledHands(task.handsSec, task.role, staff[id], skillTable()));
        if (block) return refuse(block);
        accept();
        restockMark = 'player';
        tryStart(task, id, now);
        return;
      }
      case 'couple_say':
      case 'help_partner': {
        const why = coupleAction(action, id, now);
        if (why) return refuse(why);
        // a reply keeps a walk going; starting a help is work
        emit({ t: now, type: 'player_action', action });
        control.stats.actions += 1;
        playerTotals.actions += 1;
        coupleAct(action, id, now);
        return;
      }
      default:
        return refuse('wrong_role');
    }
  }

  function playerReport(): PlayerReport | null {
    if (!playerTotals.used) return null;
    return {
      roleSec: { ...playerTotals.secByRole },
      actions: playerTotals.actions,
      rejected: playerTotals.rejected,
      mistakes: playerTotals.mistakes,
      autoAssists: playerTotals.autoAssists,
      builds: buildStats.n,
      buildAccuracy: buildStats.n > 0 ? Math.round((buildStats.sum / buildStats.n) * 1000) / 1000 : null,
      moves: playerMoves,
    };
  }

  // ---------- commands ----------

  function applyInputs(patch: SimInputsPatch, now: number) {
    inputs = mergeInputs(inputs, patch);
    const caps = stationCapacities(inputs);
    for (const [id, cap] of Object.entries(caps) as [StationId, number][]) {
      const st = stations.get(id)!;
      st.capacity = cap;
      while (st.units.length < cap) st.units.push({ busyUntil: 0, heldBy: null });
      // Remove only idle units; busy ones drain on their own and are removed later.
      for (let i = st.units.length - 1; i >= cap; i--) {
        const u = st.units[i];
        if (u.heldBy === null && u.busyUntil <= now) st.units.splice(i, 1);
      }
    }
    lane.setCapacity(inputs.laneCapacity);
    if (patch.sonPresent !== undefined) {
      staff.son.present = patch.sonPresent;
      if (!patch.sonPresent && !staff.son.onBreak) staff.son.at = staff.son.busyUntil > now ? staff.son.at : OFFSTAGE_SLOT;
      if (patch.sonPresent && staff.son.busyUntil <= now && !staff.son.onBreak) staff.son.at = homeSlotFor(staff.son.post);
    }
    if (patch.breaks) {
      for (const id of ['anh', 'son'] as const) {
        staff[id].breaks = staff[id].breaks.filter((b) => b.state !== 'pending');
        for (const b of patch.breaks.filter((x) => x.staff === id && x.durationSec > 0)) addBreak(staff[id], b);
      }
    }
  }

  function command(cmd: SimCommand) {
    const now = clock.now;
    cmdLog.push({ t: now, seq: cmdLog.length, cmd: JSON.parse(JSON.stringify(cmd)) as SimCommand });
    switch (cmd.type) {
      case 'open_shop':
        if (!open) {
          open = true;
          shopClosed = false;
          homeStaff.clear();
          couple.closingPending = false;
          rotation = noteOpened(rotation, now);
          emit({ t: now, type: 'shop_opened' });
        }
        break;
      case 'close_shop':
        if (open) {
          open = false;
          shopClosed = true;
          emit({ t: now, type: 'shop_closed' });
        }
        break;
      case 'lift_lid': {
        const target = cmd.ticketId
          ? tickets.get(cmd.ticketId)
          : [...tickets.values()].find((t) => !t.cancelled && t.held !== null && !t.running);
        if (target && !target.cancelled) {
          target.urgent = true;
          emit({ t: now, type: 'lid_lifted', ticketId: target.id });
        }
        break;
      }
      case 'set_inputs':
        applyInputs(cmd.inputs, now);
        break;
      case 'set_weather':
        setWeather(cmd.weather, now);
        break;
      case 'start_break':
        addBreak(staff[cmd.staff], { staff: cmd.staff, startSec: now, durationSec: cmd.durationSec });
        break;
      case 'end_break':
        endActiveBreak(staff[cmd.staff], now);
        break;
      case 'rotate_now':
        rotation = requestCommand(rotation);
        break;
      case 'spawn_player_guest':
        spawnPlayerGuest(cmd.channel, now);
        break;
      case 'take_control':
        takeControl(cmd.target, now);
        break;
      case 'release_control':
        releaseControl('player', now);
        break;
      case 'player': {
        const who = controlledStaffId();
        playerAction(cmd.action, now);
        if (who !== null) settleReturn(who, now);
        break;
      }
    }
    endGuestControlIfOver(now);
    if (control) refreshPrompts(now);
  }

  // ---------- public ----------

  function snapshotStaff(id: StaffId, now: number): SnapshotStaff {
    const p = staff[id];
    const busy = p.busyUntil > now;
    return {
      present: p.present,
      onBreak: p.onBreak,
      post: p.post,
      role: p.post === 'kitchen' ? 'cook' : inputs.staffProfiles[id].owner ? 'owner' : 'cashier',
      at: p.at,
      busy,
      task: busy ? p.task : null,
      ticketId: busy ? p.taskTicket : null,
      reserved: p.reserved,
      rotating: busy && p.task === 'rotate',
      roam: roams.get(id)?.target ?? null,
      building: [...openBuilds].find((t) => t.build?.staff === id)?.id ?? null,
      resting: couple.rest?.staff === id && p.onBreak,
      home: homeStaff.has(id),
    };
  }

  /** A guest's order is visible to the HUD only once it is spoken: the greeting, the order itself, or the car at the speaker (v6 3.3). */
  function orderSpoken(g: GuestRecord): boolean {
    if (g.dishId === '') return false;
    if (g.manual) return true;
    if (g.acknowledged || g.phase === 'ordering' || g.phase === 'waiting_food' || g.phase === 'eating' || g.phase === 'seating' || g.phase === 'waiting_seat') return true;
    const car = carOf(g);
    return !!car && (car.state === 'order_point' || car.state === 'creep' || car.state === 'window');
  }

  function snapshot(): SimSnapshot {
    const now = clock.now;
    const seats: Record<string, string | null> = {};
    for (const t of tables) for (const s of t.seats) seats[s.id] = s.guestId;
    const burner = stations.get('burner')!;
    // on-foot guests waiting to order or ordering, front first
    const cashierQueue = [...guests.values()]
      .filter((g) => g.channel !== 'drive_thru' && (g.phase === 'waiting_order' || g.phase === 'ordering'))
      .sort((a, b) => (a.readyToOrderAt ?? a.arrivedAt) - (b.readyToOrderAt ?? b.arrivedAt) || (a.id < b.id ? -1 : 1))
      .map((g) => g.id);
    return {
      now,
      localTime: formatGameTime(inputs.startLocalSec, now),
      open,
      lane: lane.order(),
      laneFull: lane.isFull(),
      cars: lane.cars
        .filter((c) => c.state !== 'despawned' && c.state !== 'approach' && c.state !== 'exit' && c.seq >= 0)
        .map((c) => ({ id: c.id, guestId: c.guestId, state: c.state as Exclude<typeof c.state, 'despawned'> })),
      cashierQueue,
      pickupWait: [...guests.values()].filter((g) => g.channel === 'walk_up' && g.phase === 'waiting_food').map((g) => g.id),
      waitingSeat: [...guests.values()].filter((g) => g.channel === 'dine_in' && (g.phase === 'waiting_seat' || g.phase === 'seating')).map((g) => g.id),
      tables: tables.map(
        (t): SnapshotTable => ({ id: t.id, area: t.area, seats: t.seats.map((x) => x.id), guestId: t.guestId, dirty: t.dirty, checked: t.checked })
      ),
      guests: [...guests.values()]
        .filter((g) => g.phase !== 'done' || (control?.target.kind === 'guest' && control.target.id === g.id))
        .map((g) => ({
          id: g.id,
          archetype: g.archetype,
          channel: g.channel,
          language: g.language,
          phase: g.phase,
          patience: g.patienceStart > 0 ? round3(Math.max(0, Math.min(1, g.patience / g.patienceStart))) : 1,
          vehicleId: g.vehicleId,
          seatId: g.seatId,
          partySize: g.partySize,
          area: tables.find((t) => t.guestId === g.id)?.area ?? null,
          tableId: tables.find((t) => t.guestId === g.id)?.id ?? null,
          ticketId: g.ticketId,
          player: g.manual,
          dishChosen: g.dishId !== '',
          acknowledged: g.acknowledged,
          paid: g.paid,
          carState: carOf(g) ? (carOf(g)!.state === 'despawned' ? null : (carOf(g)!.state as VehicleState)) : null,
          gate: carOf(g) && carOf(g)!.manual && !carOf(g)!.go && carOf(g)!.notified === carOf(g)!.state ? (carOf(g)!.state as VehicleState) : null,
          eaten: g.phase === 'eating' ? round3(Math.max(0, Math.min(1, (now - (g.arrivedAt + (g.waitSec ?? 0))) / Math.max(1, g.eatSec)))) : null,
          order: orderSpoken(g) ? { dishId: g.order.dishId, spec: g.order.spec, drinkId: g.order.drinkId } : null,
          idCheck: orderSpoken(g) ? g.idCheck : 'none',
          roam: roams.get(g.id)?.target ?? null,
          reaction: g.reaction,
        })),
      seats,
      staff: { anh: snapshotStaff('anh', now), son: snapshotStaff('son', now) },
      rotation: { mode: inputs.rotation.mode, nextAtSec: rotation.nextAtSec, pending: rotation.phase !== 'idle', count: rotation.count },
      burners: {
        busy: burner.units.filter((u) => u.busyUntil > now).length,
        held: burner.units.filter((u) => u.heldBy !== null && u.busyUntil <= now).length,
        total: burner.capacity,
      },
      tickets: [...tickets.values()]
        .filter((t) => t.status !== 'closed' && t.status !== 'abandoned')
        .map((t) => ({
          id: t.id,
          guestId: t.guestId,
          dishId: t.dishId,
          status: t.status,
          step: t.cursor < t.steps.length ? t.steps[t.cursor].step.name : null,
          crispy: t.crispy,
          companionOf: t.companionOf,
          spec: t.spec,
          drinkId: t.drinkId,
          priceUsd: t.priceUsd,
          build: t.build ? { open: true, parts: { ...t.build.parts }, since: t.build.startedAt } : null,
        })),
      player: snapshotPlayer(),
      counts: { ...counts },
      couple: {
        open: couple.open
          ? { id: couple.open.id, kind: couple.open.kind, speaker: couple.open.speaker, to: couple.open.to, lineId: couple.open.lineId, lang: couple.open.lang, awaitPlayer: couple.open.awaitPlayer, until: couple.open.until }
          : null,
        count: couple.count,
        rest: couple.rest && staff[couple.rest.staff].onBreak ? { ...couple.rest } : null,
        offers: { ...coupleOffers, home: homeOffer() },
      },
      weather: snapshotWeather(now),
    };
  }

  function snapshotPlayer(): SnapshotPlayer | null {
    const role = controlRole();
    if (!control || role === null) return null;
    return {
      target: control.target,
      role,
      prompts: controlPrompts.map((p) => ({ ...p })),
      idleSince: control.idleSince,
      assistAfterSec: inputs.assistAfterSec,
      stats: { actions: control.stats.actions, rejected: control.stats.rejected, mistakes: control.stats.mistakes, autoAssists: control.stats.autoAssists },
    };
  }

  return {
    get now() {
      return clock.now;
    },
    step(n = 1) {
      for (let i = 0; i < n; i++) tickOnce();
    },
    snapshot,
    drainEvents() {
      const out = pending;
      pending = [];
      return out;
    },
    eventLog: () => log,
    command,
    commandLog: () => cmdLog,
    report: () => ({ ...collector.build(clock.now), remainingInventory: { ...inventory }, player: playerReport(), weather: weatherReport() }),
    isIdle() {
      return (
        jobs.length === 0 &&
        ![...guests.values()].some((g) => g.phase !== 'done') &&
        lane.cars.length === 0 &&
        !tables.some((t) => t.dirty) &&
        rotation.phase !== 'swapping'
      );
    },
  };
}

export interface RunOptions {
  /** Stop admitting guests at this game-second (default: end of the last arrival rate). */
  closeAtSec?: number;
  /** Hard cap on simulated seconds after closing. */
  maxExtraSec?: number;
}

/** Open the shop, run the scenario, close, and let everyone finish. Returns the finished sim. */
export function runScenario(content: SimContent, inputs: SimInputs, seed: number, options: RunOptions = {}): Sim {
  const sim = createSim(content, inputs, seed);
  sim.command({ type: 'open_shop' });
  const lastRate = inputs.arrivalRates.reduce((m, r) => Math.max(m, r.toSec), 0);
  const lastScheduled = (inputs.scheduledArrivals ?? []).reduce((m, a) => Math.max(m, a.atSec + 1), 0);
  const closeAt = options.closeAtSec ?? (inputs.scheduledArrivals ? lastScheduled : lastRate);
  sim.step(closeAt);
  sim.command({ type: 'close_shop' });
  const cap = options.maxExtraSec ?? 4 * 3600;
  let extra = 0;
  while (!sim.isIdle() && extra < cap) {
    sim.step(1);
    extra += 1;
  }
  return sim;
}
