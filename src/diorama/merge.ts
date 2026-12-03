// Draw-call budget (M8 step 4): the static set dressing arrives from Blender as dozens of small meshes that share two
// materials (atlas and outline). Everything that never moves or fades is baked into one mesh per material and shadow
// flag. Nodes the code animates or looks up by name (claypot lids, flip sign, glow quads, the cutaway roof and front
// wall, the ground used for bounds) stay as they are.
import { BufferAttribute, BufferGeometry, Mesh, type Material, type Object3D } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const KEEP = /^(SM_ground|SM_lid_|SM_flipsign|SM_glow_|SM_.*cutaway|SM_neon|SM_photo|SM_shadesail|SM_frontwall_glass)/;
const REQUIRED = ['position', 'normal'] as const;

function underKept(o: Object3D, root: Object3D): boolean {
  for (let n: Object3D | null = o; n && n !== root; n = n.parent) if (KEEP.test(n.name)) return true;
  return false;
}

/** The `zone` extra of a node or its nearest ancestor ('far', 'near', 'building'), if any. */
export function zoneOf(o: Object3D): string | null {
  for (let n: Object3D | null = o; n; n = n.parent) {
    const z = n.userData?.zone;
    if (typeof z === 'string') return z;
  }
  return null;
}

function shown(o: Object3D): boolean {
  for (let n: Object3D | null = o; n; n = n.parent) if (!n.visible) return false;
  return true;
}

function floatCopy(src: BufferAttribute): BufferAttribute {
  const out = new Float32Array(src.count * src.itemSize);
  for (let i = 0; i < src.count; i++) for (let k = 0; k < src.itemSize; k++) out[i * src.itemSize + k] = src.getComponent(i, k);
  return new BufferAttribute(out, src.itemSize);
}

export interface MergeResult {
  /** Meshes removed and meshes added, for the draw-call report. */
  before: number;
  after: number;
}

export function mergeStaticMeshes(root: Object3D): MergeResult {
  root.updateMatrixWorld(true);
  const groups = new Map<string, { zone: 'far' | 'other'; material: Material; cast: boolean; receive: boolean; order: number; meshes: Mesh[] }>();
  root.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh || (m as unknown as { isSkinnedMesh?: boolean }).isSkinnedMesh || (m as unknown as { isBatchedMesh?: boolean }).isBatchedMesh) return;
    if (Array.isArray(m.material) || !shown(m) || underKept(m, root)) return;
    const mat = m.material;
    if (mat.name !== 'M_atlas' && mat.name !== 'M_outline') return;
    if (!REQUIRED.every((a) => m.geometry.getAttribute(a))) return;
    // far ground and planting merge apart from the lot so the interior view can hide them with one flag
    const zone = zoneOf(m) === 'far' ? 'far' : 'other';
    const key = `${mat.uuid}|${m.castShadow}|${m.receiveShadow}|${m.renderOrder}|${zone}`;
    let g = groups.get(key);
    if (!g) groups.set(key, (g = { zone, material: mat, cast: m.castShadow, receive: m.receiveShadow, order: m.renderOrder, meshes: [] }));
    g.meshes.push(m);
  });

  let before = 0;
  let after = 0;
  for (const g of groups.values()) {
    if (g.meshes.length < 2) continue;
    const parts: BufferGeometry[] = [];
    // only attributes every mesh of the group has survive (mergeGeometries needs identical sets)
    const names = Object.keys(g.meshes[0].geometry.attributes).filter((n) => g.meshes.every((m) => m.geometry.getAttribute(n)));
    for (const m of g.meshes) {
      const geo = new BufferGeometry();
      for (const a of names) geo.setAttribute(a, floatCopy(m.geometry.getAttribute(a) as BufferAttribute));
      const idx = m.geometry.index;
      if (idx) geo.setIndex(Array.from(idx.array as ArrayLike<number>));
      geo.applyMatrix4(m.matrixWorld);
      parts.push(geo.index ? geo.toNonIndexed() : geo);
    }
    const merged = mergeGeometries(parts, false);
    parts.forEach((p) => p.dispose());
    if (!merged) continue;
    merged.computeBoundingSphere();
    merged.computeBoundingBox();
    const mesh = new Mesh(merged, g.material);
    mesh.name = `merged:${(g.material as Material).name}${g.cast ? ':shadow' : ''}${g.zone === 'far' ? ':far' : ''}`;
    mesh.userData.zone = g.zone;
    mesh.castShadow = g.cast;
    mesh.receiveShadow = g.receive;
    mesh.renderOrder = g.order;
    mesh.matrixAutoUpdate = false;
    root.add(mesh);
    for (const m of g.meshes) {
      m.removeFromParent();
      m.geometry.dispose();
    }
    before += g.meshes.length;
    after += 1;
  }
  return { before, after };
}
