// Entity and content types for the Mini Phoenix simulation (plan 6.3).
// Interfaces and unions only: this file must stay free of runtime code.
import type { MenuTag, WeatherCommand, WeatherId, WeatherInput } from './weather.ts';

export type Lang = 'vi' | 'en' | 'mix';
export type Channel = 'drive_thru' | 'walk_up' | 'dine_in';
export type StaffId = 'anh' | 'son';
export type StepRole = 'cook' | 'window' | 'any';
/** The two places a person can work. Recipe step roles map to posts: cook -> kitchen, window -> front. */
export type PostId = 'kitchen' | 'front';
/** Derived, never stored: kitchen -> cook; front -> owner (if the person is the owner) or cashier. */
export type StaffRole = 'cook' | 'cashier' | 'owner';
export type TableArea = 'indoor' | 'patio';
export interface TableSpec {
  seats: number;
  area: TableArea;
}
export type RotationReason = 'interval' | 'queue' | 'command';
export type StationId =
  | 'burner'
  | 'grill'
  | 'banh_mi_board'
  | 'rolls'
  | 'drinks'
  | 'pack'
  | 'window'
  | 'counter'
  | 'oven'
  | 'soup'
  | 'fryer'
  | 'bar';

// ---------- Bánh mì options (v6 3, src/content/banhmi.json) ----------

export type FillingId = 'thit_nuong' | 'ga_xe' | 'dac_biet' | 'heo_quay' | 'chay';
export type BanhMiPart = 'bread' | 'pate' | 'mayo' | 'filling' | 'egg' | 'cucumber' | 'pickles' | 'herbs' | 'chili' | 'soy';
export interface BanhMiSpec {
  bread: 'regular' | 'big';
  filling: FillingId;
  pate: boolean;
  mayo: boolean;
  egg: boolean;
  cucumber: boolean;
  pickles: boolean;
  herbs: boolean;
  chili: 0 | 1 | 2;
  soy: boolean;
}
export interface OrderSpec {
  dishId: string;
  spec: BanhMiSpec | null;
  drinkId: string | null;
}
/** What a guest has ordered (the sim keeps the fallback and the ID state next to it). */
export interface GuestOrder extends OrderSpec {
  /** A non-alcoholic drink the guest takes when they forgot their ID. */
  alcoholFallback: string | null;
}

export interface BanhMiPartDef {
  id: BanhMiPart;
  type: 'choice' | 'bool' | 'filling' | 'level';
  step: number;
  vi?: string | string[];
  en?: string | string[];
  values?: (string | number)[];
  default?: boolean | number | string;
  defaultBy?: Record<string, boolean>;
  notFor?: FillingId[];
  priceAdd?: number;
  veganLabel?: BilingualText;
}
export interface BanhMiPrefs {
  big: number;
  pateFlip: number;
  mayoOff: number;
  egg: number;
  cucumberOff: number;
  picklesOff: number;
  herbsOff: number;
  chili: [number, number, number];
  soyOff: number;
}
export interface BanhMiContent {
  version: number;
  note?: string;
  breads: Record<'regular' | 'big', BilingualText & { priceAdd: number }>;
  fillings: Record<FillingId, BilingualText & { tray: string; vegan?: boolean }>;
  parts: BanhMiPartDef[];
  steps: { n: number; vi: string; en: string }[];
  prefs: { default: BanhMiPrefs; byArchetype: Record<string, Partial<BanhMiPrefs>> };
  phrases: Record<string, { vi: string; en: string; mix: string }>;
  scoring: { perfectBonus: number; perPart: number; wrongFilling: number; wrongBread: number; maxPenalty: number; minBuildSec: number; perLayerSec: number };
}

export interface DrinksInputs {
  enabled: boolean;
  /** Multiplies every guest's drinkChance (the rehearsal slider "Khách gọi thêm nước", 0..2). */
  addOnScale: number;
  forgotIdShare: number;
}

