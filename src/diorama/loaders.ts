// Loads the Mini Phoenix glTF scenes (GLTFLoader + Meshopt), paths.json and spots.json, restyles materials with the
// shared toon factory and indexes the marker nodes (plan 8.3, 8.4; spec/tasks/M1.md step 5).
import { Box3, Group, Material, Mesh, type BufferGeometry, type Object3D, type Texture } from 'three';
import { mergeStaticMeshes, zoneOf } from './merge.ts';
import { createGlbLoader } from './meshopt.ts';
import { indexMarkers, MarkerError, REQUIRED_NAMES, type MarkerIndex, type RequiredNames } from './markers.ts';
import { createToonFactory, type ToonFactory } from './materials/toon.ts';

/** Scene files, in load order. props.glb (instancing sources for plants) is loaded on demand by later milestones. */
export const SCENE_FILES = ['env_corner.glb', 'restaurant.glb'] as const;

export interface PathData {
  length: number;
  /** [x, y, z] in glTF / three space, sampled every `step` metres. */
  points: [number, number, number][];
}
export interface PathsFile {
  version: number;
  step: number;
  paths: Record<string, PathData>;
}
export interface SpotEntry {
  pos: [number, number, number];
  /** Yaw in radians so that a three object (forward = +Z) rotated by it faces `facing`. */
  rotY?: number;
  facing?: [number, number];
  hint?: string;
  /** Seat or table area ('patio' | 'indoor'). */
  area?: string;
  /** Neighbouring waypoints (SPOT_way_* only): a comma-separated list of marker names as exported, or an array. */
  links?: string | string[];
  /** Camera markers: pitch and vertical field of view in degrees, and the marker it looks at. */
  pitch?: number;
  fov?: number;
  pivot?: string;
  /** Walk zone of a waypoint or station spot (v6 10.2): where tap to move may go and how far a station is. */
  zone?: WalkZone;
}
export type WalkZone = 'kitchen' | 'front' | 'floor' | 'patio' | 'street';
export interface SpotsFile {
  version: number;
  spots: Record<string, SpotEntry>;
}

export interface LoadedScene {
  root: Group;
  markers: MarkerIndex;
  paths: PathsFile;
  spots: SpotsFile;
  factory: ToonFactory;
  /** Meshes that stayed separate, by `zone` extra (the far road ground is hidden in the interior view; the rest is merged). */
  zones: { far: Object3D[]; other: Object3D[] };
  /** Bounding box of the ground slab (pan limits). */
  bounds: Box3;
  dispose(): void;
}

export interface LoadOptions {
  /** URL prefix of the model folder, default `${import.meta.env.BASE_URL}models/`. */
  baseUrl?: string;
  signal?: AbortSignal;
  files?: readonly string[];
  required?: RequiredNames;
  /** Nodes whose name matches are removed before the static meshes are merged (v7: the hand-built silhouettes and ridge the real city replaces). */
  omit?: RegExp;
}

/** Checks that paths.json and spots.json agree with the required names. Returns problems (empty when fine). */
export function checkData(paths: PathsFile, spots: SpotsFile, req: RequiredNames = REQUIRED_NAMES): string[] {
  const problems: string[] = [];
  for (const n of req.spots) if (!spots.spots[n]) problems.push(`spots.json lacks ${n}`);
  for (const n of req.paths) {
    const p = paths.paths[n];
    if (!p) problems.push(`paths.json lacks ${n}`);
    else if (!Array.isArray(p.points) || p.points.length < 2 || !(p.length > 0)) problems.push(`paths.json has an empty ${n}`);
  }
  return problems;
}

const NO_SHADOW = new Set(['M_outline', 'M_glass', 'M_sail', 'M_glow', 'M_neon', 'M_photo']);
const RECEIVE_ONLY = new Set(['M_signs', 'M_decal']);

