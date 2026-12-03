import React from 'react';
import { Settings } from 'lucide-react';
import { BTN_PLAIN } from './styles.ts';
import type { HudText } from './text.ts';

export type CameraButtonKey = keyof HudText['buttons'];
const CAMERA_ORDER: CameraButtonKey[] = ['zoomIn', 'zoomOut', 'center', 'kitchen', 'lane'];

interface CameraBarProps {
  t: HudText;
  ready: boolean;
  settingsOpen: boolean;
  onCamera: (key: CameraButtonKey) => void;
  onToggleSettings: () => void;
}

/** Zoom and preset camera buttons plus the settings toggle. */
export const CameraBar: React.FC<CameraBarProps> = ({ t, ready, settingsOpen, onCamera, onToggleSettings }) => (
  <nav className="flex flex-wrap gap-2 px-4 py-3 border-t border-[#5E463E]/15 mt-3" aria-label={t.scene}>
    {CAMERA_ORDER.map((key) => (
      <button key={key} type="button" disabled={!ready} onClick={() => onCamera(key)} className={BTN_PLAIN}>
        {t.buttons[key]}
      </button>
    ))}
    <button type="button" onClick={onToggleSettings} aria-expanded={settingsOpen} aria-controls="settings-region" className={BTN_PLAIN} data-testid="open-settings">
      <Settings className="w-4 h-4" aria-hidden="true" />
      {t.settings}
    </button>
  </nav>
);