export type WalkZone = 'kitchen' | 'front' | 'floor' | 'patio' | 'street';
/** x, z in metres, rounded to 0.05; opaque to the sim (v6 7). */
export interface RoamTarget {
  zone: WalkZone;
  x: number;
  z: number;
}
export type CoupleKind = 'help' | 'rest' | 'handoff' | 'quiet' | 'compliment' | 'closing';
export type CoupleEffect = 'help' | 'rest' | 'none' | 'share_drink' | 'walk_home';
/** One kind of moment from couple.json `moments`; the numbers each kind uses are validated by parseCouple. */
export interface CoupleMomentCfg {
  cooldownSec: number;
  effect: CoupleEffect;
  clip?: string;
  clips?: string[];
  emote: 'heart' | 'cup';
  backlog?: number;
  busySec?: number;
  idleSec?: number;
  busyStretchSec?: number;
  busyShare?: number;
  backlogMax?: number;
  breakSec?: number;
  acceptShare?: number;
  chance?: number;
  emptySec?: number;
  shareSec?: number;
  walkHomeSec?: number;
  reofferSec?: number;
  noReplyWindow?: boolean;
}
/** Loan Anh & Sơn moments (v6 8). `enabled` is false in DEFAULT_SIM_INPUTS (the default golden is unchanged), true in the story shop and the rehearsal form. */
export interface CouplePolicy {
  enabled: boolean;
  minGapSec: number;
  maxPerDay: number;
  replyWindowSec: number;
  replyDelaySec: number;
  langWeights: { vi: number; mix: number };
  moments: Record<CoupleKind, CoupleMomentCfg>;
}
export type CoupleLinePart = 'open' | 'reply' | 'decline';
export interface CoupleLine {
  id: string;
  moment: CoupleKind;
  part: CoupleLinePart;
  speaker: StaffId;
  accept?: boolean;
  vi: string;
  en: string;
  mix: string;
}
export interface CoupleContent {
  version: number;
  note?: string;
  policy: Omit<CouplePolicy, 'enabled' | 'moments'>;
  moments: Record<CoupleKind, CoupleMomentCfg>;
  lines: CoupleLine[];
  dayEnd: { title: BilingualText; newDay: BilingualText; report: BilingualText; stay: BilingualText };
}

// ---------- Content (src/content/*.json) ----------

export interface RecipeStep {
  name: string;
  role: StepRole;
  station: StationId | null;
  /** Staff busy time in game-seconds. */
  handsSec: number;
  /** Resource (station) busy time in game-seconds. */
  stationSec: number;
  /** Short text for the cook HUD and the log (content only, ignored by the engine). */
  label?: { vi: string; en: string };
  /** The bánh mì assemble step: the AI builds the order exactly; the player builds layer by layer (v6 3.5). */
  builder?: boolean;
}

export interface DishRecipe {
  steps: RecipeStep[];
}

