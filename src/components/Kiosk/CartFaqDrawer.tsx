import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  HelpCircle,
  RefreshCw,
  ShoppingBag,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react';
import { KIOSK_FAQS } from '../../data/menuData.ts';
import type { SubmitOrderResult } from '../../services/orderService.ts';
import type { CartItem, LiveOrder } from '../../types/index.ts';

interface CartFaqDrawerProps {
  mode: 'cart' | 'faq' | null;
  cart: CartItem[];
  pickupWindowLabel: string;
  pickupWindowReason: string;
  ordersPaused: boolean;
  isOffline: boolean;
  pendingRequestId: string | null;
  submitError: string | null;
  activeTicket: LiveOrder | null;
  allowNetworkTestToggle?: boolean;
  simulateDropAfterAccept: boolean;
  onToggleSimulateDrop?: (next: boolean) => void;
  onClose: () => void;
  onRemoveCartItem: (cartItemId: string) => void;
  onSubmitOrder: (payload: {
    customerName: string;
    pickupNote: string;
  }) => SubmitOrderResult;
  onRetryPending: () => void;
  onOpenTicketTracker: () => void;
}

export const CartFaqDrawer: React.FC<CartFaqDrawerProps> = ({
  mode,
  cart,
  pickupWindowLabel,
  pickupWindowReason,
  ordersPaused,
  isOffline,
  pendingRequestId,
  submitError,
  activeTicket,
  allowNetworkTestToggle = false,
  simulateDropAfterAccept,
  onToggleSimulateDrop,
  onClose,
  onRemoveCartItem,
  onSubmitOrder,
  onRetryPending,
  onOpenTicketTracker,
}) => {
  const [customerName, setCustomerName] = useState('');
  const [pickupNote, setPickupNote] = useState('');
  const [openFaqId, setOpenFaqId] = useState<string>(KIOSK_FAQS[0].id);
  const [submitting, setSubmitting] = useState(false);
  const closeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!mode) return;
    closeRef.current?.focus();
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [mode, onClose]);

  if (!mode) return null;

  const subtotal = cart.reduce((sum, ci) => sum + ci.menuItem.price * ci.quantity, 0);

  const handleCheckout = (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0 || submitting) return;
    setSubmitting(true);
    onSubmitOrder({
      customerName: customerName.trim() || 'Phoenix Guest',
      pickupNote: pickupNote.trim(),
    });
    setSubmitting(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#241916]/60 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-heading"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg max-h-[90vh] overflow-y-auto bg-[#FAF5EE] rounded-t-3xl sm:rounded-3xl border border-[#E5D9CC] shadow-2xl p-5 sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 pb-4 border-b border-[#E5D9CC]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#C24522]/12 text-[#C24522] flex items-center justify-center">
              {mode === 'faq' ? <HelpCircle className="w-5 h-5" /> : <ShoppingBag className="w-5 h-5" />}
            </div>
            <div>
              <h3 id="drawer-heading" className="text-lg font-display font-bold text-[#241916]">
                {mode === 'faq' ? 'Ask AS restaurant' : 'Pickup Order Bag'}
              </h3>
              <p className="text-xs text-[#5E463E]">
                {mode === 'faq'
                  ? 'Menu & allergy info while Anh cooks'
                  : 'Pay at pickup • Live kitchen ticket'}
              </p>
            </div>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full bg-[#F3EAE0] text-[#5E463E] hover:text-[#241916]"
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
                  className="rounded-2xl bg-[#FFFDF9] border border-[#E5D9CC] overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaqId(isOpen ? '' : faq.id)}
                    className="w-full min-h-[44px] px-4 py-3 flex items-center justify-between gap-3 text-left"
                  >
                    <span className="text-sm font-bold text-[#241916]">{faq.question}</span>
                    {isOpen ? (
                      <ChevronUp className="w-4 h-4 text-[#C24522] shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-[#5E463E] shrink-0" />
                    )}
                  </button>
                  {isOpen && (
                    <div className="px-4 pb-3.5 text-xs sm:text-sm text-[#5E463E] whitespace-pre-line leading-relaxed border-t border-[#E5D9CC] pt-2.5">
                      {faq.answer}
                      {faq.tip && (
                        <div className="mt-2.5 px-3 py-2 rounded-xl bg-[#E6F0EA] text-[#2F5E45] font-semibold text-xs">
                          {faq.tip}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : activeTicket && cart.length === 0 ? (
          <div className="mt-5 text-center space-y-4">
            <div className="w-14 h-14 mx-auto rounded-full bg-[#E6F0EA] text-[#2F5E45] flex items-center justify-center">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <div>
              <div className="text-xs font-bold uppercase tracking-widest text-[#2F5E45]">
                {activeTicket.kitchenStatus === 'awaiting_allergy_review'
                  ? 'Awaiting Kitchen Allergy Review'
                  : 'Order Sent to Kitchen'}
              </div>
              <h4 className="text-2xl font-display font-bold text-[#241916] mt-1">
                Ticket #{activeTicket.ticketNumber}
              </h4>
              <p className="text-sm text-[#5E463E] mt-1">
                Thanks, <strong className="text-[#241916]">{activeTicket.customerName}</strong>!{' '}
                {activeTicket.pickupWindowText}
              </p>
            </div>

            {activeTicket.kitchenStatus === 'awaiting_allergy_review' && (
              <div className="rounded-2xl bg-[#FEF3DC] border border-[#F4A261]/60 p-3.5 text-left text-xs text-[#9A5714]">
                <strong>Allergy Review Pending:</strong> Anh is checking ingredients, sauces, and
                shared equipment before confirming your ticket. Track status anytime in{' '}
                <strong>My Ticket</strong>.
              </div>
            )}

            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 min-h-[44px] py-2.5 px-4 rounded-xl bg-[#F3EAE0] text-[#241916] font-bold text-sm"
              >
                Back to Menu
              </button>
              <button
                type="button"
                onClick={onOpenTicketTracker}
                className="flex-1 min-h-[44px] py-2.5 px-4 rounded-xl bg-[#2F5E45] text-[#FFFDF9] font-bold text-sm"
              >
                Track My Ticket
              </button>
            </div>
          </div>
        ) : cart.length === 0 ? (
          <div className="py-10 text-center text-sm text-[#5E463E]">
            Your bag is empty. Add a Bánh Mì, Cơm Niêu, or Iced Coffee to begin.
          </div>
        ) : (
          <form onSubmit={handleCheckout} className="mt-4 space-y-4">
            {/* Pickup Window Shown BEFORE Checkout */}
            <div className="rounded-2xl bg-[#E6F0EA] border border-[#2F5E45]/25 px-3.5 py-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs text-[#2F5E45]">
                <Clock className="w-4 h-4 shrink-0" />
                <div>
                  <div className="font-bold">Estimated pickup: {pickupWindowLabel}</div>
                  <div className="text-[11px]">{pickupWindowReason}</div>
                </div>
              </div>
              <span className="px-2 py-0.5 rounded-full bg-white text-[#2F5E45] text-[10px] font-extrabold shrink-0">
                Pay at pickup
              </span>
            </div>

            {ordersPaused && (
              <div className="rounded-2xl bg-[#FCE8E6] border border-[#C24522]/40 p-3 text-xs text-[#A23618] font-semibold">
                Incoming orders are temporarily paused by the kitchen. Your bag is saved.
              </div>
            )}

            {(isOffline || pendingRequestId) && (
              <div className="rounded-2xl bg-[#FEF3DC] border border-[#F4A261]/70 p-3.5 space-y-2 text-xs text-[#9A5714]">
                <div className="flex items-center gap-2 font-bold">
                  <WifiOff className="w-4 h-4 shrink-0" />
                  <span>Confirmation pending — connection lost</span>
                </div>
                <p>
                  Your cart is preserved. Tap Reconnect &amp; Retry once online to recover your
                  ticket without creating a duplicate order.
                </p>
                {pendingRequestId && (
                  <button
                    id="kiosk-retry-pending"
                    type="button"
                    onClick={onRetryPending}
                    className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#241916] text-[#FFFDF9] font-bold"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Reconnect &amp; Retry</span>
                  </button>
                )}
              </div>
            )}

            {submitError && !pendingRequestId && (
              <div className="rounded-2xl bg-[#FCE8E6] border border-[#C24522]/40 p-3 text-xs text-[#A23618] flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{submitError}</span>
              </div>
            )}

            {/* Cart Items */}
            <div className="space-y-2.5 max-h-52 overflow-y-auto pr-1">
              {cart.map((ci) => {
                const badges: string[] = [];
                if (ci.modifiers.noCilantro) badges.push('NO CILANTRO');
                if (ci.modifiers.noPateSwapGarlicMayo) badges.push('NO PÂTÉ (GARLIC MAYO)');
                if (ci.modifiers.skipPeanutTopping) badges.push('SKIP PEANUT TOPPING');
                if (ci.modifiers.allergyAlert) badges.push('ALLERGY REVIEW');
                if (ci.modifiers.extraCrispyRiceCrust) badges.push('EXTRA CRISPY CRUST');
                if (ci.menuItem.supportsSpice && ci.modifiers.spiceLevel !== 'Mild') {
                  badges.push(ci.modifiers.spiceLevel.toUpperCase());
                }

                return (
                  <div
                    key={ci.cartItemId}
                    className="rounded-2xl bg-[#FFFDF9] border border-[#E5D9CC] p-3 flex items-start justify-between gap-2"
                  >
                    <div className="space-y-1">
                      <div className="text-sm font-bold text-[#241916]">
                        {ci.quantity}× {ci.menuItem.nameEn}
                      </div>
                      {badges.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {badges.map((b) => (
                            <span
                              key={b}
                              className="px-2 py-0.5 rounded-md bg-[#C24522]/12 text-[#A23618] text-[10px] font-extrabold"
                            >
                              {b}
                            </span>
                          ))}
                        </div>
                      )}
                      {ci.modifiers.note && (
                        <div className="text-[11px] italic text-[#5E463E]">
                          Note: {ci.modifiers.note}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-sm font-bold text-[#241916] tabular-nums">
                        ${(ci.menuItem.price * ci.quantity).toFixed(2)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onRemoveCartItem(ci.cartItemId)}
                        className="p-2 rounded-lg text-[#5E463E] hover:text-[#C24522] hover:bg-[#F3EAE0]"
                        aria-label={`Remove ${ci.menuItem.nameEn}`}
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
                  className="block text-xs font-bold text-[#5E463E] mb-1"
                >
                  Your Name
                </label>
                <input
                  id="kiosk-customer-name"
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="e.g., Maya or Alex"
                  className="w-full px-3 py-2 rounded-xl bg-[#FFFDF9] border border-[#E5D9CC] text-sm"
                />
              </div>
              <div>
                <label
                  htmlFor="kiosk-pickup-note"
                  className="block text-xs font-bold text-[#5E463E] mb-1"
                >
                  Pickup Note (Optional)
                </label>
                <input
                  id="kiosk-pickup-note"
                  type="text"
                  value={pickupNote}
                  onChange={(e) => setPickupNote(e.target.value)}
                  placeholder="Shaded table / car pickup"
                  className="w-full px-3 py-2 rounded-xl bg-[#FFFDF9] border border-[#E5D9CC] text-sm"
                />
              </div>
            </div>

            {allowNetworkTestToggle && onToggleSimulateDrop && (
              <label className="flex items-center gap-2 text-xs text-[#5E463E] cursor-pointer">
                <input
                  type="checkbox"
                  checked={simulateDropAfterAccept}
                  onChange={(e) => onToggleSimulateDrop(e.target.checked)}
                />
                <span>QA Test: Simulate connection drop right after kitchen accepts</span>
              </label>
            )}

            <button
              id="kiosk-submit-order"
              type="submit"
              disabled={ordersPaused || submitting}
              className="w-full min-h-[48px] py-3.5 px-5 rounded-2xl bg-[#C24522] hover:bg-[#A23618] disabled:bg-[#E5D9CC] disabled:text-[#5E463E] text-[#FFFDF9] font-extrabold text-sm shadow-sm transition-colors"
            >
              Place Pickup Order (Pay at Pickup) • ${subtotal.toFixed(2)}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
