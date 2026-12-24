/** Body armour: bronze and steel plate, bands, laced plates, mail, padded coats, and guards for arms and legs. */
import * as THREE from "three";
import type { Side } from "./body";
import type { Kit } from "./kit";
import * as M from "./materials";
import type { Stuff } from "./materials";
import type { Hold } from "./surface";
import { eachSide, type Cut } from "./tailor";

const smooth = THREE.MathUtils.smoothstep;
const bump = (x: number, at: number, width: number) => Math.exp(-(((x - at) / width) ** 2));
const armPart = (s: Side) => (s === "R" ? "armR" : "armL");
const legPart = (s: Side) => (s === "R" ? "legR" : "legL");
const onSide = (s: Side, x: number) => (s === "L" ? x > 0 : x < 0);

/** A bronze cuirass beaten to the shape of an athlete's chest. */
export function muscleCuirass(k: Kit, color: string, trim: string) {
  const y = k.t.y, stuff = M.metal(color, 0.75), hold: Hold = k.bone("chest");
  const top = y.armpit + 0.03, low = y.belt - 0.005, span = top - low;
  const carve = (_i: number, x: number, h: number, z: number) => {
    const front = smooth(z, k.body.at("chest").z + 0.02, k.body.at("chest").z + 0.07), v = (h - low) / span, a = Math.abs(x);
    // Chest muscles, the line down the middle, and three rows of stomach muscle.
    const pec = 0.016 * bump(a, 0.082, 0.055) * bump(v, 0.98, 0.17) - 0.006 * bump(v, 0.72 + a * 0.5, 0.035) * smooth(a, 0.01, 0.05);
    const middle = -0.007 * bump(a, 0, 0.014) * smooth(v, 0.05, 0.2);
    const abs = v < 0.68 ? 0.0075 * bump(a, 0.042, 0.03) * Math.abs(Math.sin((v / 0.68) * Math.PI * 3)) - 0.004 * bump(a, 0.09, 0.012) : 0;
    return 0.019 + front * (pec + middle + abs) + 0.012 * bump(v, -0.02, 0.05);
  };
  const cut: Cut = { neck: -0.018, scoop: 0.03, armhole: -0.022, bottom: low };
  const s = k.wear("cuirass", cut, stuff, { off: carve, smooth: 3, hold, hem: 0.007 });
  void s;
  k.add("cuirass-rim", k.t.shell(cut, { off: carve, smooth: 3, hold }).piping(0.0058), M.metal(trim, 0.85));
  // Side hinges, shoulder clasps and nipple studs.
  const brass = M.metal(trim, 0.85);
  eachSide((_s, sign) => {
    k.stud("chest", new THREE.BoxGeometry(0.05, 0.03, 0.012), brass, sign * 0.115, y.neck - 0.035, k.body.at("clavicle.L").z + 0.035, [-0.75, 0, 0]);
    k.stud("chest", new THREE.TorusGeometry(0.011, 0.0025, 6, 14), brass, sign * 0.115, y.neck - 0.062, k.body.at("clavicle.L").z + 0.071, [-0.35, 0, 0]);
  });
}

/** Stiff layered linen with a flap over each shoulder (Greek linothorax). */
export function linenCuirass(k: Kit, color: string, trim: string) {
  const y = k.t.y, stuff = M.cloth(color, "linen"), edge = M.cloth(trim, "silk"), hold = k.bone("chest");
  const cut: Cut = { neck: -0.03, scoop: 0.02, armhole: -0.03, bottom: y.belt - 0.01 };
  k.wear("linen", cut, stuff, { off: 0.021, smooth: 14, hold, hem: 0.01 });
  k.add("linen-rim", k.t.shell(cut, { off: 0.021, smooth: 14, hold }).piping(0.006), edge);
  for (const at of [y.belt + 0.05, y.chest + 0.02]) k.wear("linen-band", { bottom: at, top: at + 0.022, armhole: -0.03 }, edge, { off: 0.0235, smooth: 14, hold, hem: 0.003, see: true });
  eachSide((s) => k.wear("shoulder-flap", { neck: -0.012, bottom: y.armpit + 0.01, also: (_i, x) => (onSide(s, x) ? 0.034 - Math.abs(Math.abs(x) - 0.105) : -1) }, stuff, { off: 0.03, smooth: 14, hold, hem: 0.009, see: true }));
}

