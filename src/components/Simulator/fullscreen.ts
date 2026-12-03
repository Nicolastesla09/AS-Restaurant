// Full screen for the Mini Phoenix root (v5 5.1). Native Fullscreen API first, CSS "fill the viewport" fallback
// whenever the API is missing or refused (sandboxed iframe, iPhone Safari, permissions policy). Never throws.
export type FullscreenMode = 'off' | 'native' | 'fill';

type FsDoc = Pick<Document, 'fullscreenEnabled' | 'fullscreenElement' | 'exitFullscreen' | 'addEventListener' | 'removeEventListener'> & {
  webkitFullscreenElement?: Element | null;
  webkitFullscreenEnabled?: boolean;
  webkitExitFullscreen?: () => void;
};
export interface FullscreenDeps {
  doc: FsDoc;
}

type FsElement = HTMLElement & { webkitRequestFullscreen?: () => void | Promise<void> };

const defaultDeps = (): FullscreenDeps | undefined => (typeof document === 'undefined' ? undefined : { doc: document as FsDoc });

/** Must be called synchronously inside the click handler (user activation): the request is issued before the first await. */
export async function enterFullscreen(el: HTMLElement, deps: FullscreenDeps | undefined = defaultDeps()): Promise<FullscreenMode> {
  try {
    const doc = deps?.doc;
    const fs = el as FsElement;
    if (doc?.fullscreenEnabled && typeof el.requestFullscreen === 'function') {
      await el.requestFullscreen({ navigationUI: 'hide' });
      return 'native';
    }
    // the prefixed API is only for browsers without the standard one (older iPad Safari); Chromium also exposes it
    // as an alias that does not throw when the frame is not allowed, so a defined fullscreenEnabled settles it
    if (doc?.fullscreenEnabled === undefined && doc?.webkitFullscreenEnabled !== false && typeof fs.webkitRequestFullscreen === 'function') {
      await fs.webkitRequestFullscreen();
      return 'native';
    }
  } catch {
    // refused: fall through to the CSS mode
  }
  return 'fill';
}

export async function exitFullscreen(mode: FullscreenMode, deps: FullscreenDeps | undefined = defaultDeps()): Promise<void> {
  if (mode !== 'native') return;
  try {
    const doc = deps?.doc;
    if (!doc) return;
    if (doc.fullscreenElement && typeof doc.exitFullscreen === 'function') await doc.exitFullscreen();
    else if (doc.webkitFullscreenElement && typeof doc.webkitExitFullscreen === 'function') await doc.webkitExitFullscreen();
  } catch {
    // already out
  }
}

/** Calls back with whether a native full screen element is active. Returns the unsubscribe function. */
export function onFullscreenChange(cb: (nativeActive: boolean) => void, deps: FullscreenDeps | undefined = defaultDeps()): () => void {
  const doc = deps?.doc;
  if (!doc) return () => undefined;
  const handler = () => cb(Boolean(doc.fullscreenElement ?? doc.webkitFullscreenElement));
  doc.addEventListener('fullscreenchange', handler);
  doc.addEventListener('webkitfullscreenchange', handler);
  return () => {
    doc.removeEventListener('fullscreenchange', handler);
    doc.removeEventListener('webkitfullscreenchange', handler);
  };
}
