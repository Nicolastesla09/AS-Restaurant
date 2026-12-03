// Vehicles: vehicles.glb models drawn through BatchedMesh (one draw call per material for the whole fleet, plan 8.5),
// with spinning wheels, head lamps and brake lights. Models face -Z; a path heading `yaw` (forward = +Z) is turned by pi.
import {
  AdditiveBlending,
  BatchedMesh,
  BufferGeometry,
  CanvasTexture,
  Color,
  Float32BufferAttribute,
  Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  PlaneGeometry,
  Quaternion,
  SRGBColorSpace,
  Sphere,
  Vector3,
  type Material,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { ToonFactory } from '../materials/toon.ts';
import { PALETTE } from '../materials/toon.ts';

export type WheelTag = 'FL' | 'FR' | 'RL' | 'RR' | 'F' | 'R';

export interface VehicleModel {
  /** `VEH_sedan_1` */
  id: string;
  model: string;
  colour: string;
  length: number;
  width: number;
  height: number;
  wheelRadius: number;
  /** Driver seat in model space (three axes). */
  seat: Vector3;
  geo: { body: number; glass: number; head: number; tail: number; tailOn: number; wheel: Partial<Record<WheelTag, { geo: number; pivot: Vector3 }>> };
}

export interface VehicleInstance {
  readonly model: VehicleModel;
  /** Moves the vehicle; `heading` is the path yaw (forward = +Z). `spin` is the accumulated wheel angle in radians. */
  place(x: number, y: number, z: number, heading: number, spin: number, braking: boolean): void;
  setVisible(v: boolean): void;
  /** World position of the driver seat for the last `place`. */
  seatWorld(out: Vector3): Vector3;
  release(): void;
}

export interface Fleet {
  readonly root: Group;
  readonly models: readonly VehicleModel[];
  modelsOf(kind: string): VehicleModel[];
  acquire(modelId: string): VehicleInstance | null;
  /** Night factor 0..1 for the lamps. */
  setNight(amount: number): void;
  readonly active: number;
  dispose(): void;
}

function floatGeometry(src: BufferGeometry, bake: Matrix4): BufferGeometry {
  const pos = src.attributes.position;
  const nor = src.attributes.normal;
  const uv = src.attributes.uv;
  const n = pos.count;
  const p = new Float32Array(n * 3);
  const q = new Float32Array(n * 3);
  const t = new Float32Array(n * 2);
  const v = new Vector3();
  const nm = new Matrix4().copy(bake).invert().transpose();
  for (let i = 0; i < n; i++) {
    v.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(bake);
    p.set([v.x, v.y, v.z], i * 3);
    if (nor) {
      v.set(nor.getX(i), nor.getY(i), nor.getZ(i)).transformDirection(nm);
      q.set([v.x, v.y, v.z], i * 3);
    }
    if (uv) t.set([uv.getX(i), uv.getY(i)], i * 2);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new Float32BufferAttribute(q, 3));
  g.setAttribute('uv', new Float32BufferAttribute(t, 2));
  if (src.index) g.setIndex(Array.from(src.index.array as ArrayLike<number>));
  return g;
}

/** Soft radial falloff used by the lamp glows (additive, night only). */
function radialGlowTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

/** Head lamp pool: how far ahead of the nose the light lands and its size, as multiples of the car width. */
const POOL_AHEAD = 1.7;
const POOL_W = 1.9;
const POOL_L = 4.2;
/** Strength of the head lamp pool and the tail glow at full night (additive). */
const HEAD_GLOW = 1.5;
const TAIL_GLOW = 0.85;

export async function loadFleet(baseUrl: string, factory: ToonFactory, opts: { maxVehicles?: number } = {}): Promise<Fleet> {
  const maxVehicles = opts.maxVehicles ?? 40;
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(`${baseUrl}vehicles.glb`);
  gltf.scene.updateMatrixWorld(true);

  // Collect parts per vehicle root.
  const roots: Object3D[] = [];
  gltf.scene.traverse((o) => {
    if (/^VEH_/.test(o.name) && !o.name.includes('__')) roots.push(o);
  });
  if (roots.length === 0) throw new Error('vehicles.glb has no VEH_ roots');

  const mats: Record<'atlas' | 'glass' | 'glow' | 'brakeOff', Material | null> = { atlas: null, glass: null, glow: null, brakeOff: null };
  const kinds: Array<[keyof typeof mats, string]> = [['atlas', 'M_atlas'], ['glass', 'M_glass'], ['glow', 'M_glow'], ['brakeOff', 'M_brake']];
  const sample = new Map<string, Material>();
  gltf.scene.traverse((o) => {
    const m = (o as Mesh).isMesh ? ((o as Mesh).material as Material) : null;
    if (m && !sample.has(m.name)) sample.set(m.name, m);
  });
  for (const [key, name] of kinds) {
    const src = sample.get(name);
    if (!src) throw new Error(`vehicles.glb lacks material ${name}`);
    mats[key] = factory.materialFor(src, false);
  }
  const brakeOn = new MeshBasicMaterial({ color: new Color(PALETTE.saigonRed).lerp(new Color('#FF5A36'), 0.55) });

  const total = { vertices: 0, indices: 0 };
  const prepared: Array<{ root: Object3D; info: VehicleModel; parts: Array<{ kind: 'body' | 'glass' | 'head' | 'tail' | 'wheel'; tag?: WheelTag; geo: BufferGeometry; pivot?: Vector3 }> }> = [];
  for (const root of roots) {
    const ud = root.userData as Record<string, unknown>;
    const seatBlender = JSON.parse(String(ud.seat ?? '[0,0,0.8]')) as [number, number, number];
    const info: VehicleModel = {
      id: root.name,
      model: String(ud.model),
      colour: String(ud.colour),
      length: Number(ud.length),
      width: Number(ud.width),
      height: Number(ud.height),
      wheelRadius: Number(ud.wheelRadius),
      seat: new Vector3(seatBlender[0], seatBlender[2], -seatBlender[1]),
      geo: { body: -1, glass: -1, head: -1, tail: -1, tailOn: -1, wheel: {} },
    };
    const parts: (typeof prepared)[number]['parts'] = [];
    root.traverse((o) => {
      const mesh = o as Mesh;
      if (!mesh.isMesh || !o.name.startsWith(`${root.name}__`)) return;
      const part = o.name.slice(root.name.length + 2);
      o.updateMatrix();
      if (part.startsWith('WHEEL_')) {
        // keep the pivot as the spin centre: bake only the scale of the node matrix
        const pos = new Vector3();
        const quat = new Quaternion();
        const scl = new Vector3();
        o.matrix.decompose(pos, quat, scl);
        parts.push({ kind: 'wheel', tag: part.slice(6) as WheelTag, geo: floatGeometry(mesh.geometry, new Matrix4().makeScale(scl.x, scl.y, scl.z)), pivot: pos });
      } else if (part === 'body' || part === 'glass') {
        parts.push({ kind: part, geo: floatGeometry(mesh.geometry, o.matrix) });
      } else if (part === 'LIGHT_head') parts.push({ kind: 'head', geo: floatGeometry(mesh.geometry, o.matrix) });
      else if (part === 'LIGHT_tail') parts.push({ kind: 'tail', geo: floatGeometry(mesh.geometry, o.matrix) });
    });
    for (const p of parts) {
      total.vertices += p.geo.attributes.position.count * (p.kind === 'tail' ? 2 : 1);
      total.indices += (p.geo.index?.count ?? 0) * (p.kind === 'tail' ? 2 : 1);
    }
    prepared.push({ root, info, parts });
  }

  const group = new Group();
  group.name = 'Fleet';
  const mkBatch = (material: Material, instances: number, verts: number, idx: number, shadow: boolean) => {
    const b = new BatchedMesh(instances, verts, idx, material);
    b.frustumCulled = false;
    b.perObjectFrustumCulled = false;
    b.sortObjects = false;
    // fixed generous bounds: the scene is small and instances move every frame, so never recompute them
    b.boundingSphere = new Sphere(new Vector3(0, 0, 0), 1e4);
    b.castShadow = shadow;
    b.receiveShadow = shadow;
    group.add(b);
    return b;
  };
  const perCar = 5;
  const atlasBatch = mkBatch(mats.atlas!, maxVehicles * perCar, total.vertices, total.indices, true);
  const glassBatch = mkBatch(mats.glass!, maxVehicles, total.vertices, total.indices, false);
  const glowBatch = mkBatch(mats.glow!, maxVehicles, total.vertices, total.indices, false);
  const brakeOffBatch = mkBatch(mats.brakeOff!, maxVehicles, total.vertices, total.indices, false);
  const brakeOnBatch = mkBatch(brakeOn, maxVehicles, total.vertices, total.indices, false);

  // ---- night glow: a soft additive pool of light ahead of the head lamps and a red glow behind the tail lamps. They are flat
  // quads on the ground (the camera looks down), one draw call each, and are hidden by day.
  const glowTex = radialGlowTexture();
  const poolMat = new MeshBasicMaterial({ map: glowTex, color: new Color(PALETTE.lantern), blending: AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 });
  const tailMat = new MeshBasicMaterial({ map: glowTex, color: new Color('#FF4A2A'), blending: AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 });
  const quad = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const poolBatch = mkBatch(poolMat, maxVehicles * 3, 4, 6, false);
  const tailGlowBatch = mkBatch(tailMat, maxVehicles, 4, 6, false);
  const poolGeo = poolBatch.addGeometry(quad);
  const tailGeo = tailGlowBatch.addGeometry(quad);
  poolBatch.visible = false;
  tailGlowBatch.visible = false;
  poolBatch.renderOrder = 6;
  tailGlowBatch.renderOrder = 6;
  const lampPool = new Color(0.8, 0.8, 0.8);
  const dim = new Color(0.55, 0.55, 0.55);
  const full = new Color(1, 1, 1);
  const glowM = new Matrix4();
  const glowS = new Matrix4();

  for (const { info, parts } of prepared) {
    for (const p of parts) {
      switch (p.kind) {
        case 'body':
          info.geo.body = atlasBatch.addGeometry(p.geo);
          break;
        case 'glass':
          info.geo.glass = glassBatch.addGeometry(p.geo);
          break;
        case 'head':
          info.geo.head = glowBatch.addGeometry(p.geo);
          break;
        case 'tail':
          info.geo.tail = brakeOffBatch.addGeometry(p.geo);
          info.geo.tailOn = brakeOnBatch.addGeometry(p.geo);
          break;
        case 'wheel':
          info.geo.wheel[p.tag!] = { geo: atlasBatch.addGeometry(p.geo), pivot: p.pivot! };
          break;
      }
    }
  }
  const models = prepared.map((p) => p.info);
  let active = 0;
  const tmp = new Matrix4();
  const root = new Matrix4();
  const spinM = new Matrix4();
  const tr = new Matrix4();
  const yawM = new Matrix4();

  const acquire = (modelId: string): VehicleInstance | null => {
    const model = models.find((m) => m.id === modelId);
    if (!model || active >= maxVehicles) return null;
    const ids = {
      body: atlasBatch.addInstance(model.geo.body),
      glass: model.geo.glass >= 0 ? glassBatch.addInstance(model.geo.glass) : -1,
      head: glowBatch.addInstance(model.geo.head),
      tail: brakeOffBatch.addInstance(model.geo.tail),
      tailOn: brakeOnBatch.addInstance(model.geo.tailOn),
      pool: poolBatch.addInstance(poolGeo),
      lampL: poolBatch.addInstance(poolGeo),
      lampR: poolBatch.addInstance(poolGeo),
      tailGlow: tailGlowBatch.addInstance(tailGeo),
      wheels: Object.entries(model.geo.wheel).map(([tag, w]) => ({ tag: tag as WheelTag, id: atlasBatch.addInstance(w!.geo), pivot: w!.pivot })),
    };
    active++;
    const seatWorld = new Vector3();
    let released = false;
    return {
      model,
      place(x, y, z, heading, spin, braking) {
        yawM.makeRotationY(heading + Math.PI);
        root.makeTranslation(x, y, z).multiply(yawM);
        atlasBatch.setMatrixAt(ids.body, root);
        if (ids.glass >= 0) glassBatch.setMatrixAt(ids.glass, root);
        glowBatch.setMatrixAt(ids.head, root);
        brakeOffBatch.setMatrixAt(ids.tail, root);
        brakeOnBatch.setMatrixAt(ids.tailOn, root);
        brakeOffBatch.setVisibleAt(ids.tail, !braking);
        brakeOnBatch.setVisibleAt(ids.tailOn, braking);
        // head pool ahead of the nose (models face -Z), tail glow behind the rear
        glowS.makeScale(model.width * POOL_W, 1, POOL_L);
        glowM.makeTranslation(0, 0.09, -(model.length / 2 + POOL_AHEAD)).multiply(glowS);
        poolBatch.setMatrixAt(ids.pool, tmp.copy(root).multiply(glowM));
        glowS.makeScale(model.width * 1.3, 1, 1.9);
        glowM.makeTranslation(0, 0.09, model.length / 2 + 0.55).multiply(glowS);
        tailGlowBatch.setMatrixAt(ids.tailGlow, tmp.copy(root).multiply(glowM));
        tailGlowBatch.setColorAt(ids.tailGlow, braking ? full : dim);
        poolBatch.setColorAt(ids.pool, lampPool);
        // a bright halo on each head lamp, so the lamps read as lights from the top-down camera
        glowS.makeScale(1.1, 1, 1.1);
        for (const [id, side] of [[ids.lampL, -1], [ids.lampR, 1]] as const) {
          glowM.makeTranslation(side * model.width * 0.32, 0.6, -(model.length / 2 - 0.15)).multiply(glowS);
          poolBatch.setMatrixAt(id, tmp.copy(root).multiply(glowM));
          poolBatch.setColorAt(id, full);
        }
        for (const w of ids.wheels) {
          // wheels on the left and right of the car both roll forward: the same angle about the axle axis
          spinM.makeRotationX(-spin);
          tr.makeTranslation(w.pivot.x, w.pivot.y, w.pivot.z);
          tmp.copy(root).multiply(tr).multiply(spinM);
          atlasBatch.setMatrixAt(w.id, tmp);
        }
        seatWorld.copy(model.seat).applyMatrix4(root);
      },
      setVisible(v) {
        atlasBatch.setVisibleAt(ids.body, v);
        if (ids.glass >= 0) glassBatch.setVisibleAt(ids.glass, v);
        glowBatch.setVisibleAt(ids.head, v);
        poolBatch.setVisibleAt(ids.pool, v);
        poolBatch.setVisibleAt(ids.lampL, v);
        poolBatch.setVisibleAt(ids.lampR, v);
        tailGlowBatch.setVisibleAt(ids.tailGlow, v);
        if (!v) {
          brakeOffBatch.setVisibleAt(ids.tail, false);
          brakeOnBatch.setVisibleAt(ids.tailOn, false);
        }
        for (const w of ids.wheels) atlasBatch.setVisibleAt(w.id, v);
      },
      seatWorld: (out) => out.copy(seatWorld),
      release() {
        if (released) return;
        released = true;
        atlasBatch.deleteInstance(ids.body);
        if (ids.glass >= 0) glassBatch.deleteInstance(ids.glass);
        glowBatch.deleteInstance(ids.head);
        brakeOffBatch.deleteInstance(ids.tail);
        brakeOnBatch.deleteInstance(ids.tailOn);
        poolBatch.deleteInstance(ids.pool);
        poolBatch.deleteInstance(ids.lampL);
        poolBatch.deleteInstance(ids.lampR);
        tailGlowBatch.deleteInstance(ids.tailGlow);
        for (const w of ids.wheels) atlasBatch.deleteInstance(w.id);
        active--;
      },
    };
  };

  return {
    root: group,
    models,
    modelsOf: (kind) => models.filter((m) => m.model === kind),
    acquire,
    setNight: (amount) => {
      factory.setNight(amount);
      const on = amount > 0.03;
      poolBatch.visible = on;
      tailGlowBatch.visible = on;
      poolMat.opacity = HEAD_GLOW * amount;
      tailMat.opacity = TAIL_GLOW * amount;
    },
    get active() {
      return active;
    },
    dispose() {
      for (const b of [atlasBatch, glassBatch, glowBatch, brakeOffBatch, brakeOnBatch, poolBatch, tailGlowBatch]) b.dispose();
      brakeOn.dispose();
      poolMat.dispose();
      tailMat.dispose();
      glowTex.dispose();
      quad.dispose();
      group.removeFromParent();
    },
  };
}