/** Replaces every material below `root` by the shared toon material and sets shadow flags. */
export function toonify(root: Object3D, factory: ToonFactory): void {
  root.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh) return;
    const vc = !!(mesh.geometry as BufferGeometry).attributes.color;
    const swap = (m: Material) => factory.materialFor(m, vc);
    const src = mesh.material;
    const names = (Array.isArray(src) ? src : [src]).map((m) => m.name);
    mesh.material = Array.isArray(src) ? src.map(swap) : swap(src);
    const solid = names.length > 0 && names.every((n) => !NO_SHADOW.has(n));
    mesh.castShadow = solid;
    mesh.receiveShadow = solid || names.some((n) => RECEIVE_ONLY.has(n));
  });
}

/** Frees geometries, materials and textures below `root` (called on unmount). */
export function disposeObject(root: Object3D): void {
  root.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry.dispose();
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      const map = (m as { map?: Texture | null }).map;
      map?.dispose();
      m.dispose();
    }
  });
}

async function fetchJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`Failed to load ${url}: HTTP ${res.status}`);
  return (await res.json()) as T;
}

export async function loadScene(opts: LoadOptions = {}): Promise<LoadedScene> {
  const base = opts.baseUrl ?? `${import.meta.env.BASE_URL}models/`;
  const files = opts.files ?? SCENE_FILES;
  const loader = await createGlbLoader();
  const [gltfs, paths, spots] = await Promise.all([
    Promise.all(files.map((f) => loader.load(base, f))),
    fetchJson<PathsFile>(`${base}paths.json`, opts.signal),
    fetchJson<SpotsFile>(`${base}spots.json`, opts.signal),
  ]);
  const root = new Group();
  root.name = 'MiniPhoenix';
  // Every glb's scene root is named "Scene"; give each its file name so marker indexing sees unique names.
  gltfs.forEach((g, i) => {
    g.scene.name = files[i].replace(/\.glb$/, '');
    root.add(g.scene);
  });
  const factory = createToonFactory();
  const dispose = () => {
    disposeObject(root);
    factory.dispose();
  };
  try {
    if (opts.signal?.aborted) throw new DOMException('aborted', 'AbortError');
    const markers = indexMarkers(gltfs.map((g) => g.scene), opts.required);
    const dataProblems = checkData(paths, spots, opts.required);
    if (dataProblems.length > 0) {
      const err = new MarkerError(dataProblems);
      console.error(err.message);
      throw err;
    }
    if (opts.omit) {
      const drop: Object3D[] = [];
      root.traverse((o) => {
        if (opts.omit!.test(o.name) && (o as Mesh).isMesh) drop.push(o);
      });
      for (const o of drop) {
        o.removeFromParent();
        (o as Mesh).geometry.dispose();
      }
    }
    toonify(root, factory);
    for (const h of markers.helpers) h.visible = false;
    root.updateMatrixWorld(true);
    const bounds = new Box3();
    const grounds = ['SM_ground', 'SM_ground_far'].map((n) => markers.get(n)).filter((g): g is Object3D => !!g);
    if (grounds.length > 0) for (const g of grounds) bounds.expandByObject(g);
    else bounds.setFromObject(root);
    const merged = mergeStaticMeshes(root);
    if (merged.before > 0) console.debug(`Mini Phoenix: merged ${merged.before} static meshes into ${merged.after}`);
    if (factory.unknown.size > 0) console.warn(`Mini Phoenix: unrecognised glTF materials ${[...factory.unknown].join(', ')}; using plain toon fallback`);
    root.updateMatrixWorld(true);
    const zones: LoadedScene['zones'] = { far: [], other: [] };
    root.traverse((o) => {
      if (!(o as Mesh).isMesh) return;
      (zoneOf(o) === 'far' ? zones.far : zones.other).push(o);
    });
    return { root, markers, paths, spots, factory, zones, bounds, dispose };
  } catch (e) {
    dispose();
    throw e;
  }
}
