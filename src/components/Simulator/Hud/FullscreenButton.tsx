import React from 'react';
import { Maximize2, Minimize2 } from 'lucide-react';
import { BTN_PLAIN } from './styles.ts';
import type { HudText } from './text.ts';

interface FullscreenButtonProps {
  t: HudText;
  active: boolean;
  disabled?: boolean;
  /** Icon only (the full-screen top bar); the accessible label stays. */
  compact?: boolean;
  onToggle: () => void;
}

/** Toàn màn hình / Full screen. The click handler must call the Fullscreen API synchronously. */
export const FullscreenButton = React.forwardRef<HTMLButtonElement, FullscreenButtonProps>(({ t, active, disabled, compact, onToggle }, ref) => {
  const label = active ? t.exitFullscreen : t.fullscreen;
  const Icon = active ? Minimize2 : Maximize2;
  return (
    <button ref={ref} type="button" disabled={disabled} onClick={onToggle} aria-pressed={active} aria-label={label} title={label} data-testid="fullscreen-toggle" className={`${BTN_PLAIN} whitespace-nowrap shrink-0 ${compact ? 'min-w-[44px] justify-center !px-2' : ''}`}>
      <Icon className="w-4 h-4" aria-hidden="true" />
      {!compact && label}
    </button>
  );
});
FullscreenButton.displayName = 'FullscreenButton';
