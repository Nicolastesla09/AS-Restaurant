// Characters: the shared chibi rig, one merged skinned mesh per character (one draw call), palette swaps, face swaps,
// one AnimationMixer per visible character with clips shared from anims.glb (plan 4.2, 4.4, 8.5).
import {
  AnimationAction,
  AnimationClip,
  AnimationMixer,
  Bone,
  Frustum,
  Group,
  LinearFilter,
  LoopOnce,
  LoopRepeat,
  Quaternion,
  Vector3,
  Matrix4,
  Mesh,
  MeshToonMaterial,
  Object3D,
  Skeleton,
  SkinnedMesh,
  Sphere,
  SRGBColorSpace,
  Texture,
  type BufferGeometry,
  type Material,
} from 'three';
import { createGlbLoader } from '../meshopt.ts';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { ToonFactory } from '../materials/toon.ts';
import type { VisualRng } from '../visualRng.ts';
import { applyRemap, buildRemap, faceUv, lookChannels, type CharacterLook, type CharLayout } from './palette.ts';

/**
 * Uniform exaggeration of every character (plan 2.4 allows it): at the default phone framing a 1.2 m chibi is only
 * about 10 px tall, so people are scaled up together. Props already follow the 1.5x rule, so the ratio stays friendly.
 */
export const ACTOR_SCALE = 1.5;

export type FaceState = 'neutral' | 'smile' | 'big_smile' | 'focus' | 'surprised' | 'tired' | 'blink' | 'talk';

/** Props that appear in the hands while a clip plays: [prop, hand]. */
export const CLIP_PROPS: Record<string, Array<[string, 'R' | 'L']>> = {
  walk_carry_tray: [['tray', 'R']],
  flip_grill: [['spatula', 'R']],
  stir: [['spatula', 'R']],
  pack_bag: [['bag', 'R']],
  hand_off: [['bag', 'R']],
  pour_coffee: [['cup', 'R']],
  eat_chopsticks: [['bowl', 'L'], ['chopsticks', 'R']],
  eat_hand: [['baguette', 'R']],
  drink: [['cup', 'R']],
  check_phone: [['phone', 'R']],
  wipe_table: [['rag', 'R']],
  ring_bell: [['bell', 'R']],
  cheers_cup: [['glass_beer', 'R']],
  show_id: [['id_card', 'R']],
  ladle_soup: [['ladle', 'R']],
  fry_basket: [['basket', 'R']],
};

/** Clips that play once and then hand control back to the idle clip. */
export const ONE_SHOT = new Set(['lift_lid', 'hand_off', 'ring_bell', 'wave', 'bow', 'nod', 'cheer', 'high_five', 'take_payment', 'wipe_brow', 'laugh', 'pat_shoulder', 'cheers_cup', 'hug', 'cheek_kiss', 'show_id']);

/**
 * What the characters need to know about the camera to skip work nobody sees (set once per frame by the renderer): a character
 * outside the view is neither drawn nor animated, a small one far from the camera animates at a lower rate.
 */
export interface CharacterLod {
  frustum: Frustum | null;
  /** Pixels per metre at a world point, or null when unknown (everyone counts as near). */
  pxPerMetre: ((x: number, y: number, z: number) => number) | null;
  /** Camera position, for things that are drawn only near the viewer (the bánh mì board). */
  viewer: { x: number; y: number; z: number } | null;
}

/** Height of a character in metres (the chibi rig at ACTOR_SCALE), used to turn pixels per metre into pixels. */
const CHAR_HEIGHT_M = 2;
/** Characters are tested as a sphere this big (props and long shadows included). */
const CULL_RADIUS_M = 2.4;
const cullSphere = new Sphere();

export interface CharacterKit {
  readonly layout: CharLayout;
  /** Shared view state for culling and animation levels of detail. */
  readonly lod: CharacterLod;
  readonly clips: ReadonlyMap<string, AnimationClip>;
  spawn(look: CharacterLook, id: string, rng: VisualRng): Character;
  /** Triangles of the parts a look uses (for the budget report). */
  trianglesOf(look: CharacterLook): number;
  dispose(): void;
}

