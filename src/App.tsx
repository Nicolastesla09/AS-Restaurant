import { useCallback, useEffect, useState } from 'react';
import { PrepAdvisorView } from './components/Advisor/PrepAdvisorView.tsx';
import { KioskView } from './components/Kiosk/KioskView.tsx';
import { KitchenQueue } from './components/Kitchen/KitchenQueue.tsx';
import { Navigation } from './components/Layout/Navigation.tsx';
import type { PrepHandoff } from './rehearsal/report.ts';
import { MiniPhoenixView } from './components/Simulator/MiniPhoenixView.tsx';
import { SceneGuard } from './components/Simulator/SceneGuard.tsx';
import { SHOP_CONFIG } from './config/shopConfig.ts';
import { liveOrderService, type SubmitOrderResult } from './services/orderService.ts';
import {
  DEFAULT_PREP_SHEET_STATE,
  INITIAL_CLOSING_LOGS,
} from './services/prepCalculator.ts';
import { soundService } from './services/soundService.ts';
import {
  applyWeatherScenario,
  fetchPhoenixLiveWeather,
} from './services/weatherService.ts';
import type {
  CartItem,
  ClosingShiftLogEntry,
  KitchenOrderStatus,
  LiveOrder,
  LiveServiceSnapshot,
  MenuItem,
  OrderModifiers,
  PaymentStatus,
  PrepSheetState,
  TabId,
  WeatherScenarioId,
  WeatherState,
} from './types/index.ts';

const GIFT_STORAGE_KEYS = {
  prepState: 'as_prep_sheet_state_v2',
  closingLogs: 'as_closing_shift_logs_v2',
};

function loadInitialPrepState(): PrepSheetState {
  try {
    const raw = localStorage.getItem(GIFT_STORAGE_KEYS.prepState);
    if (raw) {
      const parsed = JSON.parse(raw) as PrepSheetState;
      if (parsed && Array.isArray(parsed.featuredDishIds) && parsed.assumptions) {
        return parsed;
      }
    }
  } catch {
    // ignore
  }
  return DEFAULT_PREP_SHEET_STATE;
}

