export type TabId = 'sim' | 'kiosk' | 'advisor' | 'kitchen';

export type OpeningStage = 'closed' | 'first_guest' | 'open';

export type WeatherRegime =
  | 'HOT_DESERT'
  | 'SUNSET_GOLDEN'
  | 'COOL_EVENING'
  | 'MONSOON';

export type WeatherScenarioId =
  | 'live'
  | 'heatwave'
  | 'cool_evening'
  | 'monsoon';

export type PhoenixDaylight = 'dawn' | 'day' | 'sunset' | 'night';

export type WeatherSource =
  | 'live_open_meteo'
  | 'cached'
  | 'unavailable'
  | 'simulated';

export interface DailyForecastDay {
  date: string;
  dayLabel: string;
  tempMaxF: number;
  tempMinF: number;
  precipProb: number;
  weatherCode: number;
}

export interface WeatherState {
  scenarioId: WeatherScenarioId;
  regime: WeatherRegime;
  tempF: number | null;
  tempC: number | null;
  humidity: number | null;
  windMph: number | null;
  weatherCode: number;
  conditionLabel: string;
  source: WeatherSource;
  weatherAvailable: boolean;
  cachedAt?: string;
  updatedAt: string;
  phoenixLocalTime: string;
  phoenixHour: number;
  phoenixDaylight: PhoenixDaylight;
  attribution: string;
  forecast: DailyForecastDay[];
}

export type MenuCategory =
  | 'banh_mi'
  | 'com_nieu'
  | 'favorites'
  | 'refreshers';

export type DietaryTag =
  | 'Popular'
  | 'Spicy'
  | 'Vegan Option'
  | 'Hot Comfort'
  | 'Heat Beater';

export type AllergenId = 'peanuts' | 'shellfish' | 'gluten' | 'dairy';

export interface DishTiming {
  handsPrepMin: number;
  burnerMin: number;
  handsFinishMin: number;
}

export interface DishAllergyInfo {
  ingredients: string[];
  sauces: string[];
  allergens: AllergenId[];
  sharedEquipmentNote: string;
  hasPeanutTopping?: boolean;
  containsPeanutSauce?: boolean;
}

export interface DishRecipeSpec {
  baguettes?: number;
  cookedPorkGrams?: number;
  cookedBeefGrams?: number;
  cookedFishTofuGrams?: number;
  dryJasmineRiceGrams?: number;
  vermicelliGrams?: number;
  ricePaperWrappers?: number;
  coffeeMl?: number;
  teaMl?: number;
  doChuaGrams?: number;
  jalapenoGrams?: number;
  pateGrams?: number;
  garlicMayoGrams?: number;
}

export interface MenuItem {
  id: string;
  category: MenuCategory;
  nameEn: string;
  nameVi: string;
  price: number;
  description: string;
  tags: DietaryTag[];
  prepMinutes: number;
  timing: DishTiming;
  allergyInfo: DishAllergyInfo;
  recipe: DishRecipeSpec;
  defaultFeatured: boolean;
  isCombo?: boolean;
  supportsNoPate?: boolean;
  supportsCrispyCrust?: boolean;
  supportsNoPeanuts?: boolean;
  supportsNoCilantro?: boolean;
  supportsSpice?: boolean;
}

export type SpiceLevel =
  | 'No Spice'
  | 'Mild'
  | 'AZ Hot (Extra Jalapeño)'
  | 'Saigon Fire (Chili Oil)';

export interface OrderModifiers {
  noCilantro: boolean;
  noPateSwapGarlicMayo: boolean;
  extraCrispyRiceCrust: boolean;
  skipPeanutTopping: boolean;
  allergyAlert: boolean;
  declaredAllergens: AllergenId[];
  allergyNote?: string;
  spiceLevel: SpiceLevel;
  comboMainId?: string;
  comboDrinkId?: string;
  note?: string;
}

export interface CartItem {
  cartItemId: string;
  menuItem: MenuItem;
  quantity: number;
  modifiers: OrderModifiers;
}

export type KitchenOrderStatus =
  | 'awaiting_allergy_review'
  | 'new'
  | 'cooking'
  | 'ready'
  | 'picked_up'
  | 'declined';

export type PaymentStatus = 'unpaid' | 'paid';

export type PaymentMethod = 'Pay at pickup' | 'Square Online';

export interface FlaggedAllergyItem {
  itemName: string;
  ingredients: string[];
  sauces: string[];
  sharedEquipmentNote: string;
}

export interface AllergyReviewInfo {
  status: 'pending' | 'accepted' | 'declined';
  allergens: AllergenId[];
  guestNote?: string;
  kitchenNote?: string;
  reviewedAt?: number;
  flaggedItems: FlaggedAllergyItem[];
}

export interface LiveOrder {
  id: string;
  clientRequestId: string;
  ticketNumber: number;
  customerName: string;
  pickupNote?: string;
  items: CartItem[];
  total: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  kitchenStatus: KitchenOrderStatus;
  createdAt: number;
  estimatedWaitMin: number;
  pickupWindowText: string;
  placedDuringBrb: boolean;
  allergyReview?: AllergyReviewInfo;
}

export interface LiveBrbState {
  active: boolean;
  mode: 'accept_later' | 'pause_orders';
  message: string;
  durationMinutes: 3 | 5 | 10;
  endsAt: number | null;
  awaitingReturnConfirmation: boolean;
}

export type OrderingDestination = 'custom_queue' | 'square_pos';

export interface LiveShopSettings {
  orderingDestination: OrderingDestination;
  ordersPaused: boolean;
  featuredDishIds: string[];
  portionStock: Record<string, number>;
  claypotBurners: number;
}