interface PropProto {
  mesh: Mesh;
  attach: Partial<Record<'R' | 'L' | 'H', { socket: string; pos: [number, number, number]; quat: [number, number, number, number]; scale: number }>>;
}

const triCount = (g: BufferGeometry) => (g.index ? g.index.count : (g.attributes.position?.count ?? 0)) / 3;

export async function loadCharacterKit(baseUrl: string, factory: ToonFactory, signal?: AbortSignal): Promise<CharacterKit> {
  const loader = await createGlbLoader();
  const [base, anims, layoutRes] = await Promise.all([
    loader.load(baseUrl, 'chars_base.glb'),
    loader.load(baseUrl, 'anims.glb'),
    fetch(`${baseUrl}chars_layout.json`, { signal }),
  ]);
  if (!layoutRes.ok) throw new Error(`chars_layout.json: HTTP ${layoutRes.status}`);
  const layout = (await layoutRes.json()) as CharLayout;

  const parts = new Map<string, SkinnedMesh>();
  const props = new Map<string, PropProto>();
  let rootBone: Bone | null = null;
  base.scene.traverse((o) => {
    const sm = o as SkinnedMesh;
    if (sm.isSkinnedMesh && o.name.startsWith('SK_')) parts.set(o.name, sm);
    if ((o as Bone).isBone && o.name === 'root' && !rootBone) rootBone = o as Bone;
    if (o.name.startsWith('SM_prop_') && (o as Mesh).isMesh) {
      const raw = o.userData?.attach;
      const attach = typeof raw === 'string' ? JSON.parse(raw) : raw;
      if (attach) props.set(o.name.slice('SM_prop_'.length), { mesh: o as Mesh, attach });
    }
  });
  const body = parts.get('SK_body');
  if (!body || !rootBone) throw new Error('chars_base.glb lacks SK_body or the root bone');
  const skeleton0 = body.skeleton;
  const root0: Bone = rootBone;

  // One toon material for every character: the atlas, nearest-ish sampling, alpha-tested face.
  const srcMap = ((body.material as Material & { map?: Texture | null }).map ?? null) as Texture | null;
  const atlas = srcMap;
  if (atlas) {
    atlas.colorSpace = SRGBColorSpace;
    atlas.magFilter = LinearFilter;
    atlas.minFilter = LinearFilter;
    atlas.generateMipmaps = false;
    atlas.needsUpdate = true;
  }
  const material = new MeshToonMaterial({ map: atlas, gradientMap: factory.gradientMap, alphaTest: 0.5 });
  material.name = 'M_char';

  const clips = new Map<string, AnimationClip>();
  for (const clip of anims.animations) clips.set(clip.name, clip);

  const partNames = (look: CharacterLook): string[] => {
    const names = ['SK_body', 'SK_face', `SK_hair_${look.hair.style}`, `SK_top_${look.top.style}`, `SK_bottom_${look.bottom.style}`];
    // Son's curls come in three parts (v6 9): the hat-safe base plus crown and fringe curls that a hat hides (see Character.setHat)
    if (look.hair.style === 'curly_short') names.push('SK_hair_curly_short_top', 'SK_hair_curly_short_fringe');
    for (const a of look.acc ?? []) names.push(`SK_acc_${a.name}`);
    if (look.apron) names.push(`SK_apron_${look.apron.kind}`);
    return names;
  };

  const lod: CharacterLod = { frustum: null, pxPerMetre: null, viewer: null };
  const kit: CharacterKit = {
    layout,
    lod,
    clips,
    trianglesOf(look) {
      return partNames(look).reduce((n, name) => n + (parts.get(name) ? triCount(parts.get(name)!.geometry) : 0), 0);
    },
    spawn(look, id, rng) {
      const names = partNames(look);
      const meshes = names.map((n) => {
        const p = parts.get(n);
        if (!p) throw new Error(`chars_base.glb lacks ${n}`);
        return p;
      });
      // Geometry: merge into one buffer, remember the vertex ranges so palette and face swaps touch only their own vertices.
      const ranges: Array<[number, number]> = [];
      let at = 0;
      for (const m of meshes) {
        const c = m.geometry.attributes.position.count;
        ranges.push([at, at + c]);
        at += c;
      }
      const merged = mergeGeometries(meshes.map((m) => m.geometry.clone()), false);
      if (!merged) throw new Error('character parts could not be merged');
      const uv = merged.attributes.uv;
      const remap = buildRemap(layout, lookChannels(look));
      applyRemap(uv, 0, at, remap, layout);
      // face vertices keep a pristine copy of their neutral UVs
      const [f0, f1] = ranges[1];
      const faceBase = new Float32Array((f1 - f0) * 2);
      for (let i = f0; i < f1; i++) {
        faceBase[(i - f0) * 2] = uv.getX(i);
        faceBase[(i - f0) * 2 + 1] = uv.getY(i);
      }
      // Skeleton: clone the bone hierarchy, keep the bind data of the original.
      const rootBone = root0.clone(true);
      const bones = skeleton0.bones.map((b) => rootBone.getObjectByName(b.name) as Bone);
      const skeleton = new Skeleton(bones, skeleton0.boneInverses.map((m: Matrix4) => m.clone()));
      const mesh = new SkinnedMesh(merged, material);
      mesh.name = `char:${id}`;
      mesh.frustumCulled = false;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      const group = new Group();
      group.name = `actor:${id}`;
      group.add(rootBone, mesh);
      mesh.bind(skeleton, body.bindMatrix);
      const sc = look.scale ?? 1;
      const w = look.wide ?? 1;
      group.scale.set(sc * w * ACTOR_SCALE, sc * ACTOR_SCALE, sc * w * ACTOR_SCALE);
      const rangeOf = (n: string): [number, number] | undefined => {
        const i = names.indexOf(n);
        return i < 0 ? undefined : ranges[i];
      };
      const curls = { crown: rangeOf('SK_hair_curly_short_top'), fringe: rangeOf('SK_hair_curly_short_fringe') };
      return new Character({ id, group, mesh, rootBone, uv, f0, f1, faceBase, layout, clips, props, rng: rng.fork(`char:${id}`), geometry: merged, lod, hatFit: look.hatFit, curls });
    },
    dispose() {
      material.dispose();
      for (const p of parts.values()) p.geometry.dispose();
      for (const p of props.values()) p.mesh.geometry.dispose();
    },
  };
  return kit;
}