export interface RecipesContent {
  version: number;
  note?: string;
  /** Keyed by dish ID from src/data/menuData.ts. */
  dishes: Record<string, DishRecipe>;
  /** Optional steps that come from the order, not the dish (v6 2.4). */
  extras?: { egg: RecipeStep[]; bigBread: { toastSec: number } };
  service: {
    /** Player-only greeting at the counter or the window (the AI acknowledges a guest when it starts take_order). */
    greet: RecipeStep[];
    /** Customer-facing order taking (drive-thru speaker or cashier counter). */
    takeOrder: RecipeStep[];
    /** Showing a dine-in guest to a table. */
    seat: RecipeStep[];
    /** Drive-thru pack and hand-off at the window. */
    handoff: RecipeStep[];
    /** Take-away pack and hand-off at the cashier counter. */
    counterHandoff: RecipeStep[];
    /** Carrying food to a table, indoor or patio. */
    patioRun: RecipeStep[];
    /** Asking a table how everything is, once. */
    checkTable: RecipeStep[];
    /** Looking at a guest's ID before an alcoholic drink (v6 4.3); absent: no ID check. */
    checkId?: RecipeStep[];
    /** v6.1 4.6: the cooler restock beat in hot weather. */
    restock?: RecipeStep[];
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
  /** Chance that a guest adds a drink to the main dish (default 0.45). */
  drinkChance?: number;
  /** Weights of the drink classes coffee, tea_juice, beer_wine (default 0.4 / 0.35 / 0.25). */
  drinkMix?: Record<string, number>;
}

/** src/content/staff.json: display names live here, never in code. */
export interface StaffContentEntry {
  name: string;
  owner: boolean;
  address: { vi: string; en: string };
  /** Hands-time multiplier per post (1.0 = as written in recipes.json). */
  skill: Record<PostId, number>;
  apron: string;
}

export interface StaffContent {
  version: number;
  note?: string;
  staff: Record<StaffId, StaffContentEntry>;
}

export interface RoleText {
  vi: string;
  en: string;
  descVi: string;
  descEn: string;
}

export type RoleId = 'owner' | 'cashier' | 'cook' | 'guest_walk' | 'guest_car';

export interface BilingualText {
  vi: string;
  en: string;
}

export type RoleUiKey =
  | 'tryRole' | 'tryYes' | 'tryNo' | 'assistHint' | 'exitRole' | 'you' | 'rotateNow' | 'nextShift' | 'swapSoon' | 'newWalkGuest' | 'newCarGuest'
  | 'eatIn' | 'takeAway' | 'cash' | 'card' | 'drive' | 'liftNow' | 'crispy' | 'soggy' | 'assisted';

/** src/content/roles.json: role names and descriptions, UI strings of the role play and one text per RejectReason. */
export interface RolesContent {
  version: number;
  roles: Record<RoleId, RoleText>;
  ui: Record<RoleUiKey, BilingualText>;
  reject: Record<RejectReason, BilingualText>;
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
  chickenPortions: number;
  noodlePortions: number;
  barUnits: number;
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

export interface RotationPolicy {
  /** off: posts never change. interval: swap every `everySec`. interval_or_queue: also swap early when the kitchen backs up. */
  mode: 'off' | 'interval' | 'interval_or_queue';
  /** Who holds the kitchen when the shop opens. */
  firstCook: StaffId;
  everySec: number;
  /** Early swap: cook steps waiting (eligible, not running) at or above this count... */
  queueThreshold: number;
  /** ...only after the current cook has cooked at least this long, and only if the other person is the faster cook. */
  minStintSec: number;
  /** Walk to the meeting spot plus hand-over talk; both people are busy for walkSec + handoffSec. */
  walkSec: number;
  handoffSec: number;
  /** A due swap waits while a held burner continuation step is due within walkSec + handoffSec, at most this long. */
  maxDeferSec: number;
}

export interface StaffProfile {
  /** Hands-time multiplier per post. */
  skill: Record<PostId, number>;
  owner: boolean;
}

/** What `set_inputs` and `mergeInputs` accept: nested policy and profiles may be partial. */
export type SimInputsPatch = Omit<Partial<SimInputs>, 'rotation' | 'staffProfiles' | 'tables' | 'drinks' | 'roam' | 'couple' | 'weather'> & {
  drinks?: Partial<DrinksInputs>;
  roam?: Partial<Omit<SimInputs['roam'], 'returnSec'>> & { returnSec?: Partial<SimInputs['roam']['returnSec']> };
  couple?: Partial<CouplePolicy>;
  /** Old seat-count lists are accepted and become patio tables. */
  tables?: ReadonlyArray<number | TableSpec>;
  rotation?: Partial<RotationPolicy>;
  weather?: Partial<WeatherInput>;
  staffProfiles?: { [K in StaffId]?: { owner?: boolean; skill?: Partial<Record<PostId, number>> } };
};

export interface SimInputs {
  /** Weather of the run (v6.1 3.2): the default is fixed clear, which changes nothing. Live and chosen weather arrive as `set_weather` commands. */
  weather: WeatherInput;
  startLocalSec: number;
  staffProfiles: Record<StaffId, StaffProfile>;
  rotation: RotationPolicy;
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
  /** Tables in order: T1..Tn, each with seats and an area. */
  tables: TableSpec[];
  /** Share of dine-in guests who prefer an indoor table. */
  indoorShare: number;
  /** A table is checked once, this long after the food arrived. */
  checkTableAfterSec: number;
  /** Satisfaction points a table check adds (cap 100). */
  checkTableBonus: number;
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
  /** Game-seconds of the player's own idle time before the AI does a waiting task for the controlled character (30..300). */
  assistAfterSec: number;
  /** Hands-busy time a wrong dish at the cashier costs the controlled person. */
  mistakePenaltySec: number;
  /** Drink add-ons and the ID check (v6 4). */
  drinks: DrinksInputs;
  /** Tap to move (v6 7.3); used from M20. */
  roam: { holdSec: number; returnSec: { same: number; near: number; far: number }; /** A walk-in guest the player plays waits outside this long for a tap before walking in on their own (0: joins the line at once). */ arriveHoldSec?: number };
  /** Loan Anh & Sơn moments (v6 8); used from M21. */
  couple: CouplePolicy;
}

// ---------- Player control (v5 9.2, 9.3) ----------

export type ControlTarget = { kind: 'staff'; id: StaffId } | { kind: 'guest'; id: string };
export type Payment = 'cash' | 'card';

export type PlayerAction =
  | { kind: 'cook_step'; ticketId: string; bread?: 'regular' | 'big' }
  | { kind: 'greet'; guestId: string; lang: Lang }
  | { kind: 'take_order'; guestId: string; dishId: string; payment: Payment; options?: Omit<BanhMiSpec, 'filling'>; drinkId?: string | null }
  /** Pack, hand off or run: whichever is the ticket's current step. */
  | { kind: 'service_step'; ticketId: string }
  | { kind: 'seat'; guestId: string; tableId: string }
  | { kind: 'check_table'; tableId: string }
  | { kind: 'bus'; tableId: string }
  /** Guests; cars pass payment null. */
  | { kind: 'choose_order'; dishId: string; dineIn: boolean; payment: Payment | null; options?: Omit<BanhMiSpec, 'filling'>; drinkId?: string | null }
  | { kind: 'pay'; payment: Payment }
  | { kind: 'drive' }
  | { kind: 'say'; lineId: string }
  | { kind: 'leave' }
  /** v6: the cashier's drink steps and ID check, the cook's player-paced build, tap to move and the couple moments (logic in M19 to M21). */
  | { kind: 'drink_step'; ticketId: string }
  | { kind: 'check_id'; guestId: string }
  | { kind: 'build_start'; ticketId: string }
  | { kind: 'build_add'; ticketId: string; part: BanhMiPart; value: boolean | number | string }
  | { kind: 'build_done'; ticketId: string }
  | { kind: 'move_to'; target: RoamTarget }
  | { kind: 'couple_say'; momentId: string; lineId: string }
  | { kind: 'help_partner' }
  /** v6.1 4.6: the cashier restocks the drinks cooler in the heat. */
  | { kind: 'restock' };

export type PlayerActionKind = PlayerAction['kind'];

export type RejectReason =
  | 'no_control'
  | 'wrong_role'
  | 'unknown_target'
  | 'not_ready'
  | 'busy'
  | 'rotating'
  | 'station_busy'
  | 'already_done'
  | 'wrong_dish'
  | 'table_dirty'
  | 'table_occupied'
  | 'table_too_small'
  | 'invalid_line'
  | 'on_break'
  | 'wrong_option'
  | 'id_needed'
  | 'no_alcohol'
  | 'not_building'
  | 'invalid_part'
  | 'not_walkable'
  | 'no_moment'
  | 'nothing_to_help'
  | 'nothing_to_restock';

// ---------- Events ----------

export type LimitingResourceId = 'burner' | 'cook' | 'front' | 'lane' | 'seats' | 'portions' | 'break' | 'rotation' | 'oven' | 'soup' | 'fryer' | 'bar';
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
      /** Empty for a player guest until `choose_order`. */
      dishId: string;
      partySize: number;
      player?: true;
    })
  | (EventBase & { type: 'car_entered_lane'; carId: string; guestId: string })
  | (EventBase & { type: 'car_balked'; carId: string; guestId: string })
  /** A manual car stands at a gate and waits for `drive` (once per gate). */
  | (EventBase & { type: 'car_waiting_driver'; carId: string; guestId: string; next: VehicleState })
  /** A player guest said a compliment or farewell line. */
  | (EventBase & { type: 'guest_said'; guestId: string; lineId: string; lang: Lang })
  | (EventBase & { type: 'car_state_changed'; carId: string; guestId: string; state: VehicleState | 'despawned' })
  | (EventBase & { type: 'guest_acknowledged'; guestId: string; withinWindow: boolean })
  | (EventBase & {
      type: 'order_placed';
      ticketId: string;
      guestId: string;
      dishId: string;
      spec?: BanhMiSpec;
      drinkId?: string;
      companionId?: string;
      /** Main dish with options plus the drink add-on, in dollars (placeholder prices included). Present with v6 recipes. */
      priceUsd?: number;
    })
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
  | (EventBase & { type: 'guest_greeted'; guestId: string; staff: StaffId; lang: Lang; matched: boolean })
  | (EventBase & { type: 'guest_seated'; guestId: string; seatIds: string[]; tableId: string; area: TableArea })
  | (EventBase & { type: 'table_checked'; tableId: string; guestId: string; staff: StaffId | null })
  | (EventBase & { type: 'table_bussed'; tableId: string })
  | (EventBase & { type: 'guest_finished'; guestId: string; satisfaction: number; waitSec: number })
  | (EventBase & { type: 'compliment'; guestId: string; lineId: string; lang: Lang })
  | (EventBase & { type: 'guest_abandoned'; guestId: string; reason: AbandonReason })
  | (EventBase & { type: 'staff_break_started'; staff: StaffId; reason?: 'couple' })
  | (EventBase & { type: 'staff_break_ended'; staff: StaffId })
  | (EventBase & { type: 'rotation_requested'; reason: RotationReason })
  | (EventBase & { type: 'rotation_deferred'; untilSec: number })
  | (EventBase & { type: 'rotation_skipped'; reason: 'break' | 'absent' | 'closed' })
  | (EventBase & { type: 'staff_rotated'; posts: Record<StaffId, PostId>; reason: RotationReason })
  | (EventBase & { type: 'control_taken'; target: ControlTarget; role: RoleId })
  | (EventBase & { type: 'control_released'; target: ControlTarget; reason: 'player' | 'guest_done' | 'session_end' })
  /** take_control was refused (nobody to control, on a break, or not available yet). */
  | (EventBase & { type: 'control_rejected'; target: ControlTarget; reason: RejectReason })
  | (EventBase & { type: 'player_action'; action: PlayerAction })
  | (EventBase & { type: 'player_action_rejected'; action: PlayerAction; reason: RejectReason })
  | (EventBase & { type: 'order_mistake'; guestId: string; wrongDishId: string; dishId: string; part?: BanhMiPart | 'drink' })
  | (EventBase & { type: 'id_checked'; guestId: string; staff: StaffId; ok: boolean; drinkId: string })
  | (EventBase & { type: 'build_opened'; ticketId: string; staff: StaffId })
  | (EventBase & { type: 'banh_mi_layer'; ticketId: string; part: BanhMiPart; value: boolean | number | string })
  | (EventBase & { type: 'banh_mi_built'; ticketId: string; by: 'ai' | 'player' | 'assist'; spec: BanhMiSpec; mismatches: BanhMiPart[]; accuracy: number })
  | (EventBase & { type: 'guest_reacted'; guestId: string; ticketId: string; verdict: 'perfect' | 'minor' | 'wrong'; mismatches: BanhMiPart[]; delta: number })
  | (EventBase & { type: 'player_moved'; target: ControlTarget; to: RoamTarget })
  /** v6 8: a moment between Loan Anh and Sơn. `lineId` is the open line; `awaitPlayer` when the played person is addressed. */
  | (EventBase & {
      type: 'couple_moment';
      momentId: string;
      kind: CoupleKind;
      speaker: StaffId;
      to: StaffId;
      lineId: string;
      lang: Lang;
      effect: CoupleEffect;
      awaitPlayer: boolean;
      /** The played character started it with a tap (help_partner or an offer). */
      byPlayer: boolean;
    })
  | (EventBase & { type: 'couple_reply'; momentId: string; kind: CoupleKind; staff: StaffId; lineId: string; lang: Lang; accept: boolean; by: 'ai' | 'player' })
  | (EventBase & { type: 'couple_closed'; momentId: string; kind: CoupleKind; reason: 'no_reply' })
  | (EventBase & { type: 'couple_help'; momentId: string; helper: StaffId; to: StaffId; task: string; ticketId: string | null })
  | (EventBase & { type: 'went_home'; staff: StaffId[] })
  | (EventBase & { type: 'weather_changed'; from: WeatherId; to: WeatherId; intensity: number; tempF: number; rampSec: number; cause: WeatherCause })
  | (EventBase & { type: 'patio_closed' })
  | (EventBase & { type: 'patio_opened' })
  | (EventBase & { type: 'restock_started'; staff: StaffId })
  | (EventBase & { type: 'restock_done'; staff: StaffId; by: 'ai' | 'player' | 'assist' })
  | (EventBase & { type: 'roam_ended'; target: ControlTarget; reason: 'player' | 'work' | 'phase' })
  | (EventBase & {
      type: 'auto_assist';
      target: ControlTarget;
      task: string;
      ticketId: string | null;
      guestId: string | null;
      tableId: string | null;
    });