/** Roman banded armour: steel hoops round the belly, plates over the chest and hoops over each shoulder. */
export function bandedArmour(k: Kit, color: string, trim: string) {
  const y = k.t.y, stuff = M.metal(color, 0.7), brass = M.metal(trim, 0.8), chest = k.bone("chest"), both: Hold = [[k.t.bone("chest"), 0.55], [k.t.bone("spine"), 0.45]];
  const low = y.belt - 0.015, top = y.armpit + 0.02, n = 7, h = (top - low) / n;
  // Each hoop tucks under the one above and flares at its lower edge.
  for (let i = 0; i < n; i++) {
    const a = low + i * h, b = a + h * 1.22;
    k.wear("hoop", { bottom: a, top: b, armhole: -0.03 }, stuff, { off: (_i, _x, yy) => 0.019 + 0.0085 * ((b - yy) / (b - a)), smooth: 16, hold: i < 3 ? both : chest, hem: 0.005, see: i > 0 });
  }
  k.covers.push(k.t.pattern({ bottom: low, top: top + 0.02, armhole: -0.03 }));
  k.wear("breastplate", { bottom: top - 0.012, neck: -0.012, scoop: 0.02, armhole: -0.028 }, stuff, { off: 0.0275, smooth: 14, hold: chest, hem: 0.005 });
  k.add("collar-rim", k.t.shell({ bottom: top - 0.012, neck: -0.012, scoop: 0.02, armhole: -0.028 }, { off: 0.0275, smooth: 14, hold: chest }).piping(0.004, (_x, yy) => yy > y.neck - 0.07), brass);
  eachSide((s) => {
    const cap: Hold = [[k.t.bone(`shoulder.${s}`), 0.7], [k.t.bone("chest"), 0.3]], o = k.body.at(`upper.${s}`), axis = k.body.at(`fore.${s}`).clone().sub(o).normalize();
    // Distance outwards over the shoulder.
    const out = (x: number, yy: number) => (Math.abs(x) - Math.abs(o.x)) * 0.8 + (o.y - yy) * 0.6;
    void axis;
    const m = 5, step = 0.043, start = -0.075;
    for (let i = 0; i < m; i++) {
      const a = start + i * step, b = a + step * 1.3, deep = 0.1 - Math.abs(i - 1.5) * 0.012;
      k.wear("shoulder-hoop", { parts: ["torso", armPart(s)], sleeve: 0.3, neck: -0.005, also: (_i, x, yy, z) => (onSide(s, x) ? Math.min(out(x, yy) - a, b - out(x, yy), yy - (o.y - deep) - Math.abs(z - o.z) * 0.1 - Math.max(0, out(x, yy)) * 0.75 + 0.0) : -1) }, stuff,
        { off: (_i, x, yy) => 0.034 - i * 0.0012 + 0.008 * smooth(out(x, yy), a, b), smooth: 14, hold: cap, hem: 0.005, see: true });
    }
  });
  // Brass hooks and studs down the front, rosettes on the chest.
  const g = (yy: number) => {
    const line = k.t.girth(yy);
    return line.cz + line.r[0];
  };
  for (let i = 0; i < n; i++) for (const sign of [-1, 1]) k.stud(i < 3 ? "spine" : "chest", new THREE.CylinderGeometry(0.0075, 0.009, 0.007, 10).rotateX(Math.PI / 2), brass, sign * 0.024, low + (i + 0.45) * h, g(low + (i + 0.45) * h) + 0.028);
  for (const [x, yy] of [[0.075, 0.03], [0.12, 0.055]]) for (const sign of [-1, 1]) k.stud("chest", new THREE.CylinderGeometry(0.009, 0.012, 0.006, 8).rotateX(Math.PI / 2), brass, sign * x, top + yy, k.body.at("clavicle.L").z + 0.068 - x * 0.3 - yy * 0.3, [-0.35, sign * 0.3, 0]);
}

