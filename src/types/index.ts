export type TabId = 'sim' | 'kiosk' | 'advisor' | 'kitchen';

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
  tempF: number;
  tempC: number;
  humidity: number;
  windMph: number;
  weatherCode: number;
  conditionLabel: string;
  isLive: boolean;
  isFallback: boolean;
  updatedAt: string;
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

export interface MenuItem {
  id: string;
  category: MenuCategory;
  nameEn: string;
  nameVi: string;
  price: number;
  description: string;
  tags: DietaryTag[];
  prepMinutes: number;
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
  noPeanuts: boolean;
  spiceLevel: SpiceLevel;
  note?: string;
}

export interface CartItem {
  cartItemId: string;
  menuItem: MenuItem;
  quantity: number;
  modifiers: OrderModifiers;
}

export type KitchenOrderStatus = 'new' | 'cooking' | 'ready';

export interface KitchenOrder {
  id: string;
  ticketNumber: number;
  customerName: string;
  pickupNote?: string;
  items: CartItem[];
  total: number;
  paymentMethod: 'Apple Pay' | 'Square Pay' | 'At Counter';
  status: KitchenOrderStatus;
  createdAt: number;
  estimatedWaitMin: number;
  placedDuringBrb: boolean;
}

export interface BrbState {
  active: boolean;
  message: string;
  durationMinutes: 3 | 5 | 10;
  endsAt: number | null;
}

export type OwnerSimState =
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

export interface PrepRecommendationItem {
  id: string;
  label: string;
  viLabel: string;
  quantityDisplay: string;
  subDetail: string;
  category: 'bread' | 'protein' | 'rice' | 'fresh' | 'drinks' | 'sauces';
  deltaNote?: string;
}

export interface PrepTipCard {
  id: string;
  title: string;
  severity: 'info' | 'warning' | 'highlight';
  body: string;
  badge: string;
}

export interface PrepPlan {
  covers: number;
  regime: WeatherRegime;
  banhMiSharePct: number;
  comNieuSharePct: number;
  coldBowlSharePct: number;
  items: PrepRecommendationItem[];
  tips: PrepTipCard[];
}
