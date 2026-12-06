// The real Downtown Phoenix around the corner (OpenStreetMap), drawn at real scale (1 unit = 1 m) in the same world frame as the shop.
// Built at load from public/models/osm_city.json (tools/osm/extract_city.mjs); no Blender step.
//   * One mesh per ~200 m tile (walls, roofs, ground, sidewalks, roads and rail in one soup, ONE material), frustum-culled per tile, so a view
//     pays only for the tiles it shows. The Low tier merges 2 x 2 tiles, Battery saver keeps the tiles near the corner only.
//   * Street trees: one InstancedMesh, the nearest to the corner first; each tier keeps the first N.
//   * One small shader paints everything: flat-shaded toon steps from the sun, a procedural window grid (lit at night) and a haze toward the
//     sky's horizon colour that grows with the distance from the shop, which stands in for fog (the camera is orthographic, so real fog would
//     not vary across the screen).
//   * The ground beyond the data is a desert slab around it, fading into the same haze.
//   * Street names: one flat quad mesh and one atlas, drawn along the streets; which plates show follows the view (streetPlates.ts).
// Data (c) OpenStreetMap contributors, ODbL 1.0.
import {
  AdditiveBlending,
  Box3,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  ConeGeometry,
  DoubleSide,
  DynamicDrawUsage,
  Frustum,
  Group,
  InstancedMesh,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  RingGeometry,
  Sphere,
  SphereGeometry,
  ShaderMaterial,
  SRGBColorSpace,
  Vector2,
  Vector3,
} from 'three';
import type { Camera } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createPlaceLabels, type PlaceLabels } from './placeLabels.ts';
import { packNames, plateAspect, plateHeightM, visiblePlates, type PackedCell, type PlateView, type StreetPlate } from './streetPlates.ts';
import type { PlaceTier, PlaceView } from './places.ts';
import { buildCity, buildOuterGround, concatMeshes, HEIGHT_SCALE, type CityDoc, type CityGeo, type MeshData, type Rect, type TileData } from './osmCityGeo.ts';

export type { CityDoc };
export const CITY_ATTRIBUTION = '© OpenStreetMap contributors';
export type CityTier = 'high' | 'medium' | 'low' | 'saver';
/** Street lamp: radius of the pool of light on the road, of the lamp head, and the height of the head (metres). */
const LAMP_POOL = 11;
const LAMP_HEAD = 1.7;
const LAMP_HEIGHT = 6.5;

/** Per-tier knobs: how many trees and street lamps, tile merge factor, windows, the reach of the saver. */
export const CITY_TIERS: Record<CityTier, { trees: number; lamps: number; merge: number; windows: boolean; reach: number }> = {
  high: { trees: 4000, lamps: 1800, merge: 1, windows: true, reach: Infinity },
  medium: { trees: 1600, lamps: 1000, merge: 1, windows: true, reach: Infinity },
  low: { trees: 450, lamps: 360, merge: 2, windows: true, reach: Infinity },
  saver: { trees: 0, lamps: 90, merge: 1, windows: false, reach: 330 },
};

