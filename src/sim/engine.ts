// Simulation engine: createSim(content, inputs, seed) with step, snapshot, drainEvents and command.
// Pure TypeScript. Time advances only through clock.ts, randomness only through rng.ts.
import { createClock, formatGameTime } from './clock.ts';
import {
  createGuest,
  decideArrival,
  earnsCompliment,
  patienceDrains,
  pickComplimentLine,
  satisfactionScore,
  type GuestRecord,
} from './guests.ts';
import { createLane, type LaneModel, type LaneNotice } from './lane.ts';
import { buildRecipeBook, portionsFor, stepsForDish, type RecipeBook } from './recipes.ts';
import { createReportCollector, type ReportCollector } from './report.ts';
import { createStreams, type Streams } from './rng.ts';
import { chooseTable, createTables, type TableRec } from './tables.ts';
import { DEFAULT_STATION_CAPACITY, mergeInputs } from './scenario.ts';
import { schedule, type Assignment, type Blocked, type SchedTask, type StationGate } from './scheduler.ts';
import { createRotation, isReserved, noteOpened, requestCommand, updateRotation, type RotationState } from './rotation.ts';
import {
  addBreak,
  createStaff,
  endActiveBreak,
  HANDOFF_SLOT,
  homeSlotFor,
  OFFSTAGE_SLOT,
  updateBreaks,
  type StaffState,
} from './staff.ts';
import type {
  DialogueContent,
  GuestsContent,
  LimitingResourceId,
  PostId,
  RecipeStep,
  RecipesContent,
  ScheduledArrival,
  SimCommand,
  SimEvent,
  SimInputs,
  SimInputsPatch,
  SimReport,
  SimSnapshot,
  SnapshotStaff,
  SnapshotTable,
  StaffContent,
  StaffId,
  Station,
  StationId,
  TicketStatus,
} from './types.ts';

export interface SimContent {
  recipes: RecipesContent;
  dialogue: DialogueContent;
  guests: GuestsContent;
  /** Display names and the owner flag, as data (the sim never hard-codes a person's name). */
  staff: StaffContent;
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
}

type Job =
  | { id: number; kind: 'step'; finishAt: number; staff: StaffId | null; ticket: TicketRec; stepIndex: number; unit: number | null }
  | { id: number; kind: 'take_order'; finishAt: number; staff: StaffId; guestId: string }
  | { id: number; kind: 'bus'; finishAt: number; staff: StaffId; tableIndex: number }
  | { id: number; kind: 'seat'; finishAt: number; staff: StaffId; guestId: string; tableIndex: number }
  | { id: number; kind: 'check'; finishAt: number; staff: StaffId; guestId: string; tableIndex: number };

type EngineTask = SchedTask & {
  kind: 'step' | 'take_order' | 'bus' | 'seat' | 'check';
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
};

const pad = (n: number, width = 3) => String(n).padStart(width, '0');

