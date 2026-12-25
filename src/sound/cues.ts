/**
 * Goes through a finished fight before it is played and notes down every sound: which, when, how loud and from whom.
 * It follows the same plan as the picture (the choreography), so what is heard is what is seen.
 * All times are on the replay clock.
 */
import type { Warrior } from "../data/schemas";
import type { Place } from "../render/arena/places";
import type { FallenMan } from "../render/duelFallen";
import type { Script } from "../render/duelChoreo";
import { BURST_GAP } from "../render/duelGunplay";
import type { GunParts } from "../render/duelGunParts";
import { weaponKind, type Look, type WeaponKind } from "../render/duelLook";
import { isStopped } from "../render/duelPose";
import { hash } from "../render/duelTempo";
import { buildWeapon } from "../render/duelWeapons";
import type { Piece } from "../sim/cover/ground";
import { clash, gunSound, inMetal, isBlunt, shieldSound, swingSound } from "./arms";
import { footing } from "./levels";

export interface Cue {
  at: number;
  sound: string;
  /** Who it comes from. */
  who: number;
  loud: number;
  rate: number;
  /** Seconds into the recording that belong at `at`: a swing starts before the blow lands. */
  lead: number;
  /** A place on the ground, when it doesn't come from the man himself. */
  spot?: { x: number; z: number };
}
/** When each man has his moment in the introduction (before 0), and when the last picture is. */
export interface Frame { salutes: number[]; end: number }
export interface Happening { at: number; actor: number; action: string; weapon?: string }

// ── Knobs ──
/** The loudest moment of a swing comes this long before the blow lands (seconds), and this far into its recording. */
const SWING_EARLY = 0.05, SWING_PEAK = 0.12;
/** Out of ten: how many swings a man grunts at, and how many wounds make him cry out (bad ones always do). */
const GRUNTS = 3, CRIES = 6;
/** Not again this soon after his last sound (seconds). */
const BREATH = 1.4;
const VOICES = ["a", "b", "c", "d"];

