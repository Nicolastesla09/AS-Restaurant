// Actor system: staff, guests, passers-by, lane cars and ambient traffic, driven by the sim bridge (plan 4, 5, 6.2).
// All positions come from spots.json / paths.json. Visual randomness is the visual RNG only; nothing here writes to the sim.
import { Group, Mesh, MeshBasicMaterial, RingGeometry, Vector3, Color, type Object3D } from 'three';
import looksJson from '../../content/guestLooks.json' with { type: 'json' };
import type { PostId, SimEvent, SimSnapshot, SnapshotGuest, StaffId } from '../../sim/types.ts';
import { HANDOFF_SLOT } from '../../sim/staff.ts';
import { staffContent } from '../../content/index.ts';
import type { SimBridge } from '../bridge.ts';
import { presetBounds } from '../camera.ts';
import type { LoadedScene } from '../loaders.ts';
import { PALETTE } from '../materials/toon.ts';
import type { QualitySettings } from '../quality.ts';
import { createVisualRng, type VisualRng } from '../visualRng.ts';
import { createArcPath, DEFAULT_CAR, joinPoints, laneTargets, stepCar, subPath, type ArcPath, type CarKin, type LaneCar, type P3 } from './arcPath.ts';
import { ACTOR_SCALE, loadCharacterKit, type CharacterKit, type CharacterLod } from './character.ts';
import { createNav, createStraightNav, type Nav } from './crowd.ts';
import { createFreeRoutes, loadWalkData, type FreeRoutes } from './freeNav.ts';
import { stepToward, SNAP_M, type Pt } from '../freeWalk.ts';
import { buildWaypointGraph, createWaypointNav } from './waypoints.ts';
import type { CharacterLook } from './palette.ts';
import { counterQueuePlacement, guestClip, guestFace, guestTarget, indexSnapshot, seatedPlacement, spotPlacement, staffPlacement, type GuestMode, type Placement } from './slots.ts';
import { createTraffic, type Traffic } from './traffic.ts';
import { createBlobShadows } from './blobShadows.ts';
import { createPickProxies, type ActorPickable } from './pickProxies.ts';
import { zoneForSlot, type FollowSubject, type ZoneName } from '../followCam.ts';
import { loadFleet, type Fleet, type VehicleInstance } from './vehicle.ts';
import { createBanhMiLayers } from './banhMiLayers.ts';
import { Walker } from './walker.ts';

interface Looks {
  heroes: Record<string, CharacterLook>;
  archetypes: Record<string, CharacterLook[]>;
  passers: CharacterLook[];
}
const LOOKS = looksJson as unknown as Looks;

/** Recipe step to the clip that shows it (plan 4.4). */
export const STEP_CLIP: Record<string, string> = {
  prep: 'chop',
  cook: 'stir',
  crisp: 'stir',
  plate: 'assemble_banh_mi',
  grill: 'flip_grill',
  assemble: 'assemble_banh_mi',
  roll: 'roll_spring_roll',
  brew: 'pour_coffee',
  finish: 'pour_coffee',
  // v6 stations: the bar and the drinks counter pour, the soup pot ladles, the fryer lifts its basket (clips and props from M17)
  pour: 'pour_coffee',
  tap: 'pour_coffee',
  mix: 'pour_coffee',
  blend: 'pour_coffee',
  juice: 'pour_coffee',
  blanch: 'ladle_soup',
  fry: 'fry_basket',
  sear: 'flip_grill',
  toast: 'assemble_banh_mi',
  bowl: 'assemble_banh_mi',
  pack: 'pack_bag',
  hand_off: 'hand_off',
  take_order: 'take_payment',
  seat: 'wave',
  run: 'hand_off',
  check_table: 'nod',
  bus: 'wipe_table',
};

/** Clips of a couple moment (v6 8.7): the speaker's, and whether the other plays it too. The closing is the beat's own. */
const MOMENT_CLIP: Partial<Record<string, { speaker: string; both: boolean }>> = {
  help: { speaker: 'pat_shoulder', both: false },
  rest: { speaker: 'pat_shoulder', both: false },
  handoff: { speaker: 'high_five', both: true },
  quiet: { speaker: 'cheers_cup', both: true },
};

/** Which vehicle kinds suit which archetypes; others draw from the general mix. */
const VEHICLE_FOR: Record<string, string[]> = {
  'construction-worker': ['pickup_a', 'pickup_b'],
  'office-worker': ['sedan', 'suv', 'compact'],
  'Downtown Tech Worker': ['sedan', 'suv', 'compact'],
  Snowbird: ['sedan', 'minivan', 'suv'],
  'ASU Student': ['compact', 'sedan', 'pickup_b'],
  'AZ Spice Lover': ['pickup_a', 'pickup_b', 'suv', 'compact'],
  'Vietnamese Expat': ['sedan', 'minivan', 'compact', 'suv'],
};
const GENERAL_MIX = ['pickup_a', 'pickup_b', 'suv', 'sedan', 'compact', 'minivan', 'sedan', 'pickup_a'];

export interface ActorStats {
  characters: number;
  vehicles: number;
  guests: number;
  passers: number;
  ambientCars: number;
  /** Rough draw calls added by actors: one per character, five fleet batches, one per held prop. */
  drawCallsEstimate: number;
  nav: 'navmesh' | 'straight';
}

export interface ActorSystem {
  /** Advances actors; returns true when anything moved or changed (the renderer redraws then). */
  update(dtMs: number, wallMs: number): boolean;
  /** Ground position of a guest, car or staff id, or null. */
  locate(id: string): { x: number; z: number } | null;
  highlight(id: string | null): void;
  /** Nearest walkable ground point (the straight-line fallback returns the input). */
  snapToWalkable(x: number, z: number): { x: number; z: number };
  /** Free walking (v7 fix): false when walk.json did not load. */
  readonly freeWalk: boolean;
  /** A tapped ground point as the nearest point a character may walk to (sidewalks, crosswalks, the lot), or null. */
  walkPoint(x: number, z: number): Pt | null;
  /** The point a held direction reaches from the current position of a character (staff id, guest id), or null at a wall or kerb. */
  walkStep(id: string, dirX: number, dirZ: number): Pt | null;
  /** Whether a point is walkable ground for a played character. */
  walkable(x: number, z: number): boolean;
  /** A named free destination (walk.json `places`: corner, crossing, across, sidewalk), or null. */
  walkPlace(name: string): Pt | null;
  /** World point just above the head of a guest, driver or staff member (for bubbles and emotes), or null. */
  headOf(id: string): { x: number; y: number; z: number } | null;
  /** Ids a tap can select: staff, guests on foot and the guests of the lane cars (every one has a pick proxy). */
  ids(): string[];
  /** Invisible pick proxies of everything tappable right now (v5 8.5). */
  pickables(): ActorPickable[];
  /** Position, heading and camera zone of a staff member, a guest or a car (by guest id), for the follow camera; null when it is gone. */
  poseOf(id: string): FollowSubject | null;
  /** Plays a clip on Anh or Son (the story uses it for the lid lift); `face` is shown for a few seconds. */
  staffPlay(id: StaffId, clip: string, face?: 'smile' | 'big_smile'): boolean;
  /** Anh and Son meet at the window and high-five (a perfect rehearsal). */
  highFive(): void;
  /**
   * The closing beat (v6.1 2.2): while a script runs the sim snapshot does not place the two staff; the beat walks, poses and
   * hides them itself. All of it is visual; the sim has its own `went_home` clock.
   */
  script: StaffScript;
  /** Switches to another sim session (rehearsal or story): clears guests, cars and staff state, then follows the new bridge. */
  setBridge(bridge: SimBridge): void;
  /** Interior view: passers-by and ambient traffic leave the picture (and are not spawned) until it ends. */
  setInterior(on: boolean): void;
  setQuality(q: QualitySettings): void;
  /**
   * People and cars cast shadows (on) or not (off, for the baked shadow map of the Battery saver tier). Meshes that never cast
   * (hats) are left alone; everything switched off here comes back on with `true`.
   */
  setCastShadows(on: boolean): void;
  /** Camera view for culling and the animation level of detail; the renderer fills it in once per frame. */
  readonly lod: CharacterLod;
  setReduced(reduced: boolean): void;
  /** Night amount 0..1 (head and tail lamp glow). */
  setNight(amount: number): void;
  stats(): ActorStats;
  dispose(): void;
}

