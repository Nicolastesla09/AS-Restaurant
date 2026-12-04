import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import type { HudText } from './text.ts';

/** A 44 px hit area drawn as a 40 px round icon button (v6 11.4). `wide` lets the label grow. */
export const PhoneButton = React.forwardRef<
  HTMLButtonElement,
  {
    label: string;
    onClick?: () => void;
    children: React.ReactNode;
    testId?: string;
    tone?: 'dark' | 'light' | 'primary' | 'urgent';
    pressed?: boolean;
    expanded?: boolean;
    disabled?: boolean;
    wide?: boolean;
    controls?: string;
    onPointerDown?: React.PointerEventHandler;
    onPointerUp?: React.PointerEventHandler;
    onPointerCancel?: React.PointerEventHandler;
    onPointerLeave?: React.PointerEventHandler;
    onContextMenu?: React.MouseEventHandler;
  }
>(({ label, onClick, children, testId, tone = 'dark', pressed, expanded, disabled, wide, controls, ...rest }, ref) => {
  const colors =
    tone === 'primary' ? 'bg-[#C24522] text-[#FFFDF9]' : tone === 'urgent' ? 'bg-[#FFD27A] text-[#241916]' : tone === 'light' ? 'bg-[#FFFDF9]/95 text-[#241916]' : 'bg-[#241916]/85 text-[#FFF4DE]';
  return (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      aria-expanded={expanded}
      aria-controls={controls}
      disabled={disabled}
      onClick={onClick}
      data-testid={testId}
      {...rest}
      className="pointer-events-auto min-h-[44px] min-w-[44px] inline-flex items-center justify-center bg-transparent p-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#C24522] disabled:opacity-50 touch-manipulation"
    >
      <span className={`${wide ? 'h-10 min-w-[40px] px-3 rounded-full' : 'w-10 h-10 rounded-full'} inline-flex items-center justify-center gap-1 text-xs font-bold whitespace-nowrap shadow ${colors}`}>{children}</span>
    </button>
  );
});
PhoneButton.displayName = 'PhoneButton';

interface DrawerProps {
  t: HudText;
  title: string;
  layout: 'landscape' | 'portrait';
  onClose: () => void;
  children: React.ReactNode;
}

/**
 * The role sheet as a drawer (v6 11.4): 40 % wide on the right in landscape, a bottom drawer up to 50 % high in portrait.
 * Focus moves in on open and back to what was focused before on close; Escape, the ✕ and a swipe to the right close it.
 */
export const PhoneDrawer: React.FC<DrawerProps> = ({ t, title, layout, onClose, children }) => {
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const swipe = useRef<{ x: number; y: number; id: number } | null>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    closeRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      if (before && document.contains(before)) before.focus?.({ preventScroll: true });
    };
  }, [onClose]);
  const landscape = layout === 'landscape';
  return (
    <aside
      role="complementary"
      aria-label={title}
      data-testid="phone-drawer"
      className={`pointer-events-auto absolute z-40 flex flex-col overflow-hidden border-[#2B2440]/30 bg-[#FFFDF9] text-[#241916] shadow-2xl ${landscape ? 'top-0 right-0 bottom-0 w-[40%] border-l-2' : 'inset-x-0 bottom-0 max-h-[50%] rounded-t-2xl border-t-2'}`}
      style={{ paddingTop: landscape ? 'max(0px, var(--sa-t))' : undefined, paddingRight: landscape ? 'max(0px, var(--sa-r))' : undefined, paddingBottom: 'max(0px, var(--sa-b))' }}
      onPointerDown={(e) => {
        if (e.isPrimary) swipe.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
      }}
      onPointerUp={(e) => {
        const s = swipe.current;
        swipe.current = null;
        if (s && s.id === e.pointerId && e.clientX - s.x > 70 && Math.abs(e.clientY - s.y) < 50) onClose();
      }}
    >
      <div className="flex items-center justify-between gap-2 px-2 pt-1">
        <h3 className="font-display text-sm font-bold truncate">{title}</h3>
        <button ref={closeRef} type="button" aria-label={t.phone.drawerClose} onClick={onClose} data-testid="phone-drawer-close" className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full">
          <X className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>
      <div className="flex-1 min-h-0 overflow-auto">{children}</div>
    </aside>
  );
};

interface PhoneHudProps {
  layout: 'landscape' | 'portrait';
  topLeft?: React.ReactNode;
  topCenter?: React.ReactNode;
  topRight?: React.ReactNode;
  bottomLeft?: React.ReactNode;
  bottomRight?: React.ReactNode;
  /** Drawer, dialogs and prompts drawn over the scene. */
  children?: React.ReactNode;
}

/**
 * The shell of the phone HUD (v6 11.5): four small clusters in the corners and one line at the top centre. The layer takes no
 * pointer events itself; only its buttons do. Padding follows the safe-area variables (remapped when the layout is rotated).
 */
export const PhoneHud: React.FC<PhoneHudProps> = ({ layout, topLeft, topCenter, topRight, bottomLeft, bottomRight, children }) => (
  <div
    data-testid="phone-hud"
    data-layout={layout}
    className="pointer-events-none absolute inset-0 z-30 flex flex-col justify-between"
    style={{ padding: 'max(8px, var(--sa-t)) max(8px, var(--sa-r)) max(8px, var(--sa-b)) max(8px, var(--sa-l))' }}
  >
    <div className="flex items-start justify-between gap-2">
      <div className="flex items-center gap-1" data-testid="phone-tl">{topLeft}</div>
      <div className="min-w-0 flex-1 flex flex-col items-center gap-1" data-testid="phone-tc">{topCenter}</div>
      <div className="flex items-center gap-1" data-testid="phone-tr">{topRight}</div>
    </div>
    <div className="flex items-end justify-between gap-2">
      <div className="flex items-end gap-1" data-testid="phone-bl">{bottomLeft}</div>
      <div className="flex items-end gap-1" data-testid="phone-br">{bottomRight}</div>
    </div>
    {children}
  </div>
);