/** Plates laced with cord. `skirt` hangs matching panels from the waist; `shoulders` adds square shoulder guards. */
export function lacedArmour(k: Kit, plate: string, cord: string, o: { skirt?: number; panels?: number; shoulders?: "sode" | "caps" | null; metal?: boolean; solid?: boolean } = {}) {
  const y = k.t.y, stuff = M.lamellar(plate, cord, o.metal ?? true, true), hold = k.bone("chest"), rim = M.leather("#1a1512"), y0 = y.belt - 0.01;
  const cut: Cut = { neck: -0.055, scoop: 0.02, armhole: -0.045, bottom: y0 };
  if (o.solid) {
    // Horizontal lacquered plates riveted together, laced only at the top and bottom.
    const lac = M.metal(plate, 0.8), n = 6, top = y.armpit + 0.015, h = (top - y0) / n;
    for (let i = 0; i < n; i++) k.wear("plate-row", { bottom: y0 + i * h, top: y0 + (i + 1.2) * h, armhole: -0.045 }, lac, { off: (_i, _x, yy) => 0.024 + 0.005 * (1 - (yy - y0 - i * h) / (h * 1.2)), smooth: 18, hold, hem: 0.004, see: i > 0 });
    k.covers.push(k.t.pattern({ bottom: y0, top: top + 0.02, armhole: -0.045 }));
    k.wear("chest-lacing", { neck: -0.055, scoop: 0.02, armhole: -0.045, bottom: top - 0.01 }, stuff, { off: 0.03, smooth: 16, hold, hem: 0.006 });
  } else k.wear("laced", cut, stuff, { off: 0.025, smooth: 16, hold, hem: 0.007 });
  k.add("laced-rim", k.t.shell(cut, { off: o.solid ? 0.03 : 0.025, smooth: 16, hold }).piping(0.0055, (_x, yy) => yy > y0 + 0.02), rim);
  eachSide((s) => k.wear("shoulder-strap", { neck: -0.01, bottom: y.armpit + 0.03, also: (_i, x) => (onSide(s, x) ? 0.026 - Math.abs(Math.abs(x) - 0.112) : -1) }, o.solid ? M.metal(plate, 0.8) : M.leather("#2a1d14"), { off: 0.032, smooth: 14, hold, hem: 0.006, see: true }));
  if (o.skirt) {
    const n = o.panels ?? 7, w = (Math.PI * 2) / n;
    for (let i = 0; i < n; i++) {
      const a = i * w + (n % 2 ? 0 : w / 2), s = k.t.skirt({ top: y0 + 0.005, bottom: y0 - o.skirt, from: a - w * 0.46, to: a + w * 0.46, cols: 6, rows: 8, off: 0.028, flare: 0.075, tile: 0.15, hem: 0.006, stiff: 0.25 });
      k.add("skirt-panel", s, stuff);
      k.add("skirt-panel-rim", k.t.skirt({ top: y0 - o.skirt + 0.016, bottom: y0 - o.skirt - 0.003, from: a - w * 0.465, to: a + w * 0.465, cols: 6, rows: 1, off: 0.1 + 0.002, flare: 0.002, tile: 0.2, hem: 0.006, stiff: 0.25 }), rim);
    }
  }
  if (o.shoulders === "sode") {
    // Big hanging shoulder shields.
    eachSide((s, sign) => {
      const p = k.body.at(`upper.${s}`), W = 0.115, H = 0.27, hold: Hold = [[k.t.bone(`shoulder.${s}`), 0.55], [k.t.bone(`upper.${s}`), 0.45]];
      const sheet = k.sheet(8, 10, (u, v) => {
        const a = (u - 0.5) * 2;
        return [p.x + sign * (0.078 + v * 0.115 - a * a * 0.026), p.y + 0.055 - v * H * 0.93, p.z + a * W * sign * -1 + 0.005];
      }, hold, 0.24, 0.15);
      k.add("sode", sheet.hem(0.006), stuff);
      k.add("sode-rim", sheet.piping(0.005), rim);
    });
  } else if (o.shoulders === "caps") {
    eachSide((s) => {
      const p = k.body.at(`upper.${s}`);
      k.wear("shoulder-cap", { parts: ["torso", armPart(s)], sleeve: 0.17, also: (_i, x, yy, z) => (onSide(s, x) ? Math.min((Math.abs(x) - Math.abs(p.x)) * 0.8 + (p.y - yy) * 0.6 + 0.045, yy - p.y + 0.16 - Math.abs(z - p.z) * 0.4) : -1) }, stuff, { off: (i) => 0.026 + 0.016 * smooth(k.t.along.arm[s][i], 0, 0.17), smooth: 12, hold: [[k.t.bone(`shoulder.${s}`), 0.6], [k.t.bone(`upper.${s}`), 0.4]], hem: 0.006, see: true });
    });
  }
}

