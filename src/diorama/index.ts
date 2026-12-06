// Mini Phoenix renderer: loads the glTF corner, lights it with one sun that follows the game clock and shows it through the
// dollhouse camera. Positions come from glTF marker nodes / paths.json / spots.json, never from constants in this file.
// The story session (ambient shop) and a rehearsal session are two separate sim workers; only the active one is advanced
// and drawn, and the other is left untouched (spec/tasks/M7.md step 2 and 6).
import { localSize, rotationOf, toLocal } from '../components/Simulator/phone/rotate.ts';
import {
  Box3,
  type Camera,
  Frustum,
  Matrix4,
  type Mesh,
  type Object3D,
  Color,
  DirectionalLight,
  HemisphereLight,
  PCFSoftShadowMap,
  PointLight,
  Plane,
  Raycaster,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { banhMiContent, coupleContent, dialogueContent, guestsContent, menuContent, recipesContent, rolesContent, sceneConfig, staffContent, weatherContent } from '../content/index.ts';
import { resolveGroundTap, type GroundTap, type SpotPoint } from './walkZones.ts';
import { targetFor } from './freeWalk.ts';
import { checkTarget } from '../sim/roam.ts';
import { labelCandidates, type NameMode } from './labels.ts';
import { DEFAULT_SIM_INPUTS } from '../sim/scenario.ts';
import type { SimContent } from '../sim/engine.ts';
import type { RoleId, SimCommand, SimEvent, SimInputs, SimReport, SimSnapshot, SnapshotWeather } from '../sim/types.ts';
import { createActors, type ActorStats, type ActorSystem } from './actors/index.ts';
import { createBridge, type SimBridge } from './bridge.ts';
import type { CommandLogEntry } from '../sim/replay.ts';
import { createClosingDirector, type ClosingDirector } from './closingDirector.ts';
import type { BeatPhase } from './closingBeat.ts';
import { createDirector, type ComplimentInfo, type Director, type SessionKind } from './director.ts';
import type { BubbleSpec } from './feedback/bubbles.ts';
import { createTargetRing, type TargetRing } from './feedback/targetRing.ts';
import { createFeedbackLayer, type FeedbackLayer, type ScreenPoint, type TapHint, type WorldPoint } from './feedback/layer.ts';
import { createPost, type Post } from './post.ts';
import { ceilingFor, createQuality, isPhoneLike, PHONE_FPS_CAP, deviceHints, loadAutoTier, pixelRatioFor, saveAutoTier, startTierFor, TIER_ORDER, type QualityController, type QualitySettings, type QualityTier } from './quality.ts';
import { attachControls, CAMERA_PITCH_DEG, CAMERA_YAW_DEG, createCameraRig, presetBounds, type CameraRig, type ControlTarget, type PresetName } from './camera.ts';
import { createViews, type Views, type ViewMode } from './views.ts';
import { createCutaway, cutawayOpacityForZoom, type Cutaway } from './cutaway.ts';
import { loadScene, type LoadedScene } from './loaders.ts';
import { MarkerError } from './markers.ts';
import { PALETTE } from './materials/toon.ts';
import { createPicker, type Picker } from './pick.ts';
import { createCollider, createFollowRig, zonePose, type Collider, type FollowRig, type ZoneName } from './followCam.ts';
import { createShopFx, hitTest, type HotspotId, type ShopFx } from './shopFx.ts';
import { createVisualRng } from './visualRng.ts';
import { blendSlabGround } from './seam.ts';
import { createRain, type RainFx } from './weather/rain.ts';
import { createSnow, type SnowFx } from './weather/snow.ts';
import { airportPlace, createCity, type CityFx } from './city/build.ts';
import { HEIGHT_SCALE } from './city/osmCityGeo.ts';
import { pickStoreSites } from './city/storeSites.ts';
import { createOsmCity, loadCityDoc, type CityDoc, type CityTier, type OsmCityFx } from './city/osmCity.ts';
import { city as cityData, type StoreKind } from '../story/city.ts';
import { flashEnvelope, FLASH_COLOR, newLightning, stepLightning, type LightningState } from './weather/lightning.ts';
import { blendTint, settledWeather } from './weatherLook.ts';
import type { SkyTint } from './sky.ts';
import { weatherLook, type FlashMode, type WeatherLook } from './weather/look.ts';
import { addDays, createSky, goldenHourStartSec, phoenixToday, type PhoenixDate, type Sky, type SunState } from './sky.ts';

export { CAMERA_PITCH_DEG, CAMERA_YAW_DEG };
export type { PresetName, ComplimentInfo, SessionKind, HotspotId, BubbleSpec, PhoenixDate, SunState, ViewMode, NameMode };

/** Sky tint for the day view: Cream warmed toward Adobe (both plan 2.3 colours). */
export const SKY_DAY = '#F6E3C2';

export type SceneStatus =
  | { phase: 'loading' }
  | { phase: 'ready' }
  | { phase: 'error'; message: string; problems: string[] };

/** Fixed seed of the default scenario shown by the Mini Phoenix scene (plan 6.2); same seed gives the same shop day. */
export const DEFAULT_SEED = 2026;

/** A tap closer than this to a hot spot (CSS px) counts as a tap on it. */
const TAP_RADIUS_PX = 30;
/** A tap this close to a character's head or chest picks that character when no proxy was hit (CSS px). */
const ACTOR_TAP_RADIUS_PX = 28;
/** Pointer movement beyond this is a drag, not a tap. */
const FLOOR_PLANE = new Plane(new Vector3(0, 1, 0), 0);
const TAP_SLOP_PX = 8;
/** Seconds of real time the golden-hour camera ease takes. */
const GOLDEN_EASE_MS = 7000;
/** The opening establishing shot (v7): the camera starts high over Downtown with the shop inside it, holds, then eases down to the default view. */
/** Real time a weather pick takes to show on the sky, the haze and the snow cover (wall-clock, so a hidden tab or a slow frame still ends on time). */
const WEATHER_EASE_MS = 2500;
const INTRO_HOLD_MS = 1300;
const INTRO_EASE_MS = 3600;
/** Once per page load, whatever the scene is remounted into. */
let introPlayed = false;
/** The glTF nodes the real city replaces: the hand-built far silhouettes, the purple ridge and the three hand neighbours (removed at load, before the static merge). */
const V7_REPLACED = /^(SM_far_buildings|SM_backdrop|SM_neighbors|SM_neighbor_signs)$/;
/** Phase 1 preset: the city seen from high above with the shop inside it (half of the view height in metres, centre offset from the shop). */
const CITY_VIEW = { halfH: 250, dx: 20, dz: -45 };

export interface SessionSpec {
  inputs: SimInputs;
  seed?: number;
  /** Open the shop when the session starts (false while the story waits for Mở cửa). */
  open: boolean;
  /** Game-seconds per real second (0 pauses). */
  speed?: number;
  /** Replaces the recipes (rehearsal step editor); dialogue and guests stay as shipped. */
  recipes?: SimContent['recipes'];
  /** A recorded command log applied at the right ticks ("Chạy lại y hệt"); the log already holds open_shop. */
  replayLog?: readonly CommandLogEntry[];
}

export interface MiniPhoenixOptions {
  /** Run the simulation, actors and traffic (the Mini Phoenix scene). Without it the scene is the static diorama. */
  simulate?: boolean;
  /** Seed for the default scenario. */
  seed?: number;
  /** Story session settings; without it the default 11:00 scenario starts with the shop open. */
  session?: SessionSpec;
  /** Calendar date the game clock runs on (for the sun); defaults to today in Phoenix. */
  date?: PhoenixDate;
  onSnapshot?: (snapshot: SimSnapshot, session: SessionKind) => void;
  onEvents?: (events: SimEvent[], session: SessionKind) => void;
  /** Every bubble that is shown, so the host can mirror it in the aria-live activity log. */
  onBubble?: (bubble: BubbleSpec, session: SessionKind) => void;
  onCompliment?: (info: ComplimentInfo) => void;
  /** A tap on the sign, a pot, the mailbox or the ticket in the scene (each also has a labeled button in the HUD). */
  onHotspot?: (id: HotspotId) => void;
  /** A tap on a person or a car in the scene (v5 8.5): the id is a staff id or a guest id. Every one is also in the Thử vai list. */
  onActorTap?: (id: string) => void;
  /** A tap on the floor while a character is played (tap to move): the resolved target or why not, and the tap's place on the canvas in CSS px. */
  onGroundTap?: (tap: GroundTap & { px: number; py: number }) => void;
  /** A phase of the closing beat started (v6.1 2.2): the host logs it, drops the speed to 1x, shows the fade and the day-end card. */
  onClosingPhase?: (phase: BeatPhase, info: { skipped: boolean; reduced: boolean; speaker: 'anh' | 'son' }) => void;
  /** The follow camera ended: the user left (`exit`) or the character is gone (`gone`). */
  onFollowEnd?: (info: { id: string; reason: 'exit' | 'gone' }) => void;
  /** Sun and light state after the sky updates (about twice a second). */
  onSky?: (state: SunState, localSec: number) => void;
  /** Fired when the automatic quality measurement settles or the tier is overridden. */
  onQuality?: (settings: QualitySettings) => void;
  /** Audio beds of the weather now (rain, wind, dust, heat; 0..1), after each change of the look. */
  onWeatherBed?: (bed: WeatherLook['bed']) => void;
  /** A lightning flash started: the host may play thunder (a soft cue, never at high speed). */
  onThunder?: () => void;
  onStatus?: (status: SceneStatus) => void;
  /** Fired after camera presets, zoom buttons and gestures. */
  onCamera?: (info: { zoom: number }) => void;
  /** Fired when the OpenStreetMap downtown backdrop enters or leaves the camera's view (the host shows the credit while it is in view). */
  onDowntownView?: (inView: boolean) => void;
  /** Fired when the view switches between the overview and the inside of the restaurant (also by the door hot spot). */
  onView?: (view: ViewMode) => void;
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
  /** 'overview' (dollhouse) or 'interior' (Vào trong quán). Entering remembers the camera, leaving restores it. */
  setView(view: ViewMode): boolean;
  readonly view: ViewMode;
  /** The camera the renderer draws with (orthographic in the overview, perspective inside). */
  readonly activeCamera: Camera | null;
  /** Sim controls of the active session (no-ops without `simulate`). */
  command(command: SimCommand): void;
  setSpeed(speed: number): void;
  /** Runs game time forward at once (dev hook, tests). */
  fastForward(gameSec: number): void;
  /** Highlights a guest, car or staff member and moves the camera to it; null clears the highlight. */
  focus(id: string | null): boolean;
  /** Anh lifts the pot lid: animation, steam and the sim command (button, tap on the pot, or the opening). */
  liftLid(ticketId?: string): void;
  /** Ticket #001 on the counter (tappable forever once the opening is done). */
  setTicketVisible(visible: boolean): void;
  /** Pulsing rings that show what to tap (empty array clears them). */
  setHints(ids: readonly HotspotId[]): void;
  /** Anh and Son high-five (a perfect rehearsal). */
  highFive(): void;
  /** The closing beat: jump to the day-end card (Bỏ qua), read its state, or start a fresh ambient day (Ngày mới). */
  skipClosing(): void;
  closingState(): { phase: BeatPhase; total: number; skipped: boolean; reduced: boolean; lights: number; porch: boolean; path: number; seen: BeatPhase[]; minLights: number };
  newDay(spec: SessionSpec): void;
  /** The staff sign text while someone is on a break; the host controls it from the BRB buttons and events. */
  readonly activeSession: SessionKind;
  /** Starts a rehearsal as a second sim session; the story session is left exactly as it is. */
  beginRehearsal(spec: SessionSpec): boolean;
  /** Ends the rehearsal and returns to the story session. */
  endRehearsal(): void;
  /** Report of the active session so far (rehearsal report). */
  requestReport(): Promise<SimReport>;
  /** Every command the active session has received, with its game second (replay). */
  requestCommandLog(): Promise<CommandLogEntry[]>;
  /** Name and role labels above everyone, only the staff, or nobody (the played character always keeps one). */
  setNameMode(mode: NameMode): void;
  /** The sim's weather as the scene should look now (v6.1 5): sky tint first; the sim snapshot is the only input. */
  setWeatherLook(w: SnapshotWeather): void;
  /** Lightning flashes: soft, full or off (reduced motion always turns them off). */
  setFlashMode(mode: FlashMode): void;
  /** Renders the scene as at 21:30 without changing the game clock (v6.1 5.8). */
  setNightPreview(on: boolean): void;
  /** Moves the camera to a store of the east or west block (v6.1 8), or to the east block when none is named. */
  focusCity(id?: StoreKind): void;
  /** Moves the camera to the airport on the north-east horizon. */
  focusAirport(): void;
  /** Frames the OpenStreetMap downtown backdrop (street names on); false when it did not load. */
  focusDowntown(): boolean;
  /** A plane rolls down the runway now (UI and render only; the sim is not told). */
  bonusTakeoff(): void;
  /** Phone mode (v6 11.4): at most 6 full labels (Saver 4) and 3 bubbles (Saver 2). */
  setPhoneCaps(on: boolean): void;
  /** Progress rings over the burners (the cook role). Unit 0 or 1; an empty list removes them. */
  setBurnerRings(rings: ReadonlyArray<{ unit: number; state: 'free' | 'cooking' | 'ready'; pct: number | null; text: string }>): void;
  /** Burner unit a ticket's pot sits on, or undefined. */
  burnerUnitOf(ticketId: string): number | undefined;
  /** Over-the-shoulder follow camera on a staff member, a guest or a car's guest; false when that actor is not in the scene. */
  follow(id: string): boolean;
  /** Leaves the follow camera and returns to the exact base view (overview or interior). */
  endFollow(): void;
  /** Table markers (SPOT_table_N, from spots.json) as ids T1..Tn with their area and plan position in metres; null before the scene loaded. */
  tablePlan(): Array<{ id: string; area: 'indoor' | 'patio'; x: number; z: number }> | null;
  /** Story target (v6 6.6): a ring at the marker, or an edge arrow when it is off screen; null clears it. Returns false for an unknown marker. */
  setTarget(marker: string | null): boolean;
  /** What the target shows now. */
  readonly targetShown: 'ring' | 'arrow' | 'none';
  /** The walk target of a named place for the played role (exact marker point), or why not. */
  placeTarget(role: RoleId, marker: string): GroundTap;
  /**
   * Free walking (v7 fix): the move for a held direction (screen right and up, each -1..1) from where the played character stands now,
   * turned by the camera so up is away from the viewer. `not_walkable` at a wall or a kerb, or when nobody is played.
   */
  walkInput(right: number, up: number): GroundTap;
  /** Where the played character stands now, or null. */
  playedAt(): { x: number; z: number } | null;
  /** True when the free-walk data loaded (otherwise taps keep the zone rules of v6). */
  readonly freeWalk: boolean;
  /** Id of the followed character, or null. */
  readonly following: string | null;
  /** Quality override from the settings screen; 'auto' goes back to the frame-time measurement. */
  setQuality(tier: QualityTier | 'auto'): QualitySettings;
  readonly qualitySettings: QualitySettings;
  stats(): (ActorStats & { drawCalls: number; triangles: number; trianglesColour: number; fps: number; view: ViewMode; tier: QualityTier; simThread: 'worker' | 'main' }) | null;
  /** Dev/test hook: the three scene and the loaded markers (used by screenshot scripts, never by the app). */
  readonly debug: {
    scene: Scene;
    loaded: LoadedScene | null;
    rig: CameraRig | null;
    views: Views | null;
    snapshot: SimSnapshot | null;
    locate(id: string): { x: number; z: number } | null;
    /** Overrides the sky with a Phoenix local second of the day (null goes back to the game clock). */
    setSkyTime(localSec: number | null): void;
    fx: ShopFx | null;
    post: Post | null;
    /** Runs the actors forward by `sec` real seconds without drawing (screenshots in a slow headless browser). */
    advanceActors(sec: number): void;
    /** Runs the closing beat and the actors forward by `sec` real seconds without drawing (tests, screenshots). */
    advanceClosing(sec: number): void;
    snapToWalkable(x: number, z: number): { x: number; z: number } | null;
    /** Follow camera state for tests and screenshots (null when not following). */
    followState(): { id: string; phase: string | null; pos: [number, number, number]; look: [number, number, number]; yaw: number; zone: string } | null;
    /** Label placement result of the last frame: id, text, collapsed to a dot. */
    labels(): Array<{ id: string; text: string; dot: boolean }>;
    /** Per-frame CPU time buckets of the draw loop (tools/perf). Off until `profile.on = true`; sums are in ms over `frames`. */
    profile: { on: boolean; frames: number; sums: Record<string, number> };
    /** Perf tooling only: the WebGL renderer and the sun, to switch single costs off and measure them. */
    renderer: WebGLRenderer;
    sun: DirectionalLight;
    /** The opening establishing shot: 'easing' (hold or ease running), 'done', 'cancelled' by input, or 'off' (not played). */
    intro(): 'off' | 'easing' | 'done' | 'cancelled';
    /** v7 phase 1: the high view over Downtown with the shop inside it (false without the city data). */
    cityView(): boolean;
    /** Tests and screenshots: the snow cover reaches its target at once (the real ease takes about 45 s); returns the cover. */
    snowSettle(): number;
    /** Diagnostics only: the weather look being drawn, the snow ease and the tier. */
    weatherState(): { look: WeatherLook | null; snowNow: number; snowTarget: number; snap: SnapshotWeather | null; tier: string };
    /** v7: what the real-scale city draws now (tier, tiles shown, trees shown), null without the data. */
    osmCity(): { tier: CityTier; tiles: number; shownTiles: number; buildings: number; trees: number; shownTrees: number; triangles: number; streetNames: string[]; placeNames: string[]; plateNames: string[] } | null;
  };
  /** Re-reads the container size (full screen on iOS, where the visual viewport changes without a ResizeObserver entry). */
  resize(): void;
  dispose(): void;
}

const nextFrame = (): Promise<void> => new Promise((resolve) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => resolve()) : resolve()));

