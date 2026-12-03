// Entity and content types for the Mini Phoenix simulation (plan 6.3).
// Interfaces and unions only: this file must stay free of runtime code.

export type Lang = 'vi' | 'en' | 'mix';
export type Channel = 'drive_thru' | 'walk_up' | 'dine_in';
export type StaffId = 'anh' | 'son';
export type StepRole = 'cook' | 'window' | 'any';
export type StationId =
  | 'burner'
  | 'grill'
  | 'banh_mi_board'
  | 'rolls'
  | 'drinks'
  | 'pack'
  | 'window';

// ---------- Content (src/content/*.json) ----------

export interface RecipeStep {
  name: string;
  role: StepRole;
  station: StationId | null;
  /** Staff busy time in game-seconds. */
  handsSec: number;
  /** Resource (station) busy time in game-seconds. */
  stationSec: number;
}

export interface DishRecipe {
  steps: RecipeStep[];
}

export interface RecipesContent {
  version: number;
  note?: string;
  /** Keyed by dish ID from src/data/menuData.ts. */
  dishes: Record<string, DishRecipe>;
  service: {
    /** Customer-facing order taking (drive-thru speaker, counter or table). */
    takeOrder: RecipeStep[];
    /** Drive-thru and walk-up pack and hand-off. */
    handoff: RecipeStep[];
    /** Carrying food to a patio seat. */
    patioRun: RecipeStep[];
    /** Clearing a table after guests leave. */
    bus: RecipeStep[];
  };
}

export interface DialogueLine {
  id: string;
  lang: Lang;
  text: string;
  trigger: string;
}

export interface DialogueContent {
  version: number;
  lines: DialogueLine[];
}

export interface GuestArchetypeDef {
  id: string;
  label: string;
  kind: 'existing' | 'v4';
  channelWeights: Record<Channel, number>;
  langWeights: Record<Lang, number>;
  patienceSec: { base: number; spread: number };
  partySize: { min: number; max: number };
}

export interface GuestsContent {
  version: number;
  note?: string;
  archetypes: GuestArchetypeDef[];
}

export interface SceneConfig {
  lat: number;
  lon: number;
  radius_m: number;
  rotation_deg: number;
  name: string;
}

// ---------- Entities (plan 6.3) ----------

export interface Guest {
  id: string;
  archetype: string;
  language: Lang;
  channel: Channel;
  partySize: number;
  /** Remaining patience in game-seconds. */
  patience: number;
  dishId: string;
  acknowledged: boolean;
  vehicleId: string | null;
  seatId: string | null;
}

export type VehicleState =
  | 'approach'
  | 'enter_lane'
  | 'queue'
  | 'order_point'
  | 'creep'
  | 'window'
  | 'exit';

export interface Vehicle {
  id: string;
  guestId: string;
  state: VehicleState;
}

export type TicketStatus =
  | 'placed'
  | 'accepted'
  | 'in_progress'
  | 'ready'
  | 'handed_off'
  | 'eating'
  | 'bussed'
  | 'closed'
  | 'balked'
  | 'abandoned';

export interface Ticket {
  id: string;
  guestId: string;
  dishId: string;
  status: TicketStatus;
  placedAt: number;
  readyAt: number | null;
  handedOffAt: number | null;
  nextStep: number;
}

export interface Dish {
  id: string;
  recipe: DishRecipe;
}

export interface StationUnit {
  /** Game-second until which the unit is running a step. */
  busyUntil: number;
  /** Ticket that holds the unit between consecutive steps on the same station. */
  heldBy: string | null;
}

export interface Station {
  id: StationId;
  capacity: number;
  units: StationUnit[];
}

export interface Break {
  staff: StaffId;
  startSec: number;
  durationSec: number;
}

export interface Staff {
  id: StaffId;
  /** Present on stage and able to work. */
  present: boolean;
  busyUntil: number;
  onBreak: boolean;
  breaks: Break[];
}

export interface Seat {
  id: string;
  tableId: string;
  guestId: string | null;
  needsBussing: boolean;
}

