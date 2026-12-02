import React, { useMemo, useState } from 'react';
import { Clock, HelpCircle, Plus, ReceiptText, ShoppingBag, Sparkles } from 'lucide-react';
import { MENU_CATEGORY_LABELS, MENU_ITEMS } from '../../data/menuData.ts';
import { estimatePickupWindow, type SubmitOrderResult } from '../../services/orderService.ts';
import type {
  CartItem,
  LiveBrbState,
  LiveOrder,
  LiveServiceSnapshot,
  MenuCategory,
  MenuItem,
  OrderModifiers,
  OrderingDestination,
  WeatherState,
} from '../../types/index.ts';
import { BrbBanner } from './BrbBanner.tsx';
import { CartFaqDrawer } from './CartFaqDrawer.tsx';
import { ItemModifierModal } from './ItemModifierModal.tsx';
import { TicketTrackerModal } from './TicketTrackerModal.tsx';

interface KioskViewProps {
  snapshot: LiveServiceSnapshot;
  weather: WeatherState;
  cart: CartItem[];
  customerKioskOnly: boolean;
  isOffline: boolean;
  pendingRequestId: string | null;
  submitError: string | null;
  activeTicket: LiveOrder | null;
  simulateDropAfterAccept?: boolean;
  onToggleSimulateDrop?: (next: boolean) => void;
  onUpdateBrb: (next: LiveBrbState) => void;
  onConfirmReturn: () => void;
  onChangeDestination: (dest: OrderingDestination) => void;
  onAddToCart: (item: MenuItem, quantity: number, modifiers: OrderModifiers) => void;
  onRemoveCartItem: (cartItemId: string) => void;
  onSubmitOrder: (payload: { customerName: string; pickupNote: string }) => SubmitOrderResult;
  onRetryPending: () => void;
}

const CATEGORY_TABS: Array<{ id: 'featured' | 'all' | MenuCategory; label: string }> = [
  { id: 'featured', label: "Today's Available" },
  { id: 'all', label: 'Full Menu' },
  { id: 'banh_mi', label: 'Bánh Mì' },
  { id: 'com_nieu', label: 'Cơm Niêu' },
  { id: 'favorites', label: 'Phoenix Favorites' },
  { id: 'refreshers', label: 'Drinks & Combos' },
];

