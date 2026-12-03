// Walking: a Recast/Detour navmesh built from the NAV_walkable meshes of the glTF (recast-navigation-js), with a crowd
// of agents for guests and passers-by. The navmesh is built at load and cached (memory plus IndexedDB, keyed by a hash of
// the source triangles). If anything fails, walkers fall back to straight-line movement so the scene never breaks.
import { Crowd, exportNavMesh, importNavMesh, init, NavMeshQuery, type CrowdAgent, type NavMesh } from 'recast-navigation';
import { threeToSoloNavMesh } from '@recast-navigation/three';
import { BufferGeometry, Float32BufferAttribute, Mesh, Vector3, type Object3D } from 'three';

export interface NavAgent {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Current speed in m/s. */
  readonly speed: number;
  /** Heading of the current velocity, radians about +Y (NaN while standing still). */
  readonly heading: number;
  moveTo(x: number, z: number): void;
  /** True once the agent stands within `radius` of its target. */
  arrived(radius?: number): boolean;
  teleport(x: number, y: number, z: number): void;
  remove(): void;
}

export interface Nav {
  /** 'navmesh' when Recast is in use, 'straight' for the fallback. */
  readonly kind: 'navmesh' | 'straight';
  addAgent(x: number, y: number, z: number, maxSpeed: number): NavAgent;
  update(dt: number): void;
  /** Nearest walkable point (navmesh) or the input (straight). */
  snap(x: number, z: number): { x: number; z: number };
  dispose(): void;
}

// ---------------------------------------------------------------------------------------------- straight fallback

export function createStraightNav(): Nav {
  const agents = new Set<StraightAgent>();
  class StraightAgent implements NavAgent {
    x: number;
    y: number;
    z: number;
    speed = 0;
    heading = Number.NaN;
    private tx: number;
    private tz: number;
    private readonly maxSpeed: number;
    constructor(x: number, y: number, z: number, maxSpeed: number) {
      this.maxSpeed = maxSpeed;
      this.x = this.tx = x;
      this.y = y;
      this.z = this.tz = z;
    }
    moveTo(x: number, z: number) {
      this.tx = x;
      this.tz = z;
    }
    arrived(radius = 0.2) {
      return Math.hypot(this.tx - this.x, this.tz - this.z) <= radius;
    }
    teleport(x: number, y: number, z: number) {
      this.x = this.tx = x;
      this.y = y;
      this.z = this.tz = z;
    }
    step(dt: number) {
      const dx = this.tx - this.x;
      const dz = this.tz - this.z;
      const d = Math.hypot(dx, dz);
      if (d < 1e-4) {
        this.speed = 0;
        this.heading = Number.NaN;
        return;
      }
      const stepLen = Math.min(d, this.maxSpeed * dt);
      this.x += (dx / d) * stepLen;
      this.z += (dz / d) * stepLen;
      this.speed = stepLen / Math.max(dt, 1e-6);
      this.heading = Math.atan2(dx, dz);
    }
    remove() {
      agents.delete(this);
    }
  }
  return {
    kind: 'straight',
    addAgent(x, y, z, maxSpeed) {
      const a = new StraightAgent(x, y, z, maxSpeed);
      agents.add(a);
      return a;
    },
    update(dt) {
      for (const a of agents) a.step(dt);
    },
    snap: (x, z) => ({ x, z }),
    dispose() {
      agents.clear();
    },
  };
}

// ---------------------------------------------------------------------------------------------- navmesh

let wasmReady: Promise<void> | null = null;
const navCache = new Map<string, NavMesh>();

/** Config in world units; Recast wants voxel units, converted below. */
export interface NavConfig {
  cellSize: number;
  cellHeight: number;
  agentRadius: number;
  agentHeight: number;
  agentClimb: number;
  maxAgents: number;
}

export const DEFAULT_NAV: NavConfig = { cellSize: 0.25, cellHeight: 0.2, agentRadius: 0.3, agentHeight: 1.2, agentClimb: 0.4, maxAgents: 48 };