export function createMiniPhoenix(container: HTMLElement, options: MiniPhoenixOptions = {}): MiniPhoenix {
  const renderer = new WebGLRenderer({ antialias: true }); // throws when WebGL is unavailable; callers show a message
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
  // The shadow map is refreshed by hand (see refreshShadow): never every frame for static scenery, at most every few
  // milliseconds for moving people and cars, and only when the sun has moved on the Battery saver tier.
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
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
  const hemi = new HemisphereLight(new Color(PALETTE.cream), new Color(PALETTE.adobe), 1.15);
  scene.add(hemi);
  const sun = new DirectionalLight(new Color('#FFF1D6'), 2.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.06;
  sun.shadow.radius = 3;
  scene.add(sun, sun.target);
  // Interior view light: created once (a light-count change recompiles every material), switched by intensity only.
  const roomLight = new PointLight(new Color('#FFD9A0'), 0, 18, 2);
  roomLight.castShadow = false;
  scene.add(roomLight);
  const WARM = new Color('#FFD27A');
  // Inside, everything outside the footprint of the building (patio, lane, neighbours, the sign) is cut away by five global
  // clipping planes that close in as the camera moves. They are always set so the shaders compile once; a plane keeps what
  // is on the side its normal points to.
  const FAR = 1e4;
  const clipPlanes = [new Plane(new Vector3(0, 0, -1), FAR), new Plane(new Vector3(0, 0, 1), FAR), new Plane(new Vector3(1, 0, 0), FAR), new Plane(new Vector3(-1, 0, 0), FAR), new Plane(new Vector3(0, -1, 0), FAR)];
  renderer.clippingPlanes = clipPlanes;
  /** Plane constants that frame the building (south, north, west, east, ceiling), set once the scene is loaded. */
  let clipNear: number[] = [FAR, FAR, FAR, FAR, FAR];
  const hemiBase = hemi.color.clone();

  const reducedQuery = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  let reduced = reducedQuery?.matches ?? false;
  const simulate = options.simulate === true;
  const storage = (() => {
    try {
      return typeof localStorage === 'undefined' ? null : localStorage;
    } catch {
      return null;
    }
  })();
  const hints = deviceHints();
  const ceiling = ceilingFor(hints);
  const rememberedTier = loadAutoTier(storage);
  // Phones start on Low and may climb to Medium; PCs start on Medium and may climb to High. The tier the controller settled on
  // last time is where the next visit starts. The controller keeps watching the frame time for the whole session.
  const startTier: QualityTier = rememberedTier && TIER_ORDER.indexOf(rememberedTier) <= TIER_ORDER.indexOf(ceiling) ? rememberedTier : startTierFor(hints);
  const quality: QualityController = createQuality({ start: startTier, ceiling, frameCap: isPhoneLike(hints) ? PHONE_FPS_CAP : 0 });

  // ---- sessions: the story session (ambient shop) and an optional rehearsal, each with its own worker
  let storyBridge: SimBridge | null = null;
  let rehearsalBridge: SimBridge | null = null;
  let active: SessionKind = 'story';
  const bridgeOf = (): SimBridge | null => (active === 'rehearsal' ? rehearsalBridge : storyBridge);
  let storyStartLocalSec = (options.session?.inputs ?? DEFAULT_SIM_INPUTS).startLocalSec;
  let rehearsalStartLocalSec = DEFAULT_SIM_INPUTS.startLocalSec;

  let actors: ActorSystem | null = null;
  let fx: ShopFx | null = null;
  let feedback: FeedbackLayer | null = null;
  let director: Director | null = null;
  let closing: ClosingDirector | null = null;
  /** The player's overview view, kept while the closing beat runs its own shots. */
  let savedView: { x: number; z: number; zoom: number } | null = null;
  let sky: Sky | null = null;
  let lastTs = 0;
  let fps = 0;
  let post: Post | null = null;
  let nightAmount = 0;
  const applyPost = () => post?.apply(quality.settings, nightAmount, reduced);
  // ---- shadows: refreshed by hand (renderer.shadowMap.autoUpdate is off)
  let shadowDirty = true;
  let lastShadowAt = -1e9;
  const shadowDir = new Vector3();
  const sunDir = new Vector3();
  /** The sun must move this far (degrees) before the Battery saver tier redraws its static shadow map. */
  const SHADOW_SUN_DEG = 0.35;
  const refreshShadow = (nowMs: number) => {
    const q = quality.settings;
    if (!sun.castShadow || q.shadows === 'off') return;
    if (q.shadows === 'static') {
      if (!shadowDirty) return;
      actors?.setCastShadows(false); // people and cars never go into the baked map
    } else if (!shadowDirty && nowMs - lastShadowAt < q.shadowEveryMs) return;
    renderer.shadowMap.needsUpdate = true;
    lastShadowAt = nowMs;
    shadowDirty = false;
  };
  /** Marks the shadow map stale when the sun has turned by more than SHADOW_SUN_DEG since it was last drawn. */
  const noteSun = () => {
    sunDir.copy(sun.position).sub(sun.target.position).normalize();
    if (shadowDir.lengthSq() === 0 || sunDir.dot(shadowDir) < Math.cos((SHADOW_SUN_DEG * Math.PI) / 180)) {
      shadowDir.copy(sunDir);
      shadowDirty = true;
    }
  };

  /** Draws a frame: through the post-processing chain on Medium/High, straight to the screen on Low and Battery saver. */
  const frameInfo = { calls: 0, triangles: 0, colour: 0 };
  renderer.info.autoReset = false; // one reset per frame, so the counters cover every pass of the chain
  const renderFrame = (dtMs: number, nowMs = performance.now()) => {
    renderer.info.reset();
    const cam = activeCam();
    refreshShadow(nowMs);
    if (post?.enabled && cam) {
      post.setCamera(cam);
      post.render(Math.max(0, dtMs) / 1000);
      frameInfo.colour = post.colourTriangles;
    } else if (cam) {
      renderer.render(scene, cam);
      frameInfo.colour = renderer.info.render.triangles;
    }
    frameInfo.calls = renderer.info.render.calls;
    frameInfo.triangles = renderer.info.render.triangles;
  };
  const applyQuality = (q: QualitySettings) => {
    renderer.setPixelRatio(pixelRatioFor(q, window.devicePixelRatio || 1));
    if (sun.shadow.mapSize.x !== q.shadowMapSize) {
      sun.shadow.mapSize.set(q.shadowMapSize, q.shadowMapSize);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
    }
    actors?.setCastShadows(q.shadows === 'dynamic');
    shadowDirty = true;
    actors?.setQuality(q);
    post?.apply(q, nightAmount, reduced);
    if (views) rebuildInterior();
    resize();
    labelSig = '';
    applyNameTags();
    cityFx?.setVisible(q.cityDetail);
    cityFx?.setPlaneCap(!q.cityDetail ? 0 : q.tier === 'high' ? 3 : 2);
    osmCityFx?.setTier(cityTierOf(q.tier));
    cullCity();
    if (q.tier === 'saver') endIntro(true); // Battery saver: no establishing shot
    applyWeather();
    options.onQuality?.(q);
  };
  quality.onChange(applyQuality);
  // ---- weather (v6.1 5): the sim's snapshot drives a pure look; the mesh, the sheet and the haze exist from load and are only switched
  const veil = document.createElement('div');
  veil.setAttribute('aria-hidden', 'true');
  veil.style.cssText = 'position:absolute;inset:0;pointer-events:none;opacity:0;transition:opacity 2200ms ease,background-color 2200ms ease';
  if (reduced) veil.style.transition = 'none';
  container.appendChild(veil);
  let rain: RainFx | null = null;
  let snow: SnowFx | null = null;
  // snow cover on the ground and roofs: eases toward the weather's target (0..1), over about SNOW_EASE_S seconds; at once under reduced motion
  let snowNow = 0;
  let snowTarget = 0;
  let snowFrom = 0;
  // the sky's tint eases the same way: from what is shown now to the new look
  let skyShown: SkyTint | null = null;
  let skyFrom: SkyTint | null = null;
  let skyTo: SkyTint | null = null;
  let easeT0 = -1;
  let cityFx: CityFx | null = null;
  // v7: the real Downtown around the corner, same frame and scale (src/diorama/city/osmCity.ts)
  let osmCityFx: OsmCityFx | null = null;
  let panBounds = { minX: 0, maxX: 0, minZ: 0, maxZ: 0 };
  const cityTierOf = (t: QualityTier): CityTier => t;
  /** Tile culling of the real city with the ground rectangle the camera sees. */
  const cullCity = () => {
    if (!osmCityFx || !rig) return;
    const h = rig.viewHalfExtents();
    const t = rig.target;
    osmCityFx.cull(rig.camera, { x0: t.x - h.x, x1: t.x + h.x, z0: t.z - h.z, z1: t.z + h.z });
    // names of real places over their buildings: far enough out only, thinned to fit (src/diorama/city/places.ts)
    osmCityFx.setView({ cx: t.x, cz: t.z, halfH: h.z * Math.sin((CAMERA_PITCH_DEG * Math.PI) / 180), aspect: h.x / Math.max(1e-3, h.z * Math.sin((CAMERA_PITCH_DEG * Math.PI) / 180)), viewHpx: Math.max(1, container.clientHeight) });
  };
  let skyLook: { horizon: string; daylight: number; dir: [number, number, number] } | null = null;
  // ---- opening establishing shot (render and camera only): high over Downtown, hold, ease down to the default view; any input ends it
  let introState: 'off' | 'easing' | 'done' | 'cancelled' = 'off';
  const introEvents = ['pointerdown', 'wheel', 'keydown', 'touchstart'] as const;
  const onIntroInput = () => endIntro(true);
  const endIntro = (cancel: boolean) => {
    if (introState !== 'easing') return;
    introState = cancel ? 'cancelled' : 'done';
    for (const ev of introEvents) document.removeEventListener(ev, onIntroInput, true);
    if (cancel) rig?.setPreset('center'); // hand over to the normal default view at once
    requestRender();
  };
  const startIntro = () => {
    if (introPlayed || !rig || !osmCityFx || quality.settings.tier === 'saver' || reduced || views?.mode === 'interior') return;
    if (new URLSearchParams(window.location.search).has('nointro')) return;
    introPlayed = true;
    viewCity();
    const hold = Number(new URLSearchParams(window.location.search).get('introhold')); // tests: a longer hold keeps the first frame still
    if (!rig.easeToPreset('center', INTRO_EASE_MS, Number.isFinite(hold) && hold > 0 ? hold : INTRO_HOLD_MS)) return;
    introState = 'easing';
    for (const ev of introEvents) document.addEventListener(ev, onIntroInput, { capture: true, passive: true });
    requestRender();
  };
  let speedNow = 15;
  let weatherSnap: SnapshotWeather | null = null;
  let flashMode: FlashMode = 'soft';
  let lightning: LightningState = newLightning();
  let flashAt = -1e9;
  let curLook: WeatherLook | null = null;
  let nightPreview = false;
  const applyWeather = () => {
    if (!weatherSnap) return;
    const look = weatherLook(weatherSnap, quality.settings, reduced, flashMode);
    curLook = look;
    skyFrom = skyShown;
    skyTo = look.sky;
    snowFrom = snowNow;
    snowTarget = look.snowCover;
    if (reduced) {
      // a cut, not an ease
      easeT0 = -1;
      skyShown = skyTo;
      snowNow = snowTarget;
      sky?.setTint(skyShown);
    } else {
      easeT0 = performance.now();
    }
    rain?.set(look.rainCount, look.rainSlant, look.wet);
    snow?.set(look.snowCount, snowNow);
    osmCityFx?.setSnow(snowNow);
    veil.style.backgroundColor = look.veil.color;
    veil.style.opacity = String(look.veil.opacity);
    noteSun();
    hemiBase.copy(hemi.color);
    options.onWeatherBed?.(look.bed);
    requestRender();
  };
  /** Per frame: the fall, the ease of the pick and the flash. Returns true while any of them is drawing. */
  const weatherFrame = (dtSec: number, nowMs: number): boolean => {
    let moving = rain?.update(dtSec) ?? false;
    if (snow?.update(dtSec)) moving = true;
    if (easeT0 >= 0) {
      const k = Math.min(1, (performance.now() - easeT0) / WEATHER_EASE_MS);
      const e = k * k * (3 - 2 * k);
      snowNow = k >= 1 ? snowTarget : snowFrom + (snowTarget - snowFrom) * e;
      skyShown = k >= 1 ? skyTo : blendTint(skyFrom, skyTo, e);
      sky?.setTint(skyShown);
      snow?.set(curLook?.snowCount ?? 0, snowNow);
      osmCityFx?.setSnow(snowNow);
      noteSun();
      hemiBase.copy(hemi.color);
      if (k >= 1) easeT0 = -1;
      moving = true;
    }
    if (cityFx && quality.settings.cityDetail && cityFx.update(nowMs, !reduced && nightAmount > 0.3)) moving = true;
    const look = curLook;
    if (look && look.lightning !== 'off') {
      const r = stepLightning(lightning, nowMs, look.lightning, weatherSnap?.intensity ?? 0, Math.random());
      lightning = r.state;
      if (r.flash) {
        flashAt = nowMs;
        options.onThunder?.();
      }
    }
    const env = look && look.lightning !== 'off' ? flashEnvelope(nowMs - flashAt, look.lightning) : 0;
    if (env > 0 || flashShown) {
      flashShown = env > 0;
      flashEl.style.opacity = String(env);
      moving = true;
    }
    return moving;
  };
  const flashEl = document.createElement('div');
  flashEl.setAttribute('aria-hidden', 'true');
  flashEl.style.cssText = `position:absolute;inset:0;pointer-events:none;opacity:0;background:${FLASH_COLOR};`;
  container.appendChild(flashEl);
  let flashShown = false;
  quality.onChange((q) => {
    if (!quality.forced) saveAutoTier(q.tier, storage);
  });
  const onReducedChange = () => {
    reduced = reducedQuery?.matches ?? false;
    applyWeather();
    actors?.setReduced(reduced);
    fx?.setReduced(reduced);
    applyPost();
    requestRender();
  };
  reducedQuery?.addEventListener?.('change', onReducedChange);
  let loaded: LoadedScene | null = null;
  let rig: CameraRig | null = null;
  let views: Views | null = null;
  const activeCam = (): Camera | null => views?.activeCamera ?? rig?.camera ?? null;
  let cutaway: Cutaway | null = null;
  let disposed = false;
  let frame = 0;
  let detachControls: (() => void) | null = null;
  const abort = new AbortController();

  // ---- follow camera state (v5 8.1): `followAmt` drives the interior scene switches while a character is followed
  let followId: string | null = null;
  let followRig: FollowRig | null = null;
  let collider: Collider | null = null;
  let followFirst = true;
  let followZone: ZoneName = 'front';
  let followAmt = 0;
  let followAmtLive = false;
  let focusedId: string | null = null;
  const INDOOR_ZONES: readonly ZoneName[] = ['kitchen', 'front', 'floor'];
  /** Interior scene amount in effect: the view's own amount, or the follow camera's while a character is followed. */
  const effAmount = (): number => (followAmtLive ? followAmt : (views?.amount ?? 0));

  // ---- projection of world points to container pixels (bubbles, emotes, hints, taps)
  const tmpV = new Vector3();
  const project = (p: WorldPoint): ScreenPoint | null => {
    const cam = activeCam();
    if (!cam) return null;
    // inside, anything out of the building (the lane's cars, the patio) is clipped away, so its emotes and bubbles go too
    if (roomBox && effAmount() >= 0.5 && (p.x < roomBox.min.x || p.x > roomBox.max.x || p.z < roomBox.min.z || p.z > roomBox.max.z)) return null;
    tmpV.set(p.x, p.y, p.z).project(cam);
    if (!Number.isFinite(tmpV.x) || tmpV.z > 1) return null;
    const w = container.clientWidth;
    const h = container.clientHeight;
    return { x: (tmpV.x * 0.5 + 0.5) * w, y: (-tmpV.y * 0.5 + 0.5) * h };
  };

  // ---- story target ring + edge arrow (one DOM pair, projected every drawn frame)
  let targetRing: TargetRing | null = null;
  let targetPoint: WorldPoint | null = null;
  const placeTargetRing = () => {
    if (!targetRing) return;
    const cam = activeCam();
    if (!targetPoint || !cam) return targetRing.place(null, null);
    tmpV.set(targetPoint.x, targetPoint.y, targetPoint.z).project(cam);
    const w = container.clientWidth;
    const h = container.clientHeight;
    const behind = tmpV.z > 1;
    if (!Number.isFinite(tmpV.x) || !Number.isFinite(tmpV.y)) return targetRing.place(null, null);
    targetRing.place((tmpV.x * 0.5 + 0.5) * w, (-tmpV.y * 0.5 + 0.5) * h, behind);
  };

  // ---- sky and game clock
  const baseDate = options.date ?? phoenixToday(Date.now());
  let skyOverride: number | null = null;
  let weatherKey = '';
  let lastSkySec = -1e9;
  let easedDay = -1;
  const goldenCache = new Map<number, number | null>();
  const dayOf = (sec: number) => Math.floor(sec / 86400);
  const updateSky = (force: boolean) => {
    if (!sky || !fx) return;
    const b = bridgeOf();
    const sample = b?.sample();
    const start = active === 'rehearsal' ? rehearsalStartLocalSec : storyStartLocalSec;
    const sec = skyOverride ?? (sample ? start + sample.gameNow : start);
    if (!force && Math.abs(sec - lastSkySec) < 20) return;
    lastSkySec = sec;
    const state = sky.setLocalSec(sec);
    cityFx?.setLights(sec, nightAmount);
    osmCityFx?.setNight(nightAmount);
    if (cityFx && quality.settings.cityDetail && active === 'story') cityFx.setClock(sec, weatherSnap?.id ?? 'clear', speedNow, reduced);
    noteSun();
    hemiBase.copy(hemi.color);
    if ((views?.amount ?? 0) > 0) hemi.color.lerp(WARM, 0.3 * (views?.amount ?? 0));
    options.onSky?.(state, sec);
    needsDraw = true;
    // one slow camera ease to the wide shot at the start of each evening golden hour
    const day = dayOf(sec);
    if (!reduced && rig && skyOverride === null && active === 'story' && day !== easedDay) {
      let gold = goldenCache.get(day);
      if (gold === undefined) {
        gold = goldenHourStartSec(sceneConfig.lat, sceneConfig.lon, addDays(baseDate, day), sceneConfig.rotation_deg);
        goldenCache.set(day, gold);
      }
      const within = sec - day * 86400;
      if (gold !== null && within >= gold && within < gold + 1800) {
        easedDay = day;
        rig.easeToPreset('wide', GOLDEN_EASE_MS);
      }
    }
  };

  let nameMode: NameMode = 'all';
  let phoneCaps = false;
  let lastSnapshot: SimSnapshot | null = null;
  let labelSig = '';
  const SOON_CHIP = { vi: 'Sắp đổi ca', en: 'Swap soon' } as const;
  const applyNameTags = () => {
    if (!feedback) return;
    const lang = document.documentElement.lang === 'en' ? 'en' : 'vi';
    const list = labelCandidates(lastSnapshot, staffContent.staff, rolesContent, lang, { mode: nameMode, played: followId, focused: focusedId }).map((l) => ({
      id: l.id,
      label: l.text,
      owner: l.owner,
      chip: l.soon ? SOON_CHIP[lang] : null,
      priority: l.priority,
      played: l.played,
      guest: l.guest,
    }));
    const q = quality.settings;
    const cap = phoneCaps ? Math.min(q.maxLabels, 6) : q.maxLabels;
    feedback.setBubbleCap(phoneCaps ? (q.tier === 'saver' ? 2 : 3) : 4);
    // without dots (Battery saver) only the best `cap` labels exist at all: the staff, the played and the focused character
    const shown = q.labelDots ? list : list.slice(0, cap);
    const sig = JSON.stringify([shown, cap, q.labelDots]);
    if (sig === labelSig) return;
    labelSig = sig;
    feedback.setLabels(shown, cap, q.labelDots);
  };

  // ---- follow camera
  const rebuildInterior = () => {
    applyInterior(views?.mode === 'interior' && !followAmtLive ? 'interior' : 'overview', effAmount());
  };
  const stepFollow = (dtMs: number): void => {
    // interior switches follow the zone of the character, eased over ~350 ms (a cut with reduced motion)
    if (followAmtLive) {
      const target = followId ? (INDOOR_ZONES.includes(followZone) ? 1 : 0) : (views?.amount ?? 0);
      const k = reduced ? 1 : Math.min(1, dtMs / 350);
      const next = Math.abs(target - followAmt) < 0.002 ? target : followAmt + (target - followAmt) * k;
      if (next !== followAmt) {
        followAmt = next;
        rebuildInterior();
      }
      if (!followId && !(views?.following ?? false) && followAmt === target) {
        followAmtLive = false;
        rebuildInterior();
      }
    }
    if (!followId || !actors || !followRig) return;
    const s = actors.poseOf(followId);
    if (!s) {
      finishFollow('gone');
      return;
    }
    followZone = s.zone;
    followRig.step(Math.min(dtMs, 100) / 1000, s, followFirst);
    followFirst = false;
  };
  const finishFollow = (reason: 'exit' | 'gone') => {
    const id = followId;
    if (!id) return;
    followId = null;
    actors?.highlight(null);
    views?.setFollow(null);
    post?.suppressTilt(false);
    labelSig = '';
    applyNameTags();
    requestRender();
    options.onFollowEnd?.({ id, reason });
  };
  const profile = { on: false, frames: 0, sums: {} as Record<string, number> };
  const lap = (name: string, t0: number): number => {
    const t1 = performance.now();
    profile.sums[name] = (profile.sums[name] ?? 0) + (t1 - t0);
    return t1;
  };
  let needsDraw = true;
  let drewLast = false;
  let tapStart: { x: number; y: number; t: number; id: number } | null = null;
  // ---- pausing: nothing is drawn (and game time does not run) while the tab is hidden or the canvas is off screen
  let onScreen = true;
  // A hidden tab stops everything (the sim pauses with it). A canvas scrolled out of view keeps the sim running, so commands still
  // land and the clock moves, but nothing is animated or drawn.
  const isLive = () => !(typeof document !== 'undefined' && document.hidden);
  const resumeIfLive = () => {
    if (disposed || !isLive()) return;
    lastTs = 0; // the first frame after a pause must not see a huge dt
    drewLast = false;
    quality.resetWindow();
    requestRender();
  };
  const onVisibility = () => resumeIfLive();
  document.addEventListener('visibilitychange', onVisibility);
  const intersection =
    typeof IntersectionObserver !== 'undefined'
      ? new IntersectionObserver((entries) => {
          const last = entries[entries.length - 1];
          if (!last) return;
          onScreen = last.isIntersecting;
          if (onScreen) {
            needsDraw = true;
            drewLast = false;
            quality.resetWindow();
            requestRender();
          }
        })
      : null;
  intersection?.observe(canvas);
  // ---- what the characters may skip: the camera frustum and the pixel size of a person at their distance
  const viewProj = new Matrix4();
  const viewFrustum = new Frustum();
  let lodCam: Camera | null = null;
  let lodHeight = 1;
  const lodPxPerMetre = (x: number, y: number, z: number): number => {
    const c = lodCam as (Camera & { isOrthographicCamera?: boolean; top: number; bottom: number; fov: number }) | null;
    if (!c) return 1e3;
    if (c.isOrthographicCamera) return lodHeight / Math.max(0.001, c.top - c.bottom);
    const d = Math.hypot(c.position.x - x, c.position.y - y, c.position.z - z);
    return lodHeight / Math.max(0.001, 2 * d * Math.tan((c.fov * Math.PI) / 360));
  };
  const updateActorView = () => {
    const cam = activeCam();
    if (!actors || !cam) return;
    cam.updateMatrixWorld();
    viewProj.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    viewFrustum.setFromProjectionMatrix(viewProj);
    lodCam = cam;
    lodHeight = Math.max(1, container.clientHeight);
    actors.lod.frustum = viewFrustum;
    actors.lod.pxPerMetre = lodPxPerMetre;
    actors.lod.viewer = { x: cam.position.x, y: cam.position.y, z: cam.position.z };
  };
  const draw = (ts?: number) => {
    frame = 0;
    if (disposed || !rig) return;
    if (!isLive()) return; // the loop stops here; resumeIfLive restarts it
    if (simulate && actors && bridgeOf()) {
      const bridge = bridgeOf()!;
      const now = ts ?? performance.now();
      // frame cap (Battery saver): leave this vsync alone when the last drawn frame is too recent
      const cap = quality.fpsCap;
      if (cap > 0 && lastTs && now - lastTs < (1000 / cap) * 0.9) {
        frame = requestAnimationFrame(draw);
        return;
      }
      const dt = lastTs ? now - lastTs : 16;
      lastTs = now;
      if (dt > 0 && dt < 1000) fps = fps ? fps * 0.9 + (1000 / dt) * 0.1 : 1000 / dt;
      let t = profile.on ? performance.now() : 0;
      bridge.advance(dt);
      if (profile.on) t = lap('bridge', t);
      if (!onScreen) {
        drewLast = false;
        frame = requestAnimationFrame(draw);
        return;
      }
      const eased = rig.tick(Math.min(dt, 100));
      if (introState === 'easing' && !rig.easing) endIntro(false);
      stepFollow(dt);
      const moving = (views?.tick(Math.min(dt, 100)) ?? false) || followAmtLive;
      updateSky(false);
      if (profile.on) t = lap('camera+sky', t);
      updateActorView();
      closing?.update(Math.min(dt, 1000) / 1000); // the beat keeps real time even on a slow device (a tab switch is the only long frame it should not eat)
      const moved = actors.update(dt, now) || (closing?.active ?? false);
      if (profile.on) t = lap('actors', t);
      const pxPerMetre = renderer.domElement.height / Math.max(0.001, rig.camera.top - rig.camera.bottom);
      const weatherMoved = weatherFrame(Math.min(dt, 100) / 1000, now); // always run: rain, flashes and planes keep their own clocks
      const fxMoved = (fx?.update(Math.min(dt, 100) / 1000, pxPerMetre) ?? false) || weatherMoved;
      if (profile.on) t = lap('fx', t);
      const drawing = moved || fxMoved || eased || moving || needsDraw;
      // only the interval between two frames that were both drawn says how fast this device renders (idle frames are cheap)
      if (drawing && drewLast) quality.frame(dt);
      drewLast = drawing;
      if (drawing) {
        needsDraw = false;
        cutaway?.setOpacity(Math.min(cutawayOpacityForZoom(rig.zoom, reduced), 1 - effAmount()));
        renderFrame(dt, now);
        if (profile.on) t = lap('render', t);
        feedback?.update(now);
        if (targetPoint) placeTargetRing();
        if (profile.on) {
          lap('labels', t);
          profile.frames++;
        }
      }
      frame = requestAnimationFrame(draw);
      return;
    }
    views?.tick(16);
    cutaway?.setOpacity(Math.min(cutawayOpacityForZoom(rig.zoom, reduced), 1 - effAmount()));
    renderFrame(16);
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
    post?.setSize(width, height);
    rig?.setViewport(width, height);
    views?.setViewport(width, height);
    requestRender();
  };
  const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
  observer?.observe(container);
  renderer.setSize(Math.max(1, container.clientWidth), Math.max(1, container.clientHeight), false);

  const status = (s: SceneStatus) => options.onStatus?.(s);
  status({ phase: 'loading' });

  // ---- free walking (v7 fix): the target of a tapped or steered point anywhere walkable
  const spotPoints = (): SpotPoint[] => {
    const out: SpotPoint[] = [];
    for (const [name, m] of Object.entries(loaded?.spots.spots ?? {})) out.push({ name, x: m.pos[0], z: m.pos[2] });
    return out;
  };
  const areaOfTable = (n: number) => (lastSnapshot?.tables.find((t) => t.id.replace(/\D/g, '') === String(n))?.area === 'patio' ? ('patio' as const) : ('indoor' as const));
  const freeTarget = (role: RoleId, x: number, z: number, spotsList = spotPoints(), areaOf = areaOfTable): GroundTap => {
    const q = actors?.walkPoint(x, z) ?? null;
    if (!q) return { ok: false, reason: 'not_walkable' };
    const target = targetFor(q, spotsList, areaOf);
    return checkTarget(role, target) ? { ok: false, reason: 'not_walkable' } : { ok: true, target };
  };
  // ---- tap on the canvas: hot spots in the scene (sign, pot, mailbox, ticket)
  const onPointerDown = (e: PointerEvent) => {
    if (e.isPrimary) tapStart = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId };
    else tapStart = null;
  };
  let picker: Picker | null = null;
  const onPointerUp = (e: PointerEvent) => {
    const start = tapStart;
    tapStart = null;
    if (!start || start.id !== e.pointerId || !fx) return;
    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > TAP_SLOP_PX || performance.now() - start.t > 600) return;
    const rect = canvas.getBoundingClientRect();
    const local = toLocal(e.clientX, e.clientY, rect, rotationOf(canvas)); // canvas-local px, also in the CSS-rotated phone layout
    const px = local.x;
    const py = local.y;
    const rw = localSize(rect, rotationOf(canvas));
    picker ??= createPicker(fx.pickTargets());
    const cam = activeCam();
    // inside, only the ticket and the pot answer a tap (the sign, mailbox and door are outside; the indoor menu board answers too)
    if (followId) {
      // while playing, the HUD is the way to act; a tap on the floor walks there (the HUD turns it into a `move_to`)
      const cam0 = activeCam();
      if (options.onGroundTap && cam0 && rw.width > 0) {
        const ray = new Raycaster();
        ray.setFromCamera(new Vector2((px / rw.width) * 2 - 1, -(py / rw.height) * 2 + 1), cam0);
        const hit = ray.ray.intersectPlane(FLOOR_PLANE, new Vector3());
        const spotsList: SpotPoint[] = [];
        for (const [name, m] of Object.entries(loaded?.spots.spots ?? {})) spotsList.push({ name, x: m.pos[0], z: m.pos[2] });
        const areaOf = (n: number) => (lastSnapshot?.tables.find((t) => t.id.replace(/\D/g, '') === String(n))?.area === 'patio' ? ('patio' as const) : ('indoor' as const));
        const followRole = lastSnapshot?.player?.role ?? null;
        const free = hit && followRole && actors?.freeWalk ? freeTarget(followRole, hit.x, hit.z, spotsList, areaOf) : null;
        const res = free ?? (hit && followRole ? resolveGroundTap(followRole, hit.x, hit.z, spotsList, areaOf) : ({ ok: false, reason: 'not_walkable' } as const));
        options.onGroundTap({ ...res, px, py });
      }
      return;
    }
    const insideNow = views?.mode === 'interior' || effAmount() >= 0.5;
    const allowed = (id: HotspotId | null): HotspotId | null => (id && insideNow && id !== 'ticket' && id !== 'pot' && id !== 'menu' ? null : id);
    // characters: a person or car that is clipped away indoors cannot be hit
    const visibleActors = (actors?.pickables() ?? []).filter((a) => {
      if (!insideNow || !roomBox) return true;
      const at = actors?.locate(a.id);
      return !!at && at.x >= roomBox.min.x && at.x <= roomBox.max.x && at.z >= roomBox.min.z && at.z <= roomBox.max.z;
    });
    const direct = cam && rw.width > 0 ? picker.pick((px / rw.width) * 2 - 1, -(py / rw.height) * 2 + 1, cam, visibleActors) : null;
    if (direct?.kind === 'actor') {
      options.onActorTap?.(direct.id);
      return;
    }
    const directSpot = direct ? allowed(direct.id) : null;
    if (directSpot) {
      options.onHotspot?.(directSpot);
      return;
    }
    // generous fallbacks for fat fingers: the nearest of a hot spot's anchor and a character's head or chest within reach
    const spots = insideNow ? fx.hotspots().filter((h) => h.id === 'ticket' || h.id === 'pot' || h.id === 'menu') : fx.hotspots();
    const spotHit = hitTest(spots, project, px, py, TAP_RADIUS_PX);
    let actorHit: { id: string; d: number } | null = null;
    for (const a of visibleActors) {
      const head = actors?.headOf(a.id);
      if (!head) continue;
      for (const dy of [0, -0.7]) {
        const sp = project({ x: head.x, y: head.y + dy, z: head.z });
        if (!sp) continue;
        const d = Math.hypot(sp.x - px, sp.y - py);
        if (d <= ACTOR_TAP_RADIUS_PX && (!actorHit || d < actorHit.d)) actorHit = { id: a.id, d };
      }
    }
    if (actorHit && !spotHit) options.onActorTap?.(actorHit.id);
    else if (spotHit) options.onHotspot?.(spotHit);
  };

  const makeBridge = (kind: SessionKind, spec: SessionSpec): SimBridge => {
    const b = createBridge();
    b.onSnapshot((snap) => {
      if (disposed) return;
      if (bridgeOf() === b) {
        director?.onSnapshot(snap);
        lastSnapshot = snap;
        applyNameTags();
      }
      options.onSnapshot?.(snap, kind);
    });
    b.onEvents((events) => {
      if (disposed) return;
      if (bridgeOf() === b) {
        director?.onEvents(events);
        if (kind === 'story') closing?.onEvents(events);
      }
      options.onEvents?.(events, kind);
    });
    const content: SimContent = { recipes: spec.recipes ?? recipesContent, dialogue: dialogueContent, guests: guestsContent, banhmi: banhMiContent, menu: menuContent, staff: staffContent, couple: coupleContent, weather: weatherContent };
    b.start(content, spec.inputs, spec.seed ?? DEFAULT_SEED, spec.replayLog);
    b.setSpeed(spec.speed ?? 15);
    if (spec.open && !spec.replayLog) b.command({ type: 'open_shop' });
    return b;
  };

  const startSimulation = async (scene3d: LoadedScene) => {
    const base = options.baseUrl ?? `${import.meta.env.BASE_URL}models/`;
    const spec: SessionSpec = options.session ?? { inputs: DEFAULT_SIM_INPUTS, seed: options.seed, open: true };
    storyStartLocalSec = spec.inputs.startLocalSec;
    // the actors read the active bridge; create the story bridge first
    const b = makeBridge('story', spec);
    storyBridge = b;
    const a = await createActors({ scene3d, parent: scene, bridge: b, quality: quality.settings, seed: spec.seed ?? DEFAULT_SEED, reduced, baseUrl: base });
    if (disposed) {
      a.dispose();
      b.dispose();
      return;
    }
    actors = a;
    const vrng = createVisualRng((spec.seed ?? DEFAULT_SEED) ^ 0x51ab);
    fx = createShopFx(scene3d, scene, vrng.fork('fx'), reduced);
    if (!rain) {
      rain = createRain();
      scene.add(rain.object);
      snow = createSnow();
      scene.add(snow.object);
      applyWeather();
    }
    feedback = createFeedbackLayer({
      container,
      anchorOf: (id) => actors?.headOf(id) ?? null,
      project,
      reduced: () => reduced,
      lang: () => (document.documentElement.lang === 'en' ? 'en' : 'vi'),
    });
    labelSig = '';
    applyNameTags();
    director = createDirector({
      feedback,
      fx,
      dialogue: dialogueContent,
      banhmi: banhMiContent,
      rng: vrng.fork('director'),
      staffName: (id) => staffContent.staff[id].name,
      nowMs: () => performance.now(),
      reduced: () => reduced,
      session: () => active,
      mistOn: () => (sky?.state.altitudeDeg ?? 0) > 35 && quality.settings.tier !== 'low' && quality.settings.tier !== 'saver',
      couple: coupleContent,
      uiLang: () => (document.documentElement.lang === 'en' ? 'en' : 'vi'),
      onBubble: (spec2, session) => options.onBubble?.(spec2, session),
      onCompliment: (info) => options.onCompliment?.(info),
    });
    closing = createClosingDirector({
      actors: () => actors,
      setLights: (v) => {
        loaded?.factory.setShopLights(v);
        loaded?.factory.setLanternLevel(v);
        needsDraw = true;
      },
      node: (name) => loaded?.markers.get(name) ?? null,
      reduced: () => reduced,
      emote: (id, kind, ms) => feedback?.reaction(id, kind, ms, performance.now()),
      camera: {
        glide: (x, z, halfH, rate) => {
          rig?.glideTo(x, z, halfH, rate);
          needsDraw = true;
        },
        cut: (x, z, halfH) => rig?.cutTo(x, z, halfH),
        save: () => {
          if (rig) savedView = { x: rig.target.x, z: rig.target.z, zoom: rig.zoom };
        },
        restore: () => {
          if (rig && savedView) {
            rig.release();
            rig.setZoom(savedView.zoom);
            rig.focusOn(savedView.x, savedView.z);
          }
          savedView = null;
        },
      },
      followed: () => followId !== null,
      onPhase: (phase, info) => options.onClosingPhase?.(phase, info),
    });
    const center = presetBounds('wide', scene3d.spots, scene3d.paths);
    sky = createSky({
      scene,
      sun,
      hemi,
      center: { x: center ? (center.minX + center.maxX) / 2 : 0, z: center ? (center.minZ + center.maxZ) / 2 : 0 },
      lat: sceneConfig.lat,
      lon: sceneConfig.lon,
      rotationDeg: sceneConfig.rotation_deg,
      date: baseDate,
      onLook: (look, state) => {
        skyLook = { horizon: look.horizon, daylight: state.daylight, dir: state.direction };
        osmCityFx?.setSky(look.horizon, state.daylight, state.direction);
      },
      onLights: (amount) => {
        scene3d.factory.setNight(amount);
        actors?.setNight(amount);
        if (Math.abs(amount - nightAmount) > 0.01) {
          nightAmount = amount;
          applyPost();
        }
      },
    });
    scene3d.factory.setShopLights(spec.open ? 1 : 0);
    updateSky(true);
    applyQuality(quality.settings);
    lastTs = 0;
    requestRender();
  };

  // ---- interior view: scene switches that follow the view amount (0 overview .. 1 inside)
  const HIDE_INSIDE = /^(SM_flipsign|SM_neon_open|SM_glow_sign|SM_sign_main|SM_sign_frame|SM_window_flag)/;
  let insideNodes: Object3D[] = [];
  let farNodes: Object3D[] = [];
  let outdoorsHidden = false;
  let lanternNode: Object3D | null = null;
  let interiorSig = '';
  let roomBox: Box3 | null = null;
  const applyInterior = (mode: ViewMode, amount: number) => {
    const inside = amount > 0.001 || mode === 'interior';
    const full = amount >= 0.999;
    const sig = `${inside ? 1 : 0}${full ? 1 : 0}${amount >= 0.5 ? 1 : 0}`;
    if (sig !== interiorSig) {
      interiorSig = sig;
      shadowDirty = true; // roof, far ground and signs switch on or off: the baked shadow map has to follow
    }
    for (const n of insideNodes) n.visible = !inside || !full;
    for (const n of loaded?.markers.cutaway ?? []) n.visible = !full;
    for (const n of farNodes) n.visible = !full;
    if (osmCityFx) osmCityFx.object.visible = !full;
    // the lanterns hang inside the room: out of the overview's draw list (one draw call saved), back from half-way in
    if (lanternNode) lanternNode.visible = amount >= 0.5;
    const hideOutdoors = amount >= 0.5;
    if (hideOutdoors !== outdoorsHidden) {
      outdoorsHidden = hideOutdoors;
      actors?.setInterior(hideOutdoors);
    }
    loaded?.factory.setInterior(amount);
    clipPlanes.forEach((pl, i) => {
      pl.constant = amount <= 0.001 ? FAR : FAR + (clipNear[i] - FAR) * amount;
    });
    const tier = quality.settings.tier;
    const day = 1 - nightAmount;
    roomLight.intensity = tier === 'low' || tier === 'saver' ? 0 : (1.2 * day + 2.2 * nightAmount) * amount;
    hemi.color.copy(hemiBase).lerp(WARM, 0.3 * amount);
    needsDraw = true;
    requestRender();
  };
  const setupInterior = (scene3d: LoadedScene) => {
    const box = new Box3();
    for (const n of scene3d.markers.get('SM_roof_cutaway') ? [scene3d.markers.get('SM_roof_cutaway')!] : []) box.expandByObject(n);
    const wall = scene3d.markers.get('SM_frontwall_cutaway');
    if (!box.isEmpty() && wall) {
      const m = 0.15;
      const w = new Box3().expandByObject(wall);
      // the south plane cuts through the middle of the front wall and the north plane through the eave line, so the awning and the signs on the outer faces fall outside
      roomBox = box.clone().expandByScalar(0.3);
      clipNear = [w.min.z + 0.2, -(box.min.z + 0.3), -(box.min.x - m), box.max.x + m, box.min.y + 0.15];
    }
    const room = scene3d.spots.spots['SPOT_room_light'];
    if (room) roomLight.position.set(room.pos[0], room.pos[1], room.pos[2]);
    insideNodes = [];
    scene3d.root.traverse((o) => {
      if (HIDE_INSIDE.test(o.name)) insideNodes.push(o);
    });
    farNodes = scene3d.zones.far;
    const lanterns = scene3d.markers.get('SM_glow_lanterns');
    lanternNode = lanterns ?? null;
    if (lanternNode) lanternNode.visible = false;
    const homeGlow = scene3d.markers.get('SM_glow_home'); // the casita porch light stays off until the closing beat (M21)
    if (homeGlow) homeGlow.visible = false;
    lanterns?.traverse((o) => {
      const m = o as Mesh;
      if (m.isMesh) m.material = scene3d.factory.lanternGlowMaterial();
    });
    views = createViews({
      spots: scene3d.spots,
      ortho: rig!.camera,
      overviewTarget: () => rig!.target,
      reduced: () => reduced,
      onChange: () => requestRender(),
      onMode: (mode, amount) => {
        applyInterior(mode, amount);
        if (mode !== lastViewMode) {
          lastViewMode = mode;
          options.onView?.(mode);
        }
      },
    });
  };
  let lastViewMode: ViewMode = 'overview';
  /** Pointer, wheel and keys drive the overview rig, or the orbit and dolly of the interior view. */
  const controlTarget = (r: CameraRig): ControlTarget => ({
    panByPixels: (dx, dy) => (views?.mode === 'interior' ? views.orbitBy(-dx * 0.25) : r.panByPixels(dx, dy)),
    panByView: (fx, fy) => (views?.mode === 'interior' ? views.orbitBy(fx * 30) : r.panByView(fx, fy)),
    zoomBy: (f) => (views?.mode === 'interior' ? views.dollyBy(f) : r.zoomBy(f)),
    setPreset: (name) => {
      if (views?.mode === 'interior') {
        views.reset();
        return true;
      }
      return r.setPreset(name);
    },
  });

  // v7: the whole OpenStreetMap export at real scale around the corner; a missing file only means no city
  const realCityDoc: Promise<CityDoc | null> = loadCityDoc(options.baseUrl ?? `${import.meta.env.BASE_URL}models/`, abort.signal).catch(() => null);
  const ready = loadScene({ baseUrl: options.baseUrl, signal: abort.signal, omit: V7_REPLACED })
    .then(async (scene3d) => {
      if (disposed) {
        scene3d.dispose();
        return;
      }
      const cityDoc = await realCityDoc;
      if (disposed) {
        scene3d.dispose();
        return;
      }
      loaded = scene3d;
      blendSlabGround(scene3d.root);
      scene.add(scene3d.root);
      const wide = presetBounds('wide', scene3d.spots, scene3d.paths);
      const shop = { x: wide ? (wide.minX + wide.maxX) / 2 : 0, z: wide ? (wide.minZ + wide.maxZ) / 2 : 0 };
      // the four street shops stand on real walls of the city, the airport on the eastern horizon in its real direction
      const sites = cityDoc ? pickStoreSites(cityDoc, shop, HEIGHT_SCALE) : [];
      const port = airportPlace(shop, cityData.airport.bearingDeg, cityData.airport.distanceM, cityData.airport.scale);
      cityFx = createCity(scene3d.factory.gradientMap, cityData, document.documentElement.lang === 'en' ? 'en' : 'vi', sites, port);
      cityFx.setVisible(quality.settings.cityDetail);
      cityFx.setPlaneCap(!quality.settings.cityDetail ? 0 : quality.settings.tier === 'high' ? 3 : 2);
      scene.add(cityFx.object);
      if (cityDoc) {
        osmCityFx = createOsmCity(cityDoc, { slab: cityDoc.slab, center: shop });
        osmCityFx.setTier(cityTierOf(quality.settings.tier));
        osmCityFx.setNight(nightAmount);
        if (skyLook) osmCityFx.setSky(skyLook.horizon, skyLook.daylight, skyLook.dir);
        scene.add(osmCityFx.object);
        // the whole scene uses OpenStreetMap data now: the credit is always shown
        options.onDowntownView?.(true);
        // the pan limits follow the city: the whole export, and the airport on its horizon
        const e = osmCityFx.extent();
        const ae = cityFx.extent();
        scene3d.bounds.expandByPoint(new Vector3(e.minX, 0, e.minZ));
        scene3d.bounds.expandByPoint(new Vector3(e.maxX, 0, e.maxZ));
        scene3d.bounds.expandByPoint(new Vector3(ae.minX, 0, ae.minZ));
        scene3d.bounds.expandByPoint(new Vector3(ae.maxX, 0, ae.maxZ));
      }
      const b = scene3d.bounds;
      panBounds = { minX: b.min.x, maxX: b.max.x, minZ: b.min.z, maxZ: b.max.z };
      rig = createCameraRig(scene3d.spots, scene3d.paths, panBounds, () => {
        options.onCamera?.({ zoom: rig?.zoom ?? 1 });
        osmCityFx?.setLabels((rig?.zoom ?? 1) < 0.25); // the street names and the shop pin belong to the city view
        cullCity();
        requestRender();
      });
      cutaway = createCutaway(scene3d.markers.cutaway, scene3d.factory);
      setupInterior(scene3d);
      // Light the playable area: sun and a tight shadow frustum come from the "wide" marker bounds.
      const center = presetBounds('wide', scene3d.spots, scene3d.paths);
      const cx = center ? (center.minX + center.maxX) / 2 : 0;
      const cz = center ? (center.minZ + center.maxZ) / 2 : 0;
      const half = center ? Math.max(center.maxX - center.minX, center.maxZ - center.minZ) * 0.75 : 60;
      // static diorama: the fixed west-south-west afternoon sun; the simulated scene replaces it with the real sun
      const az = (250 * Math.PI) / 180;
      const el = (48 * Math.PI) / 180;
      const dir = new Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).normalize();
      sun.position.set(cx + dir.x * 200, dir.y * 200, cz + dir.z * 200);
      sun.target.position.set(cx, 0, cz);
      sun.shadow.camera.left = -half;
      sun.shadow.camera.right = half;
      sun.shadow.camera.top = half;
      sun.shadow.camera.bottom = -half;
      sun.shadow.camera.near = 10;
      sun.shadow.camera.far = 500;
      sun.shadow.camera.updateProjectionMatrix();
      post = createPost(renderer, scene, rig.camera, Math.max(1, container.clientWidth), Math.max(1, container.clientHeight));
      views?.setViewport(Math.max(1, container.clientWidth), Math.max(1, container.clientHeight));
      applyPost();
      resize();
      rig.setPreset('center');
      startIntro();
      detachControls = attachControls(canvas, controlTarget(rig));
      canvas.addEventListener('pointerdown', onPointerDown);
      canvas.addEventListener('pointerup', onPointerUp);
      if (simulate) {
        // The static diorama is on screen first; guests, cars and the navmesh load after its first frame.
        requestRender();
        return nextFrame().then(() => (disposed ? undefined : startSimulation(scene3d))).then(() => status({ phase: 'ready' }));
      }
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

  /** The high view over Downtown with the shop inside it (the opening shot starts here). */
  const viewCity = (): boolean => {
    if (!rig || !osmCityFx || !loaded) return false;
    const w = presetBounds('wide', loaded.spots, loaded.paths);
    const x = (w ? (w.minX + w.maxX) / 2 : 0) + CITY_VIEW.dx;
    const z = (w ? (w.minZ + w.maxZ) / 2 : 0) + CITY_VIEW.dz;
    rig.cutTo(x, z, CITY_VIEW.halfH);
    requestRender();
    return true;
  };
  const setPreset = (name: PresetName) => (views?.mode === 'interior' ? (views.reset(), true) : rig ? rig.setPreset(name) : false);

  /** Rebuilds what the director and the actors show after the active session changed. */
  const switchView = () => {
    const b = bridgeOf();
    if (!b || !actors) return;
    actors.setBridge(b);
    director?.reset();
    closing?.reset();
    feedback?.clear();
    feedback?.setSign(null, null);
    fx?.setActivity({ burners: 0, grill: false, mist: false });
    lastSkySec = -1e9;
    updateSky(true);
    lastTs = 0;
    requestRender();
  };

  return {
    ready,
    get zoom() {
      return rig?.zoom ?? 1;
    },
    get activeSession() {
      return active;
    },
    zoomIn() {
      rig?.zoomBy(1.25);
    },
    zoomOut() {
      rig?.zoomBy(1 / 1.25);
    },
    setPreset,
    get view() {
      return views?.mode ?? 'overview';
    },
    get activeCamera() {
      return activeCam();
    },
    setView(view) {
      if (!views || !views.available) return false;
      const ok = views.setView(view);
      requestRender();
      return ok;
    },
    command(command) {
      bridgeOf()?.command(command);
    },
    setSpeed(speed) {
      speedNow = speed;
      bridgeOf()?.setSpeed(speed);
    },
    fastForward(gameSec) {
      bridgeOf()?.fastForward(gameSec);
    },
    focus(id) {
      actors?.highlight(id ?? followId);
      focusedId = id;
      applyNameTags();
      if (!id || !actors || !rig) return false;
      const at = actors.locate(id);
      if (!at) return false;
      rig.focusOn(at.x, at.z, 3);
      requestRender();
      return true;
    },
    liftLid(ticketId) {
      actors?.staffPlay('anh', 'lift_lid', 'smile');
      // the sim emits lid_lifted when a ticket is waiting between steps and the director animates the lid then; the button
      // always gives the visual so Anh can show off the pot any time
      fx?.liftLid(ticketId ? (director?.burnerUnit(ticketId) ?? 0) : 0);
      bridgeOf()?.command({ type: 'lift_lid', ticketId });
      requestRender();
    },
    setTicketVisible(visible) {
      fx?.setTicketVisible(visible);
      requestRender();
    },
    setHints(ids) {
      const hints: TapHint[] = [];
      for (const id of ids) {
        const world = fx?.hintPoint(id);
        if (world) hints.push({ id, world, label: id });
      }
      feedback?.setHints(hints);
      requestRender();
    },
    skipClosing() {
      closing?.skip();
      needsDraw = true;
      requestRender();
    },
    closingState: () => closing?.state() ?? { phase: 'off' as BeatPhase, total: 0, skipped: false, reduced, lights: 1, porch: false, path: 0, seen: [] as BeatPhase[], minLights: 1 },
    newDay(spec) {
      if (!simulate || !actors) return;
      storyBridge?.dispose();
      storyStartLocalSec = spec.inputs.startLocalSec;
      storyBridge = makeBridge('story', spec);
      active = 'story';
      switchView();
    },
    highFive() {
      actors?.highFive();
      requestRender();
    },
    beginRehearsal(spec) {
      if (!simulate || !actors || active === 'rehearsal') return false;
      rehearsalBridge?.dispose();
      rehearsalStartLocalSec = spec.inputs.startLocalSec;
      rehearsalBridge = makeBridge('rehearsal', spec);
      active = 'rehearsal';
      switchView();
      return true;
    },
    endRehearsal() {
      if (active !== 'rehearsal') return;
      rehearsalBridge?.dispose();
      rehearsalBridge = null;
      active = 'story';
      switchView();
    },
    requestReport() {
      const b = bridgeOf();
      return b ? b.requestReport() : Promise.reject(new Error('no session'));
    },
    requestCommandLog() {
      const b = bridgeOf();
      return b ? b.requestCommandLog() : Promise.reject(new Error('no session'));
    },
    setPhoneCaps(on) {
      phoneCaps = on;
      labelSig = '';
      applyNameTags();
      requestRender();
    },
    setWeatherLook(w) {
      const s = settledWeather(w);
      const key = `${s.id}|${Math.round(s.intensity * 20)}|${Math.round(s.wetness * 20)}`;
      if (key === weatherKey) return;
      weatherKey = key;
      weatherSnap = settledWeather(w); // a pick shows at once; the sim's own ramp (and a frozen clock) never gates the picture
      applyWeather();
    },
    setFlashMode(mode) {
      flashMode = mode;
      applyWeather();
    },
    focusCity(id) {
      if (!rig || !cityFx) return;
      const p = cityFx.shotOf(id ?? 'cinema');
      rig.focusOn(p.x, p.z, 1.1);
      requestRender();
    },
    focusAirport() {
      if (!rig || !cityFx) return;
      const p = cityFx.shotOf('airport');
      rig.cutTo(p.x, p.z, 120); // the airport is drawn at five times the size: the shot is wide
      requestRender();
    },
    focusDowntown() {
      return viewCity();
    },
    bonusTakeoff() {
      cityFx?.bonusTakeoff(performance.now(), reduced);
      requestRender();
    },
    setNightPreview(on) {
      if (on === nightPreview) return;
      nightPreview = on;
      skyOverride = on ? 21.5 * 3600 : null;
      updateSky(true);
      requestRender();
    },
    setNameMode(mode) {
      nameMode = mode;
      applyNameTags();
      requestRender();
    },
    setBurnerRings(rings) {
      feedback?.setRings(
        rings.flatMap((r) => {
          const world = fx?.hintPoint('pot', r.unit);
          return world ? [{ id: `burner${r.unit + 1}`, world: { x: world.x, y: world.y + 0.4, z: world.z }, state: r.state, pct: r.pct, text: r.text }] : [];
        })
      );
      requestRender();
    },
    burnerUnitOf: (ticketId) => director?.burnerUnit(ticketId),
    follow(id) {
      if (!actors || !views || !loaded || !rig) return false;
      const s = actors.poseOf(id);
      if (!s) return false;
      if (followId === id) return true;
      const wasFollowing = followId !== null;
      collider ??= createCollider(loaded.markers.helpers.filter((n) => n.name.startsWith('COL_')));
      followRig ??= createFollowRig(collider.cast);
      followRig.reset();
      followFirst = true;
      followId = id;
      followZone = s.zone;
      followRig.step(0.016, s, true);
      followFirst = false;
      if (!wasFollowing) {
        followAmt = views.amount;
        followAmtLive = true;
      }
      const spots = loaded.spots;
      const ok = views.setFollow((aspect) => (reduced ? zonePose(spots, followZone, aspect) : followRig!.pose(aspect)));
      if (!ok) {
        followId = null;
        followAmtLive = false;
        return false;
      }
      post?.suppressTilt(true);
      actors.highlight(id);
      labelSig = '';
      applyNameTags();
      requestRender();
      return true;
    },
    endFollow() {
      finishFollow('exit');
    },
    tablePlan() {
      if (!loaded) return null;
      const out: Array<{ id: string; area: 'indoor' | 'patio'; x: number; z: number; n: number }> = [];
      for (const [name, sp] of Object.entries(loaded.spots.spots)) {
        const m = /^SPOT_table_(\d+)$/.exec(name);
        if (m) out.push({ id: `T${m[1]}`, n: Number(m[1]), area: sp.area === 'indoor' ? 'indoor' : 'patio', x: sp.pos[0], z: sp.pos[2] });
      }
      return out.sort((a, b) => a.n - b.n).map(({ id, area, x, z }) => ({ id, area, x, z }));
    },
    setTarget(marker) {
      if (marker === null) {
        targetPoint = null;
        targetRing?.place(null, null);
        return true;
      }
      const sp = loaded?.spots.spots[marker];
      if (!sp) return false;
      targetRing ??= createTargetRing(container, () => reduced);
      targetPoint = { x: sp.pos[0], y: sp.pos[1] + 0.05, z: sp.pos[2] };
      placeTargetRing();
      needsDraw = true;
      return true;
    },
    get targetShown() {
      return targetRing?.shown ?? 'none';
    },
    get freeWalk() {
      return actors?.freeWalk ?? false;
    },
    playedAt() {
      return followId ? (actors?.locate(followId) ?? null) : null;
    },
    walkInput(right, up) {
      const none = { ok: false, reason: 'not_walkable' } as const;
      const role = lastSnapshot?.player?.role ?? null;
      const cam = activeCam();
      if (!followId || !role || !cam || !actors?.freeWalk) return none;
      // the camera's heading on the ground: up on the stick is away from the viewer, right is to the viewer's right
      const f = new Vector3();
      cam.getWorldDirection(f);
      const fl = Math.hypot(f.x, f.z) || 1;
      const fx = f.x / fl;
      const fz = f.z / fl;
      const dx = fx * up + -fz * right;
      const dz = fz * up + fx * right;
      const q = actors.walkStep(followId, dx, dz);
      if (!q) return none;
      const target = targetFor(q, spotPoints(), areaOfTable);
      return checkTarget(role, target) ? none : { ok: true, target };
    },
    placeTarget(role, marker) {
      if (marker.startsWith('WALK_')) {
        const p = actors?.walkPlace(marker.slice(5)) ?? null;
        return p ? freeTarget(role, p.x, p.z) : { ok: false, reason: 'not_walkable' };
      }
      const sp = loaded?.spots.spots[marker];
      if (!sp) return { ok: false, reason: 'not_walkable' };
      const spotsList: SpotPoint[] = [];
      for (const [name, m] of Object.entries(loaded?.spots.spots ?? {})) spotsList.push({ name, x: m.pos[0], z: m.pos[2] });
      const areaOf = (n: number) => (lastSnapshot?.tables.find((t) => t.id.replace(/\D/g, '') === String(n))?.area === 'patio' ? ('patio' as const) : ('indoor' as const));
      return resolveGroundTap(role, sp.pos[0], sp.pos[2], spotsList, areaOf);
    },
    get following() {
      return followId;
    },
    setQuality(tier) {
      const s = quality.override(tier);
      applyQuality(s);
      return s;
    },
    get qualitySettings() {
      return quality.settings;
    },
    stats() {
      if (!actors) return null;
      return { ...actors.stats(), drawCalls: frameInfo.calls, triangles: frameInfo.triangles, trianglesColour: frameInfo.colour, fps: Math.round(fps), view: views?.mode ?? 'overview', tier: quality.settings.tier, simThread: bridgeOf()?.simThread ?? 'worker' };
    },
    get debug() {
      return {
        scene,
        loaded,
        rig,
        views,
        snapshot: bridgeOf()?.latest ?? null,
        locate: (id: string) => actors?.locate(id) ?? null,
        setSkyTime: (sec: number | null) => {
          skyOverride = sec;
          updateSky(true);
          requestRender();
        },
        fx,
        post,
        intro: () => introState,
        cityView: viewCity,
        /** Tests and screenshots: the snow cover reaches its target at once (the real ease takes about 45 s); returns the cover. */
        weatherState: () => ({ look: curLook, snowNow, snowTarget, snap: weatherSnap, tier: quality.settings.tier }),
        snowSettle: () => {
          snowNow = snowTarget;
          snow?.set(curLook?.snowCount ?? 0, snowNow);
          osmCityFx?.setSnow(snowNow);
          requestRender();
          return snowNow;
        },
        osmCity: () => (osmCityFx ? { tier: osmCityFx.tier, ...osmCityFx.stats(), placeNames: osmCityFx.placeNames(), plateNames: osmCityFx.plateNames() } : null),
        snapToWalkable: (x: number, z: number) => actors?.snapToWalkable(x, z) ?? null,
        followState: () =>
          followId && followRig
            ? { id: followId, phase: views?.followPhase ?? null, pos: [...followRig.pos] as [number, number, number], look: [...followRig.look] as [number, number, number], yaw: followRig.yaw, zone: followZone }
            : null,
        labels: () =>
          [...container.querySelectorAll<HTMLElement>('.mp-nametag')].map((n) => ({ id: n.dataset.actor ?? '', text: n.textContent ?? '', dot: n.classList.contains('mp-label-dot') })),
        profile,
        renderer,
        sun,
        advanceClosing: (sec: number) => {
          for (let i = 0; i < Math.round(sec * 10); i++) {
            closing?.update(0.1);
            rig?.tick(100);
            actors?.update(100, performance.now());
          }
          needsDraw = true;
          requestRender();
        },
        advanceActors: (sec: number) => {
          for (let i = 0; i < Math.round(sec * 10); i++) actors?.update(100, performance.now());
          needsDraw = true;
          requestRender();
        },
      };
    },
    resize() {
      if (!disposed) resize();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      post?.dispose();
      reducedQuery?.removeEventListener?.('change', onReducedChange);
      actors?.dispose();
      picker?.dispose();
      collider?.dispose();
      fx?.dispose();
      targetRing?.dispose();
      feedback?.dispose();
      sky?.dispose();
      storyBridge?.dispose();
      rehearsalBridge?.dispose();
      abort.abort();
      if (frame) cancelAnimationFrame(frame);
      observer?.disconnect();
      intersection?.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      detachControls?.();
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointerup', onPointerUp);
      cityFx?.dispose();
      osmCityFx?.dispose();
      rain?.dispose();
      snow?.dispose();
      veil.remove();
      flashEl.remove();
      loaded?.dispose();
      sun.shadow.map?.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}