export interface StaffScript {
  begin(): void;
  /** Both walk to the hand-over spot and face each other 0.55 m apart; `done` runs when both stand there (at once with reduced motion). */
  gather(done: () => void): void;
  play(id: StaffId, clip: string, face?: 'smile' | 'big_smile'): void;
  /** Both walk side by side, `apart` metres between them, along a named path; `progress` gets 0..1 each update. */
  walkPath(name: string, opts: { apart: number; speed: number; progress(fraction: number): void; done(): void }): boolean;
  /** Puts both at the end of the named path facing the way they walked (reduced motion cut). */
  placeAtEnd(name: string): void;
  /** World point of the path's first, last and a fractional point (for the camera). */
  pathPoint(name: string, fraction: number): { x: number; y: number; z: number } | null;
  /** The pair's midpoint right now, or null. */
  midpoint(): { x: number; y: number; z: number } | null;
  hide(on: boolean): void;
  /** Ends the script: the next snapshot places the staff again. */
  end(): void;
  readonly active: boolean;
}

export interface ActorOptions {
  scene3d: LoadedScene;
  parent: Object3D;
  bridge: SimBridge;
  quality: QualitySettings;
  seed: number;
  reduced: boolean;
  baseUrl: string;
}

interface GuestActor {
  id: string;
  walker: Walker;
  mood: 'happy' | 'annoyed';
  leaving: boolean;
  goalKey: string;
  /** The sim guest this actor belongs to (companions share it). */
  mainId: string;
  /** Shadow-casting meshes of this guest while it is on a contact shadow instead (see `shareShadows`). */
  demoted?: Mesh[];
}

interface LaneCarActor {
  id: string;
  guestId: string;
  inst: VehicleInstance;
  kin: CarKin;
  spin: number;
  heading: number;
  exiting: boolean;
  driver: Walker | null;
  /** 'lane' follows the composite lane path; 'street' passes by on PATH_street_W (balked). */
  route: 'lane' | 'street';
  /** Jump to the target on the next update (cars already in the lane when the view starts). */
  snap: boolean;
  /** Invisible pick box that follows the car. */
  proxy: Object3D;
  /** Extra driver yaw toward the window while stopped at the speaker or the window, radians. */
  look: number;
}

/** Driver offsets from the model's seat marker, metres (tuned in close-up screenshots with ACTOR_SCALE). */
const DRIVER_DROP_M = 0.85;
const DRIVER_SIDE_M = 0.22;

/** Head heights above the feet for bubbles and emotes: standing and seated characters at ACTOR_SCALE. */
const STANDING_HEAD_M = 1.2 * ACTOR_SCALE + 0.15;
const SEATED_HEAD_M = 0.82 * ACTOR_SCALE + 0.15;

const hashId = (id: string) => {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (Math.imul(h, 31) + id.charCodeAt(i)) | 0;
  return Math.abs(h);
};