export type WeatherCause = 'timeline' | 'seasonal' | 'player' | 'live';
export type SimEventType = SimEvent['type'];

// ---------- Commands ----------

export type SimCommand =
  | { type: 'open_shop' }
  | { type: 'close_shop' }
  | { type: 'lift_lid'; ticketId?: string }
  | { type: 'set_inputs'; inputs: SimInputsPatch }
  /** v6.1 4.2: the player's pick, a live observation, a season day or a scripted timeline. Recorded in the command log. */
  | { type: 'set_weather'; weather: WeatherCommand }
  | { type: 'start_break'; staff: StaffId; durationSec: number }
  | { type: 'end_break'; staff: StaffId }
  | { type: 'rotate_now' }
  | { type: 'take_control'; target: ControlTarget }
  | { type: 'release_control' }
  | { type: 'spawn_player_guest'; channel: 'on_foot' | 'drive_thru' }
  | { type: 'player'; action: PlayerAction };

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
  /** Crust flag of a claypot (true crisp, false soggy, null not decided or not a claypot). */
  crispy: boolean | null;
  /** The main ticket of a drink companion (null for a main ticket). */
  companionOf: string | null;
  spec: BanhMiSpec | null;
  drinkId: string | null;
  priceUsd: number;
  /** An open player-paced build (M19); always null while only the AI builds. */
  build: { open: boolean; parts: Partial<BanhMiSpec>; since: number } | null;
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
  /** Area of the table the guest sits at (null until seated). */
  area: TableArea | null;
  tableId: string | null;
  ticketId: string | null;
  /** A guest the player created or took over. */
  player: boolean;
  /** The guest has chosen a dish (always true for AI guests). */
  dishChosen: boolean;
  acknowledged: boolean;
  paid: boolean;
  /** Car state, also before the car entered the lane (null for guests on foot). */
  carState: VehicleState | null;
  /** A manual car waits at this gate for `drive` (the state it stands in). */
  gate: VehicleState | null;
  /** Eating progress 0..1 (null before the meal starts). */
  eaten: number | null;
  /** What the guest ordered; null until it is spoken (the greeting, or the car at the speaker) so the cashier has to listen. */
  order: OrderSpec | null;
  idCheck: 'none' | 'needed' | 'ok' | 'forgot';
  roam: RoamTarget | null;
  /** How the guest reacted to the bánh mì at the hand-off. */
  reaction: 'perfect' | 'minor' | 'wrong' | null;
}

