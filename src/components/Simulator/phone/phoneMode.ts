// Phone mode (v6 11.3): full screen plus a landscape lock where the browser allows it, otherwise a rotate prompt.
// Pure with injected dependencies, so node tests can drive it with fakes. Never throws.
import { enterFullscreen, exitFullscreen, type FullscreenDeps, type FullscreenMode } from '../fullscreen.ts';

export type PhoneLayout = 'landscape' | 'rotate_prompt' | 'css_rotated' | 'portrait';

export interface PhoneModeResult {
  fullscreen: FullscreenMode;
  locked: boolean;
  layout: PhoneLayout;
}

export interface PhoneDeps {
  fullscreen?: FullscreenDeps;
  /** `screen.orientation` (missing on iPhone Safari). */
  orientation?: { lock?: (o: 'landscape') => Promise<void>; unlock?: () => void } | null;
  /** Whether the viewport is wider than tall right now. */
  isLandscape?: () => boolean;
  /** Subscribes to anything that can change the orientation; returns the unsubscribe function. */
  subscribe?: (cb: () => void) => () => void;
}

function defaults(): PhoneDeps {
  if (typeof window === 'undefined') return {};
  return {
    orientation: (typeof screen !== 'undefined' ? screen.orientation : null) as PhoneDeps['orientation'],
    isLandscape: () => (typeof window.matchMedia === 'function' ? window.matchMedia('(orientation: landscape)').matches : window.innerWidth > window.innerHeight),
    subscribe: (cb) => {
      const mq = typeof window.matchMedia === 'function' ? window.matchMedia('(orientation: landscape)') : null;
      mq?.addEventListener?.('change', cb);
      window.addEventListener('resize', cb);
      window.visualViewport?.addEventListener('resize', cb);
      return () => {
        mq?.removeEventListener?.('change', cb);
        window.removeEventListener('resize', cb);
        window.visualViewport?.removeEventListener('resize', cb);
      };
    },
  };
}

/** Call synchronously inside the click handler (user activation), like enterFullscreen. Never throws. */
export async function enterPhoneMode(root: HTMLElement, deps: PhoneDeps = defaults()): Promise<PhoneModeResult> {
  let fullscreen: FullscreenMode = 'fill';
  let locked = false;
  try {
    // the fullscreen request is issued before the first await (user activation)
    fullscreen = await enterFullscreen(root, deps.fullscreen);
    const o = deps.orientation;
    if (fullscreen === 'native' && o && typeof o.lock === 'function') {
      try {
        await o.lock('landscape');
        locked = true;
      } catch {
        locked = false; // iOS or a refusal: the rotate prompt takes over
      }
    }
  } catch {
    // enterFullscreen never throws; kept for safety
  }
  const landscape = deps.isLandscape?.() ?? false;
  return { fullscreen, locked, layout: locked || landscape ? 'landscape' : 'rotate_prompt' };
}

/** Unlocks the orientation, then leaves full screen. Never throws. */
export async function exitPhoneMode(state: PhoneModeResult, deps: PhoneDeps = defaults()): Promise<void> {
  try {
    deps.orientation?.unlock?.();
  } catch {
    // not locked
  }
  try {
    await exitFullscreen(state.fullscreen, deps.fullscreen);
  } catch {
    // already out
  }
}

/** Calls back with whether the viewport is landscape whenever it may have changed. Returns the unsubscribe function. */
export function watchOrientation(cb: (landscape: boolean) => void, deps: PhoneDeps = defaults()): () => void {
  const check = () => {
    try {
      cb(deps.isLandscape?.() ?? false);
    } catch {
      // a failing listener must not break the others
    }
  };
  return deps.subscribe ? deps.subscribe(check) : () => undefined;
}
