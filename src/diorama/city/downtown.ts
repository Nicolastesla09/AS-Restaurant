// Downtown Phoenix backdrop (OpenStreetMap, built at load from public/models/osm_downtown.json; no Blender step).
// Draw calls: 2 on Medium and High (walls with a window tile map + night emissive map; flat parts in vertex colours),
// 2 on Low (the same, without the emissive map), 1 on Battery saver (the tallest ~20 towers only), plus 1 for the street names that
// show only while the Downtown view is in use. The meshes are static, never cast shadows and are frustum-culled as one block, so
// every other view pays nothing for them.
// Data (c) OpenStreetMap contributors, ODbL 1.0.
import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  DoubleSide,
  Group,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshBasicMaterial,
  MeshToonMaterial,
  PlaneGeometry,
  RepeatWrapping,
  SRGBColorSpace,
  type DataTexture,
} from 'three';
import placementJson from '../../content/downtown.json' with { type: 'json' };
import { buildDowntown, DOWNTOWN_ATTRIBUTION, type DowntownDoc, type DowntownPlacement, type DowntownTier, type MeshData } from './downtownGeo.ts';

export const downtownPlacement = placementJson as unknown as DowntownPlacement;
export { DOWNTOWN_ATTRIBUTION };
export type { DowntownDoc, DowntownTier };

const TILE_W = 128;
const TILE_H = 64;
const LIT: number[][] = [
  [1, 0, 0, 1],
  [0, 1, 0, 0],
];

/** The window tile: 4 bays x 2 floors. `emissive` draws only the lit windows (warm) on black. */
function windowTile(emissive: boolean): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = TILE_W;
  c.height = TILE_H;
  const g = c.getContext('2d');
  if (!g) return null;
  g.fillStyle = emissive ? '#000000' : '#FFFFFF';
  g.fillRect(0, 0, TILE_W, TILE_H);
  const bw = TILE_W / 4;
  const bh = TILE_H / 2;
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 4; col++) {
      const lit = LIT[row][col] === 1;
      if (emissive && !lit) continue;
      g.fillStyle = emissive ? '#FFD48A' : lit ? '#8FA6B3' : '#6F8696';
      // row 0 is the top of the canvas = the upper floor of the tile (v runs upwards)
      g.fillRect(col * bw + 6, (1 - row) * bh + 7, bw - 12, bh - 15);
    }
  }
  return c;
}

function geometryOf(m: MeshData, withUv: boolean): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(m.pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(m.nor), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(m.col), 3));
  if (withUv) g.setAttribute('uv', new BufferAttribute(new Float32Array(m.uv), 2));
  g.setIndex(m.idx.length < 65535 ? new BufferAttribute(new Uint16Array(m.idx), 1) : new BufferAttribute(new Uint32Array(m.idx), 1));
  g.computeBoundingSphere();
  g.computeBoundingBox();
  return g;
}

export interface DowntownFx {
  readonly object: Group;
  /** Which parts are drawn: 'full' (Medium, High), 'low', 'saver' (the tallest towers only) or 'off'. */
  setTier(t: DowntownTier | 'off'): void;
  /** Night amount 0..1: the lit windows come on. */
  setNight(amount: number): void;
  /** The detailed block is drawn (true) or hidden for the skyline LOD to stand in for it (false). */
  setBlockShown(on: boolean): void;
  readonly blockShown: boolean;
  /** Street names (Central Ave, Washington St, Jefferson St, Van Buren St): only at the Downtown view. */
  setLabels(on: boolean): void;
  /** Ground-plane box of everything drawn (for the pan limits). */
  extent(): { minX: number; maxX: number; minZ: number; maxZ: number };
  /** World box (ground slab to the highest roof) for the "in view" test. */
  box(): Box3;
  /** The point the Downtown view looks at and half of its height in metres. */
  shot(): { x: number; z: number; halfH: number };
  /** Street names drawn at the view (for the activity log and tests). */
  streetNames(): string[];
  stats(): { buildings: number; towers: number; roadSegments: number; trees: number; triangles: { walls: number; flat: number; saver: number } };
  /** Draw calls the current tier adds when the block is in view. */
  drawCalls(): number;
  dispose(): void;
}

