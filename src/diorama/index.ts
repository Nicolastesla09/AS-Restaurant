// Mini Phoenix renderer: loads the glTF corner, lights it with one soft sun and shows it through the dollhouse camera.
// Renders on demand (load, camera change, resize), so there is no continuous animation (reduced motion friendly).
// Positions come from glTF marker nodes / paths.json / spots.json, never from constants in this file.
import {
  Color,
  DirectionalLight,
  HemisphereLight,
  PCFSoftShadowMap,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three';
import { dialogueContent, guestsContent, recipesContent } from '../content/index.ts';
import { DEFAULT_SIM_INPUTS } from '../sim/scenario.ts';
import type { SimCommand, SimEvent, SimSnapshot } from '../sim/types.ts';
import { createActors, type ActorStats, type ActorSystem } from './actors/index.ts';
import { createBridge, type SimBridge } from './bridge.ts';
import { createQuality, type QualityController, type QualitySettings, type QualityTier } from './quality.ts';
import { attachControls, CAMERA_PITCH_DEG, CAMERA_YAW_DEG, createCameraRig, presetBounds, type CameraRig, type PresetName } from './camera.ts';
import { createCutaway, cutawayOpacityForZoom, type Cutaway } from './cutaway.ts';
import { loadScene, type LoadedScene } from './loaders.ts';
import { MarkerError } from './markers.ts';
import { PALETTE } from './materials/toon.ts';

export { CAMERA_PITCH_DEG, CAMERA_YAW_DEG };
export type { PresetName };

/** Sky tint for the day view: Cream warmed toward Adobe (both plan 2.3 colours). */
export const SKY_DAY = '#F6E3C2';

export type SceneStatus =
  | { phase: 'loading' }
  | { phase: 'ready' }
  | { phase: 'error'; message: string; problems: string[] };

/** Fixed seed of the default scenario shown by ?scene=mini (plan 6.2); same seed gives the same shop day. */
export const DEFAULT_SEED = 2026;

export interface MiniPhoenixOptions {
  /** Run the simulation, actors and traffic (the ?scene=mini view). Without it the scene is the static diorama. */
  simulate?: boolean;
  /** Seed for the default scenario. */
  seed?: number;
  /** Open the shop automatically once the scene has loaded (default true with `simulate`). */
  autoOpen?: boolean;
  onSnapshot?: (snapshot: SimSnapshot) => void;
  onEvents?: (events: SimEvent[]) => void;
  /** Fired when the automatic quality measurement settles or the tier is overridden. */
  onQuality?: (settings: QualitySettings) => void;
  onStatus?: (status: SceneStatus) => void;
  /** Fired after camera presets, zoom buttons and gestures. */
  onCamera?: (info: { zoom: number }) => void;
  baseUrl?: string;
  ariaLabel?: string;
}

export interface MiniPhoenix {
  /** Resolves when the scene is loaded and drawn, rejects with the load error (also reported via onStatus). */
  readonly ready: Promise<void>;
  zoomIn(): void;
  zoomOut(): void;
  setPreset(name: PresetName): boolean;
  readonly zoom: number;
  /** Sim controls (no-ops without `simulate`). */
  command(command: SimCommand): void;
  setSpeed(speed: number): void;
  /** Runs game time forward at once (dev hook, tests). */
  fastForward(gameSec: number): void;
  /** Highlights a guest, car or staff member and moves the camera to it; null clears the highlight. */
  focus(id: string | null): boolean;
  /** Quality override from the settings screen; 'auto' goes back to the frame-time measurement. */
  setQuality(tier: QualityTier | 'auto'): QualitySettings;
  readonly qualitySettings: QualitySettings;
  stats(): (ActorStats & { drawCalls: number; triangles: number; fps: number }) | null;
  /** Dev/test hook: the three scene and the loaded markers (used by screenshot scripts, never by the app). */
  readonly debug: { scene: Scene; loaded: LoadedScene | null; rig: CameraRig | null; snapshot: SimSnapshot | null; locate(id: string): { x: number; z: number } | null };
  dispose(): void;
}

/** Sun from the west-south-west at about 48 degrees; sun direction from game time can come later (M6/M8). */
function sunDirection(): Vector3 {
  const az = (250 * Math.PI) / 180; // degrees clockwise from north
  const el = (48 * Math.PI) / 180;
  return new Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).normalize();
}

