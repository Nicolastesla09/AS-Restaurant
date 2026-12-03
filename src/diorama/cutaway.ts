// Cutaway nodes (plan 3.5): roof and front wall fade to 15 % opacity when the camera is close so the kitchen is visible.
import { Material, Mesh, type Object3D } from 'three';
import type { ToonFactory } from './materials/toon.ts';

export const CUTAWAY_MIN_OPACITY = 0.15;
/** Zoom at which the fade starts and at which it is complete. */
// The default framing (about 1.2x on a desktop, 1.6x on a phone) already shows the kitchen, so Anh and Son read without zooming.
export const CUTAWAY_ZOOM_START = 1.0;
export const CUTAWAY_ZOOM_END = 1.3;

/** Opacity for a camera zoom. With reduced motion the change is a single step instead of a gradual fade. */
export function cutawayOpacityForZoom(zoom: number, reducedMotion: boolean): number {
  if (reducedMotion) return zoom >= (CUTAWAY_ZOOM_START + CUTAWAY_ZOOM_END) / 2 ? CUTAWAY_MIN_OPACITY : 1;
  const t = Math.min(1, Math.max(0, (zoom - CUTAWAY_ZOOM_START) / (CUTAWAY_ZOOM_END - CUTAWAY_ZOOM_START)));
  return 1 - t * (1 - CUTAWAY_MIN_OPACITY);
}

export interface Cutaway {
  setOpacity(opacity: number): boolean;
  readonly opacity: number;
}

/** Gives each cutaway node private copies of its materials so only those nodes fade. */
export function createCutaway(nodes: readonly Object3D[], factory: ToonFactory): Cutaway {
  const mats: Material[] = [];
  const base: number[] = [];
  for (const node of nodes) {
    node.traverse((o) => {
      const mesh = o as Mesh;
      if (!mesh.isMesh) return;
      const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const copies = list.map((m) => {
        const c = factory.fadeCopy(m);
        c.transparent = false;
        mats.push(c);
        base.push(m.opacity);
        return c;
      });
      mesh.material = Array.isArray(mesh.material) ? copies : copies[0];
      mesh.castShadow = false; // a faded wall must not shadow the kitchen
    });
  }
  let current = 1;
  return {
    get opacity() {
      return current;
    },
    setOpacity(opacity) {
      if (Math.abs(opacity - current) < 0.005) return false;
      current = opacity;
      mats.forEach((m, i) => {
        m.opacity = base[i] * opacity;
        const transparent = opacity < 0.999 || base[i] < 0.999;
        // three compiles an OPAQUE define into opaque materials (alpha is forced to 1), so the flip needs a recompile.
        if (m.transparent !== transparent) m.needsUpdate = true;
        m.transparent = transparent;
        m.depthWrite = !transparent;
      });
      return true;
    },
  };
}
