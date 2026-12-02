import React, { useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CreditCard,
  HelpCircle,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import { KIOSK_FAQS } from '../../data/menuData';
import { SHOP_CONFIG } from '../../config/shopConfig';
import type { CartItem, KitchenOrder } from '../../types';

interface CartFaqDrawerProps {
  mode: 'cart' | 'faq' | null;
  cart: CartItem[];
  lastSubmittedOrder: KitchenOrder | null;
  onClose: () => void;
  onRemoveCartItem: (cartItemId: string) => void;
  onPlaceOrder: (payload: {
    customerName: string;
    pickupNote: string;
    paymentMethod: 'Apple Pay' | 'Square Pay' | 'At Counter';
  }) => void;
  onGoToKitchen: () => void;
}

export const CartFaqDrawer: React.FC<CartFaqDrawerProps> = ({
  mode,
  cart,
  lastSubmittedOrder,
  onClose,
  onRemoveCartItem,
  onPlaceOrder,
  onGoToKitchen,
}) => {
  const [customerName, setCustomerName] = useState('');
  const [pickupNote, setPickupNote] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'Apple Pay' | 'Square Pay' | 'At Counter'>(
    'Apple Pay'
  );
  const [openFaqId, setOpenFaqId] = useState<string>(KIOSK_FAQS[0].id);

  if (!mode) return null;

  const subtotal = cart.reduce((sum, ci) => sum + ci.menuItem.price * ci.quantity, 0);

  const handleCheckout = (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) return;
    onPlaceOrder({
      customerName: customerName.trim() || 'Phoenix Guest',
      pickupNote: pickupNote.trim(),
      paymentMethod,
    });
    setCustomerName('');
    setPickupNote('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#2B1E1A]/55 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg max-h-[90vh] overflow-y-auto bg-[#FFF8F0] rounded-t-3xl sm:rounded-3xl border border-[#2B1E1A]/15 shadow-2xl p-5 sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 pb-4 border-b border-[#2B1E1A]/10">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#D95D39]/12 text-[#D95D39] flex items-center justify-center">
              {mode === 'faq' ? <HelpCircle className="w-5 h-5" /> : <ShoppingBag className="w-5 h-5" />}
            </div>
            <div>
              <h3 className="text-lg font-display font-bold text-[#2B1E1A]">
                {mode === 'faq' ? 'Ask AS restaurant' : 'Your Self-Order Bag'}
              </h3>
              <p className="text-xs text-[#7A5C52]">
                {mode === 'faq'
                  ? 'Quick answers while Anh is cooking'
                  : 'Instant ticket sent directly to kitchen'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full bg-[#F6EBDC] text-[#7A5C52] hover:text-[#2B1E1A]"
            aria-label="Close drawer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {mode === 'faq' ? (
          <div className="mt-4 space-y-2.5">
            {KIOSK_FAQS.map((faq) => {
              const isOpen = openFaqId === faq.id;
              return (
                <div
                  key={faq.id}
                  className="rounded-2xl bg-[#FFFDF9] border border-[#2B1E1A]/10 overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaqId(isOpen ? '' : faq.id)}
                    className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left"
                  >
                    <span className="text-sm font-bold text-[#2B1E1A]">{faq.question}</span>
                    {isOpen ? (
                      <ChevronUp className="w-4 h-4 text-[#D95D39] shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-[#7A5C52] shrink-0" />
                    )}
                  </button>
                  {isOpen && (
                    <div className="px-4 pb-3.5 text-xs sm:text-sm text-[#7A5C52] whitespace-pre-line leading-relaxed border-t border-[#2B1E1A]/5 pt-2.5">
                      {faq.answer}
                      {faq.tip && (
                        <div className="mt-2.5 px-3 py-2 rounded-xl bg-[#E6F0EA] text-[#3D6B52] font-semibold text-xs">
                          {faq.tip}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : lastSubmittedOrder && cart.length === 0 ? (
          <div className="mt-5 text-center space-y-4">
            <div className="w-14 h-14 mx-auto rounded-full bg-[#E6F0EA] text-[#3D6B52] flex items-center justify-center">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <div>
              <div className="text-xs font-bold uppercase tracking-widest text-[#3D6B52]">
                {lastSubmittedOrder.paymentMethod} Confirmed
              </div>
              <h4 className="text-2xl font-display font-bold text-[#2B1E1A] mt-1">
                Ticket #{lastSubmittedOrder.ticketNumber}
              </h4>
              <p className="text-sm text-[#7A5C52] mt-1">
                Thanks, <strong className="text-[#2B1E1A]">{lastSubmittedOrder.customerName}</strong>!
                Estimated prep: ~{lastSubmittedOrder.estimatedWaitMin} min.
              </p>
            </div>

            <div className="rounded-2xl bg-[#F6EBDC] p-3.5 text-left text-xs text-[#7A5C52] space-y-1">
              <div>
                <span className="font-bold text-[#2B1E1A]">Total Paid:</span> $
                {lastSubmittedOrder.total.toFixed(2)}
              </div>
              <div>
                <span className="font-bold text-[#2B1E1A]">Square Merchant Link:</span>{' '}
                <span className="underline break-all">{SHOP_CONFIG.paymentLinkPlaceholder}</span>
              </div>
            </div>

            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 py-2.5 px-4 rounded-xl bg-[#F6EBDC] text-[#2B1E1A] font-bold text-sm"
              >
                Order More
              </button>
              <button
                type="button"
                onClick={onGoToKitchen}
                className="flex-1 py-2.5 px-4 rounded-xl bg-[#3D6B52] text-[#FFF8F0] font-bold text-sm"
              >
                View Kitchen Queue
              </button>
            </div>
          </div>
        ) : cart.length === 0 ? (
          <div className="py-10 text-center text-sm text-[#7A5C52]">
            Your order bag is empty. Tap any Bánh Mì, Cơm Niêu, or Iced Coffee to begin!
          </div>
        ) : (
          <form onSubmit={handleCheckout} className="mt-4 space-y-4">
            <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
              {cart.map((ci) => {
                const modBadges: string[] = [];
                if (ci.modifiers.noCilantro) modBadges.push('NO CILANTRO');
                if (ci.modifiers.noPateSwapGarlicMayo) modBadges.push('NO PÂTÉ (GARLIC MAYO)');
                if (ci.modifiers.noPeanuts) modBadges.push('NO PEANUTS');
                if (ci.modifiers.extraCrispyRiceCrust) modBadges.push('EXTRA CRISPY CRUST');
                if (ci.menuItem.supportsSpice && ci.modifiers.spiceLevel !== 'Mild') {
                  modBadges.push(ci.modifiers.spiceLevel.toUpperCase());
                }

                return (
                  <div
                    key={ci.cartItemId}
                    className="rounded-2xl bg-[#FFFDF9] border border-[#2B1E1A]/10 p-3 flex items-start justify-between gap-2"
                  >
                    <div className="space-y-1">
                      <div className="text-sm font-bold text-[#2B1E1A]">
                        {ci.quantity}× {ci.menuItem.nameEn}
                      </div>
                      {modBadges.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {modBadges.map((b) => (
                            <span
                              key={b}
                              className="px-2 py-0.5 rounded-md bg-[#D95D39]/12 text-[#B84725] text-[10px] font-extrabold"
                            >
                              {b}
                            </span>
                          ))}
                        </div>
                      )}
                      {ci.modifiers.note && (
                        <div className="text-[11px] italic text-[#7A5C52]">
                          Note: {ci.modifiers.note}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-sm font-bold text-[#2B1E1A]">
                        ${(ci.menuItem.price * ci.quantity).toFixed(2)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onRemoveCartItem(ci.cartItemId)}
                        className="p-1.5 rounded-lg text-[#7A5C52] hover:text-[#D95D39] hover:bg-[#F6EBDC]"
                        aria-label="Remove item"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="kiosk-customer-name"
                  className="block text-xs font-bold text-[#7A5C52] mb-1"
                >
                  Your Name
                </label>
                <input
                  id="kiosk-customer-name"
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="e.g., Maya or Alex"
                  className="w-full px-3 py-2 rounded-xl bg-[#FFFDF9] border border-[#2B1E1A]/15 text-sm focus:outline-none focus:border-[#D95D39]"
                />
              </div>
              <div>
                <label
                  htmlFor="kiosk-pickup-note"
                  className="block text-xs font-bold text-[#7A5C52] mb-1"
                >
                  SMS / Pickup Note
                </label>
                <input
                  id="kiosk-pickup-note"
                  type="text"
                  value={pickupNote}
                  onChange={(e) => setPickupNote(e.target.value)}
                  placeholder="Waiting at shaded table"
                  className="w-full px-3 py-2 rounded-xl bg-[#FFFDF9] border border-[#2B1E1A]/15 text-sm focus:outline-none focus:border-[#D95D39]"
                />
              </div>
            </div>

            <div>
              <div className="text-xs font-bold text-[#7A5C52] mb-1.5 flex items-center gap-1.5">
                <CreditCard className="w-3.5 h-3.5 text-[#D95D39]" />
                <span>Payment (Simulated Checkout)</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(['Apple Pay', 'Square Pay', 'At Counter'] as const).map((method) => (
                  <button
                    key={method}
                    type="button"
                    onClick={() => setPaymentMethod(method)}
                    className={`py-2 px-2 rounded-xl text-xs font-bold border transition-all ${
                      paymentMethod === method
                        ? 'bg-[#2B1E1A] text-[#FFF8F0] border-[#2B1E1A]'
                        : 'bg-[#FFFDF9] text-[#2B1E1A] border-[#2B1E1A]/12'
                    }`}
                  >
                    {method}
                  </button>
                ))}
              </div>
            </div>

            <button
              id="kiosk-submit-order"
              type="submit"
              className="w-full py-3.5 px-5 rounded-2xl bg-[#D95D39] hover:bg-[#B84725] text-[#FFF8F0] font-extrabold text-sm shadow-md transition-all active:scale-[0.98]"
            >
              Send Order to Kitchen • ${subtotal.toFixed(2)}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
