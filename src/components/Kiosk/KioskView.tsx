import React, { useMemo, useState } from 'react';
import { HelpCircle, Plus, ShoppingBag, Sparkles } from 'lucide-react';
import { MENU_CATEGORY_LABELS, MENU_ITEMS } from '../../data/menuData';
import type {
  BrbState,
  CartItem,
  KitchenOrder,
  MenuCategory,
  MenuItem,
  OrderModifiers,
  WeatherState,
} from '../../types';
import { BrbBanner } from './BrbBanner';
import { CartFaqDrawer } from './CartFaqDrawer';
import { ItemModifierModal } from './ItemModifierModal';

interface KioskViewProps {
  brb: BrbState;
  weather: WeatherState;
  cart: CartItem[];
  customerKioskOnly: boolean;
  lastSubmittedOrder: KitchenOrder | null;
  onUpdateBrb: (next: BrbState) => void;
  onAddToCart: (item: MenuItem, quantity: number, modifiers: OrderModifiers) => void;
  onRemoveCartItem: (cartItemId: string) => void;
  onPlaceOrder: (payload: {
    customerName: string;
    pickupNote: string;
    paymentMethod: 'Apple Pay' | 'Square Pay' | 'At Counter';
  }) => void;
  onGoToKitchen: () => void;
}

const CATEGORY_TABS: Array<{ id: 'all' | MenuCategory; label: string }> = [
  { id: 'all', label: 'All Menu' },
  { id: 'banh_mi', label: 'Bánh Mì' },
  { id: 'com_nieu', label: 'Cơm Niêu' },
  { id: 'favorites', label: 'Phoenix Favorites' },
  { id: 'refreshers', label: 'Drinks & Combos' },
];

