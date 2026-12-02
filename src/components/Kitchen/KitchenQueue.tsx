import React from 'react';
import { BellRing, CheckCheck, ChefHat, Clock, QrCode, Trash2 } from 'lucide-react';
import type { KitchenOrder, KitchenOrderStatus } from '../../types';

interface KitchenQueueProps {
  orders: KitchenOrder[];
  onAdvanceStatus: (orderId: string, nextStatus: KitchenOrderStatus) => void;
  onDeleteOrder: (orderId: string) => void;
  onOpenKiosk: () => void;
}

const STATUS_META: Record<
  KitchenOrderStatus,
  { label: string; headerBg: string; nextLabel?: string; nextStatus?: KitchenOrderStatus }
> = {
  new: {
    label: 'New Tickets',
    headerBg: 'bg-[#D95D39]/12 text-[#B84725] border-[#D95D39]/25',
    nextLabel: 'Start Cooking',
    nextStatus: 'cooking',
  },
  cooking: {
    label: 'Cooking / Toasting',
    headerBg: 'bg-[#F4A261]/22 text-[#8A4A18] border-[#F4A261]/40',
    nextLabel: 'Ready for Pickup',
    nextStatus: 'ready',
  },
  ready: {
    label: 'Ready for Pickup',
    headerBg: 'bg-[#E6F0EA] text-[#3D6B52] border-[#3D6B52]/30',
  },
};

