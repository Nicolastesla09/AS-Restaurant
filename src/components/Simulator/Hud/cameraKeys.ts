import type { HudText } from './text.ts';

export type CameraButtonKey = Exclude<keyof HudText['buttons'], 'exterior'>;
export const CAMERA_ORDER: CameraButtonKey[] = ['zoomIn', 'zoomOut', 'center', 'kitchen', 'lane', 'interior', 'city', 'airport', 'downtown', 'menu'];
