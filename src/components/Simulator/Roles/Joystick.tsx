import React, { useRef, useState } from 'react';

interface Props {
  label: string;
  /** Called with the stick (right and up, each -1..1) while it is held, and with 0, 0 on release. */
  onChange: (right: number, up: number) => void;
  className?: string;
}

const SIZE = 112; // CSS px: a thumb-sized pad (the grab area is the whole pad, well over 44 px)
const KNOB = 52;
const REACH = (SIZE - KNOB) / 2;

/** A virtual joystick for touch (v7 fix): drag from the middle, the character walks that way. Keyboard users have W A S D and the arrows. */
export const Joystick: React.FC<Props> = ({ label, onChange, className }) => {
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [held, setHeld] = useState(false);
  const base = useRef<HTMLDivElement | null>(null);
  const pointer = useRef<number | null>(null);
  const move = (e: React.PointerEvent) => {
    const el = base.current;
    if (!el || pointer.current !== e.pointerId) return;
    const r = el.getBoundingClientRect();
    let dx = e.clientX - (r.left + r.width / 2);
    let dy = e.clientY - (r.top + r.height / 2);
    const d = Math.hypot(dx, dy);
    if (d > REACH) {
      dx = (dx / d) * REACH;
      dy = (dy / d) * REACH;
    }
    setPos({ x: dx, y: dy });
    const a = Math.min(1, d / REACH);
    // a small dead zone in the middle
    if (a < 0.25) onChange(0, 0);
    else onChange((dx / Math.max(d, 1e-6)) * a, (-dy / Math.max(d, 1e-6)) * a);
  };
  const release = (e: React.PointerEvent) => {
    if (pointer.current !== e.pointerId) return;
    pointer.current = null;
    setHeld(false);
    setPos({ x: 0, y: 0 });
    onChange(0, 0);
  };
  return (
    <div
      ref={base}
      role="group"
      aria-label={label}
      data-testid="joystick"
      data-held={held ? 'true' : 'false'}
      onPointerDown={(e) => {
        if (pointer.current !== null) return;
        pointer.current = e.pointerId;
        (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
        setHeld(true);
        move(e);
      }}
      onPointerMove={move}
      onPointerUp={release}
      onPointerCancel={release}
      onContextMenu={(e) => e.preventDefault()}
      className={`pointer-events-auto select-none rounded-full border-2 border-[#FFF4DE]/80 bg-[#241916]/45 backdrop-blur-[1px] ${className ?? ''}`}
      style={{ width: SIZE, height: SIZE, touchAction: 'none' }}
    >
      <div
        aria-hidden="true"
        className="absolute rounded-full bg-[#FFF4DE]/90 shadow"
        style={{ width: KNOB, height: KNOB, left: (SIZE - KNOB) / 2 + pos.x, top: (SIZE - KNOB) / 2 + pos.y }}
      />
    </div>
  );
};