type UvAttr = { getX(i: number): number; getY(i: number): number; setXY(i: number, x: number, y: number): unknown; needsUpdate: boolean };

interface CharacterParts {
  id: string;
  group: Group;
  mesh: SkinnedMesh;
  rootBone: Bone;
  uv: UvAttr;
  f0: number;
  f1: number;
  faceBase: Float32Array;
  layout: CharLayout;
  clips: ReadonlyMap<string, AnimationClip>;
  props: ReadonlyMap<string, PropProto>;
  rng: VisualRng;
  geometry: BufferGeometry;
  lod: CharacterLod;
  /** Per-look hat fit (v6 9): the hats are scaled and lifted a little so they sit on the look's hair. */
  hatFit?: HatFits;
  /** Vertex ranges of the curls a hat hides (Sơn): the crown under any hat, the fringe under the front cap. */
  curls?: { crown?: [number, number]; fringe?: [number, number] };
}

/** How a hat is adjusted for one look: `scale` about the hat's own base centre, then `lift` metres up. Read from the look. */
export interface HatFit {
  scale: number;
  lift: number;
}

/** A look's fits: the default for every hat, and an optional fit per hat prop (a head-hugging cap needs more room than a toque). */
export type HatFits = HatFit & { [hat: string]: HatFit | number };

/** The fit that applies to one hat of a look. */
export function hatFitOf(fits: HatFits | undefined, kind: string): HatFit | undefined {
  if (!fits) return undefined;
  const own = fits[kind];
  return own && typeof own === 'object' ? own : { scale: fits.scale, lift: fits.lift };
}

