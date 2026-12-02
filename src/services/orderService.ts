import { BRB_PRESET_MESSAGES, MENU_ITEMS } from '../data/menuData.ts';
import type {
  AllergenId,
  CartItem,
  FlaggedAllergyItem,
  KitchenOrderStatus,
  LiveBrbState,
  LiveOrder,
  LiveServiceSnapshot,
  OrderingDestination,
  PaymentStatus,
} from '../types/index.ts';

const LIVE_STORAGE_KEY = 'as_live_service_snapshot_v2';
const LIVE_CHANNEL_NAME = 'as_restaurant_live_orders_v2';

export interface OrderStorageAdapter {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface SubmitLiveOrderInput {
  clientRequestId: string;
  customerName: string;
  pickupNote?: string;
  items: CartItem[];
  expectedRevision?: number;
  isOffline?: boolean;
  simulateNetworkDropAfterAccept?: boolean;
}

export type SubmitOrderResult =
  | {
      status: 'ok';
      order: LiveOrder;
      deduplicated: boolean;
      snapshot: LiveServiceSnapshot;
    }
  | {
      status: 'out_of_stock';
      message: string;
      shortages: Array<{ dishId: string; dishName: string; requested: number; available: number }>;
      snapshot: LiveServiceSnapshot;
    }
  | {
      status: 'paused';
      message: string;
      snapshot: LiveServiceSnapshot;
    }
  | {
      status: 'conflict';
      message: string;
      snapshot: LiveServiceSnapshot;
    }
  | {
      status: 'network_pending';
      clientRequestId: string;
      message: string;
    };

function buildInitialStock(): Record<string, number> {
  const stock: Record<string, number> = {};
  for (const item of MENU_ITEMS) {
    if (item.isCombo) continue;
    stock[item.id] = item.category === 'com_nieu' ? 8 : 18;
  }
  return stock;
}

export function createDefaultLiveSnapshot(): LiveServiceSnapshot {
  const starterItem = MENU_ITEMS[1]; // BBQ Pork Bánh Mì
  return {
    revision: 1,
    ticketSeq: 102,
    orders: [
      {
        id: 'live-seed-101',
        clientRequestId: 'seed-req-101',
        ticketNumber: 101,
        customerName: 'Maya (ASU)',
        pickupNote: 'Shaded table',
        items: [
          {
            cartItemId: 'seed-ci-1',
            menuItem: starterItem,
            quantity: 1,
            modifiers: {
              noCilantro: true,
              noPateSwapGarlicMayo: true,
              extraCrispyRiceCrust: false,
              skipPeanutTopping: false,
              allergyAlert: false,
              declaredAllergens: [],
              spiceLevel: 'AZ Hot (Extra Jalapeño)',
            },
          },
        ],
        total: starterItem.price,
        paymentMethod: 'Pay at pickup',
        paymentStatus: 'unpaid',
        kitchenStatus: 'new',
        createdAt: Date.now() - 120_000,
        estimatedWaitMin: 5,
        pickupWindowText: '5–8 min (Pay at pickup)',
        placedDuringBrb: false,
      },
    ],
    brb: {
      active: false,
      mode: 'accept_later',
      message: BRB_PRESET_MESSAGES[0],
      durationMinutes: 5,
      endsAt: null,
      awaitingReturnConfirmation: false,
    },
    settings: {
      orderingDestination: 'custom_queue',
      ordersPaused: false,
      featuredDishIds: MENU_ITEMS.filter((m) => m.defaultFeatured).map((m) => m.id),
      portionStock: buildInitialStock(),
      claypotBurners: 2,
    },
  };
}

/**
 * Expands a cart into single-dish stock consumption so combos consume their selected main + drink once.
 */
export function expandCartStockRequirements(
  items: CartItem[]
): Map<string, { dishName: string; qty: number }> {
  const needed = new Map<string, { dishName: string; qty: number }>();

  const addNeed = (dishId: string, qty: number) => {
    const dish = MENU_ITEMS.find((m) => m.id === dishId);
    if (!dish) return;
    const prev = needed.get(dishId);
    needed.set(dishId, {
      dishName: dish.nameEn,
      qty: (prev?.qty ?? 0) + qty,
    });
  };

  for (const ci of items) {
    if (ci.menuItem.isCombo) {
      const mainId = ci.modifiers.comboMainId ?? 'bm-bbq-pork';
      const drinkId = ci.modifiers.comboDrinkId ?? 'ref-ca-phe-sua-da';
      addNeed(mainId, ci.quantity);
      addNeed(drinkId, ci.quantity);
    } else {
      addNeed(ci.menuItem.id, ci.quantity);
    }
  }

  return needed;
}

export function estimatePickupWindow(
  snapshot: LiveServiceSnapshot,
  cartItems: CartItem[] = [],
  nowMs = Date.now()
): { minMinutes: number; maxMinutes: number; label: string; reasonNote: string } {
  const activeOrders = snapshot.orders.filter(
    (o) =>
      o.kitchenStatus === 'awaiting_allergy_review' ||
      o.kitchenStatus === 'new' ||
      o.kitchenStatus === 'cooking'
  );

  const backlogClaypots = activeOrders.reduce(
    (sum, o) =>
      sum +
      o.items.filter((ci) => ci.menuItem.category === 'com_nieu').length,
    0
  );
  const backlogOther = Math.max(0, activeOrders.length - backlogClaypots);

  const burners = Math.max(1, snapshot.settings.claypotBurners);
  const hasCartClaypot = cartItems.some((ci) => ci.menuItem.category === 'com_nieu');
  const dishPrep =
    cartItems.length > 0
      ? Math.max(...cartItems.map((ci) => ci.menuItem.prepMinutes))
      : 4;

  const backlogDelay =
    Math.ceil((backlogClaypots * 5) / burners) + backlogOther * 2;

  let brbDelay = 0;
  let reasonNote = `${activeOrders.length} active ticket(s) • ${burners} claypot burners`;

  if (snapshot.brb.active) {
    if (snapshot.brb.awaitingReturnConfirmation) {
      brbDelay = 6;
      reasonNote = 'Owner returning from BRB — awaiting confirmation';
    } else if (snapshot.brb.endsAt) {
      brbDelay = Math.max(1, Math.ceil((snapshot.brb.endsAt - nowMs) / 60_000));
      reasonNote = `Owner BRB (~${brbDelay}m left) + ${activeOrders.length} active ticket(s)`;
    }
  }

  const claypotQueueExtra = hasCartClaypot && backlogClaypots >= burners ? 4 : 0;
  const minMinutes = Math.max(3, dishPrep + backlogDelay + brbDelay + claypotQueueExtra);
  const maxMinutes = minMinutes + 4;

  return {
    minMinutes,
    maxMinutes,
    label: `${minMinutes}–${maxMinutes} min`,
    reasonNote,
  };
}

function getBrowserStorage(): OrderStorageAdapter | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export function createOrderService(storageAdapter?: OrderStorageAdapter | null) {
  const storage = storageAdapter === undefined ? getBrowserStorage() : storageAdapter;
  let memorySnapshot: LiveServiceSnapshot = createDefaultLiveSnapshot();
  const listeners = new Set<(snap: LiveServiceSnapshot) => void>();

  let channel: BroadcastChannel | null = null;
  if (
    typeof window !== 'undefined' &&
    typeof BroadcastChannel !== 'undefined' &&
    storageAdapter === undefined
  ) {
    try {
      channel = new BroadcastChannel(LIVE_CHANNEL_NAME);
      channel.onmessage = () => {
        notifyListeners();
      };
    } catch {
      channel = null;
    }
  }

  const readSnapshot = (): LiveServiceSnapshot => {
    if (storage) {
      try {
        const raw = storage.getItem(LIVE_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as LiveServiceSnapshot;
          if (parsed && Array.isArray(parsed.orders) && parsed.settings && parsed.brb) {
            return parsed;
          }
        }
      } catch {
        // fall through to seed
      }
      const seeded = createDefaultLiveSnapshot();
      storage.setItem(LIVE_STORAGE_KEY, JSON.stringify(seeded));
      return seeded;
    }
    return memorySnapshot;
  };

  const writeSnapshot = (next: LiveServiceSnapshot) => {
    memorySnapshot = next;
    if (storage) {
      try {
        storage.setItem(LIVE_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
    }
    channel?.postMessage({ revision: next.revision });
    notifyListeners(next);
  };

  function notifyListeners(snap?: LiveServiceSnapshot) {
    const current = snap ?? readSnapshot();
    listeners.forEach((cb) => cb(current));
  }

  if (typeof window !== 'undefined' && storageAdapter === undefined) {
    window.addEventListener('storage', (ev) => {
      if (ev.key === LIVE_STORAGE_KEY) {
        notifyListeners();
      }
    });
  }

  return {
    getSnapshot(): LiveServiceSnapshot {
      return readSnapshot();
    },

    subscribe(cb: (snap: LiveServiceSnapshot) => void): () => void {
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },

    findOrderByRequestId(clientRequestId: string): LiveOrder | null {
      const snap = readSnapshot();
      return snap.orders.find((o) => o.clientRequestId === clientRequestId) ?? null;
    },

    findOrderByTicketNumber(ticketNumber: number): LiveOrder | null {
      const snap = readSnapshot();
      return snap.orders.find((o) => o.ticketNumber === ticketNumber) ?? null;
    },

    submitLiveOrder(input: SubmitLiveOrderInput, nowMs = Date.now()): SubmitOrderResult {
      if (input.isOffline) {
        return {
          status: 'network_pending',
          clientRequestId: input.clientRequestId,
          message: 'Connection lost before reaching kitchen. Cart retained — retry on reconnect.',
        };
      }

      const current = readSnapshot();

      // Idempotency check: retrying or double-submitting returns the existing ticket
      const existing = current.orders.find(
        (o) => o.clientRequestId === input.clientRequestId
      );
      if (existing) {
        return {
          status: 'ok',
          order: existing,
          deduplicated: true,
          snapshot: current,
        };
      }

      if (
        input.expectedRevision !== undefined &&
        input.expectedRevision !== current.revision
      ) {
        // Re-check stock below; only fail if stock/pause state changed against this cart
      }

      if (
        current.settings.ordersPaused ||
        (current.brb.active && current.brb.mode === 'pause_orders')
      ) {
        return {
          status: 'paused',
          message: 'Incoming pickup orders are temporarily paused while Anh catches up.',
          snapshot: current,
        };
      }

      const requirements = expandCartStockRequirements(input.items);
      const shortages: Array<{
        dishId: string;
        dishName: string;
        requested: number;
        available: number;
      }> = [];

      for (const [dishId, req] of requirements.entries()) {
        const available = current.settings.portionStock[dishId] ?? 0;
        if (available < req.qty) {
          shortages.push({
            dishId,
            dishName: req.dishName,
            requested: req.qty,
            available,
          });
        }
      }

      if (shortages.length > 0) {
        return {
          status: 'out_of_stock',
          message: `${shortages[0].dishName} no longer has enough portions (${shortages[0].available} left).`,
          shortages,
          snapshot: current,
        };
      }

      // Atomically reserve stock + create ticket
      const nextStock = { ...current.settings.portionStock };
      for (const [dishId, req] of requirements.entries()) {
        nextStock[dishId] = Math.max(0, (nextStock[dishId] ?? 0) - req.qty);
      }

      const declaredAllergensSet = new Set<AllergenId>();
      const allergyNotes: string[] = [];
      const flaggedItems: FlaggedAllergyItem[] = [];
      let needsAllergyReview = false;

      for (const ci of input.items) {
        if (ci.modifiers.allergyAlert || ci.modifiers.declaredAllergens.length > 0) {
          needsAllergyReview = true;
          ci.modifiers.declaredAllergens.forEach((a) => declaredAllergensSet.add(a));
          if (ci.modifiers.allergyNote?.trim()) {
            allergyNotes.push(ci.modifiers.allergyNote.trim());
          }
          flaggedItems.push({
            itemName: ci.menuItem.nameEn,
            ingredients: ci.menuItem.allergyInfo.ingredients,
            sauces: ci.menuItem.allergyInfo.sauces,
            sharedEquipmentNote: ci.menuItem.allergyInfo.sharedEquipmentNote,
          });
        }
      }

      const windowEst = estimatePickupWindow(current, input.items, nowMs);
      const total = Number(
        input.items
          .reduce((sum, ci) => sum + ci.menuItem.price * ci.quantity, 0)
          .toFixed(2)
      );

      const newOrder: LiveOrder = {
        id: `live-${nowMs}-${current.ticketSeq}`,
        clientRequestId: input.clientRequestId,
        ticketNumber: current.ticketSeq,
        customerName: input.customerName.trim() || 'Phoenix Guest',
        pickupNote: input.pickupNote?.trim() || undefined,
        items: input.items,
        total,
        paymentMethod: 'Pay at pickup',
        paymentStatus: 'unpaid',
        kitchenStatus: needsAllergyReview ? 'awaiting_allergy_review' : 'new',
        createdAt: nowMs,
        estimatedWaitMin: windowEst.maxMinutes,
        pickupWindowText: `${windowEst.label} • Pay at pickup`,
        placedDuringBrb: current.brb.active,
        allergyReview: needsAllergyReview
          ? {
              status: 'pending',
              allergens: Array.from(declaredAllergensSet),
              guestNote: allergyNotes.join('; ') || undefined,
              flaggedItems,
            }
          : undefined,
      };

      const nextSnapshot: LiveServiceSnapshot = {
        ...current,
        revision: current.revision + 1,
        ticketSeq: current.ticketSeq + 1,
        orders: [newOrder, ...current.orders],
        settings: {
          ...current.settings,
          portionStock: nextStock,
        },
      };

      writeSnapshot(nextSnapshot);

      // Simulates losing connection AFTER server accepted and saved the order
      if (input.simulateNetworkDropAfterAccept) {
        return {
          status: 'network_pending',
          clientRequestId: input.clientRequestId,
          message:
            'Connection dropped while waiting for receipt. Your cart is kept — tap Reconnect & Retry to recover your ticket without duplicating it.',
        };
      }

      return {
        status: 'ok',
        order: newOrder,
        deduplicated: false,
        snapshot: nextSnapshot,
      };
    },

    updateKitchenStatus(orderId: string, nextStatus: KitchenOrderStatus) {
      const current = readSnapshot();
      const next: LiveServiceSnapshot = {
        ...current,
        revision: current.revision + 1,
        orders: current.orders.map((ord) =>
          ord.id === orderId ? { ...ord, kitchenStatus: nextStatus } : ord
        ),
      };
      writeSnapshot(next);
      return next;
    },

    updatePaymentStatus(orderId: string, paymentStatus: PaymentStatus) {
      const current = readSnapshot();
      const next: LiveServiceSnapshot = {
        ...current,
        revision: current.revision + 1,
        orders: current.orders.map((ord) =>
          ord.id === orderId ? { ...ord, paymentStatus } : ord
        ),
      };
      writeSnapshot(next);
      return next;
    },

    reviewAllergyOrder(
      orderId: string,
      decision: 'accepted' | 'declined',
      kitchenNote?: string,
      nowMs = Date.now()
    ) {
      const current = readSnapshot();
      const next: LiveServiceSnapshot = {
        ...current,
        revision: current.revision + 1,
        orders: current.orders.map((ord) => {
          if (ord.id !== orderId) return ord;
          return {
            ...ord,
            kitchenStatus: decision === 'accepted' ? 'new' : 'declined',
            allergyReview: ord.allergyReview
              ? {
                  ...ord.allergyReview,
                  status: decision,
                  kitchenNote: kitchenNote?.trim() || undefined,
                  reviewedAt: nowMs,
                }
              : undefined,
          };
        }),
      };
      writeSnapshot(next);
      return next;
    },

    deleteOrder(orderId: string) {
      const current = readSnapshot();
      const next: LiveServiceSnapshot = {
        ...current,
        revision: current.revision + 1,
        orders: current.orders.filter((ord) => ord.id !== orderId),
      };
      writeSnapshot(next);
      return next;
    },

    setDishStock(dishId: string, count: number) {
      const current = readSnapshot();
      const clamped = Math.max(0, Math.min(99, Math.round(count)));
      const next: LiveServiceSnapshot = {
        ...current,
        revision: current.revision + 1,
        settings: {
          ...current.settings,
          portionStock: {
            ...current.settings.portionStock,
            [dishId]: clamped,
          },
        },
      };
      writeSnapshot(next);
      return next;
    },

    toggleFeaturedDish(dishId: string) {
      const current = readSnapshot();
      const exists = current.settings.featuredDishIds.includes(dishId);
      const featuredDishIds = exists
        ? current.settings.featuredDishIds.filter((id) => id !== dishId)
        : [...current.settings.featuredDishIds, dishId];
      const next: LiveServiceSnapshot = {
        ...current,
        revision: current.revision + 1,
        settings: {
          ...current.settings,
          featuredDishIds,
        },
      };
      writeSnapshot(next);
      return next;
    },

    setOrdersPaused(ordersPaused: boolean) {
      const current = readSnapshot();
      const next: LiveServiceSnapshot = {
        ...current,
        revision: current.revision + 1,
        settings: {
          ...current.settings,
          ordersPaused,
        },
      };
      writeSnapshot(next);
      return next;
    },

    setOrderingDestination(orderingDestination: OrderingDestination) {
      const current = readSnapshot();
      const next: LiveServiceSnapshot = {
        ...current,
        revision: current.revision + 1,
        settings: {
          ...current.settings,
          orderingDestination,
        },
      };
      writeSnapshot(next);
      return next;
    },

    updateLiveBrb(nextBrb: LiveBrbState) {
      const current = readSnapshot();
      const next: LiveServiceSnapshot = {
        ...current,
        revision: current.revision + 1,
        brb: nextBrb,
      };
      writeSnapshot(next);
      return next;
    },

    tickLiveBrb(nowMs = Date.now()): LiveServiceSnapshot {
      const current = readSnapshot();
      if (
        current.brb.active &&
        current.brb.endsAt !== null &&
        nowMs >= current.brb.endsAt &&
        !current.brb.awaitingReturnConfirmation
      ) {
        const next: LiveServiceSnapshot = {
          ...current,
          revision: current.revision + 1,
          brb: {
            ...current.brb,
            awaitingReturnConfirmation: true,
          },
        };
        writeSnapshot(next);
        return next;
      }
      return current;
    },

    confirmOwnerReturn() {
      const current = readSnapshot();
      const next: LiveServiceSnapshot = {
        ...current,
        revision: current.revision + 1,
        brb: {
          ...current.brb,
          active: false,
          endsAt: null,
          awaitingReturnConfirmation: false,
        },
      };
      writeSnapshot(next);
      return next;
    },
  };
}

export const liveOrderService = createOrderService();