export async function createActors(opts: ActorOptions): Promise<ActorSystem> {
  const { scene3d, seed, baseUrl } = opts;
  let bridge = opts.bridge;
  let quality = opts.quality;
  let reduced = opts.reduced;
  const rng: VisualRng = createVisualRng(seed);
  const proxies = createPickProxies();
  const root = new Group();
  root.name = 'Actors';
  opts.parent.add(root);
  const { spots, paths, factory } = scene3d;

  const [kit, fleet] = await Promise.all([loadCharacterKit(baseUrl, factory), loadFleet(baseUrl, factory)]);
  root.add(fleet.root);
  const graph = buildWaypointGraph(spots);
  const navmeshNav: Nav = await createNav(scene3d.root);
  // staff always follow the waypoint graph (pass gate, door); guests do so indoors only when the navmesh is missing
  const guestNav: Nav & { setSpeedScale?: (k: number) => void } = navmeshNav.kind === 'straight' ? createWaypointNav(navmeshNav, graph, { indoorOnly: true }) : navmeshNav;
  const staffNav = createWaypointNav(createStraightNav(), graph);
  // free walking: the player's character may go anywhere walkable (lot, sidewalks, crosswalks); inside the shop the graph still routes
  const walkData = await loadWalkData(baseUrl);
  const laneForWalk = (() => {
    const p = paths.paths.PATH_lane;
    return p ? p.points.map((q) => ({ x: q[0], z: q[2] })) : [];
  })();
  const clearOnNavmesh = (x: number, z: number): boolean => {
    if (navmeshNav.kind !== 'navmesh') return true;
    const q = navmeshNav.snap(x, z);
    return Math.hypot(q.x - x, q.z - z) < 0.45;
  };
  const free: FreeRoutes | null = walkData ? createFreeRoutes(graph, walkData, laneForWalk, clearOnNavmesh) : null;
  const freeNav = free ? createWaypointNav(createStraightNav(), free, { maxWalkSec: 90 }) : null;
  freeNav?.setSpeedScale(0.62); // a stroll (2 m/s), not the staff's brisk 3.2

  // ---- the bánh mì on the board (one InstancedMesh, only while the player's build is open)
  const boardSpot = spots.spots.SPOT_banhmi_board;
  const layers = createBanhMiLayers({
    parent: root,
    board: { pos: boardSpot.pos, facing: boardSpot.facing ?? [0, -1] },
    gradientMap: factory.gradientMap,
    enabled: quality.tier !== 'saver',
    reduced,
  });

  // ---- paths
  const arc = (name: string): ArcPath => {
    const p = paths.paths[name];
    if (!p) throw new Error(`paths.json lacks ${name}`);
    return createArcPath(p.points as P3[]);
  };
  const lane = arc('PATH_lane');
  const streetW = arc('PATH_street_W');
  const laneStart = lane.points[0];
  const join = streetW.nearest(laneStart[0], laneStart[2]);
  const lanePts = joinPoints(subPath(streetW, 0, join, 1), lane.points);
  const laneRoute = createArcPath(lanePts);
  const op = spots.spots.SPOT_order_point.pos;
  const wp = spots.spots.SPOT_window_car.pos;
  const stops = { order: laneRoute.nearest(op[0], op[2]), window: laneRoute.nearest(wp[0], wp[2]), end: laneRoute.length };

  // ---- staff
  const staff = new Map<StaffId, Walker>();
  const staffStep = new Map<StaffId, string | null>([['anh', null], ['son', null]]);
  for (const id of ['anh', 'son'] as const) {
    const look = LOOKS.heroes[id];
    const ch = kit.spawn(look, id, rng);
    ch.group.name = `staff:${id}`;
    ch.group.add(proxies.person(id));
    root.add(ch.group);
    // the opening layout (Loan Anh in the kitchen, Son at the window); the first snapshot places them by post
    const home = staffPlacement(spots, id === 'anh' ? 'SPOT_stove' : 'SPOT_counter_staff');
    const w = new Walker(ch, staffNav, home, { speed: 3.2 });
    w.freeNav = freeNav;
    w.setGoal(home, 'idle', true);
    staff.set(id, w);
  }

  /** The post hat: Loan Anh a red scarf and Son a cream toque in the kitchen, either a jade cap at the front. */
  const hatFor = (id: StaffId, post: PostId): string => (post === 'front' ? 'cap_front' : id === 'anh' ? 'scarf_cook' : 'hat_cook');
  const otherPost = (post: PostId): PostId => (post === 'kitchen' ? 'front' : 'kitchen');
  for (const id of ['anh', 'son'] as const) staff.get(id)!.char.setHat(hatFor(id, id === 'anh' ? 'kitchen' : 'front'));

  /** Who holds a post in the latest snapshot (the opening layout before the first one). */
  const holderOf = (post: PostId): StaffId => {
    const st = snapshot?.staff;
    if (st) return st.anh.post === post ? 'anh' : 'son';
    return post === 'kitchen' ? 'anh' : 'son';
  };
  const ownerId: StaffId = staffContent.staff.anh.owner ? 'anh' : 'son';

  // Where the two meet to swap: either side of SPOT_handoff, along the line from the stove to the window.
  const HANDOFF_APART_M = 0.7;
  const handoffPlacement = (post: PostId): Placement => {
    const stove = staffPlacement(spots, 'SPOT_stove');
    const window = staffPlacement(spots, 'SPOT_counter_staff');
    const marker = spots.spots[HANDOFF_SLOT];
    const mid = { x: marker.pos[0], y: marker.pos[1], z: marker.pos[2] };
    const len = Math.hypot(window.x - stove.x, window.z - stove.z) || 1;
    const ux = (window.x - stove.x) / len;
    const uz = (window.z - stove.z) / len;
    // the one who left the kitchen post stands on the stove side and looks toward the window side
    const side = post === 'kitchen' ? -1 : 1;
    const x = mid.x + ux * HANDOFF_APART_M * side;
    const z = mid.z + uz * HANDOFF_APART_M * side;
    return { x, y: mid.y, z, yaw: Math.atan2(-ux * side, -uz * side) };
  };

  // ---- state
  const guests = new Map<string, GuestActor>();
  const cars = new Map<string, LaneCarActor>();
  const balkers: Array<{ inst: VehicleInstance; kin: CarKin; spin: number; heading: number }> = [];
  const passers: Array<{ w: Walker; to: Placement; pause: number; glanced: boolean }> = [];
  const mood = new Map<string, 'happy' | 'annoyed'>();
  let snapshot: SimSnapshot | null = null;
  let applied: SimSnapshot | null = null;
  let firstSnapshot = true;
  let untilPasser = rng.range(2, 6);
  let dirty = true;
  /** Seconds during which a staff member's walk goal is held (a wave before leaving for a break, the high-five). */
  const staffHold = new Map<StaffId, number>([['anh', 0], ['son', 0]]);
  let highFiveLeft = 0;
  /** The closing beat drives both staff (a script) instead of the snapshot. */
  let scripted = false;
  let scriptWalk: { path: ArcPath; s: number; apart: number; speed: number; progress(f: number): void; done(): void; start: number } | null = null;
  /** Seconds the two keep facing each other after a moment (quiet, rest, compliment...). */
  let faceLeft = 0;
  /** Meshes setCastShadows(false) switched off, so true can put exactly those back. */
  const suppressedCasters: Mesh[] = [];

  const modelNames = [...new Set(fleet.models.map((m) => m.model))];
  const traffic: Traffic = createTraffic(
    Object.fromEntries(Object.entries(paths.paths).filter(([n]) => /^PATH_(street|side)_/.test(n)).map(([n, p]) => [n, p.points as P3[]])),
    modelNames,
    rng.fork('traffic'),
    { cap: quality.ambientCars }
  );
  const ambient = new Map<number, { inst: VehicleInstance | null; heading: number }>();

  // contact shadows stand in for the shadow map's people and cars on the Battery saver tier
  const blobs = createBlobShadows(root);
  // Draw-call budget: every shadow-casting guest is drawn twice (picture and shadow map). Past the nearest MAX_REAL_SHADOW_GUESTS to the
  // staff, guests trade the shadow-map pass for a contact shadow (one instanced draw for all of them): tiny and far, nobody sees the difference.
  const MAX_REAL_SHADOW_GUESTS = 6;
  let shadowsOn = true;
  let shareT = 0;
  let someBlobs = false;
  const shareShadows = () => {
    const list = [...guests.values()].filter((a) => a.walker.char.group.visible);
    let cx = 0;
    let cz = 0;
    for (const w of staff.values()) {
      cx += w.x;
      cz += w.z;
    }
    const n = Math.max(1, staff.size);
    cx /= n;
    cz /= n;
    const far = new Set(
      list
        .map((a) => ({ a, d: Math.hypot(a.walker.x - cx, a.walker.z - cz) }))
        .sort((p, q) => p.d - q.d || (p.a.id < q.a.id ? -1 : 1))
        .slice(MAX_REAL_SHADOW_GUESTS)
        .map((e) => e.a)
    );
    for (const a of guests.values()) {
      if (far.has(a) && !a.demoted) {
        a.demoted = [];
        a.walker.char.group.traverse((o) => {
          const m = o as Mesh;
          if (m.isMesh && m.castShadow) {
            m.castShadow = false;
            a.demoted!.push(m);
          }
        });
      } else if (!far.has(a) && a.demoted) {
        for (const m of a.demoted) m.castShadow = true;
        a.demoted = undefined;
      }
    }
    someBlobs = far.size > 0;
    blobs.setEnabled(someBlobs);
  };

  // ---- highlight ring
  const ring = new Mesh(new RingGeometry(0.55, 0.72, 28).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: new Color(PALETTE.lantern), transparent: true, opacity: 0.9, depthTest: false }));
  ring.renderOrder = 20;
  ring.visible = false;
  root.add(ring);
  let highlighted: string | null = null;

  // ---- helpers
  const walkerBudget = () => quality.maxGuests;
  // Walkers enter just outside the playable lot (the "wide" marker bounds plus a margin) rather than at the far spawn marker, so a
  // guest the sim has already seated is not still a minute of walking away from the table.
  const wide = presetBounds('wide', spots, paths);
  const SPAWN_MARGIN_M = 6;
  const spawnAt = (name: string): Placement => {
    const p = spotPlacement(spots, name)!;
    if (!wide) return p;
    // the clamped point can fall on a road crossing, so move it to the nearest walkable ground
    const x = Math.min(wide.maxX + SPAWN_MARGIN_M, Math.max(wide.minX - SPAWN_MARGIN_M, p.x));
    const walk = guestNav.snap(x, p.z);
    return { ...p, x: walk.x, z: walk.z };
  };
  const spawnPlacement = (id: string): Placement => spawnAt(hashId(id) % 2 === 0 ? 'SPOT_spawn_walk_W' : 'SPOT_spawn_walk_E');
  const lookFor = (archetype: string, id: string, variant = 0): CharacterLook => {
    const variants = LOOKS.archetypes[archetype];
    if (variants && variants.length > 0) return variants[(hashId(id) + variant) % variants.length];
    return LOOKS.passers[(hashId(id) + variant) % LOOKS.passers.length];
  };
  const countCharacters = () => staff.size + guests.size + passers.length + [...cars.values()].filter((c) => c.driver).length;

  const vehicleFor = (archetype: string, id: string): string => {
    const kinds = VEHICLE_FOR[archetype] ?? GENERAL_MIX;
    const kind = kinds[hashId(id + 'v') % kinds.length];
    const options = fleet.modelsOf(kind);
    const pool = options.length > 0 ? options : fleet.models;
    return pool[hashId(id + 'c') % pool.length].id;
  };

  const spawnLaneCar = (id: string, guestId: string, route: 'lane' | 'street', atTarget?: number) => {
    if (cars.has(id)) return;
    const g = snapshot?.guests.find((x) => x.id === guestId);
    const inst = fleet.acquire(vehicleFor(g?.archetype ?? '', id));
    if (!inst) return;
    const path = route === 'lane' ? laneRoute : streetW;
    const s = atTarget ?? 0;
    const proxy = proxies.car(guestId);
    root.add(proxy);
    const car: LaneCarActor = { id, guestId, inst, kin: { s, v: 0, braking: false }, spin: 0, heading: path.sample(s).yaw, exiting: false, driver: null, route, snap: false, look: 0, proxy };
    if (g && countCharacters() < walkerBudget() + 2) {
      const ch = kit.spawn(lookFor(g.archetype, g.id), g.id, rng);
      root.add(ch.group);
      const w = new Walker(ch, staffNav, { x: 0, y: 0, z: 0, yaw: 0 }, { speed: 0 });
      ch.play('drive_idle');
      car.driver = w;
    }
    cars.set(id, car);
    dirty = true;
  };

  // ---- event handling
  const clipFor = (e: Extract<SimEvent, { type: 'step_started' }>): string | null => STEP_CLIP[e.step] ?? null;
  const handleEvent = (e: SimEvent) => {
    dirty = true;
    layers.onEvent(e);
    switch (e.type) {
      case 'couple_moment': {
        // clips for the kinds that have one (the closing is the beat's job); both turn toward each other for a few seconds
        const a = staff.get(e.speaker);
        const b = staff.get(e.to);
        if (!a || !b || scripted || e.kind === 'closing') break;
        const clip = MOMENT_CLIP[e.kind];
        if (e.kind !== 'help' && e.kind !== 'rest') {
          for (const [from, to] of [[a, b], [b, a]] as const) {
            const yaw = Math.atan2(to.x - from.x, to.z - from.z);
            if (from.goal) from.goal = { ...from.goal, yaw };
          }
          faceLeft = 4;
        }
        if (clip) {
          a.char.play(clip.speaker);
          if (clip.both) b.char.play(clip.speaker);
        }
        break;
      }
      case 'id_checked':
        // the guest shows the card (the prop appears in the hand for the clip)
        guests.get(e.guestId)?.walker.char.play('show_id');
        break;
      case 'step_started':
        if (e.staff) {
          staffStep.set(e.staff, clipFor(e));
          // food leaves the pass on a tray: the walk to the table is the carry walk
          const w = staff.get(e.staff);
          if (w) w.walkClip = e.step === 'run' ? 'walk_carry_tray' : 'walk';
        }
        break;
      case 'step_finished':
        if (e.step === 'run') for (const w of staff.values()) if (w.walkClip === 'walk_carry_tray') w.walkClip = 'walk';
        break;
      case 'guest_seated':
        staff.get(holderOf('front'))?.char.play('wave');
        guests.get(e.guestId)?.walker.char.play('nod');
        break;
      case 'table_checked':
        (e.staff ? staff.get(e.staff) : staff.get(holderOf('front')))?.char.play('nod');
        guests.get(e.guestId)?.walker.char.setFace('smile', 3);
        break;
      case 'lid_lifted':
        staff.get(holderOf('kitchen'))?.char.play('lift_lid');
        break;
      case 'ticket_ready':
        staff.get(holderOf('front'))?.char.play('ring_bell');
        break;
      case 'order_placed':
        staff.get(holderOf('front'))?.char.play('take_payment');
        break;
      case 'guest_acknowledged':
        staff.get(holderOf('front'))?.char.play('wave');
        break;
      case 'handed_off': {
        staff.get(e.staff ?? holderOf('front'))?.char.play('hand_off');
        const a = guests.get(e.guestId);
        if (a) a.walker.char.play('nod');
        const car = [...cars.values()].find((c) => c.guestId === e.guestId);
        if (car?.driver) {
          car.driver.char.play('wave', { then: 'drive_idle' });
          car.driver.char.setFace('smile', 3);
        }
        break;
      }
      case 'table_bussed':
        staff.get(holderOf('front'))?.char.play('wipe_table');
        break;
      case 'staff_break_started':
        // wave, then walk off at the next snapshot
        staff.get(e.staff)?.char.play('wave');
        staffHold.set(e.staff, 1.1);
        break;
      case 'compliment': {
        const owner = staff.get(ownerId);
        if (owner) {
          owner.char.play('bow');
          owner.char.setFace('smile', 3);
        }
        const a = guests.get(e.guestId);
        a?.walker.char.setFace('big_smile', 3);
        a?.walker.char.play('laugh');
        const car = [...cars.values()].find((c) => c.guestId === e.guestId);
        car?.driver?.char.setFace('big_smile', 3);
        break;
      }
      case 'guest_finished':
        mood.set(e.guestId, e.satisfaction >= 60 ? 'happy' : 'annoyed');
        break;
      case 'guest_abandoned':
        mood.set(e.guestId, 'annoyed');
        break;
      case 'car_entered_lane':
        spawnLaneCar(e.carId, e.guestId, 'lane');
        break;
      case 'car_balked': {
        const inst = fleet.acquire(vehicleFor(snapshot?.guests.find((g) => g.id === e.guestId)?.archetype ?? '', e.carId));
        if (inst) balkers.push({ inst, kin: { s: 0, v: DEFAULT_CAR.vMax * 0.6, braking: false }, spin: 0, heading: 0 });
        break;
      }
      case 'car_state_changed': {
        const c = cars.get(e.carId);
        if (c && (e.state === 'exit' || e.state === 'despawned')) c.exiting = true;
        break;
      }
      default:
        break;
    }
  };

  // ---- snapshot application (logical state changes at most 10 times a second)
  let deferred = false;
  const applySnapshot = (snap: SimSnapshot) => {
    dirty = true;
    deferred = false;
    const index = indexSnapshot(snap);
    // staff
    for (const id of ['anh', 'son'] as const) {
      const w = staff.get(id)!;
      if ((staffHold.get(id) ?? 0) > 0 || highFiveLeft > 0 || scripted) continue;
      const st = snap.staff[id];
      if (homeHidden && snap.open) {
        homeHidden = false;
        w.char.group.visible = true;
      }
      const slot = st.at;
      // a moment (quiet, rest, a shared drink) also stands at the hand-over spot, but nobody swaps hats there
      const together = slot === HANDOFF_SLOT && (st.task === 'couple' || st.resting);
      const swapping = slot === HANDOFF_SLOT && !together;
      // tap to move: a roaming player walks to the tapped point (the sim only models the cost of being away)
      const base: Placement = st.roam && !swapping && !together ? { x: st.roam.x, y: w.y, z: st.roam.z, yaw: w.yaw } : swapping || together ? handoffPlacement(st.post) : staffPlacement(spots, slot);
      // away from the shop (roaming, or walking back from the street): the free-walk router, not the straight graph walk
      const place: Placement = free && (st.roam || !free.inShop(w.x, w.z)) ? { ...base, free: true } : base;
      // the hat changes hands at the middle of the swap (when they meet; at once with reduced motion), otherwise follows the post
      if (!swapping) w.char.setHat(hatFor(id, st.post));
      else if (reduced) w.char.setHat(hatFor(id, otherPost(st.post)));
      const key = `${place.x.toFixed(2)},${place.z.toFixed(2)}`;
      if (w.slotKey !== key) {
        w.slotKey = key;
        w.onArrive = null;
        if (swapping) {
          // both nod to each other when they meet (the reduced-motion snap arrives at once, so the nod is skipped)
          w.onArrive = () => {
            w.onArrive = null;
            w.char.setHat(hatFor(id, otherPost(st.post)));
            w.char.play('nod');
          };
        }
        w.setGoal(place, 'idle', firstSnapshot || reduced);
      }
      const clip = st.busy && st.task !== 'rotate' ? (staffStep.get(id) ?? 'idle') : 'idle';
      if (!st.busy || st.task === 'rotate') staffStep.set(id, null);
      if (w.idleClip !== clip && !w.walking) w.setIdleClip(clip);
      else if (w.idleClip !== clip) w.idleClip = clip;
    }
    // cars: logical order from the snapshot (window side first)
    const byId = new Map(snap.cars.map((c) => [c.id, c]));
    for (const c of snap.cars) {
      if (!cars.has(c.id)) {
        spawnLaneCar(c.id, c.guestId, 'lane');
        if (firstSnapshot || reduced) cars.get(c.id)!.snap = true;
      }
    }
    for (const [id, car] of cars) if (!byId.has(id) && car.route === 'lane') car.exiting = true;
    // guests (and the rest of a seated party, drawn as companions at the other seats of the table)
    const seen = new Set<string>();
    const ensure = (key: string, g: SnapshotGuest, variant: number, place: Placement | null, mode: GuestMode, mate: boolean) => {
      seen.add(key);
      let a = guests.get(key);
      if (!a) {
        if (countCharacters() >= walkerBudget() + (mate ? 0 : 2)) {
          deferred = true; // over the quality cap for now: try again on the next update (leavers free their slot)
          return;
        }
        const at = spawnPlacement(key);
        const ch = kit.spawn(lookFor(g.archetype, key, variant), key, rng);
        if (!mate) ch.group.add(proxies.person(g.id));
        root.add(ch.group);
        const w = new Walker(ch, guestNav, at, { speed: 2.1 });
        w.freeNav = freeNav;
        a = { id: key, walker: w, mood: 'happy', leaving: false, goalKey: '', mainId: g.id };
        guests.set(key, a);
        ch.play('idle');
      }
      if (!place) return;
      const clip = guestClip(g, mode);
      const goalKey = `${mode}:${place.x.toFixed(2)},${place.z.toFixed(2)}`;
      if (a.goalKey !== goalKey) {
        a.goalKey = goalKey;
        a.walker.setGoal(place, clip, reduced);
      } else if (a.walker.idleClip !== clip) {
        a.walker.setIdleClip(clip);
      }
      a.walker.char.setFace(guestFace(g));
    };
    for (const g of snap.guests) {
      if (g.vehicleId) continue;
      const t = guestTarget(g, spots, index, paths);
      const wk = guests.get(g.id)?.walker;
      const placement: Placement | null = g.roam ? { x: g.roam.x, y: t.placement?.y ?? wk?.y ?? 0, z: g.roam.z, yaw: wk?.yaw ?? 0, free: free !== null } : t.placement;
      ensure(g.id, g, 0, placement, g.roam ? 'wait_inside' : t.mode, false);
      if (t.mode === 'seat' && g.seatId && g.partySize > 1) {
        const m = /^(SEAT_T\d+_)(\d+)$/.exec(g.seatId);
        if (m) {
          for (let k = 2; k <= g.partySize; k++) {
            const mate = seatedPlacement(spotPlacement(spots, `${m[1]}${k}`));
            if (mate) ensure(`${g.id}~${k}`, g, k, mate, 'seat', true);
          }
        }
      }
    }
    for (const a of guests.values()) {
      if (!seen.has(a.id) && !a.leaving) {
        a.leaving = true;
        const m = mood.get(a.mainId) ?? 'happy';
        a.mood = m;
        a.walker.walkClip = m === 'happy' ? 'leave_happy' : 'leave_annoyed';
        a.walker.char.setFace(m === 'happy' ? 'smile' : 'tired');
        const out = spawnPlacement(a.id);
        a.walker.setGoal({ ...out, x: out.x, z: out.z }, 'idle', reduced);
        a.walker.onArrive = () => {
          a!.walker.dispose();
          a!.walker.char.dispose();
          guests.delete(a!.id);
        };
        if (reduced) {
          a.walker.onArrive();
        }
      }
    }
    firstSnapshot = false;
  };

  const spawnPasser = () => {
    if (passers.length >= quality.maxPassers || countCharacters() >= walkerBudget() + 2) return;
    const west = rng.next() < 0.5;
    const from = spawnAt(west ? 'SPOT_spawn_walk_W' : 'SPOT_spawn_walk_E');
    const to = spawnAt(west ? 'SPOT_spawn_walk_E' : 'SPOT_spawn_walk_W');
    const look = rng.pick(LOOKS.passers);
    const id = `passer:${Math.floor(rng.next() * 1e9)}`;
    const ch = kit.spawn(look, id, rng);
    root.add(ch.group);
    const w = new Walker(ch, guestNav, from, { speed: rng.range(1.5, 2.1) });
    w.setGoal(to, 'idle');
    passers.push({ w, to, pause: 0, glanced: false });
  };

  const menu = spotPlacement(spots, 'SPOT_menuboard');
  const tmp = new Vector3();

  const updateLaneCars = (dt: number) => {
    const order: LaneCar[] = [];
    const ids = snapshot?.lane ?? [];
    for (const id of ids) {
      const sc = snapshot!.cars.find((c) => c.id === id);
      if (sc && cars.get(id)?.route === 'lane') order.push({ id, state: sc.state === 'approach' ? 'enter_lane' : sc.state });
    }
    const targets = laneTargets(order, stops);
    let ahead: number | null = null;
    for (const lc of order) {
      const car = cars.get(lc.id)!;
      if (car.exiting) continue;
      const target = targets.get(lc.id)!;
      if (reduced || car.snap) {
        car.kin = { s: Math.max(car.kin.s, target), v: 0, braking: true };
        car.snap = false;
      }
      else car.kin = stepCar(car.kin, target, ahead, dt);
      ahead = car.kin.s;
    }
    for (const [id, car] of cars) {
      const path = car.route === 'lane' ? laneRoute : streetW;
      if (car.exiting) {
        car.kin = reduced ? { s: path.length, v: 0, braking: false } : stepCar(car.kin, path.length + 6, null, dt);
      } else if (!order.some((o) => o.id === id)) {
        // a car the sim has not ordered yet (just spawned): hold at the entry
        if (!reduced) car.kin = stepCar(car.kin, Math.min(path.length, 12), ahead, dt);
      }
      const p = path.sample(car.kin.s);
      car.heading = p.yaw;
      if (!reduced) car.spin += car.kin.v * dt / Math.max(0.2, car.inst.model.wheelRadius);
      car.inst.place(p.x, p.y, p.z, p.yaw, car.spin, car.kin.braking);
      car.proxy.position.set(p.x, p.y, p.z);
      car.proxy.rotation.y = p.yaw;
      car.proxy.updateMatrix();
      if (car.driver) {
        car.inst.seatWorld(tmp);
        // Driver sits on the left (right-hand traffic: the window side), low enough that only head and shoulders clear the roof.
        car.driver.x = tmp.x + Math.cos(p.yaw) * DRIVER_SIDE_M;
        car.driver.y = tmp.y - DRIVER_DROP_M;
        car.driver.z = tmp.z - Math.sin(p.yaw) * DRIVER_SIDE_M;
        const state = snapshot?.cars.find((c) => c.id === id)?.state;
        const toWindow = state === 'order_point' || state === 'window' ? Math.PI / 2 : 0;
        // turn toward the speaker / window while stopped there (reduced motion: no turning animation)
        car.look = reduced ? toWindow : car.look + (toWindow - car.look) * Math.min(1, dt * 6);
        car.driver.yaw = p.yaw + car.look;
        car.driver.update(dt, reduced);
      }
      if (car.exiting && car.kin.s >= path.length - 0.2) {
        car.proxy.removeFromParent();
        car.driver?.char.dispose();
        car.inst.release();
        cars.delete(id);
      }
    }
  };

  const updateBalkers = (dt: number) => {
    for (let i = balkers.length - 1; i >= 0; i--) {
      const b = balkers[i];
      b.kin = stepCar(b.kin, streetW.length + 6, null, dt, { ...DEFAULT_CAR, vMax: DEFAULT_CAR.vMax * 0.8 });
      b.spin += b.kin.v * dt / 0.35;
      const p = streetW.sample(b.kin.s);
      b.inst.place(p.x, p.y, p.z, p.yaw, b.spin, b.kin.braking);
      if (b.kin.s >= streetW.length - 0.2) {
        b.inst.release();
        balkers.splice(i, 1);
      }
    }
  };

  let clockSec = 0;
  let interior = false;
  const updateAmbient = (dt: number) => {
    if (interior) return;
    if (reduced) {
      // discrete: no ambient motion at all
      return;
    }
    clockSec += dt;
    const { spawned, removed } = traffic.update(dt, clockSec);
    for (const c of spawned) ambient.set(c.id, { inst: fleet.acquire(fleet.modelsOf(c.model)[0]?.id ?? fleet.models[0].id), heading: 0 });
    for (const c of removed) {
      ambient.get(c.id)?.inst?.release();
      ambient.delete(c.id);
    }
    for (const c of traffic.cars) {
      const a = ambient.get(c.id);
      if (!a?.inst) continue;
      const p = traffic.pathOf(c).sample(c.kin.s);
      a.inst.place(p.x, p.y, p.z, p.yaw, c.spin / Math.max(0.2, a.inst.model.wheelRadius), c.kin.braking);
    }
  };

  const updatePassers = (dt: number) => {
    if (reduced || interior) return;
    untilPasser -= dt;
    if (untilPasser <= 0) {
      untilPasser = rng.range(5, 14);
      spawnPasser();
    }
    for (let i = passers.length - 1; i >= 0; i--) {
      const p = passers[i];
      // glance at the menu board when passing close to it
      if (menu && !p.glanced && Math.hypot(p.w.x - menu.x, p.w.z - menu.z) < 9) {
        p.glanced = true;
        p.pause = 1.6;
        p.w.char.play('idle');
      }
      if (p.pause > 0) {
        p.pause -= dt;
        p.w.yaw += Math.atan2(Math.sin(Math.atan2(menu!.x - p.w.x, menu!.z - p.w.z) - p.w.yaw), Math.cos(Math.atan2(menu!.x - p.w.x, menu!.z - p.w.z) - p.w.yaw)) * Math.min(1, dt * 6);
        p.w.char.update(dt, false);
        p.w.char.group.rotation.y = p.w.yaw;
        if (p.pause <= 0) p.w.char.play('walk');
        continue;
      }
      p.w.update(dt, false);
      if (!p.w.walking) {
        p.w.dispose();
        p.w.char.dispose();
        passers.splice(i, 1);
      }
    }
  };

  const locate = (id: string) => {
    const g = guests.get(id);
    if (g) return { x: g.walker.x, z: g.walker.z };
    const c = cars.get(id) ?? [...cars.values()].find((x) => x.guestId === id);
    if (c) {
      const p = (c.route === 'lane' ? laneRoute : streetW).sample(c.kin.s);
      return { x: p.x, z: p.z };
    }
    const s = staff.get(id as StaffId);
    return s ? { x: s.x, z: s.z } : null;
  };

  // ---- the closing beat's script (v6.1 2.2): the two staff are moved by the beat, not by the snapshot
  let homeHidden = false;
  const PAIR_GAP_M = 0.55;
  const pairPlacement = (id: StaffId): Placement => {
    const stove = staffPlacement(spots, 'SPOT_stove');
    const window = staffPlacement(spots, 'SPOT_counter_staff');
    const m = spots.spots[HANDOFF_SLOT];
    const len = Math.hypot(window.x - stove.x, window.z - stove.z) || 1;
    const ux = (window.x - stove.x) / len;
    const uz = (window.z - stove.z) / len;
    const side = id === 'anh' ? -1 : 1; // Loan Anh on the stove side, Sơn on the window side: they look at each other
    return { x: m.pos[0] + ux * (PAIR_GAP_M / 2) * side, y: m.pos[1], z: m.pos[2] + uz * (PAIR_GAP_M / 2) * side, yaw: Math.atan2(-ux * side, -uz * side) };
  };
  const script: StaffScript = {
    get active() {
      return scripted;
    },
    begin() {
      scripted = true;
      scriptWalk = null;
      for (const w of staff.values()) {
        w.onArrive = null;
        w.slotKey = 'script';
        w.char.group.visible = true;
      }
      homeHidden = false;
    },
    gather(done) {
      let arrived = 0;
      const one = () => {
        arrived += 1;
        if (arrived === 2) done();
      };
      for (const id of ['anh', 'son'] as const) {
        const w = staff.get(id)!;
        w.onArrive = () => {
          w.onArrive = null;
          one();
        };
        w.setGoal(pairPlacement(id), 'idle', reduced);
        if (reduced) {
          w.onArrive = null;
          one();
        }
      }
      dirty = true;
    },
    play(id, clip, face) {
      const w = staff.get(id);
      if (!w) return;
      w.char.play(clip);
      if (face) w.char.setFace(face, 3);
      dirty = true;
    },
    walkPath(name, opts) {
      const path = paths.paths[name] ? arc(name) : null;
      if (!path) return false;
      for (const w of staff.values()) {
        w.goal = null;
        w.onArrive = null;
        w.char.play(w.walkClip);
      }
      scriptWalk = { path, s: 0, apart: opts.apart, speed: opts.speed, progress: opts.progress, done: opts.done, start: 0 };
      dirty = true;
      return true;
    },
    placeAtEnd(name) {
      if (!paths.paths[name]) return;
      const path = arc(name);
      const end = path.sample(path.length);
      const before = path.sample(path.length - 0.5);
      const yaw = Math.atan2(end.x - before.x, end.z - before.z);
      for (const [id, w] of staff) {
        const side = id === 'anh' ? -1 : 1;
        w.x = end.x + Math.cos(yaw) * (PAIR_GAP_M / 2) * side;
        w.z = end.z - Math.sin(yaw) * (PAIR_GAP_M / 2) * side;
        w.y = end.y;
        w.yaw = yaw;
        w.goal = null;
        w.char.play('idle');
        w.char.group.visible = true;
      }
      dirty = true;
    },
    pathPoint(name, fraction) {
      if (!paths.paths[name]) return null;
      const path = arc(name);
      const p = path.sample(path.length * Math.min(1, Math.max(0, fraction)));
      return { x: p.x, y: p.y, z: p.z };
    },
    midpoint() {
      const a = staff.get('anh');
      const b = staff.get('son');
      if (!a || !b) return null;
      return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 };
    },
    hide(on) {
      for (const w of staff.values()) w.char.group.visible = !on;
      homeHidden = on;
      dirty = true;
    },
    end() {
      scripted = false;
      scriptWalk = null;
      for (const w of staff.values()) w.slotKey = '';
      applied = null;
      dirty = true;
    },
  };
  const stepScript = (dt: number) => {
    if (!scriptWalk) return;
    const sw = scriptWalk;
    sw.s += sw.speed * dt;
    const p = sw.path.sample(sw.s);
    for (const [id, w] of staff) {
      const side = id === 'anh' ? -1 : 1;
      w.x = p.x + Math.cos(p.yaw) * (sw.apart / 2) * side;
      w.z = p.z - Math.sin(p.yaw) * (sw.apart / 2) * side;
      w.y = p.y;
      w.yaw = p.yaw;
    }
    sw.progress(Math.min(1, sw.s / sw.path.length));
    if (sw.s >= sw.path.length) {
      scriptWalk = null;
      for (const w of staff.values()) w.char.play('idle');
      sw.done();
    }
  };

  return {
    update(dtMs) {
      const dt = Math.min(0.1, dtMs / 1000);
      const latest = bridge.latest;
      snapshot = latest;
      for (const e of bridge.drainEvents()) handleEvent(e);
      layers.update(dt, kit.lod.viewer);
      for (const id of ['anh', 'son'] as const) {
        const left = staffHold.get(id) ?? 0;
        if (left > 0) {
          staffHold.set(id, Math.max(0, left - dt));
          if (left - dt <= 0) applied = null; // re-apply the latest snapshot so the walk starts
        }
      }
      if (highFiveLeft > 0) {
        highFiveLeft -= dt;
        if (highFiveLeft <= 0) {
          for (const w of staff.values()) w.slotKey = '';
          applied = null;
        }
      }
      if (latest && (latest !== applied || deferred)) {
        applied = latest;
        applySnapshot(latest);
      }
      stepScript(dt);
      if (faceLeft > 0) {
        faceLeft -= dt;
        if (faceLeft <= 0 && !scripted) {
          for (const w of staff.values()) w.slotKey = '';
          applied = null;
        }
      }
      for (const w of staff.values()) w.update(dt, reduced);
      for (const a of [...guests.values()]) a.walker.update(dt, reduced);
      // staff keep up with the game speed: 3.2 m/s at 15x, up to 4x faster
      staffNav.setSpeedScale(Math.min(4, Math.max(1, bridge.speed / 15)));
      freeNav?.setSpeedScale(0.62 * Math.min(4, Math.max(1, bridge.speed / 15)));
      guestNav.update(dt);
      staffNav.update(dt);
      freeNav?.update(dt);
      updateLaneCars(dt);
      updateBalkers(dt);
      updateAmbient(dt);
      updatePassers(dt);
      if (highlighted) {
        const at = locate(highlighted);
        ring.visible = !!at;
        if (at) ring.position.set(at.x, 0.2, at.z);
        if (!reduced) ring.scale.setScalar(1 + 0.08 * Math.sin(clockSec * 6));
      }
      if (shadowsOn) {
        shareT += dt;
        if (shareT > 0.4) {
          shareT = 0;
          shareShadows();
        }
      }
      if (blobs.enabled) {
        blobs.begin();
        if (!shadowsOn) for (const w of staff.values()) blobs.person(w.x, w.y, w.z);
        for (const a of guests.values()) if (a.walker.char.group.visible && (!shadowsOn || a.demoted)) blobs.person(a.walker.x, a.walker.y, a.walker.z);
        if (!shadowsOn) for (const p of passers) if (p.w.char.group.visible) blobs.person(p.w.x, p.w.y, p.w.z);
        if (!shadowsOn) {
          for (const car of cars.values()) {
            const at = (car.route === 'lane' ? laneRoute : streetW).sample(car.kin.s);
            blobs.car(at.x, at.y, at.z, at.yaw);
          }
        }
        blobs.end();
      }
      const changed = dirty || !reduced;
      dirty = false;
      return changed;
    },
    locate,
    snapToWalkable: (x, z) => guestNav.snap(x, z),
    freeWalk: free !== null,
    walkable: (x, z) => free?.ground.walkable(x, z) ?? false,
    walkPlace: (name) => (walkData?.places[name] ? { x: walkData.places[name].x, z: walkData.places[name].z } : null),
    walkPoint(x, z) {
      if (!free) return null;
      if (free.ground.walkable(x, z)) return { x, z };
      return free.mask.nearest(x, z, SNAP_M, (px, pz) => free.ground.walkable(px, pz));
    },
    walkStep(id, dirX, dirZ) {
      if (!free) return null;
      const at = locate(id);
      if (!at) return null;
      // a post spot can sit on a blocked cell (behind the counter): step from the nearest free ground next to it
      const from = free.ground.walkable(at.x, at.z) ? at : (free.mask.nearest(at.x, at.z, SNAP_M, (px, pz) => free.ground.walkable(px, pz)) ?? at);
      return stepToward(from, dirX, dirZ, free.ground);
    },
    ids() {
      const out: string[] = ['anh', 'son'];
      for (const a of guests.values()) if (!a.leaving && a.id === a.mainId) out.push(a.id);
      for (const c of cars.values()) if (!c.exiting) out.push(c.guestId);
      return out;
    },
    pickables() {
      const out: ActorPickable[] = [];
      for (const [id, w] of staff) {
        const proxy = w.char.group.children.find((c) => c.userData.pickId === id);
        if (proxy) out.push({ id, proxy, owner: w.char.group });
      }
      for (const a of guests.values()) {
        if (a.leaving || a.id !== a.mainId) continue;
        const proxy = a.walker.char.group.children.find((c) => c.userData.pickId === a.id);
        if (proxy) out.push({ id: a.id, proxy, owner: a.walker.char.group });
      }
      for (const c of cars.values()) if (!c.exiting) out.push({ id: c.guestId, proxy: c.proxy, owner: null });
      return out;
    },
    poseOf(id) {
      const st = staff.get(id as StaffId);
      if (st) {
        const sst = snapshot?.staff[id as StaffId];
        // roaming outside the shop (the lot, the sidewalk): an outdoor camera, never the interior cutaway of the post's slot
        const zone: ZoneName = sst?.roam ? (free && !free.inShop(st.x, st.z) ? 'patio' : sst.roam.zone === 'street' ? 'patio' : sst.roam.zone) : zoneForSlot(sst?.at);
        return { x: st.x, y: st.y, z: st.z, yaw: st.yaw, kind: 'person', zone };
      }
      const g = guests.get(id);
      if (g && !g.leaving) {
        const sg = snapshot?.guests.find((x) => x.id === g.mainId);
        const mode = g.goalKey.split(':')[0];
        const zone: ZoneName = mode === 'seat' ? zoneForSlot(sg?.seatId) : mode === 'queue' || mode === 'pickup' ? 'front' : mode === 'wait_inside' ? 'floor' : mode === 'patio' ? 'patio' : 'front';
        const outside = !!sg?.roam && !!free && !free.inShop(g.walker.x, g.walker.z);
        return { x: g.walker.x, y: g.walker.y, z: g.walker.z, yaw: g.walker.yaw, kind: 'person', zone: outside ? 'patio' : zone };
      }
      const car = cars.get(id) ?? [...cars.values()].find((x) => x.guestId === id);
      if (car && !car.exiting) {
        const p = (car.route === 'lane' ? laneRoute : streetW).sample(car.kin.s);
        return { x: p.x, y: p.y, z: p.z, yaw: car.heading, kind: 'car', zone: 'lane' };
      }
      return null;
    },
    headOf(id) {
      const g = guests.get(id);
      if (g) {
        const seated = g.goalKey.startsWith('seat:');
        return { x: g.walker.x, y: g.walker.y + (seated ? SEATED_HEAD_M : STANDING_HEAD_M), z: g.walker.z };
      }
      const car = cars.get(id) ?? [...cars.values()].find((x) => x.guestId === id);
      if (car?.driver) return { x: car.driver.x, y: car.driver.y + SEATED_HEAD_M + 0.1, z: car.driver.z };
      const s = staff.get(id as StaffId);
      return s ? { x: s.x, y: s.y + STANDING_HEAD_M, z: s.z } : null;
    },
    script,
    staffPlay(id, clip, face) {
      const w = staff.get(id);
      if (!w) return false;
      const ok = w.char.play(clip);
      if (face) w.char.setFace(face, 3);
      dirty = true;
      return ok;
    },
    highFive() {
      const a = staff.get(holderOf('kitchen'));
      const s = staff.get(holderOf('front'));
      if (!a || !s) return;
      const home = staffPlacement(spots, 'SPOT_counter_staff');
      // Anh walks over beside Son; both face each other and play high_five together
      const meet = { ...home, x: home.x - 1.3 };
      highFiveLeft = 4;
      a.setGoal({ ...meet, yaw: Math.PI / 2 }, 'idle');
      s.setGoal({ ...home, yaw: -Math.PI / 2 }, 'idle');
      a.slotKey = 'highfive';
      s.slotKey = 'highfive';
      a.onArrive = () => {
        a.onArrive = null;
        a.char.play('high_five');
        s.char.play('high_five');
        a.char.setFace('big_smile', 3);
        s.char.setFace('big_smile', 3);
      };
      dirty = true;
    },
    setInterior(on) {
      if (on === interior) return;
      interior = on;
      for (const p of passers) p.w.char.group.visible = !on;
      if (on) {
        for (const a of ambient.values()) a.inst?.release();
        ambient.clear();
      } else {
        // cars that kept their place in the traffic model come back on the road
        if (!reduced) for (const c of traffic.cars) ambient.set(c.id, { inst: fleet.acquire(fleet.modelsOf(c.model)[0]?.id ?? fleet.models[0].id), heading: 0 });
      }
      dirty = true;
    },
    setBridge(next) {
      bridge = next;
      for (const g of guests.values()) {
        g.walker.dispose();
        g.walker.char.dispose();
      }
      layers.reset();
      guests.clear();
      for (const c of cars.values()) {
        c.proxy.removeFromParent();
        c.driver?.char.dispose();
        c.inst.release();
      }
      cars.clear();
      for (const b of balkers) b.inst.release();
      balkers.length = 0;
      mood.clear();
      snapshot = null;
      applied = null;
      firstSnapshot = true;
      staffHold.set('anh', 0);
      staffHold.set('son', 0);
      highFiveLeft = 0;
      scripted = false;
      scriptWalk = null;
      homeHidden = false;
      faceLeft = 0;
      for (const w of staff.values()) w.char.group.visible = true;
      for (const [id, w] of staff) {
        w.slotKey = '';
        staffStep.set(id, null);
      }
      dirty = true;
    },
    highlight(id) {
      highlighted = id;
      ring.visible = false;
      dirty = true;
    },
    lod: kit.lod,
    setCastShadows(on) {
      shadowsOn = on;
      blobs.setEnabled(!on || someBlobs);
      if (on) {
        for (const m of suppressedCasters) m.castShadow = true;
        suppressedCasters.length = 0;
        return;
      }
      root.traverse((o) => {
        const m = o as Mesh;
        if (m.isMesh && m.castShadow) {
          m.castShadow = false;
          suppressedCasters.push(m);
        }
      });
    },
    setQuality(q) {
      quality = q;
      layers.setEnabled(q.tier !== 'saver');
      traffic.setCap(q.ambientCars);
      dirty = true;
    },
    setReduced(r) {
      reduced = r;
      layers.setReduced(r);
      dirty = true;
    },
    setNight(amount) {
      fleet.setNight(amount);
      dirty = true;
    },
    stats() {
      const characters = countCharacters();
      return {
        characters,
        vehicles: fleet.active,
        guests: guests.size,
        passers: passers.length,
        ambientCars: traffic.cars.length,
        drawCallsEstimate: characters + 5,
        nav: guestNav.kind,
      };
    },
    dispose() {
      for (const w of staff.values()) w.char.dispose();
      for (const g of guests.values()) g.walker.char.dispose();
      for (const p of passers) p.w.char.dispose();
      for (const c of cars.values()) c.driver?.char.dispose();
      for (const c of cars.values()) c.proxy.removeFromParent();
      proxies.dispose();
      blobs.dispose();
      guestNav.dispose();
      staffNav.dispose();
      freeNav?.dispose();
      fleet.dispose();
      layers.dispose();
      kit.dispose();
      ring.geometry.dispose();
      (ring.material as MeshBasicMaterial).dispose();
      root.removeFromParent();
    },
  };
}

export type { CharacterKit, Fleet };
export { counterQueuePlacement };