function hashMeshes(meshes: Mesh[], cfg: NavConfig): string {
  let h = 2166136261;
  const mix = (n: number) => {
    h ^= Math.round(n * 1000) | 0;
    h = Math.imul(h, 16777619);
  };
  for (const m of meshes) {
    m.updateWorldMatrix(true, false);
    const pos = m.geometry.attributes.position;
    const e = m.matrixWorld.elements;
    for (const v of e) mix(v);
    for (let i = 0; i < pos.count; i++) {
      mix(pos.getX(i));
      mix(pos.getY(i));
      mix(pos.getZ(i));
    }
  }
  for (const v of Object.values(cfg)) mix(v);
  return `miniphoenix-nav-v1-${(h >>> 0).toString(16)}-${meshes.length}`;
}

async function idbGet(key: string): Promise<Uint8Array | null> {
  try {
    if (typeof indexedDB === 'undefined') return null;
    return await new Promise((resolve) => {
      const open = indexedDB.open('miniphoenix-cache', 1);
      open.onupgradeneeded = () => open.result.createObjectStore('nav');
      open.onerror = () => resolve(null);
      open.onsuccess = () => {
        const get = open.result.transaction('nav').objectStore('nav').get(key);
        get.onsuccess = () => resolve(get.result instanceof Uint8Array ? get.result : null);
        get.onerror = () => resolve(null);
      };
    });
  } catch {
    return null;
  }
}

async function idbPut(key: string, data: Uint8Array): Promise<void> {
  try {
    if (typeof indexedDB === 'undefined') return;
    await new Promise<void>((resolve) => {
      const open = indexedDB.open('miniphoenix-cache', 1);
      open.onupgradeneeded = () => open.result.createObjectStore('nav');
      open.onerror = () => resolve();
      open.onsuccess = () => {
        const tx = open.result.transaction('nav', 'readwrite');
        tx.objectStore('nav').put(data, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      };
    });
  } catch {
    /* cache is best effort */
  }
}

/** Meshes below `root` whose node name starts with NAV_walkable. */
export function navMeshesOf(root: Object3D): Mesh[] {
  const out: Mesh[] = [];
  root.traverse((o) => {
    if ((o as Mesh).isMesh && o.name.startsWith('NAV_walkable')) out.push(o as Mesh);
  });
  return out;
}

/** Float, world-space copy of a mesh: the glTF may hold quantized (normalized integer) positions and a node scale. */
export function worldFloatMesh(m: Mesh): Mesh {
  m.updateWorldMatrix(true, false);
  const pos = m.geometry.attributes.position;
  const out = new Float32Array(pos.count * 3);
  const v = new Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(m.matrixWorld);
    out.set([v.x, v.y, v.z], i * 3);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(out, 3));
  const index = m.geometry.index;
  if (index) g.setIndex(Array.from(index.array as ArrayLike<number>));
  return new Mesh(g);
}

export async function buildNavMesh(meshes: Mesh[], cfg: NavConfig = DEFAULT_NAV): Promise<NavMesh | null> {
  if (!wasmReady) {
    // A strict CSP can refuse WebAssembly compilation; the caller then falls back to straight-line walking.
    wasmReady = init();
    wasmReady.catch(() => undefined);
  }
  await wasmReady;
  if (meshes.length === 0) return null;
  const key = hashMeshes(meshes, cfg);
  const hit = navCache.get(key);
  if (hit) return hit;
  const stored = await idbGet(key);
  if (stored) {
    try {
      const { navMesh } = importNavMesh(stored);
      navCache.set(key, navMesh);
      return navMesh;
    } catch {
      /* rebuild below */
    }
  }
  const result = threeToSoloNavMesh(meshes.map(worldFloatMesh), {
    cs: cfg.cellSize,
    ch: cfg.cellHeight,
    walkableRadius: Math.ceil(cfg.agentRadius / cfg.cellSize),
    walkableHeight: Math.ceil(cfg.agentHeight / cfg.cellHeight),
    walkableClimb: Math.ceil(cfg.agentClimb / cfg.cellHeight),
    walkableSlopeAngle: 50,
  });
  if (!result.success || !result.navMesh) return null;
  navCache.set(key, result.navMesh);
  void idbPut(key, exportNavMesh(result.navMesh));
  return result.navMesh;
}

