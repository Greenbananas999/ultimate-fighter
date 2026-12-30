/**
 * The F4 test of the speed readout: while a fight plays, parts of the picture are switched off in turn for a few seconds
 * each, and the speed without each is listed. Whatever makes the biggest difference is what this computer finds hard.
 */
import * as THREE from "three";

// ── Knobs ──
/** Each step lasts this long (seconds), and its first part is left out of the count while things settle. */
const LASTS = 2.5, SETTLES = 0.7;

type Step = { name: string; hides?: (o: THREE.Object3D) => boolean; shadows?: false; size?: number };
const bends = (o: THREE.Object3D) => o instanceof THREE.SkinnedMesh;
const STEPS: Step[] = [
  { name: "everything" },
  { name: "no new shadows", shadows: false },
  { name: "half the dots", size: 0.5 },
  { name: "no hair or beards", hides: (o) => bends(o) && !!(o as THREE.SkinnedMesh<THREE.BufferGeometry, THREE.Material>).material.alphaTest },
  { name: "no men at all", hides: bends },
  { name: "no scenery", hides: (o) => o instanceof THREE.Mesh && !bends(o) },
  { name: "nothing drawn", hides: (o) => o instanceof THREE.Mesh || o instanceof THREE.Points || o instanceof THREE.Line },
];

export class SpeedTest {
  done = false;
  private step = -1;
  private since = 0;
  private hidden: THREE.Object3D[] = [];
  private sharp: number;
  private gaps: number[] = [];
  private work: number[] = [];
  private draws: number[] = [];
  private last = 0;
  private lines = ["TEST            pictures/s   own work   drawing   commands   triangles"];

  constructor(private renderer: THREE.WebGLRenderer, private world: THREE.Object3D) {
    this.sharp = renderer.getPixelRatio();
  }

  /** Call for every picture. Returns the table so far. */
  picture(now: number, worked: number, drew: number): string {
    if (this.step < 0 || now - this.since > LASTS * 1000) this.next(now);
    else if (now - this.since > SETTLES * 1000) {
      this.gaps.push(now - this.last);
      this.work.push(worked);
      this.draws.push(drew);
    }
    this.last = now;
    return this.lines.join("\n") + (this.done ? "" : `\n...testing: ${STEPS[this.step].name}`);
  }

  private next(now: number) {
    const was = STEPS[this.step], mean = (all: number[]) => all.reduce((a, b) => a + b, 0) / Math.max(1, all.length);
    if (was) {
      const { calls, triangles } = this.renderer.info.render;
      this.lines.push(`${was.name.padEnd(18)}${(1000 / mean(this.gaps)).toFixed(0).padStart(6)}${mean(this.work).toFixed(1).padStart(12)}${mean(this.draws).toFixed(1).padStart(10)}${String(calls).padStart(10)}${`${Math.round(triangles / 1000)}k`.padStart(11)}`);
    }
    // Put back what the last step took away.
    for (const o of this.hidden) o.visible = true;
    this.hidden = [];
    this.renderer.shadowMap.autoUpdate = true;
    if (this.renderer.getPixelRatio() !== this.sharp) this.renderer.setPixelRatio(this.sharp);
    this.gaps = [];
    this.work = [];
    this.draws = [];
    this.since = now;
    const step = STEPS[++this.step];
    if (!step) {
      this.done = true;
      return;
    }
    if (step.hides) {
      this.world.traverse((o) => {
        if (o.visible && step.hides!(o)) this.hidden.push(o);
      });
      for (const o of this.hidden) o.visible = false;
    }
    if (step.shadows === false) this.renderer.shadowMap.autoUpdate = false;
    if (step.size) this.renderer.setPixelRatio(this.sharp * step.size);
  }
}
