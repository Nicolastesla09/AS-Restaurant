import React from 'react';
import { banhMiContent } from '../../../content/index.ts';
import type { PlayerAction, RoleId, SimSnapshot } from '../../../sim/types.ts';
import { dishName as dishNameOf } from '../activityLog.ts';
import type { Lang } from '../Hud/text.ts';
import { BanhMiBench } from './BanhMiBench.tsx';
import { openBuild, useShortLandscape } from './benchHooks.ts';
import { guestSaysText } from './orderTrayModel.ts';

interface Props {
  lang: Lang;
  snapshot: SimSnapshot | null;
  role: RoleId | null;
  /** Phone mode is on (landscape or CSS-rotated). */
  phoneMode: boolean;
  /** The stage is narrow (portrait phone): the bench becomes a bottom sheet. */
  portrait: boolean;
  reducedMotion: boolean;
  onAct: (a: PlayerAction) => void;
}

/**
 * The bánh mì bench over the scene (v6 3.6): never in the page flow, so the 3D view keeps its size.
 * Phone landscape: a compact strip on the right edge (about a third of the width), collapsible, above the bottom-right button.
 * Desktop and tablet: a card over the lower part of the scene. Portrait: a bottom sheet.
 */
export const BenchOverlay: React.FC<Props> = ({ lang, snapshot, role, phoneMode, portrait, reducedMotion, onAct }) => {
  const short = useShortLandscape();
  const tk = openBuild(snapshot, role);
  if (!tk || !snapshot) return null;
  const guest = snapshot.guests.find((g) => g.id === tk.guestId);
  const words = guest?.order ? guestSaysText(guest.order, lang, { name: (id) => dishNameOf(id, lang), banhmi: banhMiContent }) : null;
  const compact = (phoneMode || short) && !portrait;
  const cls = compact
    ? 'absolute z-30 flex justify-end'
    : portrait
      ? 'absolute z-30 inset-x-1 bottom-1 max-h-[60%] flex'
      : 'absolute z-30 inset-x-2 bottom-2 max-h-[55%] flex justify-center';
  const style: React.CSSProperties | undefined = compact
    ? { right: 'max(8px, var(--sa-r, 0px))', bottom: phoneMode ? 'calc(max(8px, var(--sa-b, 0px)) + 50px)' : '8px', width: 'clamp(284px, 35%, 340px)', maxHeight: '78%' }
    : undefined;
  return (
    <div data-testid="bench-overlay" className={cls} style={style}>
      <div className={compact ? 'w-full' : 'w-full max-w-[760px] flex'}>
        <BanhMiBench key={tk.id} lang={lang} ticketId={tk.id} parts={tk.build!.parts} want={tk.spec} guestWords={words} onAct={onAct} layout={compact ? 'phone' : 'desktop'} reducedMotion={reducedMotion} />
      </div>
    </div>
  );
};
