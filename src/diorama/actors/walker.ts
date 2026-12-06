// A walker joins a Character (visuals) with a navigation agent (movement): it walks to a placement, turns to face it,
// then plays the clip it was given for standing there. Reduced motion places it at once.
import type { Character } from './character.ts';
import type { Nav, NavAgent } from './crowd.ts';
import type { Placement } from './slots.ts';

const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export interface WalkerOptions {
  speed: number;
  /** Clip while walking. */
  walkClip?: string;
  /** Distance at which the walk counts as arrived (the rest is a short settle onto the exact spot). */
  arriveRadius?: number;
}

export class Walker {
  readonly char: Character;
  x: number;
  y: number;
  z: number;
  yaw: number;
  goal: Placement | null = null;
  /** Clip to play when standing at the goal. */
  idleClip = 'idle';
  walkClip: string;
  private agent: NavAgent | null = null;
  private readonly nav: Nav;
  /** Routes a free walk (sidewalks, crosswalks, round the lot) instead of `nav`; set by the owner. */
  freeNav: Nav | null = null;
  private readonly speed: number;
  private readonly arriveRadius: number;
  private settle = 0;
  private arrived = true;
  onArrive: (() => void) | null = null;
  /** Free-form key the owner uses to detect a changed goal. */
  slotKey = '';

  constructor(char: Character, nav: Nav, at: Placement, opts: WalkerOptions) {
    this.char = char;
    this.nav = nav;
    this.speed = opts.speed;
    this.walkClip = opts.walkClip ?? 'walk';
    this.arriveRadius = opts.arriveRadius ?? 0.3;
    this.x = at.x;
    this.y = at.y;
    this.z = at.z;
    this.yaw = at.yaw;
    this.apply();
  }

  get walking(): boolean {
    return !this.arrived;
  }

  /** Sets a new goal. With `instant` the walker appears there. */
  setGoal(goal: Placement, idleClip: string, instant = false): void {
    this.goal = goal;
    this.idleClip = idleClip;
    this.char.setIdleClip(idleClip);
    this.agent?.remove();
    this.agent = null;
    if (instant) {
      this.x = goal.x;
      this.y = goal.y;
      this.z = goal.z;
      this.yaw = goal.yaw;
      this.arrived = true;
      this.settle = 0;
      this.char.play(idleClip);
      this.apply();
      return;
    }
    this.arrived = false;
    this.settle = 0;
    if (Math.hypot(goal.x - this.x, goal.z - this.z) < this.arriveRadius) {
      this.finish();
      return;
    }
    this.agent = (goal.free && this.freeNav ? this.freeNav : this.nav).addAgent(this.x, this.y, this.z, this.speed);
    this.agent.moveTo(goal.x, goal.z);
    this.char.play(this.walkClip, { speed: 1 });
  }

  /** Changes what the walker does at its goal without moving it. */
  setIdleClip(clip: string): void {
    this.idleClip = clip;
    this.char.setIdleClip(clip);
    if (this.arrived) this.char.play(clip);
  }

  private finish(): void {
    this.agent?.remove();
    this.agent = null;
    this.arrived = true;
    this.settle = this.goal ? 0.25 : 0;
    this.char.play(this.idleClip);
    this.onArrive?.();
  }

  update(dt: number, reduced: boolean): void {
    if (this.agent) {
      this.x = this.agent.x;
      this.y = this.agent.y;
      this.z = this.agent.z;
      if (Number.isFinite(this.agent.heading) && this.agent.speed > 0.1) {
        this.yaw += wrapAngle(this.agent.heading - this.yaw) * Math.min(1, dt * 10);
        this.char.play(this.walkClip, { speed: Math.min(2, Math.max(0.6, this.agent.speed / 1.6)) });
      }
      if (this.goal && this.agent.arrived(this.arriveRadius)) this.finish();
    } else if (this.settle > 0 && this.goal) {
      const k = Math.min(1, dt / this.settle);
      this.x += (this.goal.x - this.x) * k;
      this.y += (this.goal.y - this.y) * k;
      this.z += (this.goal.z - this.z) * k;
      this.yaw += wrapAngle(this.goal.yaw - this.yaw) * Math.min(1, dt * 10);
      this.settle -= dt;
      if (this.settle <= 0) {
        this.x = this.goal.x;
        this.y = this.goal.y;
        this.z = this.goal.z;
      }
    } else if (this.goal && this.arrived) {
      this.yaw += wrapAngle(this.goal.yaw - this.yaw) * Math.min(1, dt * 10);
    }
    this.char.update(dt, reduced);
    this.apply();
  }

  private apply(): void {
    this.char.group.position.set(this.x, this.y, this.z);
    this.char.group.rotation.y = this.yaw;
  }

  dispose(): void {
    this.agent?.remove();
    this.agent = null;
  }
}
