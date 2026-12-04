import React from 'react';
import { Settings } from 'lucide-react';
import { BTN_PLAIN } from './styles.ts';
import type { HudText } from './text.ts';

import { CAMERA_ORDER, type CameraButtonKey } from './cameraKeys.ts';

interface CameraBarProps {
  t: HudText;
  ready: boolean;
  settingsOpen: boolean;
  /** True while the camera is inside the restaurant. */
  inside: boolean;
  onCamera: (key: CameraButtonKey) => void;
  onToggleSettings: () => void;
  /** The Thử vai button (only after the opening). */
  role?: { label: string; open: boolean; onToggle: () => void };
}

/** Zoom and preset camera buttons plus the settings toggle. */
export const CameraBar: React.FC<CameraBarProps> = ({ t, ready, settingsOpen, inside, onCamera, onToggleSettings, role }) => (
  <nav className="flex flex-wrap gap-2 px-4 py-3 border-t border-[#5E463E]/15 mt-3" aria-label={t.scene}>
    {CAMERA_ORDER.map((key) => (
      <button key={key} type="button" disabled={!ready} onClick={() => onCamera(key)} className={BTN_PLAIN} {...(key === 'interior' ? { 'aria-pressed': inside, 'data-testid': 'camera-interior' } : {})}>
        {key === 'interior' && inside ? t.buttons.exterior : t.buttons[key]}
      </button>
    ))}
    {role && (
      <button type="button" disabled={!ready} onClick={role.onToggle} aria-expanded={role.open} aria-controls="role-region" className={BTN_PLAIN} data-testid="open-role-panel">
        {role.label}
      </button>
    )}
    <button type="button" onClick={onToggleSettings} aria-expanded={settingsOpen} aria-controls="settings-region" className={BTN_PLAIN} data-testid="open-settings">
      <Settings className="w-4 h-4" aria-hidden="true" />
      {t.settings}
    </button>
  </nav>
);
