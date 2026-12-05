// v7: the hand-built slab ground sits inside the OpenStreetMap city. Its lot is painted with a brown "dirt" swatch of the shared palette,
// which shows as a darker rectangle with a hard edge against the city's sand. The dirt vertices are pointed at the sand swatch instead, so
// the lot and the city are one ground (the roads, lane paint and other swatches stay). Runs once on load; no per-frame cost.
import type { BufferAttribute, Mesh, MeshToonMaterial, Object3D, Texture } from 'three';

/** Added to the slab ground so the lot reads as the same sand as the city around it. */
/** Share of the baked vertex darkening kept on the sand of the slab. */
export const SLAB_KEEP = 0.25;

const near = (c: number[], r: number, g: number, b: number, tol: number) => Math.abs(c[0] - r) <= tol && Math.abs(c[1] - g) <= tol && Math.abs(c[2] - b) <= tol;

function reader(tex: Texture): ((u: number, v: number) => number[]) | null {
  const im = tex.image as CanvasImageSource & { width: number; height: number };
  if (!im || typeof document === 'undefined') return null;
  try {
    const cv = document.createElement('canvas');
    cv.width = im.width;
    cv.height = im.height;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(im, 0, 0);
    const data = ctx.getImageData(0, 0, cv.width, cv.height).data;
    return (u, v) => {
      const x = Math.min(cv.width - 1, Math.max(0, Math.floor(u * cv.width)));
      const y = Math.min(cv.height - 1, Math.max(0, Math.floor((tex.flipY ? 1 - v : v) * cv.height)));
      const k = (y * cv.width + x) * 4;
      return [data[k], data[k + 1], data[k + 2]];
    };
  } catch {
    return null;
  }
}

/** A ground-level vertex of a merged static mesh inside the slab and outside the restaurant (its floors keep their own swatches). */
function flatLot(pos: BufferAttribute, i: number): boolean {
  const y = pos.getY(i);
  const x = pos.getX(i);
  const z = pos.getZ(i);
  if (y > 0.3 || y < -0.05) return false;
  if (x < -68 || x > 64 || z < -60 || z > 70) return false;
  return !(x > -14.5 && x < 10.5 && z > -19.5 && z < 1.8);
}

/** Points the dirt swatch of the slab ground at the sand swatch. Returns how many vertices moved. */
export function blendSlabGround(root: Object3D): number {
  let moved = 0;
  root.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh) return;
    const isMerged = !/^SM_ground(_far)?$/.test(o.name);
    if (isMerged && !/^(merged:M_atlas.*)?$/.test(o.name)) return;
    const g = mesh.geometry;
    const map = (mesh.material as MeshToonMaterial).map;
    const uv = g?.getAttribute('uv') as BufferAttribute | undefined;
    if (!uv || !map || g.userData.slabBlended) return;
    const read = reader(map);
    if (!read) return;
    let sand: [number, number] | null = null;
    for (let i = 0; i < uv.count && !sand; i++) if (near(read(uv.getX(i), uv.getY(i)), 233, 199, 154, 3)) sand = [uv.getX(i), uv.getY(i)];
    if (!sand) return;
    const pos = g.getAttribute('position') as BufferAttribute;
    const col = g.getAttribute('color') as BufferAttribute | undefined;
    for (let i = 0; i < uv.count; i++) {
      // in the merged static mesh only the flat ground-level vertices (the lot's dirt), never a prop that uses the same swatch
      if (isMerged && !flatLot(pos, i)) continue;
      const c = read(uv.getX(i), uv.getY(i));
      if (near(c, 195, 166, 136, 4)) {
        uv.setXY(i, sand[0], sand[1]);
        moved++;
        if (col) col.setXYZ(i, 1 - (1 - col.getX(i)) * SLAB_KEEP, 1 - (1 - col.getY(i)) * SLAB_KEEP, 1 - (1 - col.getZ(i)) * SLAB_KEEP);
      }
    }
    uv.needsUpdate = true;
    // the baked darkening under the lot: kept only a little, so the lot and the city ground meet without an edge
    if (col) {
      for (let i = 0; i < col.count; i++) {
        if (isMerged && !flatLot(pos, i)) continue;
        if (!near(read(uv.getX(i), uv.getY(i)), 233, 199, 154, 3)) continue;
        col.setXYZ(i, 1 - (1 - col.getX(i)) * SLAB_KEEP, 1 - (1 - col.getY(i)) * SLAB_KEEP, 1 - (1 - col.getZ(i)) * SLAB_KEEP);
      }
      col.needsUpdate = true;
    }
    g.userData.slabBlended = true;
  });
  return moved;
}