export const KioskView: React.FC<KioskViewProps> = ({
  brb,
  weather,
  cart,
  customerKioskOnly,
  lastSubmittedOrder,
  onUpdateBrb,
  onAddToCart,
  onRemoveCartItem,
  onPlaceOrder,
  onGoToKitchen,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<'all' | MenuCategory>('all');
  const [activeItem, setActiveItem] = useState<MenuItem | null>(null);
  const [drawerMode, setDrawerMode] = useState<'cart' | 'faq' | null>(null);

  const visibleCategories: MenuCategory[] = useMemo(() => {
    if (selectedCategory !== 'all') return [selectedCategory];
    if (weather.regime === 'COOL_EVENING') {
      return ['com_nieu', 'banh_mi', 'favorites', 'refreshers'];
    }
    return ['banh_mi', 'favorites', 'com_nieu', 'refreshers'];
  }, [selectedCategory, weather.regime]);

  const totalCount = cart.reduce((sum, ci) => sum + ci.quantity, 0);
  const totalPrice = cart.reduce((sum, ci) => sum + ci.menuItem.price * ci.quantity, 0);

  return (
    <div className="space-y-5 pb-20 sm:pb-6">
      {/* BRB / QR Away Banner */}
      <BrbBanner
        brb={brb}
        customerKioskOnly={customerKioskOnly}
        onUpdateBrb={onUpdateBrb}
      />

      {/* Weather-smart Kiosk Header + FAQ / Bag actions */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#3D6B52] bg-[#E6F0EA] px-3 py-1.5 rounded-full">
          <Sparkles className="w-3.5 h-3.5" />
          <span>
            {weather.regime === 'COOL_EVENING'
              ? `Crisp ${weather.tempF}°F evening — Cơm Niêu featured at top!`
              : weather.regime === 'HOT_DESERT'
                ? `${weather.tempF}°F Heatwave — Iced Coffee & Bánh Mì top picks!`
                : `${weather.tempF}°F Phoenix — Freshly toasted & cooked to order`}
          </span>
        </div>

        <div className="flex items-center gap-2 ml-auto">
          <button
            id="kiosk-open-faq"
            type="button"
            onClick={() => setDrawerMode('faq')}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FFFDF9] border border-[#2B1E1A]/15 text-xs font-bold text-[#2B1E1A] hover:border-[#D95D39]/50 transition-colors"
          >
            <HelpCircle className="w-4 h-4 text-[#D95D39]" />
            <span>Ask AS restaurant</span>
          </button>

          <button
            id="kiosk-open-cart"
            type="button"
            onClick={() => setDrawerMode('cart')}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#2B1E1A] text-[#FFF8F0] text-xs font-bold shadow-sm hover:bg-[#3F2C26] transition-colors"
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
              className={`shrink-0 px-4 py-2 rounded-full text-xs sm:text-sm font-bold transition-all ${
                active
                  ? 'bg-[#D95D39] text-[#FFF8F0] shadow-sm'
                  : 'bg-[#F6EBDC] text-[#7A5C52] hover:text-[#2B1E1A]'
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
          const items = MENU_ITEMS.filter((m) => m.category === cat);
          const meta = MENU_CATEGORY_LABELS[cat];
          return (
            <section key={cat} className="space-y-3">
              <div>
                <h2 className="text-xl font-display font-bold text-[#2B1E1A]">{meta.title}</h2>
                <p className="text-xs text-[#7A5C52]">{meta.subtitle}</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {items.map((item) => (
                  <div
                    key={item.id}
                    className="group bg-[#FFFDF9] border border-[#2B1E1A]/10 hover:border-[#D95D39]/45 rounded-2xl p-4 flex flex-col justify-between gap-3 shadow-sm transition-all"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-xs font-bold text-[#D95D39]">{item.nameVi}</div>
                          <h3 className="text-base font-display font-bold text-[#2B1E1A]">
                            {item.nameEn}
                          </h3>
                        </div>
                        <span className="text-base font-extrabold text-[#2B1E1A] shrink-0">
                          ${item.price.toFixed(2)}
                        </span>
                      </div>

                      <p className="text-xs text-[#7A5C52] leading-relaxed">{item.description}</p>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <div className="flex flex-wrap gap-1">
                        {item.tags.map((tag) => (
                          <span
                            key={tag}
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              tag === 'Vegan Option'
                                ? 'bg-[#E6F0EA] text-[#3D6B52]'
                                : tag === 'Spicy'
                                  ? 'bg-[#D95D39]/15 text-[#B84725]'
                                  : tag === 'Hot Comfort'
                                    ? 'bg-[#F4A261]/25 text-[#8A4A18]'
                                    : 'bg-[#F6EBDC] text-[#7A5C52]'
                            }`}
                          >
                            {tag}
                          </span>
                        ))}
                      </div>

                      <button
                        id={`add-item-${item.id}`}
                        type="button"
                        onClick={() => setActiveItem(item)}
                        className="shrink-0 flex items-center gap-1 px-3.5 py-2 rounded-xl bg-[#F6EBDC] group-hover:bg-[#D95D39] text-[#2B1E1A] group-hover:text-[#FFF8F0] text-xs font-bold transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Customize</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          );
        })}
      </div>

      {/* Floating mobile bag button when items in cart */}
      {totalCount > 0 && (
        <div className="fixed bottom-20 left-4 right-4 sm:hidden z-30">
          <button
            type="button"
            onClick={() => setDrawerMode('cart')}
            className="w-full py-3.5 px-5 rounded-2xl bg-[#2B1E1A] text-[#FFF8F0] font-bold text-sm shadow-xl flex items-center justify-between"
          >
            <span className="flex items-center gap-2">
              <ShoppingBag className="w-4 h-4 text-[#F4A261]" />
              View Order ({totalCount})
            </span>
            <span>${totalPrice.toFixed(2)} →</span>
          </button>
        </div>
      )}

      {/* Modifier Modal */}
      <ItemModifierModal
        key={activeItem?.id ?? 'none'}
        item={activeItem}
        onClose={() => setActiveItem(null)}
        onAdd={(item, quantity, modifiers) => {
          onAddToCart(item, quantity, modifiers);
          setActiveItem(null);
        }}
      />

      {/* Cart / FAQ Drawer */}
      <CartFaqDrawer
        mode={drawerMode}
        cart={cart}
        lastSubmittedOrder={lastSubmittedOrder}
        onClose={() => setDrawerMode(null)}
        onRemoveCartItem={onRemoveCartItem}
        onPlaceOrder={onPlaceOrder}
        onGoToKitchen={() => {
          setDrawerMode(null);
          onGoToKitchen();
        }}
      />
    </div>
  );
};
