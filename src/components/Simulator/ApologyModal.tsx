import React, { useState } from 'react';
import { Heart, MailOpen, Sparkles, Ticket, X } from 'lucide-react';
import { SHOP_CONFIG } from '../../config/shopConfig';

interface ApologyModalProps {
  open: boolean;
  onClose: () => void;
}

export const ApologyModal: React.FC<ApologyModalProps> = ({ open, onClose }) => {
  const [claimedVouchers, setClaimedVouchers] = useState<number[]>([]);

  if (!open) return null;

  const { easterEgg } = SHOP_CONFIG;

  const toggleClaim = (index: number) => {
    setClaimedVouchers((prev) =>
      prev.includes(index) ? prev.filter((i) => i !== index) : [...prev, index]
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#2B1E1A]/60 backdrop-blur-sm animate-fadeIn"
      role="dialog"
      aria-modal="true"
      aria-labelledby="apology-letter-title"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-lg max-h-[88vh] overflow-y-auto rounded-3xl paper-surface border-2 border-[#D95D39]/30 shadow-2xl p-6 sm:p-8 text-[#2B1E1A]"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          id="close-apology-modal"
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 p-2 rounded-full bg-[#F6EBDC] text-[#7A5C52] hover:text-[#2B1E1A] hover:bg-[#EAD8C0] transition-colors"
          aria-label="Close letter"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Wax seal / Envelope header */}
        <div className="flex items-center gap-3 mb-4 pr-8">
          <div className="w-11 h-11 rounded-2xl bg-[#D95D39]/12 border border-[#D95D39]/25 flex items-center justify-center shrink-0">
            <MailOpen className="w-5 h-5 text-[#D95D39]" />
          </div>
          <div>
            <div className="text-[11px] font-bold uppercase tracking-widest text-[#D95D39]">
              Thư từ hòm thư nhỏ • Phoenix
            </div>
            <h2
              id="apology-letter-title"
              className="text-xl sm:text-2xl font-display font-bold text-[#2B1E1A]"
            >
              {easterEgg.title}
            </h2>
          </div>
        </div>

        <div className="h-px bg-gradient-to-r from-[#D95D39]/35 via-[#F4A261]/40 to-transparent mb-5" />

        {/* Letter content */}
        <div className="space-y-4 text-[15px] leading-relaxed text-[#2B1E1A]/90">
          <p className="font-display italic text-lg text-[#D95D39] font-semibold">
            {easterEgg.greeting}
          </p>

          {easterEgg.paragraphs.map((para, idx) => (
            <p key={idx}>{para}</p>
          ))}

          <p className="pt-2 font-display italic font-semibold text-[#3D6B52] text-base">
            {easterEgg.signOff}
          </p>
        </div>

        {/* Redeemable Vouchers */}
        <div className="mt-6 pt-5 border-t border-dashed border-[#7A5C52]/30">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#7A5C52] mb-3">
            <Ticket className="w-4 h-4 text-[#D95D39]" />
            <span>Phiếu đặc quyền dành riêng cho {SHOP_CONFIG.ownerName}</span>
          </div>

          <div className="space-y-2.5">
            {easterEgg.vouchers.map((voucher, idx) => {
              const claimed = claimedVouchers.includes(idx);
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => toggleClaim(idx)}
                  className={`w-full text-left px-3.5 py-3 rounded-2xl border transition-all flex items-start justify-between gap-3 ${
                    claimed
                      ? 'bg-[#E6F0EA] border-[#3D6B52]/40 text-[#2B1E1A]'
                      : 'bg-[#F6EBDC]/75 border-[#D95D39]/25 hover:border-[#D95D39]/60'
                  }`}
                >
                  <span className="text-xs sm:text-sm font-medium leading-snug">
                    {voucher}
                  </span>
                  <span
                    className={`shrink-0 text-[11px] font-bold px-2.5 py-1 rounded-full flex items-center gap-1 ${
                      claimed
                        ? 'bg-[#3D6B52] text-[#FFF8F0]'
                        : 'bg-[#FFFDF9] text-[#D95D39] border border-[#D95D39]/30'
                    }`}
                  >
                    {claimed ? (
                      <>
                        <Heart className="w-3 h-3 fill-current" /> Đã nhận
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-3 h-3" /> Giữ phiếu
                      </>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