/** A mail shirt with sleeves and a skirt. */
export function mailShirt(k: Kit, color: string, o: { sleeve?: number; drop?: number; off?: number; split?: boolean } = {}) {
  const y = k.t.y, stuff = M.mail(color, true), off = o.off ?? 0.014, sleeve = o.sleeve ?? k.t.length.upper * 0.95, arm = k.t.along.arm;
  k.wear("mail", { neck: 0.015, sleeve, bottom: y.belt - 0.04 }, stuff, { off: (i) => off + 0.012 * smooth(Math.max(k.t.arm.R[i] > 0.4 ? arm.R[i] : 0, k.t.arm.L[i] > 0.4 ? arm.L[i] : 0), 0.05, 0.25), smooth: 7, hem: 0.004 });
  if (o.drop) k.hang("mail-skirt", stuff, { top: y.belt, bottom: y.belt - o.drop, off: off + 0.008, flare: 0.035, pleats: 9, depth: 0.007, cols: 84, rows: 12, hem: 0.004 });
}

/** A padded coat, buttoned or tied at the front. */
export function paddedCoat(k: Kit, color: string, o: { sleeve?: number; drop?: number; off?: number } = {}) {
  const y = k.t.y, stuff = M.quilted(color, true), off = o.off ?? 0.014;
  k.wear("padded", { neck: 0.02, sleeve: o.sleeve ?? k.t.length.arm - 0.02, bottom: y.belt - 0.04 }, stuff, { off, smooth: 8, hem: 0.008 });
  if (o.drop) k.hang("padded-skirt", stuff, { top: y.belt, bottom: y.belt - o.drop, off: off + 0.006, flare: 0.05, cols: 84, rows: 12, hem: 0.007 });
}

/** Overlapping scales on a leather shirt. */
export function scaleShirt(k: Kit, color: string, o: { sleeve?: number; drop?: number; metal?: boolean } = {}) {
  const y = k.t.y, stuff = M.scales(color, o.metal ?? true, true);
  k.wear("scales", { neck: -0.02, ...(o.sleeve ? { sleeve: o.sleeve } : { armhole: -0.015 }), bottom: y.belt - 0.03 }, stuff, { off: 0.018, smooth: 8, hem: 0.006 });
  if (o.drop) k.hang("scale-skirt", stuff, { top: y.belt, bottom: y.belt - o.drop, off: 0.024, flare: 0.05, cols: 84, rows: 10, hem: 0.006 });
}

