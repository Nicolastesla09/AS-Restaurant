import { useCallback, useEffect, useState } from 'react';
import { AdvisorPanelPlaceholder } from './AdvisorSnippet';
import { KioskView } from './components/Kiosk/KioskView';
import { KitchenQueue } from './components/Kitchen/KitchenQueue';
import { Navigation } from './components/Layout/Navigation';
import { ApologyModal } from './components/Simulator/ApologyModal';
import { PhoenixSimCanvas } from './components/Simulator/PhoenixSimCanvas';
import { SimControls } from './components/Simulator/SimControls';
import { PrepAdvisorView } from './components/Advisor/PrepAdvisorView';
import { BRB_PRESET_MESSAGES, MENU_ITEMS } from './data/menuData';
import { soundService } from './services/soundService';
import {
  applyWeatherScenario,
  fetchPhoenixLiveWeather,
} from './services/weatherService';
import type {
  BrbState,
  CartItem,
  KitchenOrder,
  KitchenOrderStatus,
  MenuItem,
  OrderModifiers,
  SimStats,
  TabId,
  WeatherScenarioId,
  WeatherState,
} from './types';

const STORAGE_KEYS = {
  orders: 'as_restaurant_kitchen_orders_v1',
  covers: 'as_restaurant_prep_covers_v1',
  brb: 'as_restaurant_brb_v1',
  ticketCounter: 'as_restaurant_ticket_seq_v1',
};

function getInitialKioskMode(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('mode') === 'kiosk';
}

function loadInitialOrders(): KitchenOrder[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.orders);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore storage errors
  }
  // Seed one friendly demo ticket so Kitchen Queue feels ready right out of the box
  const starterItem = MENU_ITEMS[0];
  return [
    {
      id: 'demo-ticket-100',
      ticketNumber: 100,
      customerName: 'Maya (ASU)',
      pickupNote: 'Shaded table',
      items: [
        {
          cartItemId: 'demo-item-1',
          menuItem: starterItem,
          quantity: 1,
          modifiers: {
            noCilantro: true,
            noPateSwapGarlicMayo: true,
            extraCrispyRiceCrust: false,
            noPeanuts: false,
            spiceLevel: 'AZ Hot (Extra Jalapeño)',
          },
        },
      ],
      total: starterItem.price,
      paymentMethod: 'Apple Pay',
      status: 'new',
      createdAt: Date.now() - 120_000,
      estimatedWaitMin: 4,
      placedDuringBrb: false,
    },
  ];
}

function loadInitialCovers(): number {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.covers);
    const n = Number(raw);
    if (n >= 30 && n <= 200) return n;
  } catch {
    // ignore
  }
  return 80;
}

function loadInitialBrb(): BrbState {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.brb);
    if (raw) {
      const parsed = JSON.parse(raw) as BrbState;
      if (parsed && typeof parsed.message === 'string') {
        return {
          active: Boolean(parsed.active && parsed.endsAt && parsed.endsAt > Date.now()),
          message: parsed.message,
          durationMinutes: parsed.durationMinutes || 5,
          endsAt: parsed.active && parsed.endsAt && parsed.endsAt > Date.now() ? parsed.endsAt : null,
        };
      }
    }
  } catch {
    // ignore
  }
  return {
    active: false,
    message: BRB_PRESET_MESSAGES[0],
    durationMinutes: 5,
    endsAt: null,
  };
}

function loadInitialTicketSeq(): number {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.ticketCounter);
    const n = Number(raw);
    if (n >= 101) return n;
  } catch {
    // ignore
  }
  return 101;
}

