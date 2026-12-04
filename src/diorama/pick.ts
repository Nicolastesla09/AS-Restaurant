// Tap picking with three-mesh-bvh: the small interactive props (flip sign, claypot lids, ticket) are ray-tested
// with a BVH per geometry, so a tap on the actual mesh hits even where the projected-point test is a bit off.
// The projected-point test in shopFx.ts stays as the generous fallback for fat fingers and for props without meshes.
import { Mesh, Raycaster, Vector2, type BufferGeometry, type Camera, type Object3D } from 'three';
import { acceleratedRaycast, computeBoundsTree, disposeBoundsTree } from 'three-mesh-bvh';
import type { ActorPickable } from './actors/pickProxies.ts';
import type { HotspotId } from './shopFx.ts';

/** What a tap landed on: a hot spot (sign, pot, mailbox, ticket, door, menu) or a character (a car answers with its driver). */
export type PickHit = { kind: 'hotspot'; id: HotspotId } | { kind: 'actor'; id: string };

export interface PickTarget {
  id: HotspotId;
  object: Object3D;
}

// Patch once; BVH only kicks in for geometries that have a boundsTree.
(Mesh.prototype as unknown as { raycast: unknown }).raycast = acceleratedRaycast;

export interface Picker {
  /** Nearest hot spot or actor under the pointer (normalised device coordinates), or null. Actors come from the caller each time. */
  pick(ndcX: number, ndcY: number, camera: Camera, actors?: readonly ActorPickable[]): PickHit | null;
  dispose(): void;
}

const shown = (o: Object3D | null): boolean => {
  for (let n = o; n; n = n.parent) if (!n.visible) return false;
  return true;
};

export function createPicker(targets: readonly PickTarget[]): Picker {
  const geometries = new Set<BufferGeometry>();
  const owner = new Map<Object3D, HotspotId>();
  const meshes: Mesh[] = [];
  for (const t of targets) {
    t.object.traverse((o) => {
      const m = o as Mesh;
      if (!m.isMesh) return;
      meshes.push(m);
      owner.set(m, t.id);
      if (!geometries.has(m.geometry)) {
        geometries.add(m.geometry);
        (m.geometry as BufferGeometry & { computeBoundsTree: typeof computeBoundsTree }).computeBoundsTree = computeBoundsTree;
        (m.geometry as BufferGeometry & { computeBoundsTree: () => void }).computeBoundsTree();
      }
    });
  }
  const raycaster = new Raycaster();
  (raycaster as Raycaster & { firstHitOnly?: boolean }).firstHitOnly = true;
  const ndc = new Vector2();
  return {
    pick(x, y, camera, actors = []) {
      if (meshes.length === 0 && actors.length === 0) return null;
      ndc.set(x, y);
      raycaster.setFromCamera(ndc, camera);
      const actorOf = new Map<Object3D, ActorPickable>();
      for (const a of actors) {
        a.proxy.updateWorldMatrix(true, false);
        actorOf.set(a.proxy, a);
      }
      // one sorted list of hits: whatever is nearest to the camera wins, hot spot or character
      const hits = raycaster.intersectObjects([...meshes, ...actorOf.keys()], false);
      for (const h of hits) {
        const a = actorOf.get(h.object);
        if (a) {
          if (a.owner === null || shown(a.owner)) return { kind: 'actor', id: a.id };
          continue;
        }
        const id = owner.get(h.object);
        if (id && shown(h.object)) return { kind: 'hotspot', id };
      }
      return null;
    },
    dispose() {
      for (const g of geometries) (g as BufferGeometry & { disposeBoundsTree?: typeof disposeBoundsTree }).disposeBoundsTree?.call(g);
      geometries.clear();
      owner.clear();
      meshes.length = 0;
    },
  };
}