/** Rounded steel cup over a joint, with a fan at the side. */
function joint(k: Kit, bone: string, at: THREE.Vector3, r: number, forward: THREE.Vector3, stuff: Stuff, rim: Stuff) {
  const g = new THREE.Group();
  const cup = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.46).scale(1, 0.95, 1.15).rotateX(Math.PI / 2), stuff.mat);
  const ridge = new THREE.Mesh(new THREE.TorusGeometry(r * 0.96, r * 0.045, 6, 20, Math.PI * 0.86).rotateZ(Math.PI * 0.07).rotateY(Math.PI / 2).rotateX(Math.PI / 2 - Math.PI / 2), rim.mat);
  const edge = new THREE.Mesh(new THREE.TorusGeometry(r * 0.985, r * 0.05, 6, 26).scale(1, 1.13, 1).translate(0, 0, r * 0.12), rim.mat);
  ridge.visible = false;
  g.add(cup, ridge, edge);
  g.position.copy(at);
  g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), forward.clone().normalize());
  k.fix(bone, g);
}

/** Full steel arms: shoulder lames, upper arm, elbow cup, forearm and gauntlet. */
export function plateArms(k: Kit, color: string, trim: string, o: { shoulders?: boolean } = {}) {
  const stuff = M.metal(color, 0.85), brass = M.metal(trim, 0.85), { upper, arm } = k.t.length;
  eachSide((s) => {
    const part = armPart(s), p = k.body.at(`upper.${s}`);
    const lame = (from: number, to: number, off: number, lip: number, smoothness = 10, hold?: Hold) =>
      k.wear("arm-plate", { parts: [part], sleeveFrom: from, sleeve: to }, stuff, { off: (i) => off + lip * smooth(k.t.along.arm[s][i], from, to), smooth: smoothness, hem: 0.005, hold });
    lame(0.13, upper - 0.035, 0.017, 0.002);
    // Forearm: narrow at the wrist, flared at the elbow.
    k.wear("vambrace", { parts: [part], sleeveFrom: upper + 0.045, sleeve: arm - 0.03 }, stuff, { off: (i) => 0.012 + 0.007 * (1 - smooth(k.t.along.arm[s][i], upper + 0.045, upper + 0.12)), smooth: 8, hem: 0.005 });
    const e = k.body.at(`fore.${s}`), frame = k.body.frames.get(`fore.${s}`)!, back = new THREE.Vector3().setFromMatrixColumn(frame, 2).negate();
    joint(k, `fore.${s}`, e.clone().addScaledVector(back, 0.006), 0.062, back, stuff, brass);
    // Gauntlet: bell cuff, back-of-hand plate and finger scales.
    k.wear("gauntlet-cuff", { parts: [part], sleeveFrom: arm - 0.075, sleeve: arm + 0.012 }, stuff, { off: (i) => 0.013 + 0.022 * (1 - smooth(k.t.along.arm[s][i], arm - 0.075, arm - 0.005)), smooth: 8, hem: 0.004, see: true });
    k.wear("gauntlet", { parts: [part], sleeveFrom: arm - 0.01 }, M.leather("#3a2a1e"), { off: 0.0035, smooth: 1 });
    const f = k.body.frames.get(`hand.${s}`)!, side = new THREE.Vector3().setFromMatrixColumn(f, 0).multiplyScalar(s === "R" ? -1 : 1);
    k.wear("gauntlet-plate", { parts: [part], sleeveFrom: arm + 0.004, also: (i) => new THREE.Vector3().fromArray(k.body.normal, i * 3).dot(side) * 0.03 - 0.004 }, stuff, { off: 0.0075, smooth: 3, hem: 0.004, see: true });
    if (o.shoulders === false) return;
    const outward = (x: number, yy: number) => (Math.abs(x) - Math.abs(p.x)) * 0.75 + (p.y - yy) * 0.65;
    for (let i = 0; i < 4; i++) {
      const a = -0.05 + i * 0.042, b = a + 0.056;
      k.wear("spaulder", { parts: ["torso", part], sleeve: 0.24, also: (_i, x, yy, z) => (onSide(s, x) ? Math.min(outward(x, yy) - a, b - outward(x, yy), yy - p.y + 0.075 + i * 0.03 - Math.abs(z - p.z) * 0.25) : -1) }, stuff, { off: (_i, x, yy) => 0.034 - i * 0.002 + 0.007 * smooth(outward(x, yy), a, b), smooth: 14, hold: [[k.t.bone(`shoulder.${s}`), 0.75 - i * 0.15], [k.t.bone(`upper.${s}`), 0.25 + i * 0.15]], hem: 0.005, see: true });
    }
  });
}

