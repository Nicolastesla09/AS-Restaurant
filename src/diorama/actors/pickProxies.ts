// Invisible pick proxies (v5 8.5): every person gets a shared cylinder, every car a shared box, both with a BVH built once
// per geometry. The proxies have `visible = false` so they are never drawn (no draw calls); the picker ray-tests them anyway and
// checks the owning actor's visibility itself. Characters are never ray-tested through their skinned meshes.
import { BoxGeometry, CylinderGeometry, Mesh, MeshBasicMaterial, type BufferGeometry, type Object3D } from 'three';
import { acceleratedRaycast, computeBoundsTree, disposeBoundsTree } from 'three-mesh-bvh';

(Mesh.prototype as unknown as { raycast: unknown }).raycast = acceleratedRaycast;

/** Person proxy: a 0.38 m radius, 1.25 m tall cylinder in the character's own units (the group scales it with the actor). */
export const PERSON_PROXY = { radius: 0.38, height: 1.25 } as const;
/** Car proxy: width, height and length in metres. */
export const CAR_PROXY = { width: 2.0, height: 1.6, length: 4.4 } as const;

/** One tappable character or car: the id the host gets back, the proxy mesh and the object whose visibility decides if it is tappable. */
export interface ActorPickable {
  id: string;
  proxy: Object3D;
  /** The proxy is only a hit while this and its parents are visible; null means always. */
  owner: Object3D | null;
}

export interface PickProxies {
  /** A new person proxy to add as a child of a character group. */
  person(id: string): Mesh;
  /** A new car proxy to place at the car every frame. */
  car(id: string): Mesh;
  dispose(): void;
}

export function createPickProxies(): PickProxies {
  const personGeo = new CylinderGeometry(PERSON_PROXY.radius, PERSON_PROXY.radius, PERSON_PROXY.height, 10).translate(0, PERSON_PROXY.height / 2, 0);
  const carGeo = new BoxGeometry(CAR_PROXY.width, CAR_PROXY.height, CAR_PROXY.length).translate(0, CAR_PROXY.height / 2, 0);
  for (const g of [personGeo, carGeo] as (BufferGeometry & { computeBoundsTree: typeof computeBoundsTree })[]) {
    g.computeBoundsTree = computeBoundsTree;
    g.computeBoundsTree();
  }
  // never rendered: the meshes are invisible; the material only has to exist (two-sided so a ray from inside still hits)
  const material = new MeshBasicMaterial({ visible: false });
  const make = (geo: BufferGeometry, id: string, kind: string): Mesh => {
    const m = new Mesh(geo, material);
    m.visible = false;
    m.name = `pick:${kind}:${id}`;
    m.userData.pickId = id;
    return m;
  };
  return {
    person: (id) => make(personGeo, id, 'person'),
    car: (id) => make(carGeo, id, 'car'),
    dispose() {
      (personGeo as BufferGeometry & { disposeBoundsTree?: typeof disposeBoundsTree }).disposeBoundsTree?.call(personGeo);
      (carGeo as BufferGeometry & { disposeBoundsTree?: typeof disposeBoundsTree }).disposeBoundsTree?.call(carGeo);
      personGeo.dispose();
      carGeo.dispose();
      material.dispose();
    },
  };
}
