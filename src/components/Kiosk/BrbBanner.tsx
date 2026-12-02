import React, { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Clock, Coffee, QrCode, RotateCcw, Sparkles } from 'lucide-react';
import { BRB_PRESET_MESSAGES } from '../../data/menuData';
import type { BrbState } from '../../types';

interface BrbBannerProps {
  brb: BrbState;
  customerKioskOnly: boolean;
  onUpdateBrb: (next: BrbState) => void;
}

function formatCountdown(msLeft: number): string {
  const totalSec = Math.max(0, Math.ceil(msLeft / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const BrbBanner: React.FC<BrbBannerProps> = ({
  brb,
  customerKioskOnly,
  onUpdateBrb,
}) => {
  const [now, setNow] = useState(() => Date.now());
  const [showQrOnMobile, setShowQrOnMobile] = useState(true);

  useEffect(() => {
    if (!brb.active) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [brb.active]);

  const kioskUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}?mode=kiosk`
      : 'https://as-restaurant.phoenix/?mode=kiosk';

  const msLeft = brb.endsAt ? Math.max(0, brb.endsAt - now) : brb.durationMinutes * 60_000;

  const activateBrb = (durationMinutes: 3 | 5 | 10 = brb.durationMinutes, message = brb.message) => {
    onUpdateBrb({
      active: true,
      durationMinutes,
      message,
      endsAt: Date.now() + durationMinutes * 60_000,
    });
  };

  const handleBack = () => {
    onUpdateBrb({
      ...brb,
      active: false,
      endsAt: null,
    });
  };

  if (customerKioskOnly && !brb.active) {
    return (
      <div className="rounded-2xl bg-[#E6F0EA] border border-[#3D6B52]/25 px-4 py-3 flex items-center justify-between gap-3">
        <div>
          <div className="text-xs font-bold uppercase tracking-wider text-[#3D6B52]">
            Self-Order Kiosk • AS restaurant
          </div>
          <p className="text-sm text-[#2B1E1A] mt-0.5">
            Order fresh Bánh Mì & sizzling Cơm Niêu right from your phone.
          </p>
        </div>
        <Sparkles className="w-5 h-5 text-[#3D6B52] shrink-0" />
      </div>
    );
  }

  return (
    <div
      className={`rounded-3xl border p-4 sm:p-5 transition-all ${
        brb.active
          ? 'bg-gradient-to-br from-[#D95D39] to-[#B84725] text-[#FFF8F0] border-[#D95D39] shadow-cozy'
          : 'bg-[#F6EBDC] text-[#2B1E1A] border-[#2B1E1A]/10'
      }`}
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex-1 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                  brb.active ? 'bg-[#FFF8F0]/20' : 'bg-[#D95D39]/15 text-[#D95D39]'
                }`}
              >
                <Coffee className="w-5 h-5" />
              </div>
              <div>
                <div
                  className={`text-[11px] font-bold uppercase tracking-wider ${
                    brb.active ? 'text-[#FFE6CC]' : 'text-[#7A5C52]'
                  }`}
                >
                  Solo-Owner Away Assistant
                </div>
                <h3 className="text-lg font-display font-bold leading-tight">
                  {brb.active ? "I'm Stepping Away — Self-Order Open!" : 'Stepping Away? Turn on BRB Kiosk'}
                </h3>
              </div>
            </div>

            {brb.active && (
              <div className="flex items-center gap-2 bg-[#2B1E1A]/25 px-3.5 py-1.5 rounded-2xl border border-[#FFF8F0]/20">
                <Clock className="w-4 h-4 text-[#FFD166]" />
                <span className="font-mono text-lg font-extrabold tracking-tight">
                  {msLeft > 0 ? formatCountdown(msLeft) : 'Back soon!'}
                </span>
              </div>
            )}
          </div>

          {/* Away message */}
          <p
            className={`text-sm font-medium rounded-2xl px-3.5 py-2.5 ${
              brb.active
                ? 'bg-[#FFF8F0]/15 text-[#FFF8F0] border border-[#FFF8F0]/20'
                : 'bg-[#FFFDF9] text-[#2B1E1A] border border-[#2B1E1A]/10'
            }`}
          >
            “{brb.message}”
          </p>

          {/* Owner controls (hidden when customer opened ?mode=kiosk) */}
          {!customerKioskOnly && (
            <div className="space-y-2.5">
              {/* Preset chips */}
              <div className="flex flex-wrap gap-1.5">
                {BRB_PRESET_MESSAGES.map((msg, idx) => {
                  const selected = brb.message === msg;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() =>
                        onUpdateBrb({
                          ...brb,
                          message: msg,
                        })
                      }
                      className={`text-left text-xs px-2.5 py-1.5 rounded-xl font-medium transition-colors ${
                        selected
                          ? brb.active
                            ? 'bg-[#FFF8F0] text-[#D95D39] font-bold'
                            : 'bg-[#2B1E1A] text-[#FFF8F0]'
                          : brb.active
                            ? 'bg-[#2B1E1A]/25 text-[#FFF8F0]/90 hover:bg-[#2B1E1A]/40'
                            : 'bg-[#FFFDF9] text-[#7A5C52] border border-[#2B1E1A]/10 hover:text-[#2B1E1A]'
                      }`}
                    >
                      Preset {idx + 1}
                    </button>
                  );
                })}
              </div>

              {/* Duration & Primary Toggle */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 bg-[#2B1E1A]/10 rounded-xl p-1">
                  {([3, 5, 10] as const).map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() =>
                        brb.active
                          ? activateBrb(mins, brb.message)
                          : onUpdateBrb({ ...brb, durationMinutes: mins })
                      }
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors ${
                        brb.durationMinutes === mins
                          ? 'bg-[#FFF8F0] text-[#2B1E1A] shadow-sm'
                          : brb.active
                            ? 'text-[#FFF8F0]/85 hover:text-[#FFF8F0]'
                            : 'text-[#7A5C52] hover:text-[#2B1E1A]'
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
                    onClick={() => activateBrb(brb.durationMinutes, brb.message)}
                    className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl bg-[#D95D39] hover:bg-[#B84725] text-[#FFF8F0] font-bold text-sm shadow-sm transition-all active:scale-[0.98]"
                  >
                    I&apos;m Stepping Away (BRB Mode)
                  </button>
                ) : (
                  <button
                    id="kiosk-brb-reset"
                    type="button"
                    onClick={handleBack}
                    className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#FFF8F0] text-[#D95D39] font-extrabold text-sm shadow-sm hover:bg-[#FFFDF9] transition-all active:scale-[0.98]"
                  >
                    <RotateCcw className="w-4 h-4" />
                    I&apos;m Back
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setShowQrOnMobile((v) => !v)}
                  className={`sm:hidden flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-bold ${
                    brb.active
                      ? 'bg-[#2B1E1A]/25 text-[#FFF8F0]'
                      : 'bg-[#FFFDF9] text-[#2B1E1A] border border-[#2B1E1A]/15'
                  }`}
                >
                  <QrCode className="w-3.5 h-3.5" />
                  {showQrOnMobile ? 'Hide QR' : 'Show QR'}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Auto-generated QR Code card */}
        <div
          className={`${
            showQrOnMobile ? 'flex' : 'hidden sm:flex'
          } shrink-0 items-center gap-3.5 bg-[#FFFDF9] text-[#2B1E1A] rounded-2xl p-3 border border-[#2B1E1A]/10 shadow-sm`}
        >
          <div className="p-1.5 bg-white rounded-xl border border-[#2B1E1A]/10">
            <QRCodeSVG
              value={kioskUrl}
              size={84}
              bgColor="#FFFFFF"
              fgColor="#2B1E1A"
              level="M"
            />
          </div>
          <div className="max-w-[140px]">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#D95D39]">
              Scan to Order
            </div>
            <div className="text-xs font-semibold text-[#2B1E1A] mt-0.5 leading-snug">
              Customers scan to open ?mode=kiosk on their phone
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
