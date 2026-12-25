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
/** The introduction (before 0): when each picture begins and who is in it, and when each man starts his salute. And when the last picture is. */
export interface Frame { cards: { at: number; men: number[] }[]; salutes: number[]; end: number }
export interface Happening { at: number; actor: number; action: string; weapon?: string }

// ── Knobs ──
/** The loudest moment of a swing comes this long before the blow lands (seconds), and this far into its recording. */
const SWING_EARLY = 0.05, SWING_PEAK = 0.12;
/** A rustle of cloth or mail is at its loudest this far into its recording. */
const GEAR_PEAK = 0.13;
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

  // ── The weight under a killing blow and a bad wound ──
  const lastKill = Math.max(...script.beats.filter((b) => b.kill).map((b) => b.impact));
  for (const b of script.beats) if (b.kill || (b.crit && b.hit)) add(b.impact, "weight", b.target, !b.kill ? 0.4 : b.impact === lastKill ? 1 : 0.65);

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

  // ── Feet (ten men make a patter, so each is a little softer) ──
  // Men who set off together run exactly in step, and three feet at once make a bang. So each man is heard a touch early or late, with his own tread.
  const crowd = men.length > 2 ? 0.75 : 1;
  men.forEach((_, i) => {
    const own = men.length > 2 ? ((i * 0.382) % 1) - 0.5 : 0;
    for (const f of script.steps(i)?.footfalls() ?? []) if (f.at < down[i]) add(f.at + own * 0.12, `step-${footing(place, Math.hypot(f.x, f.z))}`, i, f.hard * crowd, { spot: { x: f.x, z: f.z }, rate: 1 + own * 0.2 });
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

  // ── The introduction: a drum as each side is shown, then only what is seen to move ──
  const gear = (at: number, who: number, loud: number) => add(at, inMetal(men[who].look) ? "gear-metal" : "gear-cloth", who, loud, { lead: GEAR_PEAK });
  for (const { at, men: shown } of frame.cards) {
    add(at + 0.06, "drum", shown[0], 1);
    // (In a squad the first three speak for all of them, and only one of them roars.)
    const wild = shown.find((i) => men[i].look.style === "wild"), few = shown.length > 1 ? 0.8 : 1;
    for (const i of shown.slice(0, 3)) {
      const t = frame.salutes[i], { style } = men[i].look, name = script.weaponAt(i, 0);
      gear(t + 0.3, i, few);
      if (style === "agile" && !men[i].warrior.weapons.find((w) => w.name === name)?.firearm) {
        // His hands whirl out and back.
        add(t + 0.32, "swing-light", i, 0.6 * few, { lead: SWING_PEAK, rate: 0.9 });
        add(t + 0.85, "swing-light", i, 0.45 * few, { lead: SWING_PEAK, rate: 0.82 });
      }
      gear(t + 1.5, i, 0.6 * few);
      // At the last moment they drop into their guard.
      gear(-0.25 + 0.04 * (i % 3), i, 0.8 * few);
    }
    if (wild !== undefined) cry(frame.salutes[wild] + 0.5, wild, "shout", 0.8);
  }

  // ── The end: he straightens up, raises his weapon and gets his breath back. The drum closes the last picture ──
  const won = men.map((_, i) => ({ i, at: script.wonAt(i) })).filter((w): w is { i: number; at: number } => w.at !== null).sort((a, b) => a.at - b.at);
  const left = won.length ? won : men.flatMap((_, i) => (down[i] === Infinity ? [{ i, at: frame.end - 5 }] : []));
  left.slice(0, 5).forEach(({ i, at }, n) => {
    const late = n * 0.23, few = left.length > 2 ? 0.8 : 1;
    // The proud ones only bow their heads. The others shout as their arms go up.
    const shouts = won.length > 0 && men[i].look.style !== "disciplined";
    gear(at + 1 + late, i, few);
    gear(at + 1.95 + late, i, 0.8 * few);
    if (shouts) cry(at + 2.05 + late, i, "shout", 0.9);
    // Fast at first, then ever slower and softer.
    if (n < 2) for (let t = at + 1.25 + late, gap = 1.05, loud = 1; t < frame.end - 0.9; t += gap, gap *= 1.17, loud *= 0.85) if (!shouts || t < at + 1.6 + late || t > at + 3.3 + late) add(t, "breath", i, loud, { rate: 1.06 - 0.05 * gap + 0.04 * n });
    // A squad cheers as the camera rises over the field: every man of a wild one, one or two of a proud one.
    if (won.length > 1 && (shouts || n < 2) && frame.end - at > 6) cry(frame.end - 2.9 + late, i, "shout", 0.75);
  });
  if (left.length) add(frame.end - 0.04, "drum", left[0].i, 0.8, { rate: 0.94 });

  return cues;
}
const fallsLikeMetal = (kind: WeaponKind, name: string) => ["sword", "saber", "shortsword", "pistol", "axe"].includes(kind) || /mace|hammer/i.test(name);