/**
 * The hat's attach transform with a fit applied. The mesh maps a geometry point v to pos + quat * (scale * v), so scaling by s
 * about the geometry point `base` and lifting by `lift` along the geometry's up axis (+Y in glTF) is a change of pos and
 * scale only. Pure; the identity when there is no fit.
 */
export function fitHat(a: { pos: [number, number, number]; quat: [number, number, number, number]; scale: number }, base: { x: number; y: number; z: number }, fit?: HatFit): { pos: [number, number, number]; quat: [number, number, number, number]; scale: number } {
  if (!fit || (fit.scale === 1 && fit.lift === 0)) return a;
  const q = new Quaternion(...a.quat);
  // new origin of the geometry: pos + q * (scale * (1 - s) * base + lift up)
  const off = new Vector3(base.x, base.y, base.z).multiplyScalar(a.scale * (1 - fit.scale)).add(new Vector3(0, fit.lift, 0)).applyQuaternion(q);
  return { pos: [a.pos[0] + off.x, a.pos[1] + off.y, a.pos[2] + off.z], quat: a.quat, scale: a.scale * fit.scale };
}

export class Character {
  readonly mixer: AnimationMixer;
  private action: AnimationAction | null = null;
  clip = '';
  private face: FaceState = 'neutral';
  private baseFace: FaceState = 'neutral';
  private faceUntil = 0;
  private blinkAt: number;
  private blinkEnd = 0;
  private clock = 0;
  private readonly held = new Map<string, Object3D>();
  private idleClip = 'idle';

  readonly id: string;
  readonly group: Group;
  readonly mesh: SkinnedMesh;
  private readonly rootBone: Bone;
  private readonly uv: UvAttr;
  private readonly f0: number;
  private readonly f1: number;
  private readonly faceBase: Float32Array;
  private readonly layout: CharLayout;
  private readonly clips: ReadonlyMap<string, AnimationClip>;
  private readonly props: ReadonlyMap<string, PropProto>;
  private readonly rng: VisualRng;
  private readonly geometry: BufferGeometry;
  private readonly lod: CharacterLod;
  private lodTick: number;
  private lodAcc = 0;
  private hatKind: string | null = null;
  private hatNode: Mesh | null = null;
  private readonly hatFit: HatFits | undefined;
  private readonly curlHides: Array<{ range: [number, number]; orig: Float32Array; centre: [number, number, number]; hidden: boolean; underHats: (kind: string) => boolean }> = [];

  constructor(parts: CharacterParts) {
    this.id = parts.id;
    const pos = parts.geometry.attributes.position;
    const addHide = (range: [number, number] | undefined, underHats: (kind: string) => boolean) => {
      if (!range) return;
      const orig = new Float32Array((range[1] - range[0]) * 3);
      const centre: [number, number, number] = [0, 0, 0];
      for (let i = range[0]; i < range[1]; i++) {
        const o = (i - range[0]) * 3;
        orig[o] = pos.getX(i);
        orig[o + 1] = pos.getY(i);
        orig[o + 2] = pos.getZ(i);
        centre[0] += orig[o];
        centre[1] += orig[o + 1];
        centre[2] += orig[o + 2];
      }
      const n = Math.max(1, range[1] - range[0]);
      this.curlHides.push({ range, orig, centre: [centre[0] / n, centre[1] / n, centre[2] / n], hidden: false, underHats });
    };
    addHide(parts.curls?.crown, () => true);
    addHide(parts.curls?.fringe, (k) => k === 'cap_front');
    this.hatFit = parts.hatFit;
    this.group = parts.group;
    this.mesh = parts.mesh;
    this.rootBone = parts.rootBone;
    this.uv = parts.uv;
    this.f0 = parts.f0;
    this.f1 = parts.f1;
    this.faceBase = parts.faceBase;
    this.layout = parts.layout;
    this.clips = parts.clips;
    this.props = parts.props;
    this.rng = parts.rng;
    this.geometry = parts.geometry;
    this.lod = parts.lod;
    this.lodTick = Math.floor(parts.rng.range(0, 6)); // spread the reduced-rate characters over different frames
    const { group, layout, rng } = parts;
    this.mixer = new AnimationMixer(group);
    this.blinkAt = rng.range(...layout.faces.blinkSec);
  }

