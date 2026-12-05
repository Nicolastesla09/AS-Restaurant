// Small inline SVG icons for bubbles and emotes (original shapes, 24x24 viewBox, currentColor + one accent).
import { gameMenuItems } from '../../content/index.ts';
import { MENU_ITEMS } from '../../data/menuData.ts';
import type { EmoteKind } from './emotes.ts';

const svg = (body: string, extra = '') =>
  `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false" ${extra}>${body}</svg>`;

export const EMOTE_SVG: Record<EmoteKind, string> = {
  note: svg('<path d="M9 17V6l9-2v11" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="7" cy="17.5" r="2.5" fill="currentColor"/><circle cx="16" cy="15.5" r="2.5" fill="currentColor"/>', 'style="color:#3E8A6E"'),
  clock: svg('<circle cx="12" cy="12" r="9" fill="#FFF4DE" stroke="currentColor" stroke-width="2"/><path d="M12 6.5V12l3.5 2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>', 'style="color:#5E463E"'),
  sweat: svg('<path d="M12 3C9 8 6.5 10.5 6.5 14a5.5 5.5 0 0 0 11 0C17.5 10.5 15 8 12 3Z" fill="#7FC6E8" stroke="#2B6F96" stroke-width="1.6" stroke-linejoin="round"/>'),
  puff: svg('<circle cx="8" cy="14" r="4.5" fill="#E9C79A" stroke="#B23A1A" stroke-width="1.6"/><circle cx="15" cy="11" r="5.5" fill="#E9C79A" stroke="#B23A1A" stroke-width="1.6"/><circle cx="17" cy="17" r="3.5" fill="#E9C79A" stroke="#B23A1A" stroke-width="1.6"/>'),
  heart: svg('<path d="M12 20S3.5 14.5 3.5 8.8A4.6 4.6 0 0 1 12 6.6 4.6 4.6 0 0 1 20.5 8.8C20.5 14.5 12 20 12 20Z" fill="#D8433A" stroke="#7A1F1A" stroke-width="1.4" stroke-linejoin="round"/>'),
  star: svg('<path d="M12 2.8l2.8 5.8 6.4.9-4.6 4.5 1.1 6.3L12 17.2 6.3 20.3l1.1-6.3L2.8 9.5l6.4-.9Z" fill="#FFD27A" stroke="#9A5714" stroke-width="1.4" stroke-linejoin="round"/>'),
  thumbs: svg('<path d="M8 11v9H4v-9Zm2 9V11l4-7c1.6 0 2.5 1.2 2.1 2.8L15.4 10H20a1.6 1.6 0 0 1 1.6 2l-1.7 6.6A2 2 0 0 1 18 20Z" fill="#FFD27A" stroke="#9A5714" stroke-width="1.4" stroke-linejoin="round"/>'),
  dot: svg('<circle cx="12" cy="12" r="3.2" fill="#5E463E"/>'),
  cup: svg('<path d="M5 8h11l-1.2 10a2 2 0 0 1-2 1.8H8.2a2 2 0 0 1-2-1.8Z" fill="#F6E3C2" stroke="#5E463E" stroke-width="1.4" stroke-linejoin="round"/><path d="M16 10h2a2.4 2.4 0 0 1 0 4.8h-1.6" fill="none" stroke="#5E463E" stroke-width="1.4"/><path d="M8 3.6c0 1.2 1 1.4 1 2.6M12 3c0 1.2 1 1.4 1 2.6" fill="none" stroke="#9A8F86" stroke-width="1.4" stroke-linecap="round"/>'),
};

