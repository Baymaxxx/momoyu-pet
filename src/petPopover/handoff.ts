import type { Reply } from './actions';

export type Transfer = Pick<Reply, 'session' | 'revision'>;
export interface Still extends Transfer {
  png: string;
  right: number;
  bottom: number;
  width: number;
  height: number;
  opacity: string;
}

export function afterPaint(callback: () => void) {
  requestAnimationFrame(() => requestAnimationFrame(callback));
}

// Two transparent windows do not paint atomically. During a change of owner,
// show the same engine frame at the same screen position in both. The engine
// keeps running. Only one frame per transition ever crosses the window boundary.
export class PetHandoff {
  private active?: Transfer;
  private latest?: Reply;
  private holding?: HTMLCanvasElement;
  private visibility = '';
  private shown = false;
  private pending = false;
  private timeout = 0;
  private source: HTMLCanvasElement;
  private prepare: (still: Still) => void;
  private publish: (state: Reply) => void;
  private dismiss: () => void;

  constructor(source: HTMLCanvasElement, prepare: (still: Still) => void, publish: (state: Reply) => void, dismiss: () => void) {
    this.source = source;
    this.prepare = prepare;
    this.publish = publish;
    this.dismiss = dismiss;
  }

  update(state: Reply) {
    if (!this.active && this.shown === (state.pose === 'ball')) return this.publish(state);
    this.latest = state;
    if (state.contact && this.active) return;
    this.begin(state);
  }

  // An outside click is already passing through to the underlying app.
  // Return the last visible pose to the host before tearing down the panel.
  returnToHost(session: number) {
    if (this.shown && !this.active) return this.dismiss();
    this.latest = undefined;
    this.begin({session, revision:Number.MAX_SAFE_INTEGER});
  }

  private begin(state: Transfer) {
    this.active = state;
    this.pending = true;
    window.clearTimeout(this.timeout);
    this.timeout = window.setTimeout(this.dismiss, 2000);
  }

  // In WebGL the drawing buffer is readable only in the render callback.
  rendered() {
    if (!this.pending || !this.active) return;
    this.pending = false;
    const {session, revision} = this.active;
    const src = this.source;
    const rect = src.getBoundingClientRect();
    const copy = document.createElement('canvas');
    copy.width = src.width;
    copy.height = src.height;
    const opacity = getComputedStyle(src).opacity;
    try {
      copy.getContext('2d')!.drawImage(src, 0, 0);
      const png = copy.toDataURL();
      if (!png.startsWith('data:image/png;')) return this.dismiss();
      Object.assign(copy.style, {
        position:'fixed', pointerEvents:'none', opacity,
        top:rect.top+'px', left:rect.left+'px', width:rect.width+'px', height:rect.height+'px',
      });
      if (!this.holding) this.visibility = src.style.visibility;
      this.holding?.remove();
      this.holding = copy;
      src.style.visibility = 'hidden';
      document.body.append(copy);
      this.prepare({session, revision, png, opacity, width:rect.width, height:rect.height,
        right:innerWidth - rect.right, bottom:innerHeight - rect.bottom});
    } catch {
      this.dismiss();
    }
  }

  ready(ack: Transfer) {
    const active = this.active;
    if (!active || active.session !== ack.session || active.revision !== ack.revision || this.pending) return;
    this.shown = !this.latest || this.latest.pose === 'ball';
    document.body.classList.toggle('pet-popover-active', !this.shown);
    afterPaint(() => {
      if (this.active !== active) return;
      const state = this.latest;
      this.close();
      if (state) this.publish(state);
      else this.dismiss();
    });
  }

  close() {
    window.clearTimeout(this.timeout);
    this.pending = false;
    this.active = this.latest = undefined;
    if (this.holding) {
      this.holding.remove();
      this.holding = undefined;
      this.source.style.visibility = this.visibility;
    }
  }
}
