import React, { useEffect, useRef, useState } from 'react';
import { Flower2, Heart, MailOpen, Sparkles, Ticket, X } from 'lucide-react';
import { LETTER_FALLBACK_TEXT, loadGiftLetter, type GiftLetter } from '../../story/giftLetter.ts';
import { SHOP_CONFIG } from '../../config/shopConfig.ts';

interface ApologyModalProps {
  open: boolean;
  onClose: () => void;
}

export const ApologyModal: React.FC<ApologyModalProps> = ({ open, onClose }) => {
  const [claimedVouchers, setClaimedVouchers] = useState<number[]>([]);
  const [letter, setLetter] = useState<GiftLetter | null>(null);
  const [letterChecked, setLetterChecked] = useState(false);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    closeBtnRef.current?.focus();

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('keydown', handleKey);
      previousFocusRef.current?.focus();
    };
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void loadGiftLetter().then((loaded) => {
      if (cancelled) return;
      setLetter(loaded);
      setLetterChecked(true);
    });
    return () => {
      cancelled = true;
    };
  }, [open]);

  useEffect(() => {
    if (open) closeBtnRef.current?.focus();
  }, [open, letter]);

  if (!open) return null;

  if (!letter) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#241916]/60 backdrop-blur-sm"
        role="dialog"
        aria-modal="true"
        aria-label={LETTER_FALLBACK_TEXT}
        onClick={onClose}
      >
        <div
          className="relative w-full max-w-sm rounded-2xl paper-surface border-2 border-[#C24522]/30 shadow-2xl p-6 sm:p-8 text-[#241916]"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            ref={closeBtnRef}
            id="close-apology-modal"
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full bg-[#F3EAE0] text-[#5E463E] hover:text-[#241916] hover:bg-[#E5D9CC] transition-colors"
            aria-label="Đóng bức thư"
          >
            <X className="w-5 h-5" />
          </button>
          <p className="pr-10 font-display italic text-lg text-[#C24522] font-semibold">
            {letterChecked ? LETTER_FALLBACK_TEXT : ''}
          </p>
        </div>
      </div>
    );
  }

  const toggleClaim = (index: number) => {
    setClaimedVouchers((prev) =>
      prev.includes(index) ? prev.filter((i) => i !== index) : [...prev, index]
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#241916]/60 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="apology-letter-title"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-lg max-h-[88vh] overflow-y-auto rounded-2xl paper-surface border-2 border-[#C24522]/30 shadow-2xl p-6 sm:p-8 text-[#241916]"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          ref={closeBtnRef}
          id="close-apology-modal"
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full bg-[#F3EAE0] text-[#5E463E] hover:text-[#241916] hover:bg-[#E5D9CC] transition-colors"
          aria-label="Đóng bức thư"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-3 mb-4 pr-10">
          <div className="w-11 h-11 rounded-2xl bg-[#C24522]/12 border border-[#C24522]/25 flex items-center justify-center shrink-0">
            <MailOpen className="w-5 h-5 text-[#C24522]" />
          </div>
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-[#C24522]">
              <Flower2 className="w-3.5 h-3.5 text-[#D95C84]" />
              <span>Thư bên bông cẩm chướng hồng • Phoenix</span>
            </div>
            <h2
              id="apology-letter-title"
              className="text-xl sm:text-2xl font-display font-bold text-[#241916]"
            >
              {letter.title}
            </h2>
          </div>
        </div>

        <div className="h-px bg-gradient-to-r from-[#C24522]/35 via-[#F4A261]/40 to-transparent mb-5" />

        <div className="space-y-4 text-[15px] leading-relaxed text-[#241916]">
          <p className="font-display italic text-lg text-[#C24522] font-semibold">
            {letter.greeting}
          </p>

          {letter.paragraphs.map((para, idx) => (
            <p key={idx}>{para}</p>
          ))}

          <p className="pt-2 font-display italic font-semibold text-[#2F5E45] text-base">
            {letter.signOff}
          </p>
        </div>

        <div className="mt-6 pt-5 border-t border-dashed border-[#5E463E]/30">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#5E463E] mb-3">
            <Ticket className="w-4 h-4 text-[#C24522]" />
            <span>Phiếu đặc quyền dành riêng cho {SHOP_CONFIG.ownerName}</span>
          </div>

          <div className="space-y-2.5">
            {letter.vouchers.map((voucher, idx) => {
              const claimed = claimedVouchers.includes(idx);
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => toggleClaim(idx)}
                  className={`w-full min-h-[44px] text-left px-3.5 py-3 rounded-xl border transition-all flex items-start justify-between gap-3 ${
                    claimed
                      ? 'bg-[#E6F0EA] border-[#2F5E45]/40 text-[#241916]'
                      : 'bg-[#F3EAE0]/75 border-[#C24522]/25 hover:border-[#C24522]/60'
                  }`}
                >
                  <span className="text-xs sm:text-sm font-medium leading-snug">
                    {voucher}
                  </span>
                  <span
                    className={`shrink-0 text-[11px] font-bold px-2.5 py-1 rounded-full flex items-center gap-1 ${
                      claimed
                        ? 'bg-[#2F5E45] text-[#FFFDF9]'
                        : 'bg-[#FFFDF9] text-[#C24522] border border-[#C24522]/30'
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
