// Plays the closing beat (v6.1 2.2) with the actors, the shop lights, the porch light and the camera. The timing is closingBeat.ts
// (pure); this file only turns its phases into calls. The camera never zooms in on the hug or the kiss.
import type { Object3D } from 'three';
import type { SimEvent, StaffId } from '../sim/types.ts';
import type { ActorSystem } from './actors/index.ts';
import type { EmoteKind } from './feedback/emotes.ts';
import { createClosingBeat, SHOT_HALF_H, SHOT_RATE, shotFor, type BeatPhase, type BeatShot, type ClosingBeat } from './closingBeat.ts';

export const WALK_PATH = 'PATH_walk_home';
/** Walking pace of the pair along the path, m/s, and the gap between them (v6.1 2.2 step 6). */
export const WALK_SPEED = 2.6;
export const WALK_APART_M = 0.45;
const LIGHTS_FADE_SEC = 1.5;
/** Metres the shots aim north of the pair's ground midpoint (their bodies are above the ground point on screen). */
const BODY_AIM_NORTH_M = 1.0;

export interface ClosingDeps {
  actors(): ActorSystem | null;
  /** Shop lights 0..1 and the lanterns' own dimmer (the glow nodes fade by intensity, never removed). */
  setLights(level: number): void;
  node(name: string): Object3D | null;
  reduced(): boolean;
  emote(id: StaffId, kind: EmoteKind, ms: number): void;
  /** The overview camera (not used while a character is followed): scripted shots glide, cut and hand the player's own view back. */
  camera: {
    glide(x: number, z: number, halfHeightM: number, rate: number): void;
    cut(x: number, z: number, halfHeightM: number): void;
    /** Remembers the player's view before the first shot. */
    save(): void;
    /** Puts the remembered view back (a cut) and ends the scripted shot. */
    restore(): void;
  };
  followed(): boolean;
  /** A phase started (the host adds the log line, sets the speed, shows the fade and the card). */
  onPhase(phase: BeatPhase, info: { skipped: boolean; reduced: boolean; speaker: StaffId }): void;
}

export interface ClosingDirector {
  onEvents(events: readonly SimEvent[]): void;
  update(dtSec: number): void;
  skip(): void;
  /** Back to the ordinary shop (a new day): lights, porch light and staff come back. */
  reset(): void;
  readonly phase: BeatPhase;
  readonly active: boolean;
  /** Debug and tests: the beat's own numbers. */
  state(): { phase: BeatPhase; total: number; skipped: boolean; reduced: boolean; lights: number; porch: boolean; path: number; seen: BeatPhase[]; minLights: number };
}

