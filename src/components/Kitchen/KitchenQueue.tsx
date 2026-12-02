import React, { useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  CheckCheck,
  ChefHat,
  Clock,
  CreditCard,
  PauseCircle,
  PlayCircle,
  QrCode,
  ShieldAlert,
  SlidersHorizontal,
} from 'lucide-react';
import { MENU_ITEMS } from '../../data/menuData.ts';
import type {
  KitchenOrderStatus,
  LiveOrder,
  LiveServiceSnapshot,
  PaymentStatus,
} from '../../types/index.ts';

interface KitchenQueueProps {
  snapshot: LiveServiceSnapshot;
  onAdvanceStatus: (orderId: string, nextStatus: KitchenOrderStatus) => void;
  onUpdatePaymentStatus: (orderId: string, status: PaymentStatus) => void;
  onReviewAllergy: (orderId: string, decision: 'accepted' | 'declined', note?: string) => void;
  onSetDishStock: (dishId: string, count: number) => void;
  onTogglePaused: (paused: boolean) => void;
  onConfirmBrbReturn: () => void;
  onOpenKiosk: () => void;
}

const COLUMNS: Array<{
  status: KitchenOrderStatus;
  label: string;
  headerStyle: string;
  nextLabel?: string;
  nextStatus?: KitchenOrderStatus;
}> = [
  {
    status: 'new',
    label: 'New Tickets',
    headerStyle: 'bg-[#C24522]/12 text-[#A23618] border-[#C24522]/25',
    nextLabel: 'Start Cooking',
    nextStatus: 'cooking',
  },
  {
    status: 'cooking',
    label: 'Cooking / Toasting',
    headerStyle: 'bg-[#FEF3DC] text-[#9A5714] border-[#F4A261]/50',
    nextLabel: 'Mark Ready',
    nextStatus: 'ready',
  },
  {
    status: 'ready',
    label: 'Ready for Pickup',
    headerStyle: 'bg-[#E6F0EA] text-[#2F5E45] border-[#2F5E45]/30',
    nextLabel: 'Record Pickup',
    nextStatus: 'picked_up',
  },
];