const VERT = /* glsl */ `
attribute vec3 color;
varying vec3 vColor;
varying vec3 vNormal;
varying vec2 vUv;
varying vec3 vWorld;
void main() {
  vColor = color;
  vUv = uv;
  vec4 p = vec4(position, 1.0);
  vec3 n = normal;
  #ifdef USE_INSTANCING
    p = instanceMatrix * p;
    n = mat3(instanceMatrix) * n;
  #endif
  vec4 w = modelMatrix * p;
  vWorld = w.xyz;
  vNormal = normalize(mat3(modelMatrix) * n);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

const FRAG = /* glsl */ `
uniform vec3 uHaze;
uniform float uHazeNear;
uniform float uHazeFar;
uniform float uHazeMax;
uniform vec2 uCenter;
uniform float uDay;
uniform float uNight;
uniform vec3 uSunDir;
uniform float uWindows;
uniform float uSnow;
varying vec3 vColor;
varying vec3 vNormal;
varying vec2 vUv;
varying vec3 vWorld;
float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
void main() {
  vec3 n = normalize(vNormal);
  float wall = 1.0 - step(0.5, abs(n.y));
  float up = step(0.5, n.y);
  vec3 base = vColor;
  float glass = 0.0;
  float lit = 0.0;
  vec2 id = vec2(0.0);
  #ifndef NO_WINDOWS
    // window grid: 2.4 m bays, one drawn floor (2.1 m) high, the glass inset in each cell
    vec2 cell = vUv / vec2(2.4, 2.1);
    id = floor(cell);
    vec2 f = fract(cell);
    vec2 aa = fwidth(cell) * 0.75;
    float gx = smoothstep(0.16, 0.16 + aa.x, f.x) * (1.0 - smoothstep(0.84 - aa.x, 0.84, f.x));
    float gy = smoothstep(0.2, 0.2 + aa.y, f.y) * (1.0 - smoothstep(0.8 - aa.y, 0.8, f.y));
    glass = gx * gy * wall * uWindows;
    // night: about 6 windows in 10 are lit, in runs (a lit office floor, a lit flat) rather than at random, warm and varied
    float run = hash(floor(id / vec2(5.0, 1.0)) + 3.0);
    lit = step(0.38, mix(hash(id), run, 0.45)) * glass;
  #endif
  // the block ground gets a faint patchwork so the empty lots do not read as one flat colour
  float lotTint = hash(floor(vWorld.xz / 22.0));
  base *= mix(1.0, 0.94 + 0.1 * lotTint, up * step(vWorld.y, 0.06));
  // snow: roofs and the ground (not the roads' traffic lanes, which the plough keeps dark) go white as it settles
  float lumB = dot(vColor, vec3(0.3, 0.5, 0.2));
  float roadK = 1.0 - 0.5 * (1.0 - smoothstep(0.1, 0.2, lumB)); // asphalt keeps half its colour: the lanes are ploughed
  float cover = uSnow * up * roadK;
  base = mix(base, vec3(0.93, 0.96, 1.0), cover * 0.9);
  // day: three toon steps of the sun, the glass a little darker than the wall
  float lam = clamp(dot(n, normalize(uSunDir)), 0.0, 1.0);
  float step3 = lam < 0.25 ? 0.0 : (lam < 0.6 ? 0.5 : 1.0);
  float shade = mix(0.36, 0.62 + 0.42 * step3 * (1.0 - up * 0.2) + up * 0.12, uDay);
  // flat surfaces sit a shade lower than the walls: the hand-built lot is lit by the toon rig, and this makes the two grounds one tone
  shade *= mix(1.0, 0.86, up);
  vec3 col = base * shade;
  col = mix(col, col * vec3(0.62, 0.72, 0.82), glass * 0.6);
  // night: everything sinks toward the sky, the lit windows glow
  float lum = dot(col, vec3(0.3, 0.5, 0.2));
  float groundK = up * step(vWorld.y, 0.06);
  col = mix(col, vec3(lum * mix(1.05, 1.04, groundK)) * vec3(0.4, 0.44, 0.7), uNight * 0.88); // night: deep blue, ground darker than roofs so the lamps and windows stand out
  // the lit windows: amber to pale yellow, a few cool screens, each a little brighter or dimmer; strong enough to read on a phone
  float tone = hash(id + 7.0);
  vec3 warm = mix(vec3(1.0, 0.62, 0.26), vec3(1.0, 0.86, 0.55), tone);
  warm = mix(warm, vec3(0.62, 0.78, 1.0), step(0.93, hash(id + 19.0)));
  vec3 lamp = warm * (1.0 + 0.7 * hash(id + 11.0));
  col = mix(col, lamp, lit * uNight);
  col += lamp * 0.22 * lit * uNight;
  // distance haze from the shop: the windows keep a little of their glow through it
  float d = length(vWorld.xz - uCenter);
  float hz = smoothstep(uHazeNear, uHazeFar, d) * uHazeMax * (1.0 - lit * uNight * 0.6);
  col = mix(col, uHaze, hz);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

function geometryOf(m: MeshData): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(m.pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(m.nor), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(m.col), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(m.uv), 2));
  g.setIndex(m.idx.length < 65535 ? new BufferAttribute(new Uint16Array(m.idx), 1) : new BufferAttribute(new Uint32Array(m.idx), 1));
  g.computeBoundingSphere();
  g.computeBoundingBox();
  return g;
}

