import type { PetInteractionEvent } from '../petInteraction';

export type Action = 'pet' | 'ball' | 'sleep';
export type Pose = 'idle' | Action;
type Side = 'left' | 'right';
export interface Request { session: number; request: number; pose: Pose }
export interface Reply { session: number; revision: number; pose: Pose; contact?: Side }

export function nextPose(current: Pose, requested: Pose): Pose {
  return current === requested ? 'idle' : requested;
}

export function interaction(pose: Pose): PetInteractionEvent {
  if (pose === 'pet') return { kind: 'pet', zone: 'head' };
  if (pose === 'ball') return { kind: 'yarn', active: true };
  return { kind: 'emotion', emotion: pose === 'sleep' ? 'sleep' : 'wake', source: 'desktop' };
}

export interface BallFrame {
  x: number; // -1 and +1 are the left and right contact points
  lift: number;
  left: number;
  right: number;
  contact?: Side;
}

// Only the active cat's render loop advances the ball. Pin every reversal to
// its contact point for one rendered frame, even on a slow display.
export class YarnRound {
  current: BallFrame | null = null;
  private elapsed = 0;
  private hits = 0;
  private active = false;
  private still = false;

  set(active: boolean, reduced: boolean) {
    this.active = active;
    this.still = reduced;
    this.elapsed = this.hits = 0;
    this.current = null;
  }

  advance(deltaMs: number): BallFrame | null {
    if (!this.active) return null;
    this.elapsed += deltaMs;
    const beat = (this.elapsed - 200) / 620;
    if (beat >= 7.55) {
      this.set(false, false);
      return null;
    }
    const hit = beat >= this.hits && this.hits < 8;
    const phase = hit ? this.hits++ : Math.max(0, Math.min(7, beat));
    const fraction = phase % 1;
    const dir = Math.floor(phase) % 2 ? -1 : 1;
    const nearest = Math.min(7, Math.round(beat));
    const reach = Math.max(0, 1 - Math.abs(beat - nearest) * 2.2);
    const left = nearest % 2 === 0;
    this.current = this.still
      ? { x: -1, lift: 0, left: 1, right: 0, contact: hit && this.hits === 1 ? 'left' : undefined }
      : {
          x: dir * (2 * fraction * (1.22 - 0.22 * fraction) - 1),
          lift: 4 * fraction * (1 - fraction),
          left: left ? (hit ? 1 : reach) : 0,
          right: left ? 0 : (hit ? 1 : reach),
          contact: hit ? (left ? 'left' : 'right') : undefined,
        };
    return this.current;
  }
}

export type PetFrameListener = (asleep: boolean, ball: BallFrame | null, deltaMs: number) => void;

// Commands travel one way, rendered state the other. A destroyed WebView
// cannot cancel or resurrect a newer session with the same window label.
export class PetSession {
  pose: Pose = 'idle';
  private revision = 0;
  private last = 0;
  private closed = false;
  private settlingPet = false;
  private elapsed = 0;
  readonly id: number;
  private apply: (event: PetInteractionEvent) => void;
  private notify: (reply: Reply) => void;

  constructor(id: number, apply: (event: PetInteractionEvent) => void, notify: (reply: Reply) => void) {
    this.id = id;
    this.apply = apply;
    this.notify = notify;
  }

  private publish(contact?: Side) {
    this.notify({ session: this.id, revision: ++this.revision, pose: this.pose, contact });
  }

  request(command: Request) {
    if (this.closed || !command || command.session !== this.id || !Number.isSafeInteger(command.request) ||
        command.request <= this.last || !['pet','ball','idle','sleep'].includes(command.pose)) return;
    this.last = command.request;
    const next = nextPose(this.pose, command.pose);
    if (this.pose === 'idle' && next === 'idle' && !this.settlingPet) return;
    this.settlingPet = false;
    if (this.pose === 'ball') this.apply({ kind: 'yarn', active: false });
    this.apply(interaction('idle'));
    this.pose = next;
    this.elapsed = 0;
    if (next !== 'idle') this.apply(interaction(next));
    this.publish();
  }

  frame: PetFrameListener = (asleep, ball, deltaMs) => {
    if (this.closed) return;
    this.elapsed += deltaMs;
    if (asleep && this.pose !== 'sleep') {
      if (this.pose === 'ball') this.apply({ kind: 'yarn', active: false });
      this.pose = 'sleep';
      this.publish();
    } else if ((!asleep && this.pose === 'sleep') || (this.pose === 'ball' && !ball) ||
               (this.pose === 'pet' && this.elapsed >= 2500)) {
      if (this.pose === 'ball') this.apply({ kind: 'yarn', active: false });
      // Let an uninterrupted pet finish its natural knead. A new request
      // or closing the session still explicitly cancels the remaining pose.
      this.settlingPet = this.pose === 'pet';
      this.pose = 'idle';
      this.publish();
    } else if (this.pose === 'ball' && ball?.contact) this.publish(ball.contact);
  };

  close() {
    if (this.closed) return;
    this.closed = true;
    if (this.pose === 'ball') this.apply({ kind: 'yarn', active: false });
    if (this.settlingPet || this.pose === 'pet' || this.pose === 'sleep') this.apply(interaction('idle'));
    this.pose = 'idle';
  }
}