export function App() {
  const [customerKioskOnly, setCustomerKioskOnly] = useState<boolean>(getInitialKioskMode);
  const [activeTab, setActiveTab] = useState<TabId>(() =>
    getInitialKioskMode() ? 'kiosk' : 'sim'
  );

  // Weather state (Open-Meteo Phoenix + scenario overrides)
  const [liveWeather, setLiveWeather] = useState<WeatherState>(() =>
    applyWeatherScenario('live', {
      scenarioId: 'live',
      regime: 'SUNSET_GOLDEN',
      tempF: 88,
      tempC: 31,
      humidity: 16,
      windMph: 7,
      weatherCode: 0,
      conditionLabel: 'Loading Phoenix Sky…',
      isLive: false,
      isFallback: false,
      updatedAt: '—',
      forecast: [
        { date: 'Today', dayLabel: 'Today', tempMaxF: 91, tempMinF: 64, precipProb: 0, weatherCode: 0 },
        { date: 'Tomorrow', dayLabel: 'Tomorrow', tempMaxF: 94, tempMinF: 66, precipProb: 5, weatherCode: 1 },
        { date: 'Day +2', dayLabel: 'Day +2', tempMaxF: 89, tempMinF: 63, precipProb: 10, weatherCode: 2 },
      ],
    })
  );
  const [scenarioId, setScenarioId] = useState<WeatherScenarioId>('live');
  const [loadingWeather, setLoadingWeather] = useState(false);

  const weather = applyWeatherScenario(scenarioId, liveWeather);

  // Shared BRB, Sound, Speed, Prep Covers, Cart, Kitchen Queue, Easter Egg
  const [brb, setBrb] = useState<BrbState>(loadInitialBrb);
  const [speedMultiplier, setSpeedMultiplier] = useState<1 | 2>(1);
  const [muted, setMuted] = useState(false);
  const [covers, setCovers] = useState<number>(loadInitialCovers);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [orders, setOrders] = useState<KitchenOrder[]>(loadInitialOrders);
  const [ticketSeq, setTicketSeq] = useState<number>(loadInitialTicketSeq);
  const [lastSubmittedOrder, setLastSubmittedOrder] = useState<KitchenOrder | null>(null);
  const [latestKioskOrderTicket, setLatestKioskOrderTicket] = useState<number | null>(null);
  const [apologyOpen, setApologyOpen] = useState(false);
  const [simStats, setSimStats] = useState<SimStats>({
    revenue: 148.5,
    ordersServed: 11,
    happyRate: 98,
    qrOrdersCaptured: 2,
  });

  const refreshLiveWeather = useCallback(async () => {
    setLoadingWeather(true);
    const fresh = await fetchPhoenixLiveWeather();
    setLiveWeather(fresh);
    setLoadingWeather(false);
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchPhoenixLiveWeather().then((fresh) => {
      if (!cancelled) {
        setLiveWeather(fresh);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.orders, JSON.stringify(orders));
    } catch {
      // ignore
    }
  }, [orders]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.covers, String(covers));
    } catch {
      // ignore
    }
  }, [covers]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.brb, JSON.stringify(brb));
    } catch {
      // ignore
    }
  }, [brb]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.ticketCounter, String(ticketSeq));
    } catch {
      // ignore
    }
  }, [ticketSeq]);

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    soundService.setMuted(next);
    if (!next) {
      soundService.unlock();
      soundService.playTapChime();
    }
  };

  const handleToggleBrbFromSim = () => {
    soundService.unlock();
    soundService.playTapChime();
    setBrb((prev) =>
      prev.active
        ? { ...prev, active: false, endsAt: null }
        : {
            ...prev,
            active: true,
            endsAt: Date.now() + prev.durationMinutes * 60_000,
          }
    );
  };

  const handleAddToCart = (
    menuItem: MenuItem,
    quantity: number,
    modifiers: OrderModifiers
  ) => {
    soundService.unlock();
    soundService.playTapChime();
    setCart((prev) => [
      ...prev,
      {
        cartItemId: `ci-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        menuItem,
        quantity,
        modifiers,
      },
    ]);
  };

  const handleRemoveCartItem = (cartItemId: string) => {
    setCart((prev) => prev.filter((item) => item.cartItemId !== cartItemId));
  };

  const handlePlaceOrder = (payload: {
    customerName: string;
    pickupNote: string;
    paymentMethod: 'Apple Pay' | 'Square Pay' | 'At Counter';
  }) => {
    if (cart.length === 0) return;
    soundService.unlock();
    soundService.playDing();

    const total = Number(
      cart.reduce((sum, ci) => sum + ci.menuItem.price * ci.quantity, 0).toFixed(2)
    );
    const maxPrep = Math.max(...cart.map((ci) => ci.menuItem.prepMinutes));
    const newOrder: KitchenOrder = {
      id: `ord-${Date.now()}`,
      ticketNumber: ticketSeq,
      customerName: payload.customerName,
      pickupNote: payload.pickupNote || undefined,
      items: cart,
      total,
      paymentMethod: payload.paymentMethod,
      status: 'new',
      createdAt: Date.now(),
      estimatedWaitMin: maxPrep + (brb.active ? 3 : 1),
      placedDuringBrb: brb.active,
    };

    setOrders((prev) => [newOrder, ...prev]);
    setTicketSeq((n) => n + 1);
    setLastSubmittedOrder(newOrder);
    setLatestKioskOrderTicket(newOrder.ticketNumber);
    setCart([]);
  };

  const handleAdvanceKitchenStatus = (
    orderId: string,
    nextStatus: KitchenOrderStatus
  ) => {
    soundService.unlock();
    soundService.playTapChime();
    setOrders((prev) =>
      prev.map((ord) => (ord.id === orderId ? { ...ord, status: nextStatus } : ord))
    );
  };

  const handleDeleteOrder = (orderId: string) => {
    setOrders((prev) => prev.filter((ord) => ord.id !== orderId));
  };

  const activeKitchenCount = orders.filter((o) => o.status !== 'ready').length;

  return (
    <div className="min-h-screen bg-[#FFF8F0] text-[#2B1E1A] flex flex-col">
      <Navigation
        activeTab={activeTab}
        activeKitchenCount={activeKitchenCount}
        brbActive={brb.active}
        customerKioskOnly={customerKioskOnly}
        onSelectTab={(tab) => {
          soundService.unlock();
          setActiveTab(tab);
        }}
        onExitCustomerKiosk={() => {
          setCustomerKioskOnly(false);
          setActiveTab('sim');
          if (typeof window !== 'undefined') {
            const url = new URL(window.location.href);
            url.searchParams.delete('mode');
            window.history.replaceState({}, '', url.toString());
          }
        }}
      />

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 pt-4 pb-6">
        {activeTab === 'sim' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-8 space-y-3">
              <PhoenixSimCanvas
                weather={weather}
                brbActive={brb.active}
                speedMultiplier={speedMultiplier}
                onStatsChange={setSimStats}
                onMailboxOpen={() => setApologyOpen(true)}
                latestKioskOrderTicket={latestKioskOrderTicket}
              />
            </div>

            <div className="lg:col-span-4 space-y-4 pb-16 sm:pb-0">
              <SimControls
                stats={simStats}
                weather={weather}
                brbActive={brb.active}
                speedMultiplier={speedMultiplier}
                muted={muted}
                onToggleBrb={handleToggleBrbFromSim}
                onSelectWeatherScenario={(id) => {
                  soundService.unlock();
                  soundService.playTapChime();
                  setScenarioId(id);
                }}
                onToggleSpeed={() => setSpeedMultiplier((s) => (s === 1 ? 2 : 1))}
                onToggleMute={handleToggleMute}
                onOpenKiosk={() => setActiveTab('kiosk')}
              />

              <AdvisorPanelPlaceholder
                weather={weather}
                covers={covers}
                activeKitchenCount={activeKitchenCount}
                onOpenAdvisor={() => setActiveTab('advisor')}
                onOpenKitchen={() => setActiveTab('kitchen')}
              />
            </div>
          </div>
        )}

        {activeTab === 'kiosk' && (
          <KioskView
            brb={brb}
            weather={weather}
            cart={cart}
            customerKioskOnly={customerKioskOnly}
            lastSubmittedOrder={lastSubmittedOrder}
            onUpdateBrb={(next) => {
              soundService.unlock();
              soundService.playTapChime();
              setBrb(next);
            }}
            onAddToCart={handleAddToCart}
            onRemoveCartItem={handleRemoveCartItem}
            onPlaceOrder={handlePlaceOrder}
            onGoToKitchen={() => {
              setCustomerKioskOnly(false);
              setActiveTab('kitchen');
            }}
          />
        )}

        {activeTab === 'advisor' && (
          <PrepAdvisorView
            weather={weather}
            covers={covers}
            loadingWeather={loadingWeather}
            onChangeCovers={setCovers}
            onSelectScenario={(id) => {
              soundService.unlock();
              soundService.playTapChime();
              setScenarioId(id);
            }}
            onRefreshLive={refreshLiveWeather}
          />
        )}

        {activeTab === 'kitchen' && (
          <KitchenQueue
            orders={orders}
            onAdvanceStatus={handleAdvanceKitchenStatus}
            onDeleteOrder={handleDeleteOrder}
            onOpenKiosk={() => setActiveTab('kiosk')}
          />
        )}
      </main>

      <ApologyModal open={apologyOpen} onClose={() => setApologyOpen(false)} />
    </div>
  );
}

export default App;