  /** Plays a clip with a short cross-fade. One-shot clips return to the idle clip (or `then`) when they finish. */
  play(name: string, opts: { fade?: number; speed?: number; then?: string } = {}): boolean {
    const clip = this.clips.get(name);
    if (!clip) return false;
    if (name === this.clip && !ONE_SHOT.has(name)) {
      if (opts.speed !== undefined && this.action) this.action.timeScale = opts.speed;
      return true;
    }
    const next = this.mixer.clipAction(clip);
    const once = ONE_SHOT.has(name);
    next.reset();
    next.setLoop(once ? LoopOnce : LoopRepeat, once ? 1 : Infinity);
    next.clampWhenFinished = once;
    next.timeScale = opts.speed ?? 1;
    // desynchronise looping clips so a crowd does not move in unison
    if (!once) next.time = this.rng.range(0, clip.duration);
    const fade = opts.fade ?? 0.18;
    if (this.action && this.action !== next) {
      next.crossFadeFrom(this.action, fade, false);
    }
    next.play();
    this.action = next;
    this.clip = name;
    this.syncProps(name);
    if (once) {
      const after = opts.then ?? this.idleClip;
      const onFinished = (e: { action: AnimationAction }) => {
        if (e.action !== next) return;
        this.mixer.removeEventListener('finished', onFinished as never);
        if (this.clip === name) this.play(after);
      };
      this.mixer.addEventListener('finished', onFinished as never);
    }
    return true;
  }

  /** The clip a one-shot falls back to (what the actor is "doing" in the background). */
  setIdleClip(name: string): void {
    this.idleClip = name;
  }

  private syncProps(clipName: string): void {
    const want = new Map((CLIP_PROPS[clipName] ?? []).map(([prop, hand]) => [`${prop}:${hand}`, [prop, hand] as [string, 'R' | 'L']]));
    for (const [key, node] of this.held) {
      if (!want.has(key)) {
        node.removeFromParent();
        this.held.delete(key);
      }
    }
    for (const [key, [prop, hand]] of want) {
      if (this.held.has(key)) continue;
      const proto = this.props.get(prop);
      if (!proto) continue;
      const a = proto.attach[hand];
      if (!a) continue;
      const socket = this.rootBone.getObjectByName(a.socket);
      if (!socket) continue;
      const m = new Mesh(proto.mesh.geometry, proto.mesh.material);
      m.name = `prop:${prop}`;
      m.position.set(...a.pos);
      m.quaternion.set(...a.quat);
      m.scale.setScalar(a.scale);
      m.castShadow = true;
      socket.add(m);
      this.held.set(key, m);
    }
  }

  /** Post hat on the head socket: `hat_cook`, `scarf_cook`, `cap_front` or none. */
  setHat(kind: string | null): void {
    if (kind === this.hatKind) return;
    this.hatKind = kind;
    this.hideCurls(kind);
    this.hatNode?.removeFromParent();
    this.hatNode = null;
    if (!kind) return;
    const proto = this.props.get(kind);
    const a = proto?.attach.H;
    const socket = a ? this.rootBone.getObjectByName(a.socket) : null;
    if (!proto || !a || !socket) return;
    const m = new Mesh(proto.mesh.geometry, proto.mesh.material);
    m.name = `hat:${kind}`;
    // the look's hat fit (Sơn's curls) moves and scales the hat about its own base; hats of looks without a fit are untouched
    const bb = proto.mesh.geometry.boundingBox ?? (proto.mesh.geometry.computeBoundingBox(), proto.mesh.geometry.boundingBox);
    const fitted = fitHat(a, bb ? { x: (bb.min.x + bb.max.x) / 2, y: bb.min.y, z: (bb.min.z + bb.max.z) / 2 } : { x: 0, y: 0, z: 0 }, hatFitOf(this.hatFit, kind));
    m.position.set(...fitted.pos);
    m.quaternion.set(...fitted.quat);
    m.scale.setScalar(fitted.scale);
    m.castShadow = false; // a hat's shadow is lost in the head's own; one fewer pass per hat keeps the draw-call budget
    socket.add(m);
    this.hatNode = m;
  }

