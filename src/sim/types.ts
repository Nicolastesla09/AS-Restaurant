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
    handoff: RecipeStep[];
    patioRun: RecipeStep[];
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

export interface Station {
  id: StationId;
  capacity: number;
  /** Game-second at which each unit becomes free. */
  freeAt: number[];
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
  /** Vehicle IDs from the order point backwards. */
  queue: string[];
  atWindow: string | null;
}

export interface Inventory {
  baguettes: number;
  claypotPortions: number;
  porkPortions: number;
  drinkPortions: number;
}