export interface SnapshotTable {
  id: string;
  area: TableArea;
  seats: string[];
  guestId: string | null;
  dirty: boolean;
  checked: boolean;
}

export interface SnapshotStaff {
  present: boolean;
  onBreak: boolean;
  post: PostId;
  role: StaffRole;
  at: string;
  busy: boolean;
  /** Step or task name being done (e.g. 'cook', 'take_order', 'rotate'), null when idle. */
  task: string | null;
  ticketId: string | null;
  /** Held back from new work because a swap is requested. */
  reserved: boolean;
  /** Walking to or talking at the hand-over spot. */
  rotating: boolean;
  roam: RoamTarget | null;
  building: string | null;
  resting: boolean;
  home: boolean;
}

export interface SnapshotRotation {
  mode: RotationPolicy['mode'];
  nextAtSec: number | null;
  pending: boolean;
  count: number;
}

export interface PlayerPrompt {
  /** Deterministic: `${kind}:${ticketId ?? guestId ?? tableId}:${stepIndex ?? 0}`. */
  id: string;
  kind: PlayerActionKind;
  ticketId: string | null;
  guestId: string | null;
  tableId: string | null;
  step: string | null;
  station: StationId | null;
  /** Game-second the prompt was offered. */
  since: number;
  /** Game-second auto-assist will act (null while the character is busy, or when the task is optional). */
  assistAt: number | null;
  /** End of the crust grace for a crisp step. */
  urgentUntil: number | null;
}

