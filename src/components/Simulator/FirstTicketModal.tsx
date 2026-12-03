import React, { useEffect, useRef } from 'react';
import { Flame, ReceiptText, X } from 'lucide-react';
import { staffName } from '../../content/index.ts';

interface FirstTicketModalProps {
  open: boolean;
  openedAtLabel?: string;
  onClose: () => void;
}

export const FirstTicketModal: React.FC<FirstTicketModalProps> = ({
  open,
  openedAtLabel,
  onClose,
}) => {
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

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#241916]/60 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="first-ticket-title"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-sm rounded-2xl paper-surface border-2 border-[#C24522]/35 shadow-2xl p-6 text-[#241916]"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          ref={closeBtnRef}
          type="button"
          onClick={onClose}
          className="absolute top-3.5 right-3.5 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full bg-[#F3EAE0] text-[#5E463E] hover:text-[#241916]"
          aria-label="Đóng phiếu đơn đầu tiên"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2.5 text-xs font-bold uppercase tracking-wider text-[#C24522]">
          <ReceiptText className="w-4 h-4" />
          <span>Kỷ niệm mở tiệm • AS restaurant</span>
        </div>

        <h2
          id="first-ticket-title"
          className="text-2xl font-display font-bold text-[#241916] mt-1.5"
        >
          Đơn đầu tiên · #001
        </h2>

        <div className="mt-4 rounded-xl bg-[#F3EAE0] border border-[#E5D9CC] p-4 space-y-2 text-sm">
          <div className="flex items-center justify-between font-bold">
            <span>1× Cơm Niêu Thịt Kho Trứng</span>
            <span className="tabular-nums">$15.50</span>
          </div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#C24522] text-[#FFFDF9] text-xs font-bold">
            <Flame className="w-3.5 h-3.5" />
            <span>Cháy giòn • Crispy Rice Crust</span>
          </div>
          <p className="text-xs text-[#5E463E] pt-1">
            Món cơm niêu đầu tiên {staffName('anh')} tự tay mở nắp phục vụ khi đèn hiên quán bật sáng.
          </p>
          {openedAtLabel && (
            <p className="text-[11px] font-semibold text-[#2F5E45]">
              Ghi nhận lần đầu: {openedAtLabel}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
