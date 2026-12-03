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

export interface MiniPhoenixOptions {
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

  const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let loaded: LoadedScene | null = null;
  let rig: CameraRig | null = null;
  let cutaway: Cutaway | null = null;
  let disposed = false;
  let frame = 0;
  let detachControls: (() => void) | null = null;
  const abort = new AbortController();

  const draw = () => {
    frame = 0;
    if (disposed || !rig) return;
    cutaway?.setOpacity(cutawayOpacityForZoom(rig.zoom, reduced));
    renderer.render(scene, rig.camera);
  };
  const requestRender = () => {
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
      const center = presetBounds('center', scene3d.spots, scene3d.paths);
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
    dispose() {
      if (disposed) return;
      disposed = true;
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
