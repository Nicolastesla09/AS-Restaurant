// The bánh mì being built on SPOT_banhmi_board (v6 3.7): ONE InstancedMesh of a unit box, at most 12 instances (two bread halves,
// nine layers, or the wrapped loaf). It exists only while the player's build is open, so AI builds cost nothing; it is hidden on the
// Battery saver tier and while the viewer is more than 12 m away. Colours come from the instance colour on one shared toon
// material (+1 draw call). Reduced motion: layers appear without the little drop.
import { BoxGeometry, Color, DynamicDrawUsage, InstancedMesh, Matrix4, MeshToonMaterial, Quaternion, Vector3, type DataTexture, type Object3D } from 'three';
import { drawnLayers } from '../../components/Simulator/Roles/benchModel.ts';
import type { SimEvent, BanhMiSpec } from '../../sim/types.ts';

/** Instances: bottom bread, up to nine layers, top bread; the wrapped loaf uses one. */
export const MAX_INSTANCES = 12;
/** Farther than this from the viewer the build is not drawn (v6 3.7). */
export const SHOW_WITHIN_M = 12;

const BREAD = '#E8B96A';
const PAPER = '#F4E6C8';
const W = 0.62;
const D = 0.17;
const LAYER_H = 0.034;
const BREAD_H = 0.06;
const DROP_M = 0.16;
const DROP_S = 0.18;
const WRAPPED_KEEP_S = 7;

export interface BanhMiLayers {
  readonly mesh: InstancedMesh;
  /** Reacts to the sim events that matter (build_opened, banh_mi_layer, banh_mi_built); everything else is ignored. */
  onEvent(e: SimEvent): void;
  /** Advances the drop and the wrapped timer; `viewer` is the camera position (null: unknown, treated as near). */
  update(dtSec: number, viewer: { x: number; y: number; z: number } | null): void;
  setEnabled(on: boolean): void;
  setReduced(on: boolean): void;
  /** Hides everything (a new sim session starts). */
  reset(): void;
  /** Instances in use now (0 when hidden), for tests and the perf report. */
  count(): number;
  dispose(): void;
}

export interface LayersOptions {
  parent: Object3D;
  /** SPOT_banhmi_board: position (x, y, z) in metres and the facing (x, z). */
  board: { pos: readonly [number, number, number]; facing: readonly [number, number] };
  gradientMap: DataTexture;
  enabled: boolean;
  reduced: boolean;
}

/** Where the sandwich lies: on the counter strip in front of the board marker, to one side of the cook so the body does not hide it. */
export function boardPlacement(board: LayersOptions['board']): { x: number; y: number; z: number } {
  const [fx, fz] = board.facing;
  // the counter top is about a metre ahead of the marker at y = 1.07 (measured on restaurant.glb); sideways = marker's right
  return { x: board.pos[0] + fx * 1.05 + -fz * 0.55, y: 1.07, z: board.pos[2] + fz * 1.05 + fx * 0.55 };
}

export function createBanhMiLayers(opts: LayersOptions): BanhMiLayers {
  const geometry = new BoxGeometry(1, 1, 1);
  const material = new MeshToonMaterial({ color: 0xffffff, gradientMap: opts.gradientMap });
  const mesh = new InstancedMesh(geometry, material, MAX_INSTANCES);
  mesh.name = 'BanhMiLayers';
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.count = 0;
  mesh.visible = false;
  opts.parent.add(mesh);
  const at = boardPlacement(opts.board);
  const yaw = Math.atan2(opts.board.facing[0], opts.board.facing[1]);
  const quat = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), yaw);
  const m4 = new Matrix4();
  const scale = new Vector3();
  const pos = new Vector3();
  const colour = new Color();

  let enabled = opts.enabled;
  let reduced = opts.reduced;
  let near = true;
  let open = false;
  let parts: Partial<BanhMiSpec> = {};
  let wrapped = false;
  let wrappedLeft = 0;
  /** Seconds since each layer id appeared (drives the drop). */
  const age = new Map<string, number>();
  let dirty = false;

  const put = (i: number, y: number, h: number, hex: string, w = W, d = D) => {
    pos.set(at.x, y + h / 2, at.z);
    scale.set(w, h, d);
    // the long side runs along the counter: rotate the box with the board's yaw
    m4.compose(pos, quat, scale);
    mesh.setMatrixAt(i, m4);
    mesh.setColorAt(i, colour.set(hex));
  };

  const rebuild = () => {
    dirty = false;
    if (wrapped) {
      put(0, at.y, 0.12, PAPER, W + 0.08, D + 0.02);
      mesh.count = 1;
    } else if (open) {
      const layers = drawnLayers(parts);
      let y = at.y;
      put(0, y, BREAD_H, BREAD);
      y += BREAD_H;
      let i = 1;
      for (const l of layers) {
        const dropped = reduced ? 0 : Math.max(0, 1 - (age.get(l.id) ?? DROP_S) / DROP_S) * DROP_M;
        put(i++, y + dropped, LAYER_H, l.colour, W - 0.04, D - 0.02);
        y += LAYER_H;
      }
      put(i++, y, BREAD_H, BREAD);
      mesh.count = i;
    } else mesh.count = 0;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  };

  const apply = () => {
    mesh.visible = enabled && near && mesh.count > 0;
  };

  return {
    mesh,
    onEvent(e) {
      switch (e.type) {
        case 'build_opened':
          open = true;
          wrapped = false;
          parts = {};
          age.clear();
          dirty = true;
          break;
        case 'banh_mi_layer': {
          if (!open) break;
          const was = drawnLayers(parts).map((l) => l.id);
          (parts as Record<string, unknown>)[e.part] = e.value;
          for (const l of drawnLayers(parts)) if (!was.includes(l.id)) age.set(l.id, 0);
          dirty = true;
          break;
        }
        case 'banh_mi_built':
          if (!open) break; // an AI build never opened the bench: nothing to wrap on the board
          open = false;
          wrapped = true;
          wrappedLeft = WRAPPED_KEEP_S;
          dirty = true;
          break;
        default:
          break;
      }
    },
    update(dtSec, viewer) {
      near = !viewer || Math.hypot(viewer.x - at.x, viewer.y - at.y, viewer.z - at.z) <= SHOW_WITHIN_M;
      if (wrapped) {
        wrappedLeft -= dtSec;
        if (wrappedLeft <= 0) {
          wrapped = false;
          dirty = true;
        }
      }
      if (open && !reduced && age.size > 0) {
        for (const [id, a] of age) {
          if (a < DROP_S) {
            age.set(id, a + dtSec);
            dirty = true;
          }
        }
      }
      if (dirty) rebuild();
      apply();
    },
    setEnabled(on) {
      enabled = on;
      apply();
    },
    setReduced(on) {
      reduced = on;
      dirty = true;
    },
    reset() {
      open = false;
      wrapped = false;
      parts = {};
      age.clear();
      dirty = true;
    },
    count: () => (mesh.visible ? mesh.count : 0),
    dispose() {
      mesh.removeFromParent();
      geometry.dispose();
      material.dispose();
      mesh.dispose();
    },
  };
}