function loadInitialClosingLogs(): ClosingShiftLogEntry[] {
  try {
    const raw = localStorage.getItem(GIFT_STORAGE_KEYS.closingLogs);
    if (raw) {
      const parsed = JSON.parse(raw) as ClosingShiftLogEntry[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore
  }
  return INITIAL_CLOSING_LOGS;
}

function makeRequestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `req-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function App() {
  const [activeTab, setActiveTab] = useState<TabId>('sim');
  // Live Pickup Order & Kitchen iPad shared service
  const [liveSnapshot, setLiveSnapshot] = useState<LiveServiceSnapshot>(() =>
    liveOrderService.getSnapshot()
  );
  const [cart, setCart] = useState<CartItem[]>([]);
  const [draftRequestId, setDraftRequestId] = useState<string>(() => makeRequestId());
  const [pendingRequestId, setPendingRequestId] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [activeTicketNumber, setActiveTicketNumber] = useState<number | null>(null);
  const [simulateDropAfterAccept, setSimulateDropAfterAccept] = useState(false);
  const [isOffline, setIsOffline] = useState(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );

  // Weather & Prep Sheet state
  const [weatherDisconnectedTest, setWeatherDisconnectedTest] = useState(false);
  const [liveWeather, setLiveWeather] = useState<WeatherState>(() =>
    applyWeatherScenario('live', {
      scenarioId: 'live',
      regime: 'SUNSET_GOLDEN',
      tempF: null,
      tempC: null,
      humidity: null,
      windMph: null,
      weatherCode: 0,
      conditionLabel: 'Loading Phoenix Sky…',
      source: 'unavailable',
      weatherAvailable: false,
      updatedAt: '—',
      phoenixLocalTime: 'Phoenix',
      phoenixHour: 12,
      phoenixDaylight: 'day',
      attribution: SHOP_CONFIG.weatherAttribution.noncommercial,
      forecast: [],
    })
  );
  const [scenarioId, setScenarioId] = useState<WeatherScenarioId>('live');
  const [loadingWeather, setLoadingWeather] = useState(false);
  const [prepState, setPrepState] = useState<PrepSheetState>(loadInitialPrepState);
  const [rehearsalHandoff, setRehearsalHandoff] = useState<PrepHandoff | null>(null);
  const [closingLogs, setClosingLogs] =
    useState<ClosingShiftLogEntry[]>(loadInitialClosingLogs);

  const weather = applyWeatherScenario(scenarioId, liveWeather);

  const refreshLiveWeather = useCallback(async (disconnectedOverride?: boolean) => {
    setLoadingWeather(true);
    const fresh = await fetchPhoenixLiveWeather({
      simulateDisconnected: disconnectedOverride ?? weatherDisconnectedTest,
    });
    setLiveWeather(fresh);
    setLoadingWeather(false);
  }, [weatherDisconnectedTest]);

  useEffect(() => {
    let cancelled = false;
    fetchPhoenixLiveWeather().then((fresh) => {
      if (!cancelled) setLiveWeather(fresh);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const unsub = liveOrderService.subscribe(setLiveSnapshot);
    const timer = window.setInterval(() => {
      liveOrderService.tickLiveBrb(Date.now());
    }, 1000);
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      unsub();
      window.clearInterval(timer);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(GIFT_STORAGE_KEYS.prepState, JSON.stringify(prepState));
    } catch {
      // ignore
    }
  }, [prepState]);

  useEffect(() => {
    try {
      localStorage.setItem(GIFT_STORAGE_KEYS.closingLogs, JSON.stringify(closingLogs));
    } catch {
      // ignore
    }
  }, [closingLogs]);

  const handleAddToCart = (
    menuItem: MenuItem,
    quantity: number,
    modifiers: OrderModifiers
  ) => {
    soundService.unlock();
    soundService.playTapChime();
    setSubmitError(null);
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

  const handleSubmitOrder = (payload: {
    customerName: string;
    pickupNote: string;
  }): SubmitOrderResult => {
    soundService.unlock();
    const res = liveOrderService.submitLiveOrder({
      clientRequestId: draftRequestId,
      customerName: payload.customerName,
      pickupNote: payload.pickupNote,
      items: cart,
      expectedRevision: liveSnapshot.revision,
      isOffline,
      simulateNetworkDropAfterAccept: simulateDropAfterAccept,
    });

    if (res.status === 'ok') {
      soundService.playDing();
      setCart([]);
      setPendingRequestId(null);
      setSubmitError(null);
      setSimulateDropAfterAccept(false);
      setDraftRequestId(makeRequestId());
      setActiveTicketNumber(res.order.ticketNumber);
    } else if (res.status === 'network_pending') {
      setPendingRequestId(res.clientRequestId);
      setSubmitError(res.message);
    } else {
      setSubmitError(res.message);
    }

    return res;
  };

  const handleRetryPending = () => {
    if (!pendingRequestId) return;
    setSimulateDropAfterAccept(false);
    const res = liveOrderService.submitLiveOrder({
      clientRequestId: pendingRequestId,
      customerName: 'Phoenix Guest',
      items: cart,
      isOffline,
    });

    if (res.status === 'ok') {
      soundService.playDing();
      setCart([]);
      setPendingRequestId(null);
      setSubmitError(null);
      setDraftRequestId(makeRequestId());
      setActiveTicketNumber(res.order.ticketNumber);
    } else {
      setSubmitError(res.message);
    }
  };

  const activeTicket: LiveOrder | null =
    activeTicketNumber !== null
      ? liveSnapshot.orders.find((o) => o.ticketNumber === activeTicketNumber) ?? null
      : null;

  const activeKitchenCount = liveSnapshot.orders.filter(
    (o) =>
      o.kitchenStatus === 'awaiting_allergy_review' ||
      o.kitchenStatus === 'new' ||
      o.kitchenStatus === 'cooking' ||
      o.kitchenStatus === 'ready'
  ).length;

  const allergyAlertCount = liveSnapshot.orders.filter(
    (o) => o.kitchenStatus === 'awaiting_allergy_review'
  ).length;

  return (
    <div className="min-h-screen bg-[#FAF5EE] text-[#241916] flex flex-col">
      <Navigation
        activeTab={activeTab}
        activeKitchenCount={activeKitchenCount}
        allergyAlertCount={allergyAlertCount}
        brbActive={liveSnapshot.brb.active}
        onSelectTab={(tab) => {
          soundService.unlock();
          setActiveTab(tab);
        }}
      />

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 pt-4 pb-24 sm:pb-6">
        {activeTab === 'sim' && (
          <SceneGuard>
            <MiniPhoenixView onPrepHandoff={setRehearsalHandoff} liveWeather={liveWeather} onRefreshWeather={() => void refreshLiveWeather()} />
          </SceneGuard>
        )}

        {activeTab === 'kiosk' && (
          <KioskView
            snapshot={liveSnapshot}
            weather={weather}
            cart={cart}
            customerKioskOnly={false}
            isOffline={isOffline}
            pendingRequestId={pendingRequestId}
            submitError={submitError}
            activeTicket={activeTicket}
            simulateDropAfterAccept={simulateDropAfterAccept}
            onToggleSimulateDrop={setSimulateDropAfterAccept}
            onUpdateBrb={(next) => {
              soundService.unlock();
              soundService.playTapChime();
              liveOrderService.updateLiveBrb(next);
            }}
            onConfirmReturn={() => {
              soundService.unlock();
              soundService.playTapChime();
              liveOrderService.confirmOwnerReturn();
            }}
            onChangeDestination={(dest) => liveOrderService.setOrderingDestination(dest)}
            onAddToCart={handleAddToCart}
            onRemoveCartItem={(id) =>
              setCart((prev) => prev.filter((item) => item.cartItemId !== id))
            }
            onSubmitOrder={handleSubmitOrder}
            onRetryPending={handleRetryPending}
          />
        )}

        {activeTab === 'advisor' && (
          <PrepAdvisorView
            weather={weather}
            prepState={prepState}
            closingLogs={closingLogs}
            liveOrders={liveSnapshot.orders}
            loadingWeather={loadingWeather}
            weatherDisconnectedTest={weatherDisconnectedTest}
            onChangePrepState={setPrepState}
            rehearsalHandoff={rehearsalHandoff}
            onAddClosingLog={(entry) =>
              setClosingLogs((prev) => [entry, ...prev])
            }
            onSelectScenario={(id) => {
              soundService.unlock();
              soundService.playTapChime();
              setScenarioId(id);
            }}
            onToggleWeatherDisconnect={(disconnected) => {
              setWeatherDisconnectedTest(disconnected);
              refreshLiveWeather(disconnected);
            }}
            onRefreshLive={() => refreshLiveWeather()}
          />
        )}

        {activeTab === 'kitchen' && (
          <KitchenQueue
            snapshot={liveSnapshot}
            onAdvanceStatus={(orderId: string, nextStatus: KitchenOrderStatus) => {
              soundService.unlock();
              soundService.playTapChime();
              liveOrderService.updateKitchenStatus(orderId, nextStatus);
            }}
            onUpdatePaymentStatus={(orderId: string, status: PaymentStatus) =>
              liveOrderService.updatePaymentStatus(orderId, status)
            }
            onReviewAllergy={(orderId, decision, note) =>
              liveOrderService.reviewAllergyOrder(orderId, decision, note)
            }
            onSetDishStock={(dishId, count) =>
              liveOrderService.setDishStock(dishId, count)
            }
            onTogglePaused={(paused) => liveOrderService.setOrdersPaused(paused)}
            onConfirmBrbReturn={() => liveOrderService.confirmOwnerReturn()}
            onOpenKiosk={() => setActiveTab('kiosk')}
          />
        )}
      </main>
    </div>
  );
}

export default App;