export interface Table {
  id: string;
  seatIds: string[];
}

export interface Lane {
  capacity: number;
  /** Vehicle IDs from the front of the lane to the back. */
  queue: string[];
  atWindow: string | null;
}

export interface Inventory {
  baguettes: number;
  claypotPortions: number;
  porkPortions: number;
  drinkPortions: number;
}

// ---------- Scenario inputs ----------

export interface ArrivalRate {
  fromSec: number;
  toSec: number;
  perHour: number;
}

export interface ScheduledArrival {
  atSec: number;
  dishId: string;
  /** Archetype id from guests.json; drawn from the orders stream when omitted. */
  archetype?: string;
  channel?: Channel;
}

export interface SimInputs {
  startLocalSec: number;
  burnerCount: number;
  /** Capacity of every non-burner station; unspecified stations use the defaults in scenario.ts. */
  stationCapacity: Partial<Record<StationId, number>>;
  sonPresent: boolean;
  crossCover: boolean;
  /** Hands-time multiplier when a staff member works the other role (default 1.4). */
  crossCoverPenalty: number;
  breaks: Break[];
  laneCapacity: number;
  arrivalRates: ArrivalRate[];
  /** Channel split override; null uses each archetype's own channel weights. */
  channelSplit: Record<Channel, number> | null;
  /** Dish weights keyed by dish ID; null weights every dish with a recipe equally. */
  dishMix: Record<string, number> | null;
  /** When set, guests come from this list instead of the arrival process. */
  scheduledArrivals: ScheduledArrival[] | null;
  quotedWindowSec: number;
  /** Seats per table. */
  tables: number[];
  eatSec: { base: number; spread: number };
  inventory: Inventory;
  patienceEnabled: boolean;
  ackWithinSec: number;
  ackBonusSec: number;
  /** A continuation step on a held station that starts later than this loses the crisp-crust flag. */
  crustGraceSec: number;
  /** A wait shorter than this is not reported as a limiting resource. */
  limitGraceSec: number;
  complimentThreshold: number;
  complimentChance: number;
}

// ---------- Events ----------

export type LimitingResourceId = 'burner' | 'anh' | 'son' | 'lane' | 'seats' | 'portions' | 'break';
export type AbandonReason = 'patience' | 'seats';

interface EventBase {
  /** Game-second at which the event happened. */
  t: number;
}

export type SimEvent =
  | (EventBase & { type: 'shop_opened' })
  | (EventBase & { type: 'shop_closed' })
  | (EventBase & {
      type: 'guest_arrived';
      guestId: string;
      archetype: string;
      channel: Channel;
      language: Lang;
      dishId: string;
      partySize: number;
    })
  | (EventBase & { type: 'car_entered_lane'; carId: string; guestId: string })
  | (EventBase & { type: 'car_balked'; carId: string; guestId: string })
  | (EventBase & { type: 'car_state_changed'; carId: string; guestId: string; state: VehicleState | 'despawned' })
  | (EventBase & { type: 'guest_acknowledged'; guestId: string; withinWindow: boolean })
  | (EventBase & { type: 'order_placed'; ticketId: string; guestId: string; dishId: string })
  | (EventBase & { type: 'order_stocked_out'; guestId: string; dishId: string })
  | (EventBase & {
      type: 'step_started';
      ticketId: string | null;
      guestId: string | null;
      step: string;
      staff: StaffId | null;
      station: StationId | null;
      unit: number | null;
      handsSec: number;
      penalized: boolean;
    })
  | (EventBase & { type: 'step_finished'; ticketId: string | null; guestId: string | null; step: string })
  | (EventBase & { type: 'lid_lifted'; ticketId: string })
  | (EventBase & { type: 'ticket_ready'; ticketId: string; guestId: string })
  | (EventBase & { type: 'handed_off'; ticketId: string; guestId: string; staff: StaffId | null })
  | (EventBase & { type: 'guest_seated'; guestId: string; seatIds: string[] })
  | (EventBase & { type: 'table_bussed'; tableId: string })
  | (EventBase & { type: 'guest_finished'; guestId: string; satisfaction: number; waitSec: number })
  | (EventBase & { type: 'compliment'; guestId: string; lineId: string; lang: Lang })
  | (EventBase & { type: 'guest_abandoned'; guestId: string; reason: AbandonReason })
  | (EventBase & { type: 'staff_break_started'; staff: StaffId })
  | (EventBase & { type: 'staff_break_ended'; staff: StaffId });