export interface SnapshotPlayer {
  target: ControlTarget;
  role: RoleId;
  prompts: PlayerPrompt[];
  idleSince: number | null;
  assistAfterSec: number;
  stats: { actions: number; rejected: number; mistakes: number; autoAssists: number };
}

export interface SimSnapshot {
  now: number;
  /** Phoenix local time, HH:MM. */
  localTime: string;
  open: boolean;
  /** Abstract slots, never world coordinates. */
  lane: string[];
  /** The lane has no room for another car (a car at the entry has to wait). */
  laneFull: boolean;
  cars: SnapshotCar[];
  /** On-foot guests waiting to order or ordering, front first. */
  cashierQueue: string[];
  /** Take-away guests waiting for their order. */
  pickupWait: string[];
  /** Dine-in guests who have ordered and wait for a table. */
  waitingSeat: string[];
  tables: SnapshotTable[];
  /** Every guest still in the shop (not yet finished or abandoned). */
  guests: SnapshotGuest[];
  /** Seat ID to guest ID (null when free). */
  seats: Record<string, string | null>;
  staff: Record<StaffId, SnapshotStaff>;
  rotation: SnapshotRotation;
  burners: { busy: number; held: number; total: number };
  tickets: SnapshotTicket[];
  /** Control state of the played character; prompts only for that character (at most about 20). */
  player: SnapshotPlayer | null;
  counts: { arrived: number; served: number; balked: number; abandoned: number; compliments: number };
  /** Moments of Loan Anh & Sơn (M21); empty until then. */
  couple: {
    open: { id: string; kind: CoupleKind; speaker: StaffId; to: StaffId; lineId: string; lang: Lang; awaitPlayer: boolean; until: number | null } | null;
    count: number;
    /** A rest taken because of a moment: who and until when (game-seconds). */
    rest: { staff: StaffId; until: number } | null;
    /** What the played character may start with a tap right now (v6 8.5). */
    offers: { help: boolean; rest: boolean; home: boolean };
  };
  /** Weather (v6.1 4.8). */
  weather: SnapshotWeather;
}