  /** Curls that would poke through a hat are collapsed into the head (inside the skull, rigid with the head bone); back when it comes off. */
  private hideCurls(kind: string | null): void {
    const pos = this.geometry.attributes.position;
    let changed = false;
    for (const h of this.curlHides) {
      const want = kind !== null && h.underHats(kind);
      if (want === h.hidden) continue;
      h.hidden = want;
      changed = true;
      for (let i = h.range[0]; i < h.range[1]; i++) {
        const o = (i - h.range[0]) * 3;
        if (want) pos.setXYZ(i, h.centre[0], h.centre[1], h.centre[2]);
        else pos.setXYZ(i, h.orig[o], h.orig[o + 1], h.orig[o + 2]);
      }
    }
    if (changed) pos.needsUpdate = true;
  }

  get hat(): string | null {
    return this.hatKind;
  }

  /** Face state; `forSec` > 0 returns to the base state afterwards. */
  setFace(state: FaceState, forSec = 0): void {
    if (forSec > 0) {
      this.faceUntil = this.clock + forSec;
      this.writeFace(state);
    } else {
      this.baseFace = state;
      this.faceUntil = 0;
      this.writeFace(state);
    }
  }

  private writeFace(state: FaceState): void {
    if (state === this.face) return;
    this.face = state;
    for (let i = this.f0; i < this.f1; i++) {
      const k = (i - this.f0) * 2;
      const [u, v] = faceUv(this.layout, state, this.faceBase[k], this.faceBase[k + 1]);
      this.uv.setXY(i, u, v);
    }
    this.uv.needsUpdate = true;
  }

  get faceState(): FaceState {
    return this.face;
  }

  /** Advances animation and the blink timer. With `reduced` the pose is held and blinking stops (no continuous motion). */
  update(dt: number, reduced = false): void {
    this.clock += dt;
    if (reduced) {
      this.mixer.update(0);
      return;
    }
    // out of the camera's view: not drawn, not animated; small on screen: animated every 2nd or 3rd frame with the time that passed
    let stride = 1;
    const lod = this.lod;
    if (lod.frustum) {
      const p = this.group.position;
      cullSphere.center.set(p.x, p.y + CHAR_HEIGHT_M / 2, p.z);
      cullSphere.radius = CULL_RADIUS_M;
      const inView = lod.frustum.intersectsSphere(cullSphere);
      if (this.group.visible !== inView) this.group.visible = inView;
      if (!inView) {
        this.lodAcc = 0;
        return;
      }
      if (lod.pxPerMetre) {
        const px = lod.pxPerMetre(p.x, p.y, p.z) * CHAR_HEIGHT_M;
        stride = px < 18 ? 3 : px < 34 ? 2 : 1;
      }
    } else if (!this.group.visible) this.group.visible = true;
    this.lodAcc += dt;
    if (stride > 1 && ++this.lodTick % stride !== 0) return;
    const step = this.lodAcc;
    this.lodAcc = 0;
    this.mixer.update(step);
    if (this.faceUntil && this.clock >= this.faceUntil) {
      this.faceUntil = 0;
      this.writeFace(this.baseFace);
    }
    if (!this.faceUntil) {
      if (this.blinkEnd && this.clock >= this.blinkEnd) {
        this.blinkEnd = 0;
        this.writeFace(this.baseFace);
      } else if (!this.blinkEnd && this.clock >= this.blinkAt) {
        this.blinkEnd = this.clock + 0.12;
        this.blinkAt = this.clock + this.rng.range(...this.layout.faces.blinkSec);
        if (this.baseFace !== 'tired') this.writeFace('blink');
      }
    }
  }

  dispose(): void {
    this.mixer.stopAllAction();
    for (const n of this.held.values()) n.removeFromParent();
    this.held.clear();
    this.mesh.skeleton.dispose();
    this.geometry.dispose();
    this.group.removeFromParent();
  }
}
