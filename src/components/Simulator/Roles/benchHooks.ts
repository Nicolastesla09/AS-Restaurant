import { useEffect, useState } from 'react';
import type { RoleId, SimSnapshot } from '../../../sim/types.ts';

/** Short landscape screens (a phone held sideways, with or without phone mode) get the compact strip. */
export function useShortLandscape(): boolean {
  const query = '(orientation: landscape) and (max-height: 520px)';
  const [on, setOn] = useState(() => (typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia(query).matches : false));
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia(query);
    const on = () => setOn(mq.matches);
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, []);
  return on;
}

/** The open build of the played cook, if there is one. */
export function openBuild(snapshot: SimSnapshot | null, role: RoleId | null) {
  if (!snapshot || role !== 'cook' || !snapshot.player) return null;
  return snapshot.tickets.find((tk) => tk.build?.open) ?? null;
}

