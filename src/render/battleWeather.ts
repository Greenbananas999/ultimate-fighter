/** What the weather and the hour look like: fog, rain, a grey sky, and the light going at the end of the day. Looks only. */
import * as THREE from "three";
import { daylight, fogLeft, type Sky } from "../sim/weather";
import { HORIZON, seeded } from "./battleWorld";

const DROPS = 2600, BOX = 260;
const GREY = new THREE.Color("#8d969b"), MIST = new THREE.Color("#c4c9c6"), HAZE = new THREE.Color("#dccf9f"), SUNSET = new THREE.Color("#d58a55"), NIGHT = new THREE.Color("#1b2436");

export class WeatherLook {
  readonly rain: THREE.LineSegments | null = null;
  private drops: Float32Array | null = null;
  private color = new THREE.Color();
  private sunFull: number;
  private sunColor: THREE.Color;
  private skyMat: THREE.MeshBasicMaterial;
  private hemi: THREE.HemisphereLight | null;
  private hemiFull: number;

  constructor(private sky: Sky | undefined, private scene: THREE.Scene, private sun: THREE.DirectionalLight, dome: THREE.Mesh) {
    this.sunFull = sun.intensity;
    this.sunColor = sun.color.clone();
    this.skyMat = dome.material as THREE.MeshBasicMaterial;
    this.hemi = scene.children.find((c): c is THREE.HemisphereLight => c instanceof THREE.HemisphereLight) ?? null;
    this.hemiFull = this.hemi?.intensity ?? 0;
    if (sky?.weather !== "rain") return;
    const rand = seeded(77);
    this.drops = new Float32Array(DROPS * 3).map(() => rand());
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(DROPS * 6), 3).setUsage(THREE.DynamicDrawUsage));
    this.rain = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: "#cfd8dd", transparent: true, opacity: 0.38 }));
    this.rain.frustumCulled = false;
    scene.add(this.rain);
  }

  update(time: number, camera: THREE.Vector3) {
    const { sky } = this;
    if (!sky) return;
    const light = daylight(sky, time), mist = Math.sqrt(fogLeft(sky, time)), w = sky.weather;
    const dull = w === "rain" ? 0.85 : w === "mud" ? 0.55 : w === "fog" ? 0.3 + 0.6 * mist : 0;
    const low = Math.max(0, Math.min(1, (1 - light) * 2.2)); // sun going down
    const c = this.color.set(HORIZON).lerp(GREY, dull * 0.8).lerp(MIST, mist * 0.7).lerp(HAZE, w === "heat" ? 0.45 : 0);
    if (dull < 0.5) c.lerp(SUNSET, Math.min(low, 1) * 0.6 * light);
    c.lerp(NIGHT, (1 - light) * 0.85);
    const fog = this.scene.fog as THREE.Fog;
    fog.color.copy(c);
    // Thick enough to feel, thin enough that you can still follow the battle from above.
    const near = w === "rain" ? 350 : 700, far = w === "rain" ? 1500 : w === "heat" ? 1900 : 2300;
    fog.near = near + (200 - near) * mist;
    fog.far = far + (1450 - far) * mist;
    // The dome is painted with the clear sky; tinting it towards the fog colour greys it over.
    this.skyMat.color.set("#ffffff").lerp(c, Math.max(dull, mist, (1 - light) * 0.9, w === "heat" ? 0.3 : 0));
    this.sun.intensity = this.sunFull * (1 - dull * 0.65) * (0.12 + 0.88 * light) * (w === "heat" ? 1.2 : 1);
    this.sun.color.copy(this.sunColor).lerp(SUNSET, dull > 0.5 ? 0 : low * 0.7);
    if (this.hemi) this.hemi.intensity = this.hemiFull * (0.38 + 0.62 * light) * (1 - dull * 0.12);
    if (this.rain && this.drops) {
      const pos = this.rain.geometry.attributes.position as THREE.BufferAttribute, a = pos.array as Float32Array, real = performance.now() / 1000;
      const wrap = (v: number, mid: number) => mid - BOX / 2 + (((v - mid) % BOX) + BOX) % BOX;
      for (let i = 0; i < DROPS; i++) {
        const x = wrap(this.drops[i * 3] * BOX, camera.x), z = wrap(this.drops[i * 3 + 1] * BOX, camera.z);
        const y = camera.y + 60 - ((this.drops[i * 3 + 2] * 130 + real * 85) % 130);
        a.set([x, y, z, x + 0.35, y + 3.2, z], i * 6);
      }
      pos.needsUpdate = true;
    }
  }
}