export interface LiveServiceSnapshot {
  revision: number;
  ticketSeq: number;
  orders: LiveOrder[];
  brb: LiveBrbState;
  settings: LiveShopSettings;
}

export type OwnerSimState =
  | 'CLOSED'
  | 'FIRST_GUEST_WAIT'
  | 'IDLE'
  | 'TAKING_ORDER'
  | 'MAKING_BANH_MI'
  | 'COOKING_CLAYPOT'
  | 'SERVING'
  | 'BRB_AWAY';

export type CustomerArchetype =
  | 'ASU Student'
  | 'Downtown Tech Worker'
  | 'AZ Spice Lover'
  | 'Snowbird'
  | 'Vietnamese Expat';

export type CustomerSimState =
  | 'WALKING_TO_QUEUE'
  | 'WAITING_IN_QUEUE'
  | 'WALKING_TO_QR'
  | 'USING_QR'
  | 'WALKING_TO_TABLE'
  | 'SITTING_WAITING'
  | 'EATING'
  | 'LEAVING';

export interface SimCustomer {
  id: string;
  archetype: CustomerArchetype;
  state: CustomerSimState;
  gx: number;
  gy: number;
  targetGx: number;
  targetGy: number;
  shirtColor: string;
  hairColor: string;
  skinColor: string;
  hasHat: boolean;
  orderedItemName: string;
  orderedCategory: MenuCategory;
  orderPrice: number;
  bubbleText: string;
  bubbleTimer: number;
  stateTimer: number;
  tableIndex: number | null;
  queueIndex: number | null;
  paid: boolean;
}

export interface FloatingFeedback {
  id: string;
  gx: number;
  gy: number;
  text: string;
  color: string;
  age: number;
  duration: number;
}

export interface SimStats {
  revenue: number;
  ordersServed: number;
  happyRate: number;
  qrOrdersCaptured: number;
}

export type LimitingResource =
  | 'none'
  | 'claypot_burners'
  | 'anh_hands'
  | 'break_window'
  | 'prepared_portions';

export interface RehearsalPreparedPortions {
  baguettes: number;
  claypotPortions: number;
  porkPortions: number;
  drinkPortions: number;
}

export interface RehearsalInputs {
  guestCount: number;
  arrivalWindowMin: number;
  burnerCount: number;
  breakDurationMin: number;
  breakStartMin: number;
  quotedWindowMin: number;
  rehearsalBrbEnabled: boolean;
  preparedPortions: RehearsalPreparedPortions;
}

export interface RehearsalArrival {
  guestIndex: number;
  guestLabel: string;
  archetype: CustomerArchetype;
  dishId: string;
  dishName: string;
  category: MenuCategory;
  arrivalMin: number;
}

export interface RehearsalTicketResult {
  guestIndex: number;
  guestLabel: string;
  dishName: string;
  category: MenuCategory;
  arrivalMin: number;
  startMin: number | null;
  readyMin: number | null;
  waitMin: number | null;
  quotedWindowMin: number;
  withinQuoted: boolean;
  stockedOut: boolean;
  limitingFactor: LimitingResource;
}

export interface RehearsalRunResult {
  simulated: true;
  inputs: RehearsalInputs;
  cohort: RehearsalArrival[];
  tickets: RehearsalTicketResult[];
  longestWaitMin: number;
  averageWaitMin: number;
  withinQuotedCount: number;
  servedCount: number;
  stockedOutCount: number;
  totalTickets: number;
  firstLimitingResource: LimitingResource;
  bottleneckDetail: string;
  remainingPortions: RehearsalPreparedPortions;
}

export interface DishDaypartDemand {
  dishId: string;
  lunch: number;
  dinner: number;
}

export interface PrepAssumptions {
  cookedPorkPerBanhMiG: number;
  usableCookedPorkStockG: number;
  porkCookingYieldPct: number;
  dryRicePerClaypotG: number;
  usableSoakedRiceG: number;
  riceHydrationYieldPct: number;
  pateOptOutPct: number;
  heatwaveShiftPct: number;
  coolClaypotBoostPct: number;
  monsoonTrimPct: number;
}

export interface PrepSheetState {
  featuredDishIds: string[];
  daypartDemand: Record<string, { lunch: number; dinner: number }>;
  comboCount: number;
  comboMainId: string;
  comboDrinkId: string;
  assumptions: PrepAssumptions;
}

export interface PrepComparisonRow {
  id: string;
  label: string;
  viLabel: string;
  unit: string;
  baselineDisplay: string;
  weatherAdjustedDisplay: string;
  baselineValue: number;
  weatherAdjustedValue: number;
  formulaNote: string;
}

export interface PrepTipCard {
  id: string;
  title: string;
  severity: 'info' | 'warning' | 'highlight';
  body: string;
  badge: string;
}

export interface PrepSheetOutput {
  totalBasePortions: number;
  expandedCombos: number;
  weatherApplied: boolean;
  weatherStatusNote: string;
  porkBanhMiTotalCount: number;
  porkCookedDemandG: number;
  porkRemainingCookedG: number;
  porkRawToPrepKg: number;
  rows: PrepComparisonRow[];
  tips: PrepTipCard[];
}

export interface ClosingShiftLogEntry {
  id: string;
  dateLabel: string;
  regime: WeatherRegime;
  dayType: 'weekday' | 'weekend';
  soldCount: number;
  leftoverBaguettes: number;
  wastePorkGrams: number;
  soldOutDishes: string[];
  notes?: string;
}