export function createSim(content: SimContent, initialInputs: SimInputs, seed: number): Sim {
  const book: RecipeBook = buildRecipeBook(content.recipes);
  const dishIds = Object.keys(book.dishes).sort();
  const takeOrderStep = book.service.takeOrder[0];
  const busStep = book.service.bus[0];
  const seatStep = book.service.seat[0];
  const checkStep = book.service.checkTable[0];

  let inputs: SimInputs = mergeInputs(initialInputs, {});
  const clock = createClock(inputs.startLocalSec);
  const streams: Streams = createStreams(seed);
  const collector: ReportCollector = createReportCollector({
    quotedWindowSec: inputs.quotedWindowSec,
    stationCapacity: stationCapacities(inputs),
    graceSec: inputs.limitGraceSec,
  });

  const log: SimEvent[] = [];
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
  const tickets = new Map<string, TicketRec>();
  const jobs: Job[] = [];
  const inventory = { ...inputs.inventory };
  const cursor = { index: 0 };
  const counts = { arrived: 0, served: 0, balked: 0, abandoned: 0, compliments: 0 };
  let open = false;
  let nextGuest = 1;
  let nextCar = 1;
  let nextTicket = 1;
  let nextJob = 1;

  function stationCapacities(inp: SimInputs): Record<StationId, number> {
    const caps: Record<StationId, number> = { ...DEFAULT_STATION_CAPACITY, ...inp.stationCapacity, burner: inp.burnerCount };
    for (const k of Object.keys(caps) as StationId[]) caps[k] = Math.max(1, Math.round(caps[k]));
    return caps;
  }

  // ---------- helpers ----------

  const carOf = (g: GuestRecord) => (g.vehicleId ? lane.get(g.vehicleId) : undefined);

  const holderOf = (post: PostId): StaffId => (staff.anh.post === post ? 'anh' : 'son');
  const nameOf = (id: StaffId): string => content.staff.staff[id].name;

  function resourceForStation(task: EngineTask, station: StationId): LimitingResourceId {
    if (station === 'burner') return 'burner';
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
    if (g.satisfaction !== null && earnsCompliment(g.satisfaction, g, inputs)) {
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

  // ---------- arrivals ----------

  function spawnGuest(now: number, scheduled?: ScheduledArrival) {
    const id = `G${pad(nextGuest++)}`;
    const g = createGuest({ guests: content.guests, dishIds, inputs, streams }, id, now, scheduled);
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
    for (const g of [...guests.values()]) {
      if (!patienceDrains(g.phase)) continue;
      const car = carOf(g);
      if (g.channel === 'drive_thru' && !(car && ['queue', 'order_point', 'creep', 'window'].includes(car.state))) continue;
      g.patience = Math.max(0, g.patience - 1);
      if (g.patience > 0) continue;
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
      // food is carried out only to a guest who has a table
      if (g.channel === 'dine_in' && ts.phase === 'service' && ts.step.name === 'run' && g.seatId === null) continue;
      if (g.channel === 'drive_thru' && ts.phase === 'service' && ts.step.station === 'window') {
        const car = carOf(g);
        if (!car || car.state !== 'window') continue;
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
      if (g.phase !== 'waiting_order' || g.readyToOrderAt === null) continue;
      out.push({
        key: `order:${g.id}`,
        kind: 'take_order',
        priority: 2,
        since: g.readyToOrderAt,
        waitingSince: g.readyToOrderAt,
        role: takeOrderStep.role,
        handsSec: takeOrderStep.handsSec,
        station: null,
        guestId: g.id,
        step: takeOrderStep,
      });
    }
    // seat: the longest-waiting dine-in guests first, each with the table the AI would choose (never the same one twice)
    const claimedTables = new Set<string>();
    for (const g of [...guests.values()].filter((x) => x.phase === 'waiting_seat').sort((a, b) => a.arrivedAt - b.arrivedAt || (a.id < b.id ? -1 : 1))) {
      const table = chooseTable(
        tables.filter((t) => !claimedTables.has(t.id)),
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
    if (task.kind === 'seat') return 'SPOT_host';
    if (task.kind === 'check' || task.kind === 'bus') return `SPOT_table_${task.tableIndex! + 1}`;
    // carrying food out: to the table the guest sits at
    const seated = task.ticket ? guests.get(task.ticket.guestId)?.seatId : null;
    const m = seated ? /^SEAT_T(\d+)_/.exec(seated) : null;
    return m ? `SPOT_table_${m[1]}` : 'SPOT_dining';
  }

  function startAssignment(a: Assignment<EngineTask>, unitChosen: number | null, now: number) {
    const task = a.task;
    const person = staff[a.staff];
    person.busyUntil = now + a.handsSec;
    person.busySec += a.handsSec;
    person.at = slotFor(task);
    person.task = task.step.name;
    person.taskTicket = task.ticket?.id ?? null;
    if (task.kind === 'take_order') {
      const g = guests.get(task.guestId!)!;
      g.phase = 'ordering';
      const waited = now - (g.readyToOrderAt ?? now);
      const within = waited <= inputs.ackWithinSec;
      g.acknowledged = true;
      if (within) g.patience = Math.min(g.patienceStart, g.patience + inputs.ackBonusSec);
      emit({ t: now, type: 'guest_acknowledged', guestId: g.id, withinWindow: within });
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
    if (task.kind === 'bus') {
      const tb = tables[task.tableIndex!];
      tb.bussingBy = true;
      emit({ t: now, type: 'step_started', ticketId: null, guestId: null, step: task.step.name, staff: a.staff, station: null, unit: null, handsSec: a.handsSec, penalized: a.penalized });
      jobs.push({ id: nextJob++, kind: 'bus', finishAt: now + a.handsSec, staff: a.staff, tableIndex: task.tableIndex! });
      return;
    }
    startStep(task, a.staff, a.handsSec, a.penalized, unitChosen, now);
  }

  function startStep(task: EngineTask, who: StaffId | null, handsSec: number, penalized: boolean, unit: number | null, now: number) {
    const t = task.ticket!;
    const ts = t.steps[t.cursor];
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
    const duration = Math.max(handsSec, ts.step.stationSec);
    if (task.station && unit !== null) {
      const u = stations.get(task.station)!.units[unit];
      u.heldBy = t.id;
      u.busyUntil = now + duration;
      t.held = { station: task.station, unit };
    }
    emit({ t: now, type: 'step_started', ticketId: t.id, guestId: t.guestId, step: ts.step.name, staff: who, station: ts.step.station, unit, handsSec, penalized });
    jobs.push({ id: nextJob++, kind: 'step', finishAt: now + duration, staff: who, ticket: t, stepIndex: t.cursor, unit });
  }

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

  function completeJob(job: Job, now: number) {
    if (job.kind === 'take_order') {
      const g = guests.get(job.guestId)!;
      if (g.phase === 'done') return;
      emit({ t: now, type: 'step_finished', ticketId: null, guestId: g.id, step: takeOrderStep.name });
      const needs = portionsFor(g.dishId);
      if (needs.some((k) => inventory[k] <= 0)) {
        emit({ t: now, type: 'order_stocked_out', guestId: g.id, dishId: g.dishId });
        collector.limit('portions', now, `${g.id} could not get ${g.dishId} because prepared portions reached 0.`);
        g.phase = 'done';
        releaseSeats(g, now, false);
        const car = carOf(g);
        if (car) applyLaneNotices(lane.leave(car.id, now), now);
        return;
      }
      for (const k of needs) inventory[k] -= 1;
      const plan = stepsForDish(book, g.dishId, g.channel);
      const ticket: TicketRec = {
        id: `T${pad(nextTicket++)}`,
        guestId: g.id,
        dishId: g.dishId,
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
      };
      tickets.set(ticket.id, ticket);
      g.ticketId = ticket.id;
      // dine-in guests now wait for a table (the kitchen already has the ticket); everyone else waits for food
      g.phase = g.channel === 'dine_in' ? 'waiting_seat' : 'waiting_food';
      emit({ t: now, type: 'order_placed', ticketId: ticket.id, guestId: g.id, dishId: g.dishId });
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
    if (job.kind === 'check') {
      const g = guests.get(job.guestId)!;
      const tb = tables[job.tableIndex];
      emit({ t: now, type: 'step_finished', ticketId: null, guestId: g.id, step: checkStep.name });
      if (g.phase === 'eating' && g.satisfaction !== null) g.satisfaction = Math.min(100, g.satisfaction + inputs.checkTableBonus);
      emit({ t: now, type: 'table_checked', tableId: tb.id, guestId: g.id, staff: job.staff });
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
    if (job.stepIndex + 1 === t.cookCount) {
      t.status = 'ready';
      emit({ t: now, type: 'ticket_ready', ticketId: t.id, guestId: g.id });
      const readyCar = carOf(g);
      if (readyCar) lane.markReady(readyCar.id);
    }
    if (job.stepIndex + 1 === t.steps.length) {
      t.status = 'handed_off';
      emit({ t: now, type: 'handed_off', ticketId: t.id, guestId: g.id, staff: job.staff });
      g.waitSec = now - g.arrivedAt;
      g.satisfaction = satisfactionScore(g.waitSec, inputs.quotedWindowSec, t.crispy);
      counts.served += 1;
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

  // ---------- tick ----------

  function tickOnce() {
    const now = clock.now;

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
        emit({ t: now, type: tr.kind === 'started' ? 'staff_break_started' : 'staff_break_ended', staff: tr.staff });
      }
    }

    // 2b. Rotation: request, reserve, swap.
    updateRotationState(now);

    // 3. Arrivals.
    if (open) {
      for (const a of decideArrival(inputs, streams.arrivals, now, cursor)) spawnGuest(now, a.scheduled);
    }

    // 4. Lane.
    applyLaneNotices(lane.tick(now), now);

    // 5. Patience.
    updatePatience(now);

    // 6. Scheduling. Work that takes no time (instant steps) can unlock more work in the same tick.
    let blockedNow: Blocked<EngineTask>[] = [];
    for (let round = 0; round < 8; round++) {
      const progressed = dispatch(now);
      blockedNow = progressed.blocked;
      if (!progressed.changed) break;
    }
    reportBlocked(blockedNow, now);

    // 8. Samples.
    const stationBusy: Partial<Record<StationId, number>> = {};
    for (const st of stations.values()) stationBusy[st.id] = st.units.filter((u) => u.busyUntil > now).length;
    const counter = [...guests.values()].filter(
      (g) => g.channel !== 'drive_thru' && g.phase !== 'done' && g.phase !== 'eating' && g.phase !== 'arriving'
    ).length;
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
      openTickets: [...tickets.values()].filter((t) => !t.cancelled && t.status !== 'closed' && t.status !== 'eating').length,
    });

    clock.tick();
  }

  function dispatch(now: number): { changed: boolean; blocked: Blocked<EngineTask>[] } {
    let changed = false;
    const tasks = buildTasks();
    // Steps with no hands time need no staff, only their station.
    for (const task of tasks.filter((t) => t.kind === 'step' && t.handsSec === 0)) {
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
    const timed = tasks.filter((t) => !(t.kind === 'step' && t.handsSec === 0));
    claimedUnits.clear();
    const result = schedule(timed, staff, { now, crossCover: inputs.crossCover, penalty: inputs.crossCoverPenalty, skill: { anh: inputs.staffProfiles.anh.skill, son: inputs.staffProfiles.son.skill } }, gate);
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
      if (g.phase === 'waiting_seat' && chooseTable(tables, g.partySize, g.prefersArea) === null) {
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
      case 'rotation':
        return `${what} waited for the shift swap (${at}).`;
      case 'break':
        return `${what} waited for a staff break to end (${at}).`;
      default:
        return `${what} waited for ${resource} (${at}).`;
    }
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
    switch (cmd.type) {
      case 'open_shop':
        if (!open) {
          open = true;
          rotation = noteOpened(rotation, now);
          emit({ t: now, type: 'shop_opened' });
        }
        break;
      case 'close_shop':
        if (open) {
          open = false;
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
      case 'start_break':
        addBreak(staff[cmd.staff], { staff: cmd.staff, startSec: now, durationSec: cmd.durationSec });
        break;
      case 'end_break':
        endActiveBreak(staff[cmd.staff], now);
        break;
      case 'rotate_now':
        rotation = requestCommand(rotation);
        break;
    }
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
    };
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
      cars: lane.cars
        .filter((c) => c.state !== 'despawned' && c.state !== 'approach' && c.state !== 'exit' && c.seq >= 0)
        .map((c) => ({ id: c.id, guestId: c.guestId, state: c.state as Exclude<typeof c.state, 'despawned'> })),
      counter: cashierQueue,
      cashierQueue,
      pickupWait: [...guests.values()].filter((g) => g.channel === 'walk_up' && g.phase === 'waiting_food').map((g) => g.id),
      waitingSeat: [...guests.values()].filter((g) => g.channel === 'dine_in' && (g.phase === 'waiting_seat' || g.phase === 'seating')).map((g) => g.id),
      tables: tables.map(
        (t): SnapshotTable => ({ id: t.id, area: t.area, seats: t.seats.map((x) => x.id), guestId: t.guestId, dirty: t.dirty, checked: t.checked })
      ),
      guests: [...guests.values()]
        .filter((g) => g.phase !== 'done')
        .map((g) => ({
          id: g.id,
          archetype: g.archetype,
          channel: g.channel,
          language: g.language,
          phase: g.phase,
          patience: g.patienceStart > 0 ? Math.max(0, Math.min(1, g.patience / g.patienceStart)) : 1,
          vehicleId: g.vehicleId,
          seatId: g.seatId,
          partySize: g.partySize,
          area: tables.find((t) => t.guestId === g.id)?.area ?? null,
          tableId: tables.find((t) => t.guestId === g.id)?.id ?? null,
          ticketId: g.ticketId,
        })),
      seats,
      staffAt: { anh: staff.anh.at, son: staff.son.at },
      staffBusy: { anh: staff.anh.busyUntil > now, son: staff.son.busyUntil > now },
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
        })),
      counts: { ...counts },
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
    report: () => ({ ...collector.build(clock.now), remainingInventory: { ...inventory } }),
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