export interface SnapshotWeather {
  id: WeatherId;
  /** The state a ramp comes from while one is running. */
  from: WeatherId | null;
  /** Ramp progress 0..1. */
  t: number;
  intensity: number;
  tempF: number;
  /** Where the current pick is heading (the ramp's destination). A display reads this so a pick shows at once, even while the clock is frozen. */
  target: { intensity: number; tempF: number };
  cause: 'start' | WeatherCause;
  wetness: number;
  patioOpen: boolean;
  next: { atSec: number; id: WeatherId } | null;
  restockOpen: boolean;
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

export interface RotationReport {
  count: number;
  skipped: number;
  deferred: number;
  /** Total game-seconds both people spent walking and talking at hand-overs (summed over swaps, one person's time). */
  handoffSec: number;
  /** Crisp steps that lost the flag within walkSec + handoffSec + crustGraceSec after a rotation request. */
  crispLostNearRotation: number;
}

export interface PlayerReport {
  roleSec: Partial<Record<RoleId, number>>;
  actions: number;
  rejected: number;
  mistakes: number;
  autoAssists: number;
  /** Player-paced bánh mì builds (v6 5.6): how many, and the mean accuracy over them. */
  builds?: number;
  buildAccuracy?: number | null;
  /** Accepted `move_to` commands (tap to move, v6 7). */
  moves?: number;
}

export interface CoupleReport {
  moments: number;
  byKind: Record<CoupleKind, number>;
  helps: number;
  /** Rests that started because of a moment ("nghỉ xíu"). */
  rests: number;
  declined: number;
  wentHome: number;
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
  /** Share of the run each post was busy (0..1). */
  postUtilization: Record<PostId, number>;
  /** Seconds each person held each post while present (sampled every game-second). */
  staffPostSec: Record<StaffId, Record<PostId, number>>;
  rotation: RotationReport;
  /** Dine-in parties seated per area and the average share of seats taken. */
  seatsByArea: Record<TableArea, { seated: number; avgOccupancy: number }>;
  /** Table checks done. */
  tableChecks: number;
  /** Set when a player took part in the run. */
  player: PlayerReport | null;
  stationUtilization: Partial<Record<StationId, number>>;
  /** One entry per game-minute. */
  queueByMinute: { minute: number; lane: number; counter: number; openTickets: number }[];
  tickets: TicketReport[];
  /** Prepared portions left at the end of the run. */
  remainingInventory: Inventory;
  menu: MenuReport;
  banhMi: BanhMiReport;
  couple: CoupleReport;
  weather: WeatherReport;
}

export interface WeatherReport {
  timeline: { atSec: number; id: WeatherId; cause: string }[];
  secondsBy: Partial<Record<WeatherId, number>>;
  patioClosedSec: number;
  restocks: number;
  drinksByTag: { iced: number; juice: number; hot_drink: number; beer: number };
  soups: number;
}

export interface MenuReport {
  byDish: Record<string, number>;
  drinks: number;
  alcohol: number;
  idChecks: number;
  idForgot: number;
  salesUsd: number;
  avgTicketUsd: number;
}

export interface BanhMiReport {
  built: number;
  byPlayer: number;
  perfect: number;
  playerPerfect: number;
  mismatchByPart: Partial<Record<BanhMiPart, number>>;
  reactions: { perfect: number; minor: number; wrong: number };
}

// ---------- Game menu (v6 2, src/content/menu.json) ----------

export type MenuItemKind = 'main' | 'drink';
/** Inventory keys a menu item may draw on (the sim's Inventory gains the new ones in M18). */
export type PortionKey = 'baguettes' | 'claypotPortions' | 'porkPortions' | 'drinkPortions' | 'chickenPortions' | 'noodlePortions' | 'barUnits';

export interface MenuClassDef {
  vi: string;
  en: string;
}

export interface MenuItemDef {
  id: string;
  kind: MenuItemKind;
  class: string;
  builder?: 'banh_mi';
  filling?: string;
  alcohol?: boolean;
  /** One of the shop's two signature bánh mì (marked on the board and in the Thực đơn panel). */
  signature?: boolean;
  /** Required for g- items; for menuData items an optional game-only display name. */
  nameVi?: string;
  nameEn?: string;
  priceUsd?: number;
  placeholder?: boolean;
  portions: PortionKey[];
  board: boolean;
  mix?: number;
  weight?: number;
  /** v6.1 4.4: what the weather tag scales act on. */
  tags?: MenuTag[];
  /** Base weight a zero-weight item (a hot drink) gets from the weather's `weightBy`. */
  weatherWeight?: number;
}

export interface MenuContent {
  version: number;
  note?: string;
  currency: string;
  classes: Record<string, MenuClassDef>;
  items: MenuItemDef[];
}