const DISH_SVG = {
  claypot: svg('<path d="M4 11h16l-1.6 7.2a2 2 0 0 1-2 1.6H7.6a2 2 0 0 1-2-1.6Z" fill="#C8643B" stroke="#7A3A1E" stroke-width="1.4" stroke-linejoin="round"/><path d="M3 11c0-2.6 4-4.5 9-4.5s9 1.9 9 4.5" fill="#E9C79A" stroke="#7A3A1E" stroke-width="1.4"/><path d="M9 4c0 1.2 1 1.4 1 2.5M13 3c0 1.2 1 1.4 1 2.5" fill="none" stroke="#9A8F86" stroke-width="1.4" stroke-linecap="round"/>'),
  baguette: svg('<rect x="2.5" y="9" width="19" height="7" rx="3.5" transform="rotate(-18 12 12.5)" fill="#E3A957" stroke="#8A5A1E" stroke-width="1.4"/><path d="M8 9.2l1.2 3.6M12 8l1.2 3.6M16 7l1.2 3.4" stroke="#8A5A1E" stroke-width="1.2" stroke-linecap="round"/>'),
  cup: svg('<path d="M6 8h12l-1.3 11a2 2 0 0 1-2 1.8H9.3a2 2 0 0 1-2-1.8Z" fill="#F6E3C2" stroke="#5E463E" stroke-width="1.4" stroke-linejoin="round"/><path d="M6.6 12h10.8" stroke="#8A5A3E" stroke-width="3"/><path d="M13 8l2-5" stroke="#B23A1A" stroke-width="1.6" stroke-linecap="round"/>'),
  bowl: svg('<path d="M3 11h18a9 8 0 0 1-18 0Z" fill="#F6E3C2" stroke="#5E463E" stroke-width="1.4" stroke-linejoin="round"/><path d="M6 11c1-2.4 3-3.4 6-3.4s5 1 6 3.4" fill="none" stroke="#3E8A6E" stroke-width="1.6"/><path d="M16 3.5l-4 8" stroke="#B23A1A" stroke-width="1.6" stroke-linecap="round"/>'),
  can: svg('<rect x="7" y="4" width="10" height="16" rx="2.4" fill="#E9C79A" stroke="#5E463E" stroke-width="1.4"/><path d="M7 8h10M7 16h10" stroke="#5E463E" stroke-width="1.2"/><circle cx="12" cy="12" r="1.8" fill="#B23A1A"/>'),
  glass: svg('<path d="M7 4h10l-1.2 15a2 2 0 0 1-2 1.8h-3.6a2 2 0 0 1-2-1.8Z" fill="#F6E3C2" stroke="#5E463E" stroke-width="1.4" stroke-linejoin="round"/><path d="M7.6 10h8.8" stroke="#C8643B" stroke-width="3"/>'),
  roll: svg('<rect x="3" y="7" width="18" height="10" rx="5" fill="#FFF4DE" stroke="#5E463E" stroke-width="1.4"/><path d="M8 7v10M13 7v10" stroke="#3E8A6E" stroke-width="1.6"/><circle cx="18" cy="12" r="1.6" fill="#E9A57A"/>'),
};

/** Generic doodle per menu class (v6 2.5): baguette, claypot, bowl, roll, cup, can, glass. Never per-item art. */
const CLASS_DOODLE: Record<string, keyof typeof DISH_SVG> = { banh_mi: 'baguette', com: 'claypot', bun_pho: 'bowl', small: 'roll', coffee: 'cup', tea_juice: 'cup' };

/** Icon (inline SVG) for a dish id: the game menu's class doodle, or the v5 category icon for a menuData id. */
export function dishIconSvg(dishId: string | undefined): string {
  const game = dishId ? gameMenuItems.find((m) => m.id === dishId) : undefined;
  if (game) {
    if (game.class === 'beer_wine') return game.id === 'g-bia-lon' ? DISH_SVG.can : DISH_SVG.glass;
    return DISH_SVG[CLASS_DOODLE[game.class] ?? 'roll'];
  }
  const item = dishId ? MENU_ITEMS.find((m) => m.id === dishId) : undefined;
  switch (item?.category) {
    case 'com_nieu':
      return DISH_SVG.claypot;
    case 'banh_mi':
      return DISH_SVG.baguette;
    case 'refreshers':
      return DISH_SVG.cup;
    default:
      return DISH_SVG.roll;
  }
}