export function createClosingDirector(d: ClosingDeps): ClosingDirector {
  let beat: ClosingBeat | null = null;
  let speaker: StaffId = 'son';
  let arrived = false;
  let fraction = 0;
  let lights = 1;
  let fade: { from: number; t: number } | null = null;
  let porch = false;
  let shot: BeatShot | null = null;
  let lastMid: { x: number; z: number } | null = null;
  let totalAtCard = 0;
  let pendingStart = false;
  /** The last phase entered; 'card' stays until `reset` so the host (and tests) can see that the beat finished. */
  let last: BeatPhase = 'off';
  /** Every phase entered since the beat began (tests assert the order; sampling would miss short phases). */
  let seen: BeatPhase[] = [];
  let minLights = 1;

  const setLights = (v: number) => {
    lights = v;
    minLights = Math.min(minLights, v);
    d.setLights(v);
  };
  const setPorch = (on: boolean) => {
    porch = on;
    const n = d.node('SM_glow_home');
    if (n) n.visible = on;
  };

  /** The camera aim for the current shot, from where the pair (or the casita) is. */
  const aim = (kind: BeatShot['kind']): { x: number; z: number } | null => {
    const a = d.actors();
    if (kind === 'casita') {
      const p = a?.script.pathPoint(WALK_PATH, 1);
      return p ? { x: p.x, z: p.z } : lastMid;
    }
    const m = a?.script.midpoint();
    // the ground point sits below the bodies on screen: aim a little north so the pair is centred, not hugging the top
    if (m) lastMid = { x: m.x, z: m.z - BODY_AIM_NORTH_M };
    return lastMid;
  };
  const halfOf = (kind: BeatShot['kind']): number => (kind === 'close' ? SHOT_HALF_H.close : kind === 'follow' ? SHOT_HALF_H.follow : kind === 'shop' ? SHOT_HALF_H.shop : SHOT_HALF_H.casita);
  const startShot = (phase: BeatPhase) => {
    if (d.followed()) return; // a played character has the follow camera already
    const next = shotFor(phase, d.reduced());
    if (!next) return;
    shot = next;
    if (next.kind === 'restore') {
      shot = null;
      d.camera.restore();
      return;
    }
    const at = aim(next.kind);
    if (!at) return;
    if (next.cut) d.camera.cut(at.x, at.z, halfOf(next.kind));
    else d.camera.glide(at.x, at.z, halfOf(next.kind), next.kind === 'close' ? SHOT_RATE.close : SHOT_RATE.follow);
  };

  const enter = (phase: BeatPhase) => {
    last = phase;
    seen.push(phase);
    const a = d.actors();
    const reduced = d.reduced();
    d.onPhase(phase, { skipped: beat?.skipped ?? false, reduced, speaker });
    startShot(phase);
    if (!a) return;
    const other: StaffId = speaker === 'anh' ? 'son' : 'anh';
    switch (phase) {
      case 'gather':
        setLights(1); // the after-hours light stays on until they switch it off
        a.script.begin();
        a.script.gather(() => {
          arrived = true;
        });
        break;
      case 'hug':
        a.script.play('anh', 'hug', 'smile');
        a.script.play('son', 'hug', 'smile');
        d.emote('anh', 'heart', 1800);
        d.emote('son', 'heart', 1800);
        break;
      case 'kiss':
        a.script.play(speaker, 'cheek_kiss', 'smile');
        a.script.play(other, 'idle', 'big_smile');
        d.emote(speaker, 'heart', 1400);
        break;
      case 'lights':
        if (reduced) {
          setLights(0);
          a.script.hide(true); // cut: the dark shop from outside
        } else fade = { from: lights, t: 0 };
        break;
      case 'walk':
        a.script.walkPath(WALK_PATH, {
          apart: WALK_APART_M,
          speed: WALK_SPEED,
          progress: (f) => {
            fraction = f;
          },
          done: () => {
            fraction = 1;
          },
        });
        break;
      case 'porch':
        // cut: the casita with its porch light on, the pair on the porch
        setPorch(true);
        a.script.placeAtEnd(WALK_PATH);
        a.script.hide(false);
        break;
      case 'fade':
        setPorch(true);
        break;
      case 'card':
        setLights(0);
        setPorch(true);
        a.script.hide(true);
        a.script.end();
        totalAtCard = beat?.total ?? 0;
        beat = null;
        break;
      default:
        break;
    }
  };

  const run = (phases: BeatPhase[]) => {
    for (const p of phases) enter(p);
  };

  return {
    get phase() {
      return last;
    },
    get active() {
      return last !== 'off' && last !== 'card';
    },
    onEvents(events) {
      for (const e of events) {
        if (e.type === 'couple_moment' && e.kind === 'closing') speaker = e.speaker;
        if (e.type === 'couple_reply' && e.kind === 'closing' && e.accept && !beat) pendingStart = true;
      }
      if (pendingStart && !beat) {
        pendingStart = false;
        beat = createClosingBeat(d.reduced());
        if (!d.followed()) d.camera.save();
        shot = null;
        lastMid = null;
        arrived = false;
        fraction = 0;
        seen = [];
        minLights = 1;
        run(beat.start());
      }
    },
    update(dt) {
      if (!beat) return;
      if (fade) {
        fade.t += dt;
        setLights(Math.max(0, fade.from * (1 - fade.t / LIGHTS_FADE_SEC)));
        if (fade.t >= LIGHTS_FADE_SEC) {
          setLights(0);
          fade = null;
        }
      }
      // the overview camera keeps gliding after the pair (a played character has the follow camera already; reduced motion holds its cuts)
      if (shot && !shot.cut && !d.followed()) {
        const at = aim(shot.kind);
        if (at) d.camera.glide(at.x, at.z, halfOf(shot.kind), shot.kind === 'close' ? SHOT_RATE.close : SHOT_RATE.follow);
      }
      run(beat.update(dt, { arrived, pathFraction: fraction }));
    },
    skip() {
      if (!beat) return;
      run(beat.skip());
    },
    reset() {
      if (last !== 'off') d.camera.restore();
      shot = null;
      beat = null;
      last = 'off';
      seen = [];
      minLights = 1;
      fade = null;
      pendingStart = false;
      setLights(1);
      setPorch(false);
      const a = d.actors();
      if (a?.script.active) a.script.end();
      a?.script.hide(false);
    },
    state() {
      return { phase: last, total: beat?.total ?? totalAtCard,  skipped: beat?.skipped ?? false, reduced: beat?.reduced ?? d.reduced(), lights, porch, path: fraction, seen: [...seen], minLights: Math.min(minLights, lights) };
    },
  };
}
