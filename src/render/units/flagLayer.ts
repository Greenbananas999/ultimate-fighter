/**
 * All the flags of a battle as one draw call. Every different flag is painted once onto a shared picture; each unit then
 * gets a small sheet that always faces the camera, waves in the wind and shows its part of that picture.
 */
import * as THREE from "three";
import { paintFlag, poleAt, swayOf, type FlagPicture } from "./flag";

export interface FlagSpot {
  /** Foot of the pole. */
  x: number; y: number; z: number;
  /** Height of the whole picture in metres. */
  size: number;
  /** 0 = upright, 1.5 = lying down. */
  tilt: number;
  alpha: number;
}
const COLS = 12, ROWS = 6, MAX_PICTURE = 4096;

export class FlagLayer {
  readonly mesh: THREE.Mesh;
  private geo = new THREE.InstancedBufferGeometry();
  private spot: THREE.InstancedBufferAttribute;
  private look: THREE.InstancedBufferAttribute;
  private cell: THREE.InstancedBufferAttribute;
  private uniforms;
  private texture: THREE.CanvasTexture;
  private cellOf: number[];
  private order: number[] = [];
  private spots: (FlagSpot | null)[];

  constructor(private pictures: FlagPicture[], pixels = 192) {
    // Units with the same flag share one painting.
    const keys = new Map<unknown, Map<string, number>>(), unique: FlagPicture[] = [];
    this.cellOf = pictures.map((p) => {
      const sorts = keys.get(p.flag) ?? new Map<string, number>(), k = `${p.team}|${p.general}|${p.label}`;
      keys.set(p.flag, sorts);
      if (!sorts.has(k)) sorts.set(k, unique.push(p) - 1);
      return sorts.get(k)!;
    });
    const across = Math.max(1, Math.ceil(Math.sqrt(unique.length))), size = Math.min(pixels, Math.floor(MAX_PICTURE / across));
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = across * size;
    const g = canvas.getContext("2d")!;
    unique.forEach((p, i) => {
      g.save();
      g.translate((i % across) * size, Math.floor(i / across) * size);
      g.beginPath();
      g.rect(0, 0, size, size);
      g.clip();
      paintFlag(g, size, p);
      g.restore();
    });
    this.texture = new THREE.CanvasTexture(canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;

    const sheet = new THREE.PlaneGeometry(1, 1, COLS, ROWS), n = Math.max(1, pictures.length);
    this.geo.index = sheet.index;
    this.geo.setAttribute("position", sheet.attributes.position);
    this.geo.setAttribute("uv", sheet.attributes.uv);
    const attr = (name: string, items: number) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(n * items), items).setUsage(THREE.DynamicDrawUsage);
      this.geo.setAttribute(name, a);
      return a;
    };
    this.spot = attr("spot", 4);
    this.look = attr("look", 4);
    this.cell = attr("cell", 4);
    this.spots = pictures.map(() => null);
    this.uniforms = { map: { value: this.texture }, time: { value: 0 }, across: { value: across } };
    this.mesh = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthTest: false, depthWrite: false,
      vertexShader: `
        attribute vec4 spot; // foot of the pole, height
        attribute vec4 look; // tilt, alpha, where the pole stands, how much the cloth sways
        attribute vec4 cell; // column, row, own rhythm
        uniform float time, across;
        varying vec2 vUv; varying float vAlpha, vShade;
        void main() {
          vec2 p = vec2(uv.x - look.z, uv.y);
          // The cloth moves more the further it is from the pole; the pole and the label under it stay still.
          float cloth = clamp(p.x / (1.0 - look.z), 0.0, 1.0) * smoothstep(0.26, 0.42, uv.y) * look.w;
          float beat = uv.x * 9.0 - time * 4.2 + cell.z;
          p.y += sin(beat) * 0.045 * cloth;
          vShade = 1.0 + cos(beat) * 0.17 * cloth;
          float s = sin(look.x), c = cos(look.x);
          p = vec2(p.x * c + p.y * s, p.y * c - p.x * s);
          vec4 at = modelViewMatrix * vec4(spot.xyz, 1.0);
          at.xy += p * spot.w;
          gl_Position = projectionMatrix * at;
          vUv = vec2((cell.x + uv.x) / across, 1.0 - (cell.y + 1.0 - uv.y) / across);
          vAlpha = look.y;
        }`,
      fragmentShader: `
        uniform sampler2D map; varying vec2 vUv; varying float vAlpha, vShade;
        void main() {
          vec4 c = texture2D(map, vUv);
          gl_FragColor = vec4(c.rgb * vShade, c.a * vAlpha);
          if (gl_FragColor.a < 0.02) discard;
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 10;
    this.geo.instanceCount = 0;
  }

  set(i: number, spot: FlagSpot | null) {
    this.spots[i] = spot;
  }

  /** Call once a frame, after all flags have been set. */
  update(time: number, camera: THREE.Camera) {
    const eye = camera.position, far = (s: FlagSpot) => (s.x - eye.x) ** 2 + (s.y - eye.y) ** 2 + (s.z - eye.z) ** 2;
    // Nearer flags are drawn over further ones.
    this.order = this.spots.flatMap((s, i) => (s && s.alpha > 0.02 ? [i] : [])).sort((a, b) => far(this.spots[b]!) - far(this.spots[a]!));
    const across = this.uniforms.across.value;
    this.order.forEach((i, k) => {
      const s = this.spots[i]!, f = this.pictures[i].flag, c = this.cellOf[i];
      this.spot.setXYZW(k, s.x, s.y, s.z, s.size);
      this.look.setXYZW(k, s.tilt, s.alpha, poleAt(f), swayOf(f));
      this.cell.setXYZW(k, c % across, Math.floor(c / across), i * 1.7, 0);
    });
    this.geo.instanceCount = this.order.length;
    this.spot.needsUpdate = this.look.needsUpdate = this.cell.needsUpdate = true;
    this.uniforms.time.value = time;
  }

  dispose() {
    this.texture.dispose();
    this.geo.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
