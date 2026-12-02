import { useEffect, useState } from 'react';
import { SHOP_CONFIG } from '../../config/shopConfig.ts';
import { liveOrderService, type SubmitOrderResult } from '../../services/orderService.ts';
import { applyWeatherScenario, fetchPhoenixLiveWeather } from '../../services/weatherService.ts';
import type {
  CartItem,
  LiveOrder,
  LiveServiceSnapshot,
  MenuItem,
  OrderModifiers,
  WeatherState,
} from '../../types/index.ts';
import { KioskView } from './KioskView.tsx';

function makeRequestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `req-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function PublicKioskApp() {
  const [snapshot, setSnapshot] = useState<LiveServiceSnapshot>(() =>
    liveOrderService.getSnapshot()
  );
  const [cart, setCart] = useState<CartItem[]>([]);
  const [draftRequestId, setDraftRequestId] = useState<string>(() => makeRequestId());
  const [pendingRequestId, setPendingRequestId] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [activeTicketNumber, setActiveTicketNumber] = useState<number | null>(() => {
    try {
      const saved = sessionStorage.getItem('as_public_ticket_num');
      return saved ? Number(saved) : null;
    } catch {
      return null;
    }
  });
  const [isOffline, setIsOffline] = useState(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [weather, setWeather] = useState<WeatherState>(() =>
    applyWeatherScenario('live', {
      scenarioId: 'live',
      regime: 'SUNSET_GOLDEN',
      tempF: null,
      tempC: null,
      humidity: null,
      windMph: null,
      weatherCode: 0,
      conditionLabel: 'Loading Phoenix weather…',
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

  useEffect(() => {
    const unsub = liveOrderService.subscribe(setSnapshot);
    const tick = window.setInterval(() => {
      liveOrderService.tickLiveBrb(Date.now());
    }, 1000);
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    fetchPhoenixLiveWeather().then((w) => setWeather(w));

    return () => {
      unsub();
      window.clearInterval(tick);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const activeTicket: LiveOrder | null =
    activeTicketNumber !== null
      ? snapshot.orders.find((o) => o.ticketNumber === activeTicketNumber) ?? null
      : null;

  const handleAddToCart = (
    menuItem: MenuItem,
    quantity: number,
    modifiers: OrderModifiers
  ) => {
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
    const res = liveOrderService.submitLiveOrder({
      clientRequestId: draftRequestId,
      customerName: payload.customerName,
      pickupNote: payload.pickupNote,
      items: cart,
      expectedRevision: snapshot.revision,
      isOffline,
    });

    if (res.status === 'ok') {
      setCart([]);
      setPendingRequestId(null);
      setSubmitError(null);
      setDraftRequestId(makeRequestId());
      setActiveTicketNumber(res.order.ticketNumber);
      try {
        sessionStorage.setItem('as_public_ticket_num', String(res.order.ticketNumber));
      } catch {
        // ignore
      }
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
    handleSubmitOrder({ customerName: 'Phoenix Guest', pickupNote: '' });
  };

  return (
    <div className="min-h-screen bg-[#FAF5EE] text-[#241916] flex flex-col">
      <header className="sticky top-0 z-40 bg-[#FAF5EE]/95 backdrop-blur-md border-b border-[#E5D9CC]">
        <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#C24522] text-[#FFFDF9] flex items-center justify-center font-display font-bold text-lg">
              AS
            </div>
            <div>
              <h1 className="text-lg font-display font-bold text-[#241916]">
                {SHOP_CONFIG.shopName}
              </h1>
              <p className="text-xs text-[#5E463E]">{SHOP_CONFIG.shopSubtitle}</p>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-[#E6F0EA] text-[#2F5E45] text-xs font-bold">
            Pay at Pickup
          </span>
        </div>
      </header>

      <main className="flex-1 w-full max-w-4xl mx-auto px-4 pt-4">
        <KioskView
          snapshot={snapshot}
          weather={weather}
          cart={cart}
          customerKioskOnly={true}
          isOffline={isOffline}
          pendingRequestId={pendingRequestId}
          submitError={submitError}
          activeTicket={activeTicket}
          onUpdateBrb={() => undefined}
          onConfirmReturn={() => undefined}
          onChangeDestination={() => undefined}
          onAddToCart={handleAddToCart}
          onRemoveCartItem={(id) =>
            setCart((prev) => prev.filter((item) => item.cartItemId !== id))
          }
          onSubmitOrder={handleSubmitOrder}
          onRetryPending={handleRetryPending}
        />
      </main>
    </div>
  );
}