/** Full steel legs: thigh, knee cup, shin and pointed foot. */
export function plateLegs(k: Kit, color: string, trim: string) {
  const stuff = M.metal(color, 0.85), brass = M.metal(trim, 0.85), { thigh, leg } = k.t.length, L = k.t.along.leg;
  eachSide((s) => {
    const part = legPart(s), t = L[s];
    k.wear("cuisse", { parts: [part], legFrom: 0.13, leg: thigh - 0.045 }, stuff, { off: (i) => 0.013 + 0.004 * smooth(t[i], thigh - 0.12, thigh - 0.045), smooth: 10, hem: 0.006 });
    k.wear("greave", { parts: [part], legFrom: thigh + 0.055, leg: leg + 0.012 }, stuff, { off: (i) => 0.0125 + 0.006 * (1 - smooth(t[i], thigh + 0.055, thigh + 0.12)), smooth: 7, hem: 0.005 });
    k.wear("knee-back", { parts: [part], legFrom: thigh - 0.06, leg: thigh + 0.07 }, M.mail("#8a9096"), { off: 0.009, smooth: 6 });
    joint(k, `shin.${s}`, k.body.at(`shin.${s}`).clone().add(new THREE.Vector3(0, 0.004, 0.012)), 0.075, new THREE.Vector3(0, 0, 1), stuff, brass);
    // Foot: overlapping lames to a point.
    const ankleZ = k.body.at("foot.L").z, n = 6;
    k.wear("foot-base", { parts: [part], legFrom: leg - 0.02 }, M.leather("#241a13"), { off: 0.006, smooth: 14 });
    for (let i = 0; i < n; i++) {
      const a = ankleZ - 0.025 + i * 0.037;
      k.wear("sabaton", { parts: [part], legFrom: leg - 0.05, also: (_i, _x, h, z) => Math.min(z + (h - 0.05) * 0.35 - a, a + (i === n - 1 ? 0.2 : 0.048) - z - (h - 0.05) * 0.35, h - 0.008) }, stuff, { off: (_i, _x, h, z) => 0.0145 - i * 0.0008 + 0.004 * smooth(z + (h - 0.05) * 0.35, a, a + 0.045) + (i === n - 1 ? smooth(z, ankleZ + 0.19, ankleZ + 0.24) * 0.02 : 0), smooth: 14, hem: 0.004, see: true });
    }
    k.wear("heel", { parts: [part], legFrom: leg - 0.03, also: (_i, _x, h, z) => Math.min(ankleZ - 0.012 - z + (h - 0.06) * 0.4, h - 0.008) }, stuff, { off: 0.0135, smooth: 14, hem: 0.004, see: true });
  });
}

