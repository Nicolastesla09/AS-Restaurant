import React, { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { AlertTriangle, Clock, Coffee, QrCode, RotateCcw, Sparkles } from 'lucide-react';
import { SHOP_CONFIG } from '../../config/shopConfig.ts';
import { BRB_PRESET_MESSAGES } from '../../data/menuData.ts';
import type { LiveBrbState, OrderingDestination } from '../../types/index.ts';

interface BrbBannerProps {
  brb: LiveBrbState;
  orderingDestination: OrderingDestination;
  customerKioskOnly: boolean;
  onUpdateBrb: (next: LiveBrbState) => void;
  onConfirmReturn: () => void;
  onChangeDestination: (dest: OrderingDestination) => void;
}

function formatCountdown(msLeft: number): string {
  const totalSec = Math.max(0, Math.ceil(msLeft / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const BrbBanner: React.FC<BrbBannerProps> = ({
  brb,
  orderingDestination,
  customerKioskOnly,
  onUpdateBrb,
  onConfirmReturn,
  onChangeDestination,
}) => {
  const [now, setNow] = useState(() => Date.now());
  const [showQrOnMobile, setShowQrOnMobile] = useState(true);

  useEffect(() => {
    if (!brb.active) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [brb.active]);

  const customKioskUrl =
    typeof window !== 'undefined'
      ? new URL(`${import.meta.env.BASE_URL}kiosk.html`, window.location.href).href
      : 'https://as-restaurant.phoenix/kiosk.html';

  const qrTargetUrl =
    orderingDestination === 'square_pos' ? SHOP_CONFIG.squareOrderingUrl : customKioskUrl;

  const msLeft = brb.endsAt ? Math.max(0, brb.endsAt - now) : brb.durationMinutes * 60_000;

  const activateBrb = (
    durationMinutes: 3 | 5 | 10 = brb.durationMinutes,
    message = brb.message,
    mode = brb.mode
  ) => {
    onUpdateBrb({
      active: true,
      mode,
      durationMinutes,
      message,
      endsAt: Date.now() + durationMinutes * 60_000,
      awaitingReturnConfirmation: false,
    });
  };

  if (customerKioskOnly && !brb.active) {
    return (
      <div className="rounded-2xl bg-[#E6F0EA] border border-[#2F5E45]/25 px-4 py-3 flex items-center justify-between gap-3">
        <div>
          <div className="text-xs font-bold uppercase tracking-wider text-[#2F5E45]">
            Pickup Ordering • {SHOP_CONFIG.shopName}
          </div>
          <p className="text-sm text-[#241916] mt-0.5">
            Order fresh toasted Bánh Mì &amp; sizzling Cơm Niêu — pay at pickup.
          </p>
        </div>
        <Sparkles className="w-5 h-5 text-[#2F5E45] shrink-0" />
      </div>
    );
  }

  return (
    <div
      className={`rounded-2xl border p-4 sm:p-5 transition-all ${
        brb.active
          ? 'bg-[#C24522] text-[#FFFDF9] border-[#A23618] shadow-cozy'
          : 'bg-[#F3EAE0] text-[#241916] border-[#E5D9CC]'
      }`}
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex-1 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                  brb.active ? 'bg-[#FFFDF9]/20' : 'bg-[#C24522]/15 text-[#C24522]'
                }`}
              >
                <Coffee className="w-5 h-5" />
              </div>
              <div>
                <div
                  className={`text-[11px] font-bold uppercase tracking-wider ${
                    brb.active ? 'text-[#FFE6CC]' : 'text-[#5E463E]'
                  }`}
                >
                  Live Shop BRB Assistant
                </div>
                <h3 className="text-lg font-display font-bold leading-tight">
                  {brb.active
                    ? brb.mode === 'pause_orders'
                      ? 'Stepped Away — New Orders Paused'
                      : 'Stepped Away — Accepting Later Pickup'
                    : 'Stepping Away? Set Live BRB'}
                </h3>
              </div>
            </div>

            {brb.active && (
              <div className="flex items-center gap-2 bg-[#241916]/30 px-3.5 py-1.5 rounded-2xl border border-[#FFFDF9]/20">
                <Clock className="w-4 h-4 text-[#FFD166]" />
                <span className="font-mono text-lg font-extrabold tracking-tight tabular-nums">
                  {brb.awaitingReturnConfirmation || msLeft <= 0
                    ? '00:00'
                    : formatCountdown(msLeft)}
                </span>
              </div>
            )}
          </div>

          {brb.active && brb.awaitingReturnConfirmation && !customerKioskOnly && (
            <div className="rounded-xl bg-[#FEF3DC] text-[#9A5714] border border-[#F4A261] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
              <span className="flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                BRB timer expired — confirm you&apos;re back to restore normal pickup estimates.
              </span>
              <button
                id="brb-confirm-return"
                type="button"
                onClick={onConfirmReturn}
                className="min-h-[36px] px-3 py-1 rounded-lg bg-[#241916] text-[#FFFDF9] font-bold"
              >
                Confirm I&apos;m Back
              </button>
            </div>
          )}

          <p
            className={`text-sm font-medium rounded-xl px-3.5 py-2.5 ${
              brb.active
                ? 'bg-[#FFFDF9]/15 text-[#FFFDF9] border border-[#FFFDF9]/20'
                : 'bg-[#FFFDF9] text-[#241916] border border-[#E5D9CC]'
            }`}
          >
            “{brb.message}”
          </p>

          {!customerKioskOnly && (
            <div className="space-y-2.5">
              {/* BRB Behavior Choice + Ordering Destination */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateBrb({ ...brb, mode: 'accept_later' })
                  }
                  className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                    brb.mode === 'accept_later'
                      ? brb.active
                        ? 'bg-[#FFFDF9] text-[#C24522]'
                        : 'bg-[#241916] text-[#FFFDF9]'
                      : brb.active
                        ? 'bg-[#241916]/25 text-[#FFFDF9]'
                        : 'bg-[#FFFDF9] text-[#5E463E] border border-[#E5D9CC]'
                  }`}
                >
                  Accept later pickup
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateBrb({ ...brb, mode: 'pause_orders' })
                  }
                  className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                    brb.mode === 'pause_orders'
                      ? brb.active
                        ? 'bg-[#FFFDF9] text-[#C24522]'
                        : 'bg-[#241916] text-[#FFFDF9]'
                      : brb.active
                        ? 'bg-[#241916]/25 text-[#FFFDF9]'
                        : 'bg-[#FFFDF9] text-[#5E463E] border border-[#E5D9CC]'
                  }`}
                >
                  Pause new orders
                </button>

                <span className="text-[11px] opacity-80 ml-1">QR target:</span>
                <select
                  aria-label="Customer ordering destination"
                  value={orderingDestination}
                  onChange={(e) => onChangeDestination(e.target.value as OrderingDestination)}
                  className="min-h-[36px] px-2.5 py-1 rounded-xl bg-[#FFFDF9] text-[#241916] text-xs font-bold border border-[#E5D9CC]"
                >
                  <option value="custom_queue">Custom Live Queue</option>
                  <option value="square_pos">Square Online Profile</option>
                </select>
              </div>

              {/* Presets */}
              <div className="flex flex-wrap gap-1.5">
                {BRB_PRESET_MESSAGES.map((msg, idx) => {
                  const selected = brb.message === msg;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => onUpdateBrb({ ...brb, message: msg })}
                      className={`text-xs px-2.5 py-1.5 rounded-xl font-semibold transition-colors ${
                        selected
                          ? brb.active
                            ? 'bg-[#FFFDF9] text-[#C24522]'
                            : 'bg-[#241916] text-[#FFFDF9]'
                          : brb.active
                            ? 'bg-[#241916]/25 text-[#FFFDF9]'
                            : 'bg-[#FFFDF9] text-[#5E463E] border border-[#E5D9CC]'
                      }`}
                    >
                      Preset {idx + 1}
                    </button>
                  );
                })}
              </div>

              {/* Duration & Primary Toggle */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 bg-[#241916]/10 rounded-xl p-1">
                  {([3, 5, 10] as const).map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() =>
                        brb.active
                          ? activateBrb(mins, brb.message, brb.mode)
                          : onUpdateBrb({ ...brb, durationMinutes: mins })
                      }
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold ${
                        brb.durationMinutes === mins
                          ? 'bg-[#FFFDF9] text-[#241916] shadow-sm'
                          : brb.active
                            ? 'text-[#FFFDF9]'
                            : 'text-[#5E463E]'
                      }`}
                    >
                      {mins}m
                    </button>
                  ))}
                </div>

                {!brb.active ? (
                  <button
                    id="kiosk-brb-activate"
                    type="button"
                    onClick={() => activateBrb(brb.durationMinutes, brb.message, brb.mode)}
                    className="min-h-[44px] flex-1 sm:flex-none px-4 py-2 rounded-xl bg-[#C24522] hover:bg-[#A23618] text-[#FFFDF9] font-bold text-sm transition-colors"
                  >
                    Turn On Live BRB
                  </button>
                ) : (
                  <button
                    id="kiosk-brb-reset"
                    type="button"
                    onClick={onConfirmReturn}
                    className="min-h-[44px] flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#FFFDF9] text-[#C24522] font-extrabold text-sm"
                  >
                    <RotateCcw className="w-4 h-4" />
                    I&apos;m Back
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setShowQrOnMobile((v) => !v)}
                  className="sm:hidden min-h-[40px] flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-[#FFFDF9] text-[#241916]"
                >
                  <QrCode className="w-3.5 h-3.5" />
                  {showQrOnMobile ? 'Hide QR' : 'Show QR'}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* QR Code Card */}
        <div
          className={`${
            showQrOnMobile ? 'flex' : 'hidden sm:flex'
          } shrink-0 items-center gap-3.5 bg-[#FFFDF9] text-[#241916] rounded-2xl p-3 border border-[#E5D9CC] shadow-sm`}
        >
          <div className="p-1.5 bg-white rounded-xl border border-[#E5D9CC]">
            <QRCodeSVG
              value={qrTargetUrl}
              size={84}
              bgColor="#FFFFFF"
              fgColor="#241916"
              level="M"
            />
          </div>
          <div className="max-w-[148px]">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#C24522]">
              {orderingDestination === 'square_pos' ? 'Square Online QR' : 'Public Menu QR'}
            </div>
            <div className="text-xs font-semibold text-[#241916] mt-0.5 leading-snug">
              {orderingDestination === 'square_pos'
                ? 'Opens Square Online Ordering Profile'
                : 'Opens public pickup menu (/kiosk.html)'}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