export function createMiniPhoenix(container: HTMLElement, options: MiniPhoenixOptions = {}): MiniPhoenix {
  const renderer = new WebGLRenderer({ antialias: true }); // throws when WebGL is unavailable; callers show a message
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
  const canvas = renderer.domElement;
  canvas.style.display = 'block';
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'application');
  canvas.setAttribute('aria-label', options.ariaLabel ?? 'Mini Phoenix');
  container.appendChild(canvas);

  const scene = new Scene();
  scene.background = new Color(SKY_DAY);
  scene.add(new HemisphereLight(new Color(PALETTE.cream), new Color(PALETTE.adobe), 1.15));
  const sun = new DirectionalLight(new Color('#FFF1D6'), 2.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.06;
  sun.shadow.radius = 3;
  scene.add(sun, sun.target);

  const reducedQuery = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  let reduced = reducedQuery?.matches ?? false;
  const simulate = options.simulate === true;
  const quality: QualityController = createQuality('medium');
  let bridge: SimBridge | null = null;
  let actors: ActorSystem | null = null;
  let lastTs = 0;
  let fps = 0;
  const applyQuality = (q: QualitySettings) => {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.maxPixelRatio));
    if (sun.shadow.mapSize.x !== q.shadowMapSize) {
      sun.shadow.mapSize.set(q.shadowMapSize, q.shadowMapSize);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
    }
    actors?.setQuality(q);
    resize();
    options.onQuality?.(q);
  };
  quality.onChange(applyQuality);
  const onReducedChange = () => {
    reduced = reducedQuery?.matches ?? false;
    actors?.setReduced(reduced);
    requestRender();
  };
  reducedQuery?.addEventListener?.('change', onReducedChange);
  let loaded: LoadedScene | null = null;
  let rig: CameraRig | null = null;
  let cutaway: Cutaway | null = null;
  let disposed = false;
  let frame = 0;
  let detachControls: (() => void) | null = null;
  const abort = new AbortController();

  let needsDraw = true;
  const draw = (ts?: number) => {
    frame = 0;
    if (disposed || !rig) return;
    if (simulate && bridge && actors) {
      const now = ts ?? performance.now();
      const dt = lastTs ? now - lastTs : 16;
      lastTs = now;
      if (dt > 0 && dt < 1000) fps = fps ? fps * 0.9 + (1000 / dt) * 0.1 : 1000 / dt;
      bridge.advance(dt);
      quality.frame(dt);
      const moved = actors.update(dt, now);
      if (moved || needsDraw) {
        needsDraw = false;
        cutaway?.setOpacity(cutawayOpacityForZoom(rig.zoom, reduced));
        renderer.render(scene, rig.camera);
      }
      frame = requestAnimationFrame(draw);
      return;
    }
    cutaway?.setOpacity(cutawayOpacityForZoom(rig.zoom, reduced));
    renderer.render(scene, rig.camera);
  };
  const requestRender = () => {
    needsDraw = true;
    if (disposed || frame) return;
    frame = requestAnimationFrame(draw);
  };

  const resize = () => {
    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    renderer.setSize(width, height, false);
    rig?.setViewport(width, height);
    requestRender();
  };
  const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
  observer?.observe(container);
  renderer.setSize(Math.max(1, container.clientWidth), Math.max(1, container.clientHeight), false);

  const status = (s: SceneStatus) => options.onStatus?.(s);
  status({ phase: 'loading' });

  const startSimulation = async (scene3d: LoadedScene) => {
    const base = options.baseUrl ?? `${import.meta.env.BASE_URL}models/`;
    const b = createBridge();
    bridge = b;
    b.onSnapshot((snap) => options.onSnapshot?.(snap));
    b.onEvents((events) => options.onEvents?.(events));
    const a = await createActors({ scene3d, parent: scene, bridge: b, quality: quality.settings, seed: options.seed ?? DEFAULT_SEED, reduced, baseUrl: base });
    if (disposed) {
      a.dispose();
      b.dispose();
      return;
    }
    actors = a;
    b.start({ recipes: recipesContent, dialogue: dialogueContent, guests: guestsContent }, DEFAULT_SIM_INPUTS, options.seed ?? DEFAULT_SEED);
    if (options.autoOpen !== false) b.command({ type: 'open_shop' });
    applyQuality(quality.settings);
    lastTs = 0;
    requestRender();
  };

  const ready = loadScene({ baseUrl: options.baseUrl, signal: abort.signal })
    .then((scene3d) => {
      if (disposed) {
        scene3d.dispose();
        return;
      }
      loaded = scene3d;
      scene.add(scene3d.root);
      const b = scene3d.bounds;
      rig = createCameraRig(scene3d.spots, scene3d.paths, { minX: b.min.x, maxX: b.max.x, minZ: b.min.z, maxZ: b.max.z }, () => {
        options.onCamera?.({ zoom: rig?.zoom ?? 1 });
        requestRender();
      });
      cutaway = createCutaway(scene3d.markers.cutaway, scene3d.factory);
      // Light the playable area: sun and a tight shadow frustum come from the "center" marker bounds.
      const center = presetBounds('wide', scene3d.spots, scene3d.paths);
      const cx = center ? (center.minX + center.maxX) / 2 : 0;
      const cz = center ? (center.minZ + center.maxZ) / 2 : 0;
      const half = center ? Math.max(center.maxX - center.minX, center.maxZ - center.minZ) * 0.75 : 60;
      const dir = sunDirection();
      sun.position.set(cx + dir.x * 200, dir.y * 200, cz + dir.z * 200);
      sun.target.position.set(cx, 0, cz);
      sun.shadow.camera.left = -half;
      sun.shadow.camera.right = half;
      sun.shadow.camera.top = half;
      sun.shadow.camera.bottom = -half;
      sun.shadow.camera.near = 10;
      sun.shadow.camera.far = 500;
      sun.shadow.camera.updateProjectionMatrix();
      resize();
      rig.setPreset('center');
      detachControls = attachControls(canvas, rig);
      if (simulate) return startSimulation(scene3d).then(() => status({ phase: 'ready' }));
      status({ phase: 'ready' });
    })
    .catch((e: unknown) => {
      if (disposed) return;
      const problems = e instanceof MarkerError ? e.problems : [];
      status({ phase: 'error', message: e instanceof Error ? e.message : String(e), problems });
      throw e;
    });
  // The caller reads the error through onStatus; avoid an unhandled rejection when it only uses `ready` for timing.
  ready.catch(() => undefined);

  const setPreset = (name: PresetName) => (rig ? rig.setPreset(name) : false);

  return {
    ready,
    get zoom() {
      return rig?.zoom ?? 1;
    },
    zoomIn() {
      rig?.zoomBy(1.25);
    },
    zoomOut() {
      rig?.zoomBy(1 / 1.25);
    },
    setPreset,
    command(command) {
      bridge?.command(command);
    },
    setSpeed(speed) {
      bridge?.setSpeed(speed);
    },
    fastForward(gameSec) {
      bridge?.fastForward(gameSec);
    },
    focus(id) {
      actors?.highlight(id);
      if (!id || !actors || !rig) return false;
      const at = actors.locate(id);
      if (!at) return false;
      rig.focusOn(at.x, at.z, 1.8);
      requestRender();
      return true;
    },
    setQuality(tier) {
      const s = quality.override(tier);
      applyQuality(s);
      return s;
    },
    get qualitySettings() {
      return quality.settings;
    },
    get debug() {
      return { scene, loaded, rig, snapshot: bridge?.latest ?? null, locate: (id: string) => actors?.locate(id) ?? null };
    },
    stats() {
      if (!actors) return null;
      const info = renderer.info.render;
      return { ...actors.stats(), drawCalls: info.calls, triangles: info.triangles, fps: Math.round(fps) };
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      reducedQuery?.removeEventListener?.('change', onReducedChange);
      actors?.dispose();
      bridge?.dispose();
      abort.abort();
      if (frame) cancelAnimationFrame(frame);
      observer?.disconnect();
      detachControls?.();
      loaded?.dispose();
      sun.shadow.map?.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}