/** Bronze or iron shin guards that clip round the front of the leg. */
export function greaves(k: Kit, color: string, trim: string | null, o: { knee?: boolean } = {}) {
  const stuff = M.metal(color, 0.75), { thigh, leg } = k.t.length;
  eachSide((s) => {
    const c = k.body.at(`shin.${s}`), f = k.body.at(`foot.${s}`);
    const cut: Cut = { parts: [legPart(s)], legFrom: thigh + (o.knee === false ? 0.05 : -0.055), leg: leg - 0.004, also: (i, x, y, z) => {
      const u = Math.min(1.1, Math.max(0, (c.y - y) / (c.y - f.y))), cx = c.x + (f.x - c.x) * u, cz = c.z + (f.z - c.z) * u;
      void i;
      return (z - cz) + 0.032 - Math.abs(x - cx) * 0.12 - 0.05 * smooth(y, c.y - 0.02, c.y + 0.05);
    } };
    const off = (i: number, x: number, y: number, z: number) => 0.0095 + 0.007 * bump(y, c.y + 0.004, 0.03) * smooth(z, c.z, c.z + 0.05) + 0.004 * bump(x, c.x + (f.x - c.x) * ((c.y - y) / (c.y - f.y)), 0.009) * smooth(z, c.z + 0.02, c.z + 0.05) + 0 * i;
    k.wear("greaves", cut, stuff, { off, smooth: 3, hem: 0.004 });
    if (trim) k.add("greaves-rim", k.t.shell(cut, { off, smooth: 3 }).piping(0.0035), M.metal(trim, 0.8));
  });
}

/** Lacquered splints on cloth, for shins or forearms (samurai suneate and kote). */
export function splints(k: Kit, plate: string, cloth: string, where: "shins" | "forearms") {
  const metal = M.metal(plate, 0.8), under = M.cloth(cloth, "linen"), { thigh, leg, upper, arm } = k.t.length;
  eachSide((s) => {
    const shin = where === "shins", a = shin ? thigh + 0.055 : upper + 0.05, b = shin ? leg - 0.02 : arm - 0.02, t = shin ? k.t.along.leg[s] : k.t.along.arm[s];
    const cut = (from: number, to: number, also?: Cut["also"]): Cut => (shin ? { parts: [legPart(s)], legFrom: from, leg: to, also } : { parts: [armPart(s)], sleeveFrom: from, sleeve: to, also });
    k.wear("splint-cloth", cut(a - 0.04, b + 0.03), under, { off: 0.008, smooth: 5, hem: 0.004 });
    const o = k.body.at(shin ? `shin.${s}` : `fore.${s}`), end = k.body.at(shin ? `foot.${s}` : `hand.${s}`), axis = end.clone().sub(o).normalize();
    const face = shin ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3().setFromMatrixColumn(k.body.frames.get(`twist.${s}`)!, 0).multiplyScalar(s === "R" ? -1 : 1);
    face.addScaledVector(axis, -face.dot(axis)).normalize();
    const side = new THREE.Vector3().crossVectors(axis, face), p = new THREE.Vector3(), n = shin ? 5 : 5;
    for (let i = 0; i < n; i++) {
      const at = (i - (n - 1) / 2) * 0.46;
      k.wear("splint", cut(a + Math.abs(at) * 0.02, b - 0.012, (_i, x, y, z) => {
        p.set(x, y, z).sub(o);
        return (0.17 - Math.abs(Math.atan2(p.dot(side), p.dot(face)) - at)) * 0.045;
      }), metal, { off: 0.0125, smooth: 5, hem: 0.004, see: true });
    }
    for (const at of [a + 0.03, b - 0.03]) k.wear("splint-tie", cut(at, at + 0.011), M.leather("#15100c"), { off: 0.0155, smooth: 5, hem: 0.003, see: true });
    void t;
    if (!shin) k.wear("hand-guard", cut(arm + 0.002, arm + 0.075, (i) => new THREE.Vector3().fromArray(k.body.normal, i * 3).dot(new THREE.Vector3().setFromMatrixColumn(k.body.frames.get(`hand.${s}`)!, 0).multiplyScalar(s === "R" ? -1 : 1)) * 0.03 - 0.008), metal, { off: 0.007, smooth: 3, hem: 0.004, see: true });
  });
}