export const KioskView: React.FC<KioskViewProps> = ({
  snapshot,
  weather,
  cart,
  customerKioskOnly,
  isOffline,
  pendingRequestId,
  submitError,
  activeTicket,
  simulateDropAfterAccept = false,
  onToggleSimulateDrop,
  onUpdateBrb,
  onConfirmReturn,
  onChangeDestination,
  onAddToCart,
  onRemoveCartItem,
  onSubmitOrder,
  onRetryPending,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<'featured' | 'all' | MenuCategory>('featured');
  const [activeItem, setActiveItem] = useState<MenuItem | null>(null);
  const [drawerMode, setDrawerMode] = useState<'cart' | 'faq' | null>(null);
  const [trackerOpen, setTrackerOpen] = useState(false);

  const pickupEstimate = useMemo(
    () => estimatePickupWindow(snapshot, cart),
    [snapshot, cart]
  );

  const visibleCategories: MenuCategory[] = useMemo(() => {
    if (selectedCategory !== 'all' && selectedCategory !== 'featured') {
      return [selectedCategory];
    }
    if (weather.regime === 'COOL_EVENING') {
      return ['com_nieu', 'banh_mi', 'favorites', 'refreshers'];
    }
    return ['banh_mi', 'favorites', 'com_nieu', 'refreshers'];
  }, [selectedCategory, weather.regime]);

  const totalCount = cart.reduce((sum, ci) => sum + ci.quantity, 0);
  const totalPrice = cart.reduce((sum, ci) => sum + ci.menuItem.price * ci.quantity, 0);

  const getStockForItem = (item: MenuItem): number => {
    if (item.isCombo) {
      return Math.min(
        snapshot.settings.portionStock['bm-bbq-pork'] ?? 0,
        snapshot.settings.portionStock['ref-ca-phe-sua-da'] ?? 0
      );
    }
    return snapshot.settings.portionStock[item.id] ?? 0;
  };

  return (
    <div className="space-y-5 pb-24 sm:pb-6">
      <BrbBanner
        brb={snapshot.brb}
        orderingDestination={snapshot.settings.orderingDestination}
        customerKioskOnly={customerKioskOnly}
        onUpdateBrb={onUpdateBrb}
        onConfirmReturn={onConfirmReturn}
        onChangeDestination={onChangeDestination}
      />

      {/* Pickup Window + Guest Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#2F5E45] bg-[#E6F0EA] px-3 py-1.5 rounded-full">
            <Clock className="w-3.5 h-3.5" />
            <span>Pickup window: {pickupEstimate.label}</span>
          </div>
          {weather.weatherAvailable && weather.tempF !== null && (
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5E463E] bg-[#F3EAE0] px-3 py-1.5 rounded-full">
              <Sparkles className="w-3.5 h-3.5 text-[#C24522]" />
              <span>{weather.tempF}°F Phoenix</span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 ml-auto">
          {activeTicket && (
            <button
              id="kiosk-my-ticket"
              type="button"
              onClick={() => setTrackerOpen(true)}
              className="min-h-[40px] flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#E6F0EA] border border-[#2F5E45]/30 text-xs font-bold text-[#2F5E45]"
            >
              <ReceiptText className="w-4 h-4" />
              <span>My Ticket #{activeTicket.ticketNumber}</span>
            </button>
          )}

          <button
            id="kiosk-open-faq"
            type="button"
            onClick={() => setDrawerMode('faq')}
            className="min-h-[40px] flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FFFDF9] border border-[#E5D9CC] text-xs font-bold text-[#241916]"
          >
            <HelpCircle className="w-4 h-4 text-[#C24522]" />
            <span>Ask AS</span>
          </button>

          <button
            id="kiosk-open-cart"
            type="button"
            onClick={() => setDrawerMode('cart')}
            className="min-h-[40px] flex items-center gap-2 px-4 py-2 rounded-xl bg-[#241916] text-[#FFFDF9] text-xs font-bold shadow-sm"
          >
            <ShoppingBag className="w-4 h-4 text-[#F4A261]" />
            <span>
              Bag ({totalCount}) {totalCount > 0 ? `• $${totalPrice.toFixed(2)}` : ''}
            </span>
          </button>
        </div>
      </div>

      {/* Category Filter Pills */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {CATEGORY_TABS.map((cat) => {
          const active = selectedCategory === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.id)}
              className={`shrink-0 min-h-[38px] px-4 py-1.5 rounded-full text-xs sm:text-sm font-bold transition-colors ${
                active
                  ? 'bg-[#C24522] text-[#FFFDF9] shadow-sm'
                  : 'bg-[#F3EAE0] text-[#5E463E] hover:text-[#241916]'
              }`}
            >
              {cat.label}
            </button>
          );
        })}
      </div>

      {/* Menu Sections */}
      <div className="space-y-7">
        {visibleCategories.map((cat) => {
          const items = MENU_ITEMS.filter((m) => {
            if (m.category !== cat) return false;
            if (selectedCategory === 'featured') {
              return snapshot.settings.featuredDishIds.includes(m.id);
            }
            return true;
          });
          if (items.length === 0) return null;
          const meta = MENU_CATEGORY_LABELS[cat];

          return (
            <section key={cat} className="space-y-3">
              <div>
                <h2 className="text-xl font-display font-bold text-[#241916]">{meta.title}</h2>
                <p className="text-xs text-[#5E463E]">{meta.subtitle}</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {items.map((item) => {
                  const stockLeft = getStockForItem(item);
                  const soldOut = stockLeft <= 0;

                  return (
                    <div
                      key={item.id}
                      className={`bg-[#FFFDF9] border rounded-2xl p-4 flex flex-col justify-between gap-3 shadow-sm transition-all ${
                        soldOut
                          ? 'border-[#E5D9CC] opacity-75'
                          : 'border-[#E5D9CC] hover:border-[#C24522]/55'
                      }`}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-xs font-bold text-[#C24522]">{item.nameVi}</div>
                            <h3 className="text-base font-display font-bold text-[#241916]">
                              {item.nameEn}
                            </h3>
                          </div>
                          <span className="text-base font-extrabold text-[#241916] shrink-0 tabular-nums">
                            ${item.price.toFixed(2)}
                          </span>
                        </div>
                        <p className="text-xs text-[#5E463E] leading-relaxed">{item.description}</p>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {soldOut ? (
                            <span className="px-2 py-0.5 rounded-full bg-[#FCE8E6] text-[#A23618] text-[10px] font-extrabold">
                              Sold out
                            </span>
                          ) : stockLeft <= 3 ? (
                            <span className="px-2 py-0.5 rounded-full bg-[#FEF3DC] text-[#9A5714] text-[10px] font-extrabold">
                              Only {stockLeft} left
                            </span>
                          ) : null}

                          {item.tags.map((tag) => (
                            <span
                              key={tag}
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                tag === 'Vegan Option'
                                  ? 'bg-[#E6F0EA] text-[#2F5E45]'
                                  : 'bg-[#F3EAE0] text-[#5E463E]'
                              }`}
                            >
                              {tag}
                            </span>
                          ))}
                        </div>

                        <button
                          id={`add-item-${item.id}`}
                          type="button"
                          disabled={soldOut}
                          onClick={() => setActiveItem(item)}
                          className="shrink-0 min-h-[38px] flex items-center gap-1 px-3.5 py-2 rounded-xl bg-[#F3EAE0] hover:bg-[#C24522] hover:text-[#FFFDF9] disabled:bg-[#E5D9CC] disabled:text-[#5E463E] text-[#241916] text-xs font-bold transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{soldOut ? 'Sold Out' : 'Select'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>

      {/* Mobile Floating Bag CTA */}
      {totalCount > 0 && (
        <div className="fixed bottom-20 left-4 right-4 sm:hidden z-30">
          <button
            type="button"
            onClick={() => setDrawerMode('cart')}
            className="w-full min-h-[48px] py-3.5 px-5 rounded-2xl bg-[#241916] text-[#FFFDF9] font-bold text-sm shadow-xl flex items-center justify-between"
          >
            <span className="flex items-center gap-2">
              <ShoppingBag className="w-4 h-4 text-[#F4A261]" />
              View Bag ({totalCount}) • {pickupEstimate.label}
            </span>
            <span className="tabular-nums">${totalPrice.toFixed(2)} →</span>
          </button>
        </div>
      )}

      <ItemModifierModal
        key={activeItem?.id ?? 'none'}
        item={activeItem}
        portionStock={snapshot.settings.portionStock}
        onClose={() => setActiveItem(null)}
        onAdd={(item, quantity, modifiers) => {
          onAddToCart(item, quantity, modifiers);
          setActiveItem(null);
        }}
      />

      <CartFaqDrawer
        mode={drawerMode}
        cart={cart}
        pickupWindowLabel={pickupEstimate.label}
        pickupWindowReason={pickupEstimate.reasonNote}
        ordersPaused={
          snapshot.settings.ordersPaused ||
          (snapshot.brb.active && snapshot.brb.mode === 'pause_orders')
        }
        isOffline={isOffline}
        pendingRequestId={pendingRequestId}
        submitError={submitError}
        activeTicket={activeTicket}
        allowNetworkTestToggle={!customerKioskOnly}
        simulateDropAfterAccept={simulateDropAfterAccept}
        onToggleSimulateDrop={onToggleSimulateDrop}
        onClose={() => setDrawerMode(null)}
        onRemoveCartItem={onRemoveCartItem}
        onSubmitOrder={onSubmitOrder}
        onRetryPending={onRetryPending}
        onOpenTicketTracker={() => {
          setDrawerMode(null);
          setTrackerOpen(true);
        }}
      />

      <TicketTrackerModal
        open={trackerOpen}
        order={activeTicket}
        onClose={() => setTrackerOpen(false)}
      />
    </div>
  );
};