export const KitchenQueue: React.FC<KitchenQueueProps> = ({
  orders,
  onAdvanceStatus,
  onDeleteOrder,
  onOpenKiosk,
}) => {
  const columns: KitchenOrderStatus[] = ['new', 'cooking', 'ready'];

  return (
    <div className="space-y-5 pb-20 sm:pb-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-display font-bold text-[#2B1E1A]">
            Live Kitchen Queue
          </h2>
          <p className="text-xs sm:text-sm text-[#7A5C52]">
            Big-badge allergy &amp; Phoenix modifier tickets synced from Self-Order Kiosk
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenKiosk}
          className="px-4 py-2 rounded-xl bg-[#D95D39] text-[#FFF8F0] text-xs font-bold hover:bg-[#B84725] transition-colors"
        >
          + Place Test Kiosk Order
        </button>
      </div>

      {orders.length === 0 ? (
        <div className="rounded-3xl bg-[#F6EBDC] border border-[#2B1E1A]/10 p-8 text-center space-y-3">
          <ChefHat className="w-10 h-10 mx-auto text-[#D95D39]" />
          <h3 className="text-lg font-display font-bold text-[#2B1E1A]">
            Kitchen queue is clear!
          </h3>
          <p className="text-sm text-[#7A5C52] max-w-md mx-auto">
            Place an order in the Kiosk &amp; BRB tab (try adding &ldquo;No Cilantro&rdquo; or &ldquo;AZ Hot&rdquo;) and watch the ticket appear right here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {columns.map((status) => {
            const meta = STATUS_META[status];
            const colOrders = orders.filter((o) => o.status === status);

            return (
              <div
                key={status}
                className="rounded-3xl bg-[#F6EBDC]/65 border border-[#2B1E1A]/10 p-3.5 space-y-3"
              >
                <div
                  className={`flex items-center justify-between px-3.5 py-2 rounded-2xl border ${meta.headerBg}`}
                >
                  <span className="text-xs font-extrabold uppercase tracking-wider">
                    {meta.label}
                  </span>
                  <span className="text-xs font-extrabold px-2 py-0.5 rounded-full bg-white/75">
                    {colOrders.length}
                  </span>
                </div>

                {colOrders.length === 0 ? (
                  <div className="py-8 text-center text-xs text-[#7A5C52]">
                    No tickets here
                  </div>
                ) : (
                  <div className="space-y-3">
                    {colOrders.map((order) => (
                      <article
                        key={order.id}
                        className="rounded-2xl bg-[#FFFDF9] border border-[#2B1E1A]/12 shadow-sm p-4 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-base font-display font-bold text-[#2B1E1A]">
                                #{order.ticketNumber}
                              </span>
                              <span className="text-xs font-bold text-[#7A5C52]">
                                • {order.customerName}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 mt-1 text-[11px] text-[#7A5C52]">
                              <span className="flex items-center gap-1">
                                <Clock className="w-3 h-3" /> ~{order.estimatedWaitMin}m
                              </span>
                              <span>• {order.paymentMethod}</span>
                              {order.placedDuringBrb && (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#D95D39]/15 text-[#B84725] font-bold">
                                  <QrCode className="w-3 h-3" /> QR BRB
                                </span>
                              )}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => onDeleteOrder(order.id)}
                            className="p-1.5 rounded-lg text-[#7A5C52] hover:text-[#D95D39] hover:bg-[#F6EBDC]"
                            title="Dismiss ticket"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        {/* Items & Big Modifier Badges */}
                        <div className="space-y-2 border-t border-b border-[#2B1E1A]/10 py-2.5">
                          {order.items.map((ci) => {
                            const criticalMods: string[] = [];
                            if (ci.modifiers.noCilantro) criticalMods.push('NO CILANTRO');
                            if (ci.modifiers.noPeanuts) criticalMods.push('NO PEANUTS');
                            if (ci.modifiers.noPateSwapGarlicMayo)
                              criticalMods.push('NO PÂTÉ → GARLIC MAYO');
                            if (ci.modifiers.extraCrispyRiceCrust)
                              criticalMods.push('EXTRA CRISPY CRUST');
                            if (ci.menuItem.supportsSpice && ci.modifiers.spiceLevel !== 'Mild') {
                              criticalMods.push(ci.modifiers.spiceLevel.toUpperCase());
                            }

                            return (
                              <div key={ci.cartItemId} className="space-y-1">
                                <div className="text-sm font-bold text-[#2B1E1A]">
                                  {ci.quantity}× {ci.menuItem.nameEn}{' '}
                                  <span className="text-xs font-normal text-[#7A5C52]">
                                    ({ci.menuItem.nameVi})
                                  </span>
                                </div>

                                {criticalMods.length > 0 && (
                                  <div className="flex flex-wrap gap-1.5">
                                    {criticalMods.map((badge) => (
                                      <span
                                        key={badge}
                                        className="px-2 py-0.5 rounded-md bg-[#D95D39] text-[#FFF8F0] text-[11px] font-extrabold tracking-wide"
                                      >
                                        {badge}
                                      </span>
                                    ))}
                                  </div>
                                )}

                                {ci.modifiers.note && (
                                  <div className="text-xs italic text-[#7A5C52]">
                                    “{ci.modifiers.note}”
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>

                        {order.pickupNote && (
                          <div className="text-xs bg-[#F6EBDC] px-2.5 py-1.5 rounded-xl text-[#2B1E1A]">
                            <strong>Pickup:</strong> {order.pickupNote}
                          </div>
                        )}

                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-extrabold text-[#2B1E1A]">
                            ${order.total.toFixed(2)}
                          </span>

                          {meta.nextStatus ? (
                            <button
                              type="button"
                              onClick={() => onAdvanceStatus(order.id, meta.nextStatus!)}
                              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2B1E1A] hover:bg-[#D95D39] text-[#FFF8F0] text-xs font-bold transition-colors"
                            >
                              {status === 'cooking' ? (
                                <BellRing className="w-3.5 h-3.5" />
                              ) : (
                                <ChefHat className="w-3.5 h-3.5" />
                              )}
                              <span>{meta.nextLabel}</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onDeleteOrder(order.id)}
                              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#3D6B52] text-[#FFF8F0] text-xs font-bold"
                            >
                              <CheckCheck className="w-3.5 h-3.5" />
                              <span>Picked Up</span>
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
