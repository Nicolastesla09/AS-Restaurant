import React, { useEffect, useRef } from 'react';
import { BellRing, CheckCircle2, Clock, ShieldAlert, X, XCircle } from 'lucide-react';
import type { KitchenOrderStatus, LiveOrder } from '../../types/index.ts';

interface TicketTrackerModalProps {
  open: boolean;
  order: LiveOrder | null;
  onClose: () => void;
}

const STATUS_DISPLAY: Record<
  KitchenOrderStatus,
  { title: string; badge: string; tone: string }
> = {
  awaiting_allergy_review: {
    title: 'Awaiting Kitchen Allergy Review',
    badge: 'Pending Review',
    tone: 'bg-[#FEF3DC] text-[#9A5714] border-[#F4A261]/60',
  },
  new: {
    title: 'Ticket Received by Kitchen',
    badge: 'Accepted',
    tone: 'bg-[#F3EAE0] text-[#241916] border-[#E5D9CC]',
  },
  cooking: {
    title: 'Cooking / Toasting Now',
    badge: 'In Progress',
    tone: 'bg-[#FEF3DC] text-[#9A5714] border-[#F4A261]/60',
  },
  ready: {
    title: 'Ready for Pickup at Counter!',
    badge: 'Ready',
    tone: 'bg-[#E6F0EA] text-[#2F5E45] border-[#2F5E45]/40',
  },
  picked_up: {
    title: 'Picked Up — Enjoy!',
    badge: 'Completed',
    tone: 'bg-[#E6F0EA] text-[#2F5E45] border-[#2F5E45]/40',
  },
  declined: {
    title: 'Unable to Accommodate Allergy Safely',
    badge: 'Declined',
    tone: 'bg-[#FCE8E6] text-[#A23618] border-[#C24522]/40',
  },
};

export const TicketTrackerModal: React.FC<TicketTrackerModalProps> = ({
  open,
  order,
  onClose,
}) => {
  const closeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#241916]/60 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ticket-tracker-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md max-h-[90vh] overflow-y-auto bg-[#FAF5EE] rounded-t-3xl sm:rounded-3xl border border-[#E5D9CC] shadow-2xl p-5 sm:p-6 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-[#C24522]">
              Live Pickup Ticket
            </div>
            <h3
              id="ticket-tracker-title"
              className="text-xl font-display font-bold text-[#241916]"
            >
              {order ? `Ticket #${order.ticketNumber}` : 'No Active Ticket'}
            </h3>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full bg-[#F3EAE0] text-[#5E463E]"
            aria-label="Close ticket status"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!order ? (
          <div className="py-8 text-center text-sm text-[#5E463E]">
            Place a pickup order to track its live kitchen status right here.
          </div>
        ) : (
          <div className="space-y-3.5">
            <div className={`rounded-2xl border p-4 space-y-2 ${STATUS_DISPLAY[order.kitchenStatus].tone}`}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wider">
                  {STATUS_DISPLAY[order.kitchenStatus].badge}
                </span>
                {order.kitchenStatus === 'ready' ? (
                  <BellRing className="w-4 h-4" />
                ) : order.kitchenStatus === 'declined' ? (
                  <XCircle className="w-4 h-4" />
                ) : (
                  <Clock className="w-4 h-4" />
                )}
              </div>
              <div className="text-base font-display font-bold">
                {STATUS_DISPLAY[order.kitchenStatus].title}
              </div>
              <div className="text-xs opacity-90">
                Pickup estimate: <strong>{order.pickupWindowText}</strong>
              </div>
            </div>

            {/* Allergy review feedback */}
            {order.allergyReview && (
              <div className="rounded-2xl bg-[#FFFDF9] border border-[#E5D9CC] p-3.5 space-y-2 text-xs">
                <div className="flex items-center gap-1.5 font-bold text-[#241916]">
                  <ShieldAlert className="w-4 h-4 text-[#C24522]" />
                  <span>
                    Allergy Review:{' '}
                    {order.allergyReview.status === 'pending'
                      ? 'Awaiting Anh’s kitchen check'
                      : order.allergyReview.status === 'accepted'
                        ? 'Accepted by kitchen'
                        : 'Declined for safety'}
                  </span>
                </div>
                <div className="text-[#5E463E]">
                  Declared: {order.allergyReview.allergens.join(', ') || 'Allergy flag'}
                </div>
                {order.allergyReview.kitchenNote && (
                  <div className="rounded-xl bg-[#F3EAE0] px-3 py-2 text-[#241916] font-semibold">
                    Kitchen note: {order.allergyReview.kitchenNote}
                  </div>
                )}
              </div>
            )}

            {/* Items & Payment Status */}
            <div className="rounded-2xl bg-[#FFFDF9] border border-[#E5D9CC] p-3.5 space-y-2 text-xs">
              <div className="font-bold text-[#241916] uppercase tracking-wider">Items</div>
              {order.items.map((ci) => (
                <div key={ci.cartItemId} className="flex justify-between gap-2 text-[#241916]">
                  <span>
                    {ci.quantity}× {ci.menuItem.nameEn}
                  </span>
                  <span className="font-bold tabular-nums">
                    ${(ci.menuItem.price * ci.quantity).toFixed(2)}
                  </span>
                </div>
              ))}
              <div className="pt-2 border-t border-[#E5D9CC] flex items-center justify-between font-bold text-sm">
                <span>Total</span>
                <span className="tabular-nums">${order.total.toFixed(2)}</span>
              </div>
              <div className="pt-1 flex items-center justify-between text-[11px] text-[#5E463E]">
                <span>Payment: {order.paymentMethod}</span>
                <span
                  className={`inline-flex items-center gap-1 font-bold ${
                    order.paymentStatus === 'paid' ? 'text-[#2F5E45]' : 'text-[#9A5714]'
                  }`}
                >
                  {order.paymentStatus === 'paid' && <CheckCircle2 className="w-3.5 h-3.5" />}
                  {order.paymentStatus === 'paid' ? 'Paid' : 'Unpaid (Pay at pickup)'}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