export async function createNav(root: Object3D, cfg: NavConfig = DEFAULT_NAV): Promise<Nav> {
  let navMesh: NavMesh | null = null;
  try {
    navMesh = await buildNavMesh(navMeshesOf(root), cfg);
  } catch (e) {
    console.warn('Mini Phoenix: navmesh build failed, walkers move in straight lines', e);
  }
  return navMesh ? navFromMesh(navMesh, cfg) : createStraightNav();
}

export function navFromMesh(navMesh: NavMesh, cfg: NavConfig = DEFAULT_NAV): Nav {
  const crowd = new Crowd(navMesh, { maxAgents: cfg.maxAgents, maxAgentRadius: cfg.agentRadius * 1.5 });
  const handles = new Set<Handle>();
  const query = new NavMeshQuery(navMesh);
  const closest = (x: number, y: number, z: number) => {
    const r = query.findClosestPoint({ x, y, z });
    return r.success ? r.point : { x, y, z };
  };
  class Handle implements NavAgent {
    speed = 0;
    heading = Number.NaN;
    private tx = Number.NaN;
    private tz = Number.NaN;
    private readonly agent: CrowdAgent;
    constructor(agent: CrowdAgent) {
      this.agent = agent;
    }
    get x() {
      return this.agent.position().x;
    }
    get y() {
      return this.agent.position().y;
    }
    get z() {
      return this.agent.position().z;
    }
    moveTo(x: number, z: number) {
      this.tx = x;
      this.tz = z;
      const p = this.agent.position();
      this.agent.requestMoveTarget(closest(x, p.y, z));
    }
    arrived(radius = 0.35) {
      if (Number.isNaN(this.tx)) return true;
      const p = this.agent.position();
      return Math.hypot(this.tx - p.x, this.tz - p.z) <= radius || (this.speed < 0.05 && Math.hypot(this.tx - p.x, this.tz - p.z) <= radius * 4);
    }
    teleport(x: number, y: number, z: number) {
      this.agent.teleport({ x, y, z });
      this.tx = x;
      this.tz = z;
    }
    refresh() {
      const v = this.agent.velocity();
      this.speed = Math.hypot(v.x, v.z);
      this.heading = this.speed > 0.05 ? Math.atan2(v.x, v.z) : Number.NaN;
    }
    remove() {
      crowd.removeAgent(this.agent);
      handles.delete(this);
    }
  }
  return {
    kind: 'navmesh',
    addAgent(x, y, z, maxSpeed) {
      const agent = crowd.addAgent({ x, y, z }, {
        radius: cfg.agentRadius,
        height: cfg.agentHeight,
        maxAcceleration: 14,
        maxSpeed,
        collisionQueryRange: 2.4,
        pathOptimizationRange: 8,
        separationWeight: 1.6,
        updateFlags: 1 | 2 | 4 | 8 | 16, // anticipate turns, obstacle avoidance, separation, optimise visibility and topology
      });
      const h = new Handle(agent);
      handles.add(h);
      return h;
    },
    update(dt) {
      crowd.update(Math.min(dt, 0.1));
      for (const h of handles) h.refresh();
    },
    snap(x, z) {
      const r = query.findClosestPoint({ x, y: 0.1, z }, { halfExtents: { x: 3, y: 2, z: 3 } });
      return r.success ? { x: r.point.x, z: r.point.z } : { x, z };
    },
    dispose() {
      handles.clear();
      crowd.destroy();
    },
  };
}