export const KitchenQueue: React.FC<KitchenQueueProps> = ({
  snapshot,
  onAdvanceStatus,
  onUpdatePaymentStatus,
  onReviewAllergy,
  onSetDishStock,
  onTogglePaused,
  onConfirmBrbReturn,
  onOpenKiosk,
}) => {
  const [allergyNotes, setAllergyNotes] = useState<Record<string, string>>({});
  const [showStockDrawer, setShowStockDrawer] = useState(false);

  const allergyPending = snapshot.orders.filter(
    (o) => o.kitchenStatus === 'awaiting_allergy_review'
  );
  const activeOrders = snapshot.orders.filter(
    (o) => o.kitchenStatus !== 'picked_up' && o.kitchenStatus !== 'declined'
  );

  return (
    <div className="space-y-5 pb-24 sm:pb-6">
      {/* Owner Kitchen iPad Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#C24522]">
            Owner Kitchen iPad • Live Pickup Queue
          </span>
          <h2 className="text-2xl font-display font-bold text-[#241916]">
            Kitchen Ticket Board
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            id="kitchen-pause-toggle"
            type="button"
            onClick={() => onTogglePaused(!snapshot.settings.ordersPaused)}
            className={`min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-colors ${
              snapshot.settings.ordersPaused
                ? 'bg-[#C24522] text-[#FFFDF9]'
                : 'bg-[#FFFDF9] border border-[#E5D9CC] text-[#241916]'
            }`}
          >
            {snapshot.settings.ordersPaused ? (
              <>
                <PlayCircle className="w-4 h-4" />
                <span>Resume Orders</span>
              </>
            ) : (
              <>
                <PauseCircle className="w-4 h-4 text-[#C24522]" />
                <span>Pause Orders</span>
              </>
            )}
          </button>

          <button
            id="kitchen-stock-toggle"
            type="button"
            onClick={() => setShowStockDrawer((v) => !v)}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#F3EAE0] text-[#241916] text-xs font-bold"
          >
            <SlidersHorizontal className="w-4 h-4 text-[#C24522]" />
            <span>Portions &amp; Sold Out</span>
          </button>

          <button
            type="button"
            onClick={onOpenKiosk}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#241916] text-[#FFFDF9] text-xs font-bold"
          >
            Open Kiosk
          </button>
        </div>
      </div>

      {/* BRB Expired Confirmation */}
      {snapshot.brb.active && snapshot.brb.awaitingReturnConfirmation && (
        <div className="rounded-2xl bg-[#FEF3DC] border border-[#F4A261] p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-bold text-[#9A5714]">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            <span>
              Live BRB timer expired — confirm you&apos;re back to restore normal pickup estimates.
            </span>
          </div>
          <button
            type="button"
            onClick={onConfirmBrbReturn}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#241916] text-[#FFFDF9] text-xs font-bold"
          >
            Confirm I&apos;m Back
          </button>
        </div>
      )}

      {/* Dish Stock / Sold Out Controls */}
      {showStockDrawer && (
        <div className="rounded-2xl bg-[#FFFDF9] border border-[#E5D9CC] p-4 space-y-3">
          <div className="text-xs font-extrabold uppercase tracking-wider text-[#5E463E]">
            Live Shift Inventory (0 = Sold Out on Customer QR)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {MENU_ITEMS.filter((m) => !m.isCombo).map((item) => {
              const count = snapshot.settings.portionStock[item.id] ?? 0;
              return (
                <div
                  key={item.id}
                  className="rounded-xl bg-[#FAF5EE] border border-[#E5D9CC] px-3 py-2 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#241916] truncate">{item.nameEn}</div>
                    <div className="text-[11px] text-[#5E463E] tabular-nums">
                      {count === 0 ? 'Sold out' : `${count} portions left`}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onSetDishStock(item.id, 0)}
                      className="px-2 py-1 rounded-lg bg-[#FCE8E6] text-[#A23618] text-[11px] font-bold"
                    >
                      Sold out
                    </button>
                    <input
                      aria-label={`${item.nameEn} stock`}
                      type="number"
                      min={0}
                      max={99}
                      value={count}
                      onChange={(e) => onSetDishStock(item.id, Number(e.target.value) || 0)}
                      className="w-12 px-1.5 py-1 rounded-lg border border-[#E5D9CC] bg-white text-xs font-bold text-center tabular-nums"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Dedicated Allergy Review Queue */}
      {allergyPending.length > 0 && (
        <section
          aria-labelledby="allergy-review-heading"
          className="rounded-2xl bg-[#FEF3DC] border-2 border-[#C24522] p-4 space-y-3"
        >
          <div className="flex items-center gap-2 text-[#A23618]">
            <ShieldAlert className="w-5 h-5" />
            <h3 id="allergy-review-heading" className="text-base font-display font-bold">
              Allergy Review Required ({allergyPending.length})
            </h3>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {allergyPending.map((order) => (
              <article
                key={order.id}
                className="rounded-2xl bg-[#FFFDF9] border border-[#C24522]/40 p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="font-display font-bold text-base text-[#241916]">
                    #{order.ticketNumber} • {order.customerName}
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#C24522] text-[#FFFDF9] text-[11px] font-bold uppercase">
                    {order.allergyReview?.allergens.join(', ') || 'Allergy'}
                  </span>
                </div>

                {order.allergyReview?.guestNote && (
                  <div className="text-xs font-semibold text-[#A23618]">
                    Guest note: “{order.allergyReview.guestNote}”
                  </div>
                )}

                <div className="space-y-2 text-xs">
                  {order.allergyReview?.flaggedItems.map((fi, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl bg-[#FAF5EE] border border-[#E5D9CC] p-2.5 space-y-1"
                    >
                      <div className="font-bold text-[#241916]">{fi.itemName}</div>
                      {fi.sauces.length > 0 && (
                        <div className="text-[#9A5714] font-semibold">
                          Sauces: {fi.sauces.join(', ')}
                        </div>
                      )}
                      <div className="text-[#5E463E]">
                        Ingredients: {fi.ingredients.join(', ')}
                      </div>
                      <div className="text-[#5E463E]">
                        Shared equipment: {fi.sharedEquipmentNote}
                      </div>
                    </div>
                  ))}
                </div>

                <input
                  type="text"
                  value={allergyNotes[order.id] ?? ''}
                  onChange={(e) =>
                    setAllergyNotes((prev) => ({ ...prev, [order.id]: e.target.value }))
                  }
                  placeholder="Optional note to guest (e.g., swapped sauce to nước mắm)"
                  className="w-full px-3 py-2 rounded-xl bg-[#FAF5EE] border border-[#E5D9CC] text-xs"
                />

                <div className="flex gap-2">
                  <button
                    id={`allergy-accept-${order.ticketNumber}`}
                    type="button"
                    onClick={() =>
                      onReviewAllergy(order.id, 'accepted', allergyNotes[order.id])
                    }
                    className="flex-1 min-h-[44px] rounded-xl bg-[#2F5E45] hover:bg-[#244A36] text-[#FFFDF9] text-xs font-bold"
                  >
                    Accept Ticket (Safe)
                  </button>
                  <button
                    id={`allergy-decline-${order.ticketNumber}`}
                    type="button"
                    onClick={() =>
                      onReviewAllergy(order.id, 'declined', allergyNotes[order.id])
                    }
                    className="min-h-[44px] px-4 rounded-xl bg-[#FCE8E6] text-[#A23618] text-xs font-bold"
                  >
                    Decline
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {activeOrders.length === 0 ? (
        <div className="rounded-2xl bg-[#F3EAE0] border border-[#E5D9CC] p-8 text-center space-y-2">
          <ChefHat className="w-10 h-10 mx-auto text-[#C24522]" />
          <h3 className="text-lg font-display font-bold text-[#241916]">
            Kitchen queue is clear
          </h3>
          <p className="text-sm text-[#5E463E]">
            New customer pickup orders from the QR menu appear here automatically.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {COLUMNS.map((col) => {
            const colOrders = snapshot.orders.filter((o) => o.kitchenStatus === col.status);
            return (
              <div
                key={col.status}
                className="rounded-2xl bg-[#F3EAE0]/75 border border-[#E5D9CC] p-3.5 space-y-3"
              >
                <div
                  className={`flex items-center justify-between px-3.5 py-2 rounded-xl border ${col.headerStyle}`}
                >
                  <span className="text-xs font-extrabold uppercase tracking-wider">
                    {col.label}
                  </span>
                  <span className="text-xs font-extrabold px-2 py-0.5 rounded-full bg-white/80 tabular-nums">
                    {colOrders.length}
                  </span>
                </div>

                {colOrders.length === 0 ? (
                  <div className="py-8 text-center text-xs text-[#5E463E]">No tickets</div>
                ) : (
                  <div className="space-y-3">
                    {colOrders.map((order: LiveOrder) => (
                      <article
                        key={order.id}
                        className="rounded-2xl bg-[#FFFDF9] border border-[#E5D9CC] shadow-sm p-4 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-base font-display font-bold text-[#241916]">
                                #{order.ticketNumber}
                              </span>
                              <span className="text-xs font-bold text-[#5E463E]">
                                • {order.customerName}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] text-[#5E463E]">
                              <span className="inline-flex items-center gap-1">
                                <Clock className="w-3 h-3" /> {order.pickupWindowText}
                              </span>
                              {order.placedDuringBrb && (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#C24522]/12 text-[#A23618] font-bold">
                                  <QrCode className="w-3 h-3" /> BRB
                                </span>
                              )}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              onUpdatePaymentStatus(
                                order.id,
                                order.paymentStatus === 'paid' ? 'unpaid' : 'paid'
                              )
                            }
                            className={`min-h-[32px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                              order.paymentStatus === 'paid'
                                ? 'bg-[#E6F0EA] text-[#2F5E45] border-[#2F5E45]/30'
                                : 'bg-[#FEF3DC] text-[#9A5714] border-[#F4A261]/50'
                            }`}
                          >
                            <CreditCard className="w-3 h-3" />
                            {order.paymentStatus === 'paid' ? 'Paid' : 'Unpaid'}
                          </button>
                        </div>

                        <div className="space-y-2 border-t border-b border-[#E5D9CC] py-2.5">
                          {order.items.map((ci) => {
                            const criticalMods: string[] = [];
                            if (ci.modifiers.noCilantro) criticalMods.push('NO CILANTRO');
                            if (ci.modifiers.skipPeanutTopping)
                              criticalMods.push('SKIP PEANUT TOPPING');
                            if (ci.modifiers.allergyAlert) criticalMods.push('ALLERGY CHECKED');
                            if (ci.modifiers.noPateSwapGarlicMayo)
                              criticalMods.push('NO PÂTÉ → GARLIC MAYO');
                            if (ci.modifiers.extraCrispyRiceCrust)
                              criticalMods.push('EXTRA CRISPY CRUST');
                            if (ci.menuItem.supportsSpice && ci.modifiers.spiceLevel !== 'Mild') {
                              criticalMods.push(ci.modifiers.spiceLevel.toUpperCase());
                            }

                            return (
                              <div key={ci.cartItemId} className="space-y-1">
                                <div className="text-sm font-bold text-[#241916]">
                                  {ci.quantity}× {ci.menuItem.nameEn}
                                </div>
                                {criticalMods.length > 0 && (
                                  <div className="flex flex-wrap gap-1.5">
                                    {criticalMods.map((badge) => (
                                      <span
                                        key={badge}
                                        className="px-2 py-0.5 rounded-md bg-[#C24522] text-[#FFFDF9] text-[11px] font-extrabold"
                                      >
                                        {badge}
                                      </span>
                                    ))}
                                  </div>
                                )}
                                {ci.modifiers.note && (
                                  <div className="text-xs italic text-[#5E463E]">
                                    “{ci.modifiers.note}”
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>

                        {order.pickupNote && (
                          <div className="text-xs bg-[#F3EAE0] px-2.5 py-1.5 rounded-xl text-[#241916]">
                            <strong>Pickup:</strong> {order.pickupNote}
                          </div>
                        )}

                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-extrabold text-[#241916] tabular-nums">
                            ${order.total.toFixed(2)}
                          </span>

                          {col.nextStatus && (
                            <button
                              id={`kitchen-advance-${order.ticketNumber}`}
                              type="button"
                              onClick={() => onAdvanceStatus(order.id, col.nextStatus!)}
                              className={`min-h-[44px] flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-colors ${
                                col.status === 'ready'
                                  ? 'bg-[#2F5E45] hover:bg-[#244A36] text-[#FFFDF9]'
                                  : 'bg-[#241916] hover:bg-[#C24522] text-[#FFFDF9]'
                              }`}
                            >
                              {col.status === 'cooking' ? (
                                <BellRing className="w-3.5 h-3.5" />
                              ) : col.status === 'ready' ? (
                                <CheckCheck className="w-3.5 h-3.5" />
                              ) : (
                                <ChefHat className="w-3.5 h-3.5" />
                              )}
                              <span>{col.nextLabel}</span>
                            </button>
                          )}
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
