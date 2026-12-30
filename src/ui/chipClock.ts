/** How long the graphics chip itself works on a picture. The answer comes a few pictures later, and not every browser gives it. */
import type * as THREE from "three";

/** The mean is taken over this many pictures. */
const OVER = 60;

export class ChipClock {
  private gl: WebGL2RenderingContext;
  private ext: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null;
  private waiting: WebGLQuery[] = [];
  private all: number[] = [];
  private running = false;
  private lost = false;

  constructor(renderer: THREE.WebGLRenderer) {
    this.gl = renderer.getContext() as WebGL2RenderingContext;
    this.ext = this.gl.getExtension("EXT_disjoint_timer_query_webgl2");
  }

  start() {
    if (this.gl.isContextLost()) {
      // (The card was taken away: questions asked before that are never answered.)
      this.waiting = [];
      this.lost = true;
      return;
    }
    if (this.lost) this.ext = this.gl.getExtension("EXT_disjoint_timer_query_webgl2");
    this.lost = false;
    if (!this.ext || this.waiting.length > 8) return;
    const q = this.gl.createQuery();
    if (!q) return;
    this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, q);
    this.waiting.push(q);
    this.running = true;
  }

  stop() {
    if (!this.ext || this.lost) return;
    if (this.running) this.gl.endQuery(this.ext.TIME_ELAPSED_EXT);
    this.running = false;
    // (When the chip was busy with something else in between, its answers mean nothing.)
    const muddled = this.gl.getParameter(this.ext.GPU_DISJOINT_EXT) as boolean;
    while (this.waiting.length && (this.gl.getQueryParameter(this.waiting[0], this.gl.QUERY_RESULT_AVAILABLE) as boolean)) {
      const q = this.waiting.shift()!;
      if (!muddled) this.all.push((this.gl.getQueryParameter(q, this.gl.QUERY_RESULT) as number) / 1e6);
      this.gl.deleteQuery(q);
    }
    if (this.all.length > OVER) this.all.splice(0, this.all.length - OVER);
  }

  /** Start counting afresh. */
  clear() {
    this.all = [];
  }

  say(): string {
    return this.all.length ? (this.all.reduce((a, b) => a + b, 0) / this.all.length).toFixed(1) : "?";
  }
}