function labelAtlas(texts: string[]): { canvas: HTMLCanvasElement | null; rowOf: (i: number) => { v0: number; v1: number } } {
  const rows = Math.max(1, texts.length);
  const rowOf = (i: number) => ({ v0: 1 - (i + 1) / rows, v1: 1 - i / rows });
  if (typeof document === 'undefined') return { canvas: null, rowOf };
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96 * rows;
  const g = c.getContext('2d');
  if (!g) return { canvas: null, rowOf };
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  texts.forEach((t, i) => {
    const y = i * 96;
    g.fillStyle = 'rgba(43,36,64,0.82)';
    const r = 30;
    g.beginPath();
    g.moveTo(10 + r, y + 10);
    g.arcTo(502, y + 10, 502, y + 86, r);
    g.arcTo(502, y + 86, 10, y + 86, r);
    g.arcTo(10, y + 86, 10, y + 10, r);
    g.arcTo(10, y + 10, 502, y + 10, r);
    g.closePath();
    g.fill();
    g.fillStyle = '#FFF4DE';
    let size = 52;
    g.font = `800 ${size}px "Plus Jakarta Sans", system-ui, sans-serif`;
    while (g.measureText(t).width > 460 && size > 20) {
      size -= 2;
      g.font = `800 ${size}px "Plus Jakarta Sans", system-ui, sans-serif`;
    }
    g.fillText(t, 256, y + 50);
  });
  return { canvas: c, rowOf };
}