export function planCues(script: Script, men: { warrior: Warrior; look: Look; fallen: FallenMan | null }[], happened: Happening[], place: Place, cover: Piece[], seed: number, frame: Frame): Cue[] {
  const cues: Cue[] = [];
  const add = (at: number, sound: string, who: number, loud = 1, more: Partial<Cue> = {}) => cues.push({ at, sound, who, loud, rate: 1, lead: 0, ...more });
  const down = men.map((_, i) => script.beats.find((b) => b.kill && b.target === i)?.impact ?? Infinity);
  const kindOf = (who: number, name: string) => weaponKind(name, men[who].warrior.weapons.find((w) => w.name === name)?.range ?? "short");

  // ── Voices: each man has his own, a little higher or lower than the next with the same ──
  const spoke = men.map(() => -9), first = hash(seed) % VOICES.length;
  const cry = (at: number, who: number, what: "effort" | "hurt" | "die" | "shout", loud = 1) => {
    if (what === "effort" ? at - spoke[who] < BREATH : at > down[who] + 0.5) return;
    spoke[who] = at;
    add(at, `${what}-${VOICES[(first + who) % VOICES.length]}`, who, loud, { rate: 0.9 + (hash(seed + who * 31) % 17) / 100 });
  };

  for (const b of [...script.beats].sort((p, q) => p.impact - q.impact)) {
    const foe = men[b.target].look, metal = inMetal(foe), big = b.kill ? 1.25 : b.crit ? 1.15 : 0.85 + Math.min(0.2, b.damage / 100);
    const stopped = !b.hit && isStopped(b.reaction), blocked = b.reaction === "block" || b.reaction === "blockHigh";
    if (b.shot) {
      for (let i = 0; i < b.rounds; i++) {
        const at = b.impact + i * BURST_GAP, wood = b.piece !== undefined ? cover[b.piece]?.stuff === "wood" : place.town === "medieval";
        if (i < b.hits) add(at, "hit-bullet", b.target, big);
        else {
          if (b.piece === undefined) add(at, "bullet-pass", b.target);
          if (b.piece !== undefined || place.town) add(at + 0.01, wood ? "strike-wood" : "strike-stone", b.target);
          else add(at + 0.05, "strike-dirt", b.target, 0.7);
        }
      }
    } else if (b.ranged) {
      if (b.kind === "bow") {
        add(b.release - 0.95, "nock", b.actor);
        add(b.release, "bow", b.actor);
      } else add(b.release - SWING_EARLY, "swing-spear", b.actor, 1, { lead: SWING_PEAK });
      const stone = /sling|stone/i.test(b.weapon);
      if (b.kind === "bow") add(b.impact - 0.05, "arrow-pass", b.target, 1, { lead: Math.min(0.15, b.impact - b.release) });
      if (b.hit) {
        add(b.impact, metal ? "hit-metal" : stone ? "hit-blunt" : "hit-cut", b.target, 0.8 * big);
        if (!stone) add(b.impact, "arrow-stick", b.target, 0.4);
      } else if (stopped) {
        add(b.impact, blocked ? shieldSound(foe.shield) : "clash-light", b.target, 0.8);
        if (blocked && !stone) add(b.impact, "arrow-stick", b.target, 0.8);
      } else add(b.impact + 0.12, stone ? "strike-dirt" : "arrow-stick", b.target, 0.5);
    } else {
      add(b.impact - SWING_EARLY, swingSound[b.kind], b.actor, b.clip === "bash" ? 0.6 : b.clip === "thrust" ? 0.7 : 1, { lead: SWING_PEAK });
      if (b.kill || hash(seed + b.pick) % 10 < GRUNTS) cry(b.impact - 0.12, b.actor, "effort");
      const blunt = isBlunt(b.kind, b.weapon);
      if (b.hit) {
        add(b.impact, metal ? "hit-metal" : blunt ? "hit-blunt" : "hit-cut", b.target, big);
        if (metal && !blunt && (b.crit || b.kill)) add(b.impact + 0.02, "hit-cut", b.target, 0.8);
      } else if (stopped) {
        const with_ = script.weaponAt(b.target, b.impact);
        add(b.impact, blocked ? shieldSound(foe.shield) : clash(b.kind, b.weapon, kindOf(b.target, with_), with_), b.target);
      }
    }
    if (b.kill) cry(b.impact + 0.07, b.target, "die");
    else if (b.hit && (b.crit || hash(seed + b.pick * 3) % 10 < CRIES)) cry(b.impact + 0.06, b.target, "hurt", b.crit ? 1.15 : 0.85);
  }

  // ── Guns: the shots, working the action, and the loading drill ──
  const models = new Map<string, GunParts | undefined>();
  const gunAt = (who: number, t: number) => {
    const name = script.weaponAt(who, t), def = men[who].warrior.weapons.find((w) => w.name === name);
    if (!def?.firearm) return null;
    if (!models.has(name)) models.set(name, buildWeapon(kindOf(who, name), name).gun);
    return { def, parts: models.get(name) };
  };
  const guns = script.guns, shots = guns?.events ?? [];
  shots.forEach((g, i) => {
    const gun = gunAt(g.actor, g.at);
    if (!gun) return;
    if (g.what === "misfire") return void add(g.at, "cock", g.actor, 1.6);
    const [sound, rate] = gunSound(gun.def);
    add(g.at, sound, g.actor, g.follow ? 0.85 : 1, { rate });
    // He works the bolt, the lever or the pump, unless something else comes first.
    const next = Math.min(shots.slice(i + 1).find((o) => o.actor === g.actor)?.at ?? Infinity, down[g.actor]), after = (late: number, what: string) => g.at + late < next && add(g.at + late, what, g.actor);
    if (gun.parts?.pump) after(0.36, "pump");
    else if (gun.parts?.lever) {
      after(0.38, "bolt-open");
      after(0.66, "bolt-close");
    } else if (gun.parts?.bolt && gun.parts.load === "clip" && gun.def.speed < 60) {
      after(0.68, "bolt-open");
      after(1.02, "bolt-close");
    }
  });
  men.forEach((_, i) => {
    for (const n of guns?.noises(i, (t) => gunAt(i, t)?.parts) ?? []) if (n.at < down[i]) add(n.at, n.what, i);
  });

  // ── Feet ──
  men.forEach((_, i) => {
    for (const f of script.steps(i)?.footfalls() ?? []) if (f.at < down[i]) add(f.at, `step-${footing(place, Math.hypot(f.x, f.z))}`, i, f.hard, { spot: { x: f.x, z: f.z } });
  });

  // ── Men going down, and what falls out of their hands ──
  men.forEach(({ look, fallen }, i) => {
    for (const t of fallen?.thuds ?? []) {
      const spot = { x: t.x, z: t.z }, held = fallen!.weapon;
      if (t.what === "body") add(t.at, "body-fall", i, 0.25 + 0.85 * t.hard, { spot, rate: 1.15 - 0.2 * t.hard });
      else add(t.at, (t.what === "shield" ? shieldSound(look.shield) === "shield-metal" : fallsLikeMetal(kindOf(i, held), held)) ? "drop-metal" : "drop-wood", i, 1, { spot });
    }
  });

  // ── Drawing a blade, charging, and winning ──
  for (const h of happened) {
    if (h.action === "charge") cry(h.at + 0.1, h.actor, "shout");
    if (h.action !== "switchWeapon" || h.at < 0.05) continue;
    const kind = kindOf(h.actor, h.weapon ?? "");
    if (kind === "sword" || kind === "saber") add(h.at, "draw-blade", h.actor);
    else if (kind === "shortsword" || kind === "bayonet") add(h.at, "draw-knife", h.actor);
  }

  // ── The introduction: his gear shifts, his weapon is made ready, and a wild man roars ──
  const gear = (at: number, who: number, loud: number) => add(at, inMetal(men[who].look) ? "gear-metal" : "gear-cloth", who, loud);
  let roared = -9;
  frame.salutes.forEach((at, i) => {
    const kind = kindOf(i, script.weaponAt(i, 0)), gun = gunAt(i, 0), { style } = men[i].look, soft = men.length > 2 ? 0.7 : 1;
    gear(at, i, soft);
    if (gun) add(at + 0.4, gun.parts?.pump ? "pump" : gun.parts?.bolt ? "bolt-close" : "cock", i, soft);
    else if (kind === "sword" || kind === "saber") add(at + 0.2, "draw-blade", i, soft);
    else if (kind === "shortsword" || kind === "bayonet") add(at + 0.2, "draw-knife", i, soft);
    else if (kind === "bow") add(at + 0.4, "nock", i, 1.4 * soft);
    else add(at + 0.35, swingSound[kind], i, 0.7 * soft);
    // (One roar for a whole team.)
    if (style === "wild" && at - roared > 1.9) {
      cry(at + 0.45, i, "shout", 0.8);
      roared = at;
    }
    if (style === "agile" && !gun) add(at + 0.8, swingSound[kind], i, 0.7 * soft);
    gear(at + 1.35, i, 0.6 * soft);
    // (In a small squad nobody follows him straight away, so he fills the wait himself.)
    if (Math.min(-0.75, ...frame.salutes.filter((o) => o > at)) - at > 2.2) {
      add(at + 1.8, "breath", i, soft);
      gear(at + 2.3, i, 0.6 * soft);
    }
    // Then they all drop into their guard.
    add(-0.75 + (i % 5) * 0.06, "breath", i, 0.7 * soft);
    gear(-0.45 + (i % 5) * 0.05, i, 0.8 * soft);
  });

  // ── The end: he gets his breath back while the last echoes die away ──
  const won = men.map((_, i) => ({ i, at: script.wonAt(i) })).filter((w): w is { i: number; at: number } => w.at !== null).sort((a, b) => a.at - b.at);
  const left = won.length ? won : men.flatMap((_, i) => (down[i] === Infinity ? [{ i, at: frame.end - 5 }] : []));
  left.forEach(({ i, at }, n) => {
    const late = (n % 5) * 0.23, soft = left.length > 2 ? 0.7 : 1;
    // The proud ones shout as their arms go up. The others only bow their heads.
    const shouts = won.length > 0 && men[i].look.style !== "disciplined" && n < 5;
    gear(at + 0.8 + late, i, 0.7 * soft);
    if (shouts) cry(at + 2.05 + late, i, "shout", 0.9);
    else gear(at + 2.1 + late, i, 0.5 * soft);
    // He breathes ever more calmly until the last picture, but holds his breath to shout.
    for (let t = at + 1.2 + late, loud = 1; t < frame.end - 0.8; t += 1.05, loud *= 0.88) if (!shouts || Math.abs(t - (at + 2.3 + late)) > 0.4) add(t, "breath", i, loud * soft);
    // A squad cheers as the camera rises over the field: every man of a wild one, one or two of a proud one.
    if (won.length > 1 && (shouts || n < 2) && frame.end - at > 6) cry(frame.end - 2.9 + late, i, "shout", 0.75);
    if (n < 5) gear(frame.end - 1.9 + late, i, 0.5 * soft);
  });

  return cues;
}
const fallsLikeMetal = (kind: WeaponKind, name: string) => ["sword", "saber", "shortsword", "pistol", "axe"].includes(kind) || /mace|hammer/i.test(name);
