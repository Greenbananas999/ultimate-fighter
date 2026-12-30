/**
 * The F4 test of the speed readout: the fight stands still for about 30 seconds while parts of the picture are switched off in
 * turn, and the speed without each is listed. Whatever makes the biggest difference is what this computer finds hard.
 */
import * as THREE from "three";
import type { ChipClock } from "./chipClock";

// ── Knobs ──
/** Each step lasts this long (seconds), and its first part is left out of the count while things settle. */
const LASTS = 2.4, SETTLES = 1;

type Step = { name: string; hides?: (o: THREE.Object3D, man: boolean) => boolean; flat?: (o: THREE.Object3D, man: boolean) => boolean; lamps?: (l: THREE.DirectionalLight) => void; shadows?: false; size?: number; rough?: true };
const solid = (o: THREE.Object3D) => o instanceof THREE.Mesh || o instanceof THREE.Points || o instanceof THREE.Line;
const STEPS: Step[] = [
  { name: "everything" },
  { name: "no new shadows", shadows: false },
  { name: "no shadows at all", lamps: (l) => void (l.castShadow = false) },
  { name: "no light from behind", lamps: (l) => void (l.visible = l.castShadow) },
  { name: "men in one flat colour", flat: (_, man) => man },
  { name: "ground in a flat colour", flat: (o) => o.name === "ground" },
  { name: "no ground", hides: (o) => o.name === "ground" },
  { name: "no grass or leaves", hides: (o) => o.name === "plants" },
  { name: "no sky or far trees", hides: (o) => o.name === "sky" },
  { name: "half the dots", size: 0.5 },
  { name: "no edge smoothing", rough: true },
  { name: "no men at all", hides: (o, man) => man && solid(o) },
  { name: "no scenery", hides: (o, man) => !man && solid(o) },
  { name: "nothing drawn", hides: solid },
];

/** A sheet over the whole screen with a finished picture on it. */
const SHEET = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
  uniforms: { picture: { value: null } }, depthTest: false, depthWrite: false,
  vertexShader: "varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
  fragmentShader: "uniform sampler2D picture; varying vec2 at; void main() { gl_FragColor = texture2D(picture, at); }",
}));
SHEET.frustumCulled = false;

/** One colour, no light, no pictures: what is left is the cost of the shape itself. */
const FLAT = new THREE.MeshBasicMaterial({ color: "#777777", side: THREE.DoubleSide });

export class SpeedTest {
  done = false;
  private step = -1;
  private since = 0;
  private hidden: THREE.Object3D[] = [];
  private flat: { mesh: THREE.Mesh; own: THREE.Material | THREE.Material[] }[] = [];
  private lamps: { lamp: THREE.DirectionalLight; shadow: boolean; on: boolean }[] = [];
  private sharp: number;
  private gaps: number[] = [];
  private work: number[] = [];
  private draws: number[] = [];
  private last = 0;
  private aside: THREE.WebGLRenderTarget | null = null;
  private lines = ["TEST (fight held still) pictures/s   own work   drawing      chip   commands   triangles"];

  /** `lay`: draws a thing straight onto the screen, without any of this. */
  constructor(private renderer: THREE.WebGLRenderer, private world: THREE.Object3D, private lay: (o: THREE.Object3D) => void) {
    this.sharp = renderer.getPixelRatio();
  }

  /** Draws one picture without the parts of this step. (They are only put away while drawing, so the fight itself never notices.) */
  draw(picture: () => void) {
    for (const o of this.hidden) o.visible = false;
    for (const f of this.flat) f.mesh.material = FLAT;
    if (STEPS[this.step]?.rough) this.drawRough(picture);
    else picture();
    for (const o of this.hidden) o.visible = true;
    for (const f of this.flat) f.mesh.material = f.own;
  }

  /** The smoothing of the screen itself can't be switched off, so the picture is drawn aside and then laid on the screen. */
  private drawRough(picture: () => void) {
    if (!this.aside) {
      const { width, height } = this.renderer.domElement;
      this.aside = new THREE.WebGLRenderTarget(width, height, { colorSpace: THREE.SRGBColorSpace, internalFormat: "RGBA8" });
      // (Passed off as a screen, or the library would prepare every program again for it.)
      Object.assign(this.aside, { isXRRenderTarget: true });
      SHEET.material.uniforms.picture.value = this.aside.texture;
    }
    this.renderer.setRenderTarget(this.aside);
    picture();
    this.renderer.setRenderTarget(null);
    const { calls, triangles } = this.renderer.info.render;
    this.lay(SHEET);
    Object.assign(this.renderer.info.render, { calls, triangles });
  }

  /** Call for every picture. Returns the table so far. */
  picture(now: number, worked: number, drew: number, chip: ChipClock): string {
    if (this.step < 0 || now - this.since > LASTS * 1000) this.next(now, chip);
    else if (now - this.since > SETTLES * 1000) {
      if (!this.gaps.length) chip.clear();
      this.gaps.push(now - this.last);
      this.work.push(worked);
      this.draws.push(drew);
    }
    this.last = now;
    return this.lines.join("\n") + (this.done ? "" : `\n...testing: ${STEPS[this.step].name}`);
  }

  private next(now: number, chip: ChipClock) {
    const was = STEPS[this.step], mean = (all: number[]) => all.reduce((a, b) => a + b, 0) / Math.max(1, all.length);
    if (was) {
      const { calls, triangles } = this.renderer.info.render;
      this.lines.push(`${was.name.padEnd(24)}${(1000 / mean(this.gaps)).toFixed(0).padStart(10)}${mean(this.work).toFixed(1).padStart(11)}${mean(this.draws).toFixed(1).padStart(10)}${chip.say().padStart(10)}${String(calls).padStart(11)}${`${Math.round(triangles / 1000)}k`.padStart(12)}`);
    }
    // Put back what the last step took away.
    this.hidden = [];
    this.flat = [];
    for (const { lamp, shadow, on } of this.lamps) Object.assign(lamp, { castShadow: shadow, visible: on });
    this.lamps = [];
    this.aside?.dispose();
    this.aside = null;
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
    if (step.hides || step.flat) {
      for (const top of this.world.children) {
        // A man and everything he wears and holds hang together, and something of him always bends.
        let man = false;
        top.traverse((o) => void (man ||= o instanceof THREE.SkinnedMesh));
        top.traverse((o) => {
          if (o.visible && step.hides?.(o, man)) this.hidden.push(o);
          if (o instanceof THREE.Mesh && step.flat?.(o, man)) this.flat.push({ mesh: o, own: o.material });
        });
      }
    }
    if (step.lamps) for (const lamp of this.world.children) {
      if (!(lamp instanceof THREE.DirectionalLight)) continue;
      this.lamps.push({ lamp, shadow: lamp.castShadow, on: lamp.visible });
      step.lamps(lamp);
    }
    if (step.shadows === false) this.renderer.shadowMap.autoUpdate = false;
    if (step.size) this.renderer.setPixelRatio(this.sharp * step.size);
  }
}