export function createDowntown(doc: DowntownDoc, gradientMap: DataTexture | null, placement: DowntownPlacement = downtownPlacement): DowntownFx {
  const geo = buildDowntown(doc, placement);
  const group = new Group();
  group.name = 'downtown_osm';

  const mapCanvas = windowTile(false);
  const emitCanvas = windowTile(true);
  const textures: CanvasTexture[] = [];
  const tile = (c: HTMLCanvasElement | null): CanvasTexture | null => {
    if (!c) return null;
    const t = new CanvasTexture(c);
    t.wrapS = t.wrapT = RepeatWrapping;
    t.colorSpace = SRGBColorSpace;
    t.minFilter = LinearMipmapLinearFilter;
    t.magFilter = LinearFilter;
    t.anisotropy = 4;
    textures.push(t);
    return t;
  };
  const winMap = tile(mapCanvas);
  const emitMap = tile(emitCanvas);

  const wallMat = new MeshToonMaterial({ vertexColors: true, map: winMap, gradientMap: gradientMap ?? undefined, emissive: 0xffffff, emissiveMap: emitMap, emissiveIntensity: 0 });
  const flatMat = new MeshToonMaterial({ vertexColors: true, gradientMap: gradientMap ?? undefined });
  const geos: BufferGeometry[] = [];
  const mk = (name: string, m: MeshData, uv: boolean, mat: MeshToonMaterial): Mesh => {
    const g = geometryOf(m, uv);
    geos.push(g);
    const mesh = new Mesh(g, mat);
    mesh.name = name;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    return mesh;
  };
  const walls = mk('downtown_walls', geo.walls, true, wallMat);
  const flat = mk('downtown_flat', geo.flat, false, flatMat);
  const saver = mk('downtown_saver', geo.saver, false, flatMat);
  group.add(walls, flat, saver);

  // ---- street names: one mesh, one atlas, flat on the roads
  const texts = geo.labels.map((l) => l.text);
  const atlas = labelAtlas(texts);
  let labelMesh: Mesh | null = null;
  let labelMat: MeshBasicMaterial | null = null;
  let labelGeo: BufferGeometry | null = null;
  if (atlas.canvas && geo.labels.length > 0) {
    const tex = new CanvasTexture(atlas.canvas);
    tex.colorSpace = SRGBColorSpace;
    tex.minFilter = LinearFilter;
    tex.generateMipmaps = false;
    textures.push(tex);
    labelMat = new MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false, side: DoubleSide, toneMapped: false }); // drawn over the buildings in front of the street so the names stay readable
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    const LW = 20;
    const LH = 3.75;
    geo.labels.forEach((l, i) => {
      const plane = new PlaneGeometry(LW, LH);
      const p = plane.getAttribute('position');
      const uvs = plane.getAttribute('uv');
      const { v0, v1 } = atlas.rowOf(i);
      const base = pos.length / 3;
      const cos = Math.cos(l.rotY);
      const sin = Math.sin(l.rotY);
      for (let k = 0; k < p.count; k++) {
        // the plane lies on the ground: x along the street, y of the plane becomes -z (the top of the text points north)
        const lx = p.getX(k);
        const lz = -p.getY(k);
        pos.push(l.x + lx * cos + lz * sin, 0.16, l.z - lx * sin + lz * cos);
        uv.push(uvs.getX(k), v0 + uvs.getY(k) * (v1 - v0));
      }
      for (const j of Array.from(plane.getIndex()!.array)) idx.push(base + j);
      plane.dispose();
    });
    labelGeo = new BufferGeometry();
    labelGeo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    labelGeo.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
    labelGeo.setIndex(idx);
    labelGeo.computeBoundingSphere();
    labelMesh = new Mesh(labelGeo, labelMat);
    labelMesh.name = 'downtown_labels';
    labelMesh.renderOrder = 5;
    labelMesh.visible = false;
    group.add(labelMesh);
  }

  const ext = geo.extent;
  const worldBox = new Box3().setFromObject(group);
  worldBox.min.y = Math.min(worldBox.min.y, -0.8);
  worldBox.max.y = Math.max(worldBox.max.y, ext.maxY);
  worldBox.min.x = ext.minX;
  worldBox.max.x = ext.maxX;
  worldBox.min.z = ext.minZ;
  worldBox.max.z = ext.maxZ;

  let tier: DowntownTier | 'off' = 'full';
  let labelsOn = false;
  let blockOn = true;
  let night = 0;
  const apply = () => {
    group.visible = tier !== 'off' && blockOn;
    walls.visible = tier === 'full' || tier === 'low';
    flat.visible = tier === 'full' || tier === 'low';
    saver.visible = tier === 'saver';
    wallMat.emissiveMap = tier === 'full' ? emitMap : null;
    wallMat.emissiveIntensity = tier === 'full' ? night * 1.15 : 0;
    wallMat.needsUpdate = true;
    if (labelMesh) labelMesh.visible = labelsOn && (tier === 'full' || tier === 'low');
  };
  apply();

  return {
    object: group,
    setTier(t) {
      if (t === tier) return;
      tier = t;
      apply();
    },
    setBlockShown(on) {
      if (on === blockOn) return;
      blockOn = on;
      apply();
    },
    get blockShown() {
      return tier !== 'off' && blockOn;
    },
    setNight(amount) {
      const a = Math.max(0, Math.min(1, amount));
      if (Math.abs(a - night) < 0.02) return;
      night = a;
      wallMat.emissiveIntensity = tier === 'full' ? night * 1.15 : 0;
    },
    setLabels(on) {
      labelsOn = on;
      if (labelMesh) labelMesh.visible = on && (tier === 'full' || tier === 'low');
    },
    extent: () => ({ minX: ext.minX, maxX: ext.maxX, minZ: ext.minZ, maxZ: ext.maxZ }),
    box: () => worldBox.clone(),
    shot: () => ({ x: geo.center.x, z: geo.center.z + 2, halfH: placement.shot.halfH }),
    streetNames: () => texts.slice(),
    stats: () => geo.stats,
    drawCalls() {
      if (tier === 'off') return 0;
      if (tier === 'saver') return 1;
      return 2 + (labelMesh?.visible ? 1 : 0);
    },
    dispose() {
      for (const g of geos) g.dispose();
      labelGeo?.dispose();
      wallMat.dispose();
      flatMat.dispose();
      labelMat?.dispose();
      for (const t of textures) t.dispose();
    },
  };
}

export async function loadDowntownDoc(baseUrl: string, signal?: AbortSignal): Promise<DowntownDoc> {
  const res = await fetch(`${baseUrl}osm_downtown.json`, { signal });
  if (!res.ok) throw new Error(`Failed to load osm_downtown.json: HTTP ${res.status}`);
  return (await res.json()) as DowntownDoc;
}