export type SimEventType = SimEvent['type'];

// ---------- Commands ----------

export type SimCommand =
  | { type: 'open_shop' }
  | { type: 'close_shop' }
  | { type: 'lift_lid'; ticketId?: string }
  | { type: 'set_inputs'; inputs: Partial<SimInputs> }
  | { type: 'start_break'; staff: StaffId; durationSec: number }
  | { type: 'end_break'; staff: StaffId };

// ---------- Snapshot ----------

export interface SnapshotCar {
  id: string;
  guestId: string;
  state: VehicleState;
}

export interface SnapshotTicket {
  id: string;
  guestId: string;
  dishId: string;
  status: TicketStatus;
  step: string | null;
}

/** One guest that is still in the shop, so renderers can pick a look and show patience without replaying events. */
export interface SnapshotGuest {
  id: string;
  archetype: string;
  channel: Channel;
  language: Lang;
  /** Guest phase: arriving, waiting_seat, waiting_order, ordering, waiting_food, eating (done guests are omitted). */
  phase: string;
  /** Remaining patience, 0 (gone) to 1 (fresh). */
  patience: number;
  vehicleId: string | null;
  seatId: string | null;
  partySize: number;
}

export interface SimSnapshot {
  now: number;
  /** Phoenix local time, HH:MM. */
  localTime: string;
  open: boolean;
  /** Abstract slots, never world coordinates. */
  lane: string[];
  cars: SnapshotCar[];
  /** Guests waiting at the counter to order or collect. */
  counter: string[];
  /** Every guest still in the shop (not yet finished or abandoned). */
  guests: SnapshotGuest[];
  /** Seat ID to guest ID (null when free). */
  seats: Record<string, string | null>;
  staffAt: Record<StaffId, string>;
  staffBusy: Record<StaffId, boolean>;
  burners: { busy: number; held: number; total: number };
  tickets: SnapshotTicket[];
  counts: { arrived: number; served: number; balked: number; abandoned: number; compliments: number };
}

// ---------- Report ----------

export interface ChannelWait {
  channel: Channel;
  count: number;
  longestWaitSec: number;
  averageWaitSec: number;
}

export interface LimitingEntry {
  resource: LimitingResourceId;
  firstAtSec: number;
  blockedSec: number;
  detail: string;
}

export interface TicketReport {
  ticketId: string;
  guestId: string;
  dishId: string;
  channel: Channel;
  archetype: string;
  arrivedAt: number;
  placedAt: number | null;
  startedAt: number | null;
  readyAt: number | null;
  handedOffAt: number | null;
  waitSec: number | null;
  withinQuote: boolean;
  stockedOut: boolean;
  limiting: LimitingResourceId | 'none';
}

export interface SimReport {
  durationSec: number;
  quotedWindowSec: number;
  guests: number;
  servedCount: number;
  ticketsWithinQuote: number;
  balked: number;
  abandoned: number;
  stockedOut: number;
  compliments: number;
  averageSatisfaction: number;
  longestWaitByChannel: ChannelWait[];
  longestWaitSec: number;
  /** Longest time a finished ticket waited for window staff (ready to handed off). */
  longestHandoffWaitSec: number;
  firstLimitingResource: LimitingResourceId | 'none';
  limiting: LimitingEntry[];
  staffUtilization: Record<StaffId, number>;
  stationUtilization: Partial<Record<StationId, number>>;
  /** One entry per game-minute. */
  queueByMinute: { minute: number; lane: number; counter: number; openTickets: number }[];
  tickets: TicketReport[];
  /** Prepared portions left at the end of the run. */
  remainingInventory: Inventory;
}
