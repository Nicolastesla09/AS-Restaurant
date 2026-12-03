import type { HudText } from './text.ts';

export type CameraButtonKey = keyof HudText['buttons'];
export const CAMERA_ORDER: CameraButtonKey[] = ['zoomIn', 'zoomOut', 'center', 'kitchen', 'lane'];