/** One low-poly street tree (about 4.6 m tall): a four-sided trunk and a squashed bipyramid canopy, flat colours. */
export function treeMesh(): MeshData {
  const m: MeshData = { pos: [], nor: [], col: [], uv: [], idx: [] };
  const lin = (v: number) => ((v /= 255) <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  const c = (r: number, g: number, b: number): [number, number, number] => [lin(r), lin(g), lin(b)];
  const trunk = c(118, 88, 62);
  const leaf = [c(92, 143, 74), c(111, 164, 90)];
  const tri = (a: number[], b: number[], d: number[], col: [number, number, number]) => {
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = d[0] - a[0];
    const vy = d[1] - a[1];
    const vz = d[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l;
    ny /= l;
    nz /= l;
    const base = m.pos.length / 3;
    for (const p of [a, b, d]) {
      m.pos.push(p[0], p[1], p[2]);
      m.nor.push(nx, ny, nz);
      m.col.push(col[0], col[1], col[2]);
      m.uv.push(0, 0);
    }
    m.idx.push(base, base + 1, base + 2);
  };
  // trunk: 4 sides, 0 -> 2.2 m, tapered
  const r0 = 0.22;
  const r1 = 0.14;
  const q0 = [[-r0, 0, -r0], [r0, 0, -r0], [r0, 0, r0], [-r0, 0, r0]];
  const q1 = [[-r1, 2.2, -r1], [r1, 2.2, -r1], [r1, 2.2, r1], [-r1, 2.2, r1]];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    tri(q0[i], q0[j], q1[j], trunk);
    tri(q0[i], q1[j], q1[i], trunk);
  }
  // canopy: a six-sided ring (radius 2 m) between a low and a high apex
  const ring: number[][] = [];
  for (let i = 0; i < 6; i++) ring.push([Math.cos((i / 6) * Math.PI * 2) * 2.0, 3.3, Math.sin((i / 6) * Math.PI * 2) * 2.0]);
  const top = [0, 4.9, 0];
  const bot = [0, 2.0, 0];
  for (let i = 0; i < 6; i++) {
    const j = (i + 1) % 6;
    tri(ring[i], ring[j], top, leaf[i % 2]);
    tri(ring[j], ring[i], bot, leaf[(i + 1) % 2]);
  }
  return m;
}

/** One atlas for every street name: green plates with white lettering, packed in rows (streetPlates.packNames). */
/** Height above the road of the street plates (m). */
const PLATE_Y = 0.35;

function plateAtlas(names: readonly string[]): { canvas: HTMLCanvasElement | null; cells: PackedCell[] } {
  const packed = packNames(names);
  if (typeof document === 'undefined') return { canvas: null, cells: packed.cells };
  const c = document.createElement('canvas');
  c.width = packed.width;
  c.height = packed.height;
  const g = c.getContext('2d');
  if (!g) return { canvas: null, cells: packed.cells };
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  names.forEach((t, i) => {
    const { x, y, w, h } = packed.cells[i];
    const r = 9;
    const roundRect = (x0: number, y0: number, w0: number, h0: number, rr: number) => {
      g.beginPath();
      g.moveTo(x0 + rr, y0);
      g.arcTo(x0 + w0, y0, x0 + w0, y0 + h0, rr);
      g.arcTo(x0 + w0, y0 + h0, x0, y0 + h0, rr);
      g.arcTo(x0, y0 + h0, x0, y0, rr);
      g.arcTo(x0, y0, x0 + w0, y0, rr);
      g.closePath();
    };
    // the plate: dark green, a thin white rim inside (the street-sign look), white lettering that fills it
    roundRect(x, y, w, h, r);
    g.fillStyle = '#17603F';
    g.fill();
    roundRect(x + 4, y + 4, w - 8, h - 8, r - 3);
    g.strokeStyle = 'rgba(255,255,255,0.92)';
    g.lineWidth = 2.5;
    g.stroke();
    g.fillStyle = '#FFFFFF';
    let size = Math.round(h * 0.56);
    g.font = `800 ${size}px "Plus Jakarta Sans", system-ui, sans-serif`;
    while (g.measureText(t).width > w - 22 && size > 14) {
      size -= 2;
      g.font = `800 ${size}px "Plus Jakarta Sans", system-ui, sans-serif`;
    }
    g.fillText(t, x + w / 2, y + h / 2 + 2);
  });
  return { canvas: c, cells: packed.cells };
}

export interface OsmCityOptions {
  /** The hand-built slab (world metres): the ground leaves a hole there. */
  slab: Rect;
  /** The shop: the point the haze grows from, and the middle of the tile grid. */
  center: { x: number; z: number };
}

export interface OsmCityFx {
  readonly object: Group;
  setTier(t: CityTier): void;
  readonly tier: CityTier;
  /** Night amount 0..1: the lit windows come on. */
  setNight(amount: number): void;
  /** The sky's look now: horizon colour (weather tint included), how bright the day is, the sun direction. */
  setSky(horizon: string, daylight: number, sunDir: readonly [number, number, number]): void;
  /** Names of real places over the buildings (city hall, symphony hall, ...): the ones that fit this view; none up close. */
  setView(view: PlaceView): void;
  /** Snow cover 0..1: the roofs and the ground turn white. */
  setSnow(cover: number): void;
  /** Place names showing now. */
  placeNames(): string[];
  /** The shop pin of the city view (street names follow the view by themselves: see streetPlates.ts). */
  setLabels(on: boolean): void;
  /** Street names on the plates showing now (one entry per plate). */
  plateNames(): string[];
  /**
   * Per-tile culling with tight boxes (the three.js bounding spheres of 200 m tiles reach into the neighbours and would draw them off screen).
   * `view` is the ground rectangle the camera sees (metres); the desert slab beyond the data is skipped while the view is inside the data.
   */
  cull(camera: Camera, view: Rect): void;
  /** Ground-plane box of the data (for the pan limits and the credit). */
  extent(): { minX: number; maxX: number; minZ: number; maxZ: number };
  /** World box of the data, ground to the highest roof. */
  box(): Box3;
  /** Tile and tree counts of what the current tier keeps drawn. */
  stats(): { tiles: number; shownTiles: number; buildings: number; trees: number; shownTrees: number; triangles: number; streetNames: string[] };
  dispose(): void;
}

export function createOsmCity(doc: CityDoc, opt: OsmCityOptions): OsmCityFx {
  const geo: CityGeo = buildCity(doc, { tileSize: 200, anchor: opt.center, slab: opt.slab, heightScale: HEIGHT_SCALE });
  const group = new Group();
  group.name = 'osm_city';

  const uniforms = {
    uHaze: { value: new Color('#F6E3C2') },
    uHazeNear: { value: 260 },
    uHazeFar: { value: 1300 },
    uHazeMax: { value: 0.62 },
    uCenter: { value: new Vector2(opt.center.x, opt.center.z) },
    uDay: { value: 1 },
    uNight: { value: 0 },
    uSunDir: { value: new Vector3(-0.55, 0.75, 0.35) },
    uWindows: { value: 1 },
    uSnow: { value: 0 },
  };
  const mat = new ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms });
  const treeMat = new ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms, defines: { NO_WINDOWS: '' } });
  const geos: BufferGeometry[] = [];
  const mk = (name: string, m: MeshData, material: ShaderMaterial): Mesh => {
    const g = geometryOf(m);
    geos.push(g);
    const mesh = new Mesh(g, material);
    mesh.name = name;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    return mesh;
  };

  // ---- the tiles: the 200 m set is built at once; the merged set (Low) the first time a tier asks for it
  const tileGroups: Record<number, Group> = {};
  const buildSet = (merge: number): Group => {
    const g = new Group();
    g.name = `osm_city_tiles_x${merge}`;
    const cell = new Map<string, TileData[]>();
    for (const t of geo.tiles) {
      const key = `${Math.floor(t.ix / merge)},${Math.floor(t.iz / merge)}`;
      const list = cell.get(key);
      if (list) list.push(t);
      else cell.set(key, [t]);
    }
    for (const [key, list] of cell) {
      const m = list.length === 1 ? list[0].mesh : concatMeshes(list.map((t) => t.mesh));
      const mesh = mk(`osm_tile_${key}`, m, mat);
      mesh.userData.cx = list.reduce((s, t) => s + t.cx, 0) / list.length;
      mesh.userData.cz = list.reduce((s, t) => s + t.cz, 0) / list.length;
      mesh.userData.half = (geo.tileSize * merge) / 2;
      g.add(mesh);
    }
    group.add(g);
    return g;
  };
  tileGroups[1] = buildSet(1);

  // ---- the ground beyond the data
  const outer = mk('osm_outer_ground', buildOuterGround(doc.bounds, 3200), mat);
  group.add(outer);

  // ---- trees: one instanced mesh
  const treeGeo = geometryOf(treeMesh());
  geos.push(treeGeo);
  const trees = new InstancedMesh(treeGeo, treeMat, Math.max(1, geo.stats.trees));
  trees.name = 'osm_trees';
  trees.castShadow = false;
  trees.receiveShadow = false;
  const mm = new Matrix4();
  for (let i = 0; i < geo.stats.trees; i++) {
    const x = geo.trees[i * 3];
    const z = geo.trees[i * 3 + 1];
    const s = geo.trees[i * 3 + 2];
    mm.makeScale(s, s * (0.9 + 0.3 * ((i * 7919) % 100) / 100), s);
    mm.setPosition(x, 0.03, z);
    trees.setMatrixAt(i, mm);
  }
  trees.instanceMatrix.needsUpdate = true;
  trees.count = Math.min(geo.stats.trees, CITY_TIERS.high.trees);
  // the whole city is one bounding sphere: the instanced mesh is drawn whenever any of it is on screen
  trees.computeBoundingSphere();
  group.add(trees);

  // ---- street lamps: one mesh of two flat quads per lamp (a pool of light on the road and the lamp head), added to the picture at night
  const lampCount = geo.stats.lamps;
  const lampPos = new Float32Array(lampCount * 8 * 3);
  const lampUv = new Float32Array(lampCount * 8 * 2);
  const lampKind = new Float32Array(lampCount * 8);
  const lampIdx = new Uint32Array(lampCount * 12);
  for (let i = 0; i < lampCount; i++) {
    const x = geo.lamps[i * 2];
    const z = geo.lamps[i * 2 + 1];
    for (let q = 0; q < 2; q++) {
      const r = q === 0 ? LAMP_POOL : LAMP_HEAD;
      const y = q === 0 ? 0.1 : LAMP_HEIGHT;
      const o = i * 8 + q * 4;
      lampPos.set([x - r, y, z - r, x + r, y, z - r, x + r, y, z + r, x - r, y, z + r], o * 3);
      lampUv.set([0, 0, 1, 0, 1, 1, 0, 1], o * 2);
      lampKind.fill(q, o, o + 4);
      lampIdx.set([o, o + 2, o + 1, o, o + 3, o + 2], i * 12 + q * 6);
    }
  }
  const lampGeo = new BufferGeometry();
  lampGeo.setAttribute('position', new BufferAttribute(lampPos, 3));
  lampGeo.setAttribute('uv', new BufferAttribute(lampUv, 2));
  lampGeo.setAttribute('aKind', new BufferAttribute(lampKind, 1));
  lampGeo.setIndex(new BufferAttribute(lampIdx, 1));
  lampGeo.setDrawRange(0, 0);
  const lampMat = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: { uNight: uniforms.uNight },
    vertexShader: 'attribute float aKind; varying vec2 vUv; varying float vKind; void main() { vUv = uv; vKind = aKind; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform float uNight; varying vec2 vUv; varying float vKind;
      void main() {
        float d = length(vUv - 0.5) * 2.0;
        float pool = pow(max(0.0, 1.0 - d), 1.4) * 0.95;
        float head = smoothstep(1.0, 0.15, d);
        vec3 warm = vec3(1.0, 0.74, 0.38);
        vec3 col = vKind < 0.5 ? warm * pool : mix(warm, vec3(1.0, 0.95, 0.8), 0.6) * head * 1.5;
        float a = (vKind < 0.5 ? pool : head) * uNight;
        gl_FragColor = vec4(col * uNight, a);
      }`,
  });
  const lamps = new Mesh(lampGeo, lampMat);
  lamps.name = 'osm_street_lamps';
  lamps.frustumCulled = false;
  lamps.renderOrder = 1;
  lamps.visible = false;
  group.add(lamps);

  // ---- street names: one mesh, one atlas, flat on the roads, drawn along the street. Which plates show, and how big, follows the view.
  const plateList: StreetPlate[] = geo.labels.map((l) => ({ n: l.text, x: l.x, z: l.z, rotY: l.rotY, r: l.rank }));
  const plateNames = [...new Set(plateList.map((l) => l.n))];
  const atlas = plateAtlas(plateNames);
  let plateMesh: Mesh | null = null;
  let plateMat: ShaderMaterial | null = null;
  let plateGeo: BufferGeometry | null = null;
  let plateIndex: BufferAttribute | null = null;
  const textures: CanvasTexture[] = [];
  const plateUniforms = { uMap: { value: null as CanvasTexture | null }, uH: { value: 2 }, uBright: { value: 1 } };
  let shownPlates: string[] = [];
  if (atlas.canvas && plateList.length > 0) {
    const tex = new CanvasTexture(atlas.canvas);
    tex.colorSpace = SRGBColorSpace;
    tex.minFilter = LinearMipmapLinearFilter;
    tex.magFilter = LinearFilter;
    tex.generateMipmaps = true;
    tex.anisotropy = 4;
    textures.push(tex);
    plateUniforms.uMap.value = tex;
    plateMat = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: true,
      side: DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      uniforms: plateUniforms,
      vertexShader: `
        attribute vec2 aCorner; attribute float aRot; varying vec2 vUv;
        uniform float uH;
        void main() {
          vUv = uv;
          float c = cos(aRot); float s = sin(aRot);
          float lx = aCorner.x * uH; float lz = -aCorner.y * uH;
          vec3 p = position + vec3(lx * c + lz * s, 0.0, -lx * s + lz * c);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `
        uniform sampler2D uMap; uniform float uBright; varying vec2 vUv;
        void main() {
          vec4 t = texture2D(uMap, vUv);
          if (t.a < 0.02) discard;
          gl_FragColor = vec4(t.rgb * uBright, t.a);
        }`,
    });
    const nPl = plateList.length;
    const pos = new Float32Array(nPl * 4 * 3);
    const corner = new Float32Array(nPl * 4 * 2);
    const rot = new Float32Array(nPl * 4);
    const uv = new Float32Array(nPl * 4 * 2);
    plateList.forEach((l, i) => {
      const cell = atlas.cells[plateNames.indexOf(l.n)];
      const asp = plateAspect(l.n);
      const cs: Array<[number, number, number, number]> = [
        [-asp / 2, -0.5, cell.u0, cell.v0],
        [asp / 2, -0.5, cell.u1, cell.v0],
        [asp / 2, 0.5, cell.u1, cell.v1],
        [-asp / 2, 0.5, cell.u0, cell.v1],
      ];
      cs.forEach(([cx, cy, u, v], k) => {
        const o = i * 4 + k;
        pos.set([l.x, PLATE_Y, l.z], o * 3);
        corner.set([cx, cy], o * 2);
        rot[o] = l.rotY;
        uv.set([u, v], o * 2);
      });
    });
    plateGeo = new BufferGeometry();
    plateGeo.setAttribute('position', new BufferAttribute(pos, 3));
    plateGeo.setAttribute('aCorner', new BufferAttribute(corner, 2));
    plateGeo.setAttribute('aRot', new BufferAttribute(rot, 1));
    plateGeo.setAttribute('uv', new BufferAttribute(uv, 2));
    plateIndex = new BufferAttribute(new Uint32Array(nPl * 6), 1);
    plateIndex.setUsage(DynamicDrawUsage);
    plateGeo.setIndex(plateIndex);
    plateGeo.setDrawRange(0, 0);
    plateGeo.boundingSphere = new Sphere(new Vector3(opt.center.x, 0, opt.center.z), 1e5);
    plateMesh = new Mesh(plateGeo, plateMat);
    plateMesh.name = 'osm_street_plates';
    plateMesh.renderOrder = 5;
    plateMesh.frustumCulled = false;
    plateMesh.visible = false;
    group.add(plateMesh);
  }
  /** Chooses the plates for this view (a few microseconds; called when the camera moved). */
  const updatePlates = (view: PlateView) => {
    if (!plateMesh || !plateIndex || !plateGeo) return;
    const chosen = visiblePlates(plateList, view, tier);
    const arr = plateIndex.array as Uint32Array;
    chosen.forEach((pi, k) => {
      const o = pi * 4;
      arr.set([o, o + 1, o + 2, o, o + 2, o + 3], k * 6);
    });
    plateIndex.needsUpdate = true;
    plateGeo.setDrawRange(0, chosen.length * 6);
    plateUniforms.uH.value = plateHeightM(view);
    plateMesh.visible = chosen.length > 0;
    shownPlates = chosen.map((pi) => plateList[pi].n);
  };

  // ---- names of real places over their buildings: one mesh, the ones that fit the zoom
  const U = doc.unit;
  const placeList = (doc.places ?? []).map((p) => ({ ...p, x: p.x / U, z: p.z / U }));
  const placeLabels: PlaceLabels | null = placeList.length > 0 ? createPlaceLabels(placeList) : null;
  if (placeLabels) group.add(placeLabels.mesh);

  // ---- the shop marker: a ring on the ground and a pin standing on it, one mesh, shown with the street names (the city view)
  const ringG = new RingGeometry(30, 38, 40).rotateX(-Math.PI / 2).translate(0, 0.4, 0);
  const coneG = new ConeGeometry(8, 34, 14).rotateX(Math.PI).translate(0, 17, 0);
  const ballG = new SphereGeometry(10, 14, 10).translate(0, 43, 0);
  const markerGeo = mergeGeometries([ringG, coneG, ballG].map((g) => g.index ? g.toNonIndexed() : g), false)!;
  for (const g of [ringG, coneG, ballG]) g.dispose();
  const markerMat = new MeshBasicMaterial({ color: new Color('#E8522E'), side: DoubleSide, toneMapped: false });
  const marker = new Mesh(markerGeo, markerMat);
  marker.name = 'osm_shop_marker';
  marker.position.set(opt.center.x, 0, opt.center.z);
  marker.visible = false;
  group.add(marker);

  const b = doc.bounds;
  let maxY = 0;
  for (const t of geo.tiles) maxY = Math.max(maxY, t.maxY);
  const worldBox = new Box3(new Vector3(b.minX, -0.8, b.minZ), new Vector3(b.maxX, maxY, b.maxZ));

  // trees are sorted nearest-first: the view needs only those within its own reach of the shop
  const treeReach = new Float32Array(geo.stats.trees);
  for (let i = 0; i < geo.stats.trees; i++) treeReach[i] = Math.hypot(geo.trees[i * 3] - opt.center.x, geo.trees[i * 3 + 1] - opt.center.z);
  const treesWithin = (r: number): number => {
    let lo = 0;
    let hi = treeReach.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (treeReach[mid] <= r) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  };
  const frustum = new Frustum();
  const pv = new Matrix4();
  let lastCam: Camera | null = null;
  let lastView: Rect | null = null;
  const tmpBox = new Box3();
  const cullNow = () => {
    if (!lastCam || !lastView) return;
    lastCam.updateMatrixWorld(true);
    pv.multiplyMatrices(lastCam.projectionMatrix, lastCam.matrixWorldInverse);
    frustum.setFromProjectionMatrix(pv);
    const set = tileGroups[CITY_TIERS[tier].merge];
    if (set) {
      for (const c of set.children) {
        if (!c.userData.tierOn) continue;
        const g = (c as Mesh).geometry;
        tmpBox.copy(g.boundingBox!);
        c.visible = frustum.intersectsBox(tmpBox);
      }
    }
    const vcx = (lastView.x0 + lastView.x1) / 2;
    const vcz = (lastView.z0 + lastView.z1) / 2;
    const reach = Math.hypot(vcx - opt.center.x, vcz - opt.center.z) + Math.hypot(lastView.x1 - lastView.x0, lastView.z1 - lastView.z0) / 2 + 4;
    const want = Math.min(CITY_TIERS[tier].trees, treesWithin(reach));
    trees.count = want;
    trees.visible = want > 0;
    // the desert beyond the data only when the view reaches past the data
    const inside = lastView.x0 >= b.minX && lastView.x1 <= b.maxX && lastView.z0 >= b.minZ && lastView.z1 <= b.maxZ;
    outer.visible = !inside;
  };

  let tier: CityTier = 'high';
  let labelsOn = false;
  let lastPlaceView: PlaceView | null = null;
  const apply = () => {
    const cfg = CITY_TIERS[tier];
    if (cfg.merge > 1 && !tileGroups[cfg.merge]) tileGroups[cfg.merge] = buildSet(cfg.merge);
    for (const [k, g] of Object.entries(tileGroups)) {
      const on = Number(k) === cfg.merge;
      g.visible = on;
      if (on) {
        for (const c of g.children) {
          const half = (c.userData.half as number) + 60;
          const d = Math.hypot((c.userData.cx as number) - opt.center.x, (c.userData.cz as number) - opt.center.z);
          c.userData.tierOn = d - half * 1.4 <= cfg.reach;
          c.visible = c.userData.tierOn as boolean;
        }
      }
    }
    outer.visible = true;
    trees.visible = cfg.trees > 0;
    trees.count = Math.min(geo.stats.trees, cfg.trees);
    if (cfg.trees === 0) trees.visible = false;
    uniforms.uWindows.value = cfg.windows ? 1 : 0;
    lampGeo.setDrawRange(0, Math.min(lampCount, cfg.lamps) * 12);
    lamps.visible = uniforms.uNight.value > 0.04 && cfg.lamps > 0;
    marker.visible = labelsOn;
    if (lastPlaceView) {
      placeLabels?.update(lastPlaceView, tier as PlaceTier);
      updatePlates(lastPlaceView);
    }
    cullNow();
  };
  apply();

  return {
    object: group,
    get tier() {
      return tier;
    },
    setTier(t) {
      if (t === tier) return;
      tier = t;
      apply();
    },
    setSnow(cover) {
      uniforms.uSnow.value = Math.max(0, Math.min(1, cover));
    },
    setView(view) {
      lastPlaceView = view;
      placeLabels?.update(view, tier);
      updatePlates(view);
    },
    placeNames: () => placeLabels?.shown() ?? [],
    plateNames: () => shownPlates.slice(),
    setNight(amount) {
      uniforms.uNight.value = Math.max(0, Math.min(1, amount));
      plateUniforms.uBright.value = 1 - 0.14 * uniforms.uNight.value; // lit signs: readable all night, a little calmer than by day
      lamps.visible = uniforms.uNight.value > 0.04 && CITY_TIERS[tier].lamps > 0;
    },
    setSky(horizon, daylight, sunDir) {
      uniforms.uHaze.value.set(horizon);
      uniforms.uDay.value = Math.max(0, Math.min(1, daylight));
      uniforms.uSunDir.value.set(sunDir[0], Math.max(0.2, sunDir[1]), sunDir[2]);
    },
    cull(camera, view) {
      lastCam = camera;
      lastView = view;
      cullNow();
    },
    setLabels(on) {
      labelsOn = on;
      marker.visible = on;
    },
    extent: () => ({ minX: b.minX, maxX: b.maxX, minZ: b.minZ, maxZ: b.maxZ }),
    box: () => worldBox.clone(),
    stats() {
      const set = tileGroups[CITY_TIERS[tier].merge];
      return {
        tiles: geo.tiles.length,
        shownTiles: set ? set.children.filter((c) => c.visible).length : 0,
        buildings: geo.stats.buildings,
        trees: geo.stats.trees,
        shownTrees: trees.visible ? trees.count : 0,
        triangles: geo.stats.triangles,
        streetNames: plateNames.slice(),
      };
    },
    dispose() {
      for (const g of geos) g.dispose();
      plateGeo?.dispose();
      mat.dispose();
      treeMat.dispose();
      plateMat?.dispose();
      markerGeo.dispose();
      markerMat.dispose();
      placeLabels?.dispose();
      trees.dispose();
      for (const t of textures) t.dispose();
    },
  };
}

export async function loadCityDoc(baseUrl: string, signal?: AbortSignal): Promise<CityDoc> {
  const res = await fetch(`${baseUrl}osm_city.json`, { signal });
  if (!res.ok) throw new Error(`Failed to load osm_city.json: HTTP ${res.status}`);
  return (await res.json()) as CityDoc;
}
