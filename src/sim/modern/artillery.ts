/** Guns miles away, called up by the officers' radios: a barrage before the attack, then whatever the observers can see. */
import type { Artillery } from "../../data/companies";
import { FIRE, TRENCH } from "../balance";
import { GAS } from "../balance";
import { gasWorth } from "./gas";
import { inFight, within, type Man, type Side, type Squad } from "./men";
import { ahead, known, type Battle } from "./squad";

export interface Battery {
  type: Artillery;
  left: number;
  /** When the next salvo goes off, and how many more are coming on the same spot. */
  next: number;
  more: number;
  x: number;
  z: number;
  /** A creeping barrage: how many lifts it has made, and when the next one is due. */
  lifts: number;
  liftAt: number;
  /** Gas salvos left of the whole allowance. */
  gas: number;
}
/** Seconds in the air, once fired. */
const FLIGHT = 16;

export function startGuns(b: Battle) {
  b.batteries = b.companies.map((c) => (c.artillery ? { type: c.artillery, left: c.artillery.salvos, next: 10, more: 0, x: 0, z: 0, lifts: 0, liftAt: 0, gas: c.artillery.gas ? Math.round(c.artillery.salvos * GAS.SHARE_OF_SALVOS) : 0 } : null)) as Battle["batteries"];
}

export function callArtillery(b: Battle) {
  b.batteries.forEach((g, k) => {
    const side = k as Side;
    if (!g || g.left < 1 || b.t < g.next) return;
    const eyes = observer(b, side);
    if (!eyes) return void (g.next = b.t + 10);
    const digs = !!b.companies[side].trenches, opening = digs ? TRENCH.BOMBARDMENT : FIRE.BARRAGE_SECONDS;
    if (b.attacking[side] && b.t < opening) barrage(b, g, side, digs);
    else if (g.more < 1) {
      const e = target(b, side);
      if (!e) return void (g.next = b.t + 5);
      [g.x, g.z, g.more, g.next] = [e.seenX, e.seenZ, 3, b.t + g.type.delay];
      return;
    }
    g.next = b.t + g.type.every * (0.85 + b.rng() * 0.3);
    g.more--;
    // The men may have moved up since the guns were called.
    if (b.squads.some((s) => s.side === side && inFight(s) && within(s, g, FIRE.SHELL_SAFETY))) return void (g.more = 0);
    g.left--;
    // A salvo of gas instead of high explosive, when the guns have it and our own men are well clear.
    const shell = g.type.gas && g.gas > 0 && gasWorth(b, side, g) ? "gas" : "he";
    if (shell === "gas") {
      g.gas--;
      b.log(side, "gas", `${g.type.gas!.name} on the far trench.`);
      for (let n = 0; n < Math.max(1, Math.round(g.type.guns / GAS.PER_CLOUD)); n++) {
        const a = b.rng() * Math.PI * 2, d = FIRE.SHELL_SPREAD * Math.sqrt(b.rng());
        b.bombs.push({ lands: b.t + FLIGHT + b.rng() * 3, x: g.x + Math.sin(a) * d, z: g.z + Math.cos(a) * d, by: eyes, blast: 0, what: "gas", gas: g.type.gas!.strength });
      }
      return;
    }
    for (let n = 0; n < g.type.guns; n++) {
      const a = b.rng() * Math.PI * 2, d = FIRE.SHELL_SPREAD * Math.sqrt(b.rng());
      b.bombs.push({ lands: b.t + FLIGHT + b.rng() * 3, x: g.x + Math.sin(a) * d, z: g.z + Math.cos(a) * d, by: eyes, blast: g.type.blast, what: "howitzer" });
    }
  });
}

/**
 * Nobody has seen the enemy yet, but everyone knows which hedge he must be behind. A creeping barrage
 * instead walks forward in lifts of about a hundred yards, and the infantry walk after it.
 */
function barrage(b: Battle, g: Battery, side: Side, digs: boolean) {
  const wide = b.field.half ? 0.62 : 0.4;
  g.x = (b.rng() * 2 - 1) * wide * (b.field.half?.width ?? FIRE.HALF_WIDTH);
  g.z = ahead(side) * (50 + (b.rng() < 0.25 ? 82 : 0));
  g.more = 1;
  if (!digs || !g.type.creeping) return;
  // It starts on the enemy's wire and his front trench, then lifts onto the trenches behind.
  if (b.t >= g.liftAt) {
    g.liftAt = b.t + TRENCH.LIFT_SECONDS;
    g.lifts++;
  }
  g.z = ahead(side) * (TRENCH.FRONT - TRENCH.WIRE_OUT + g.lifts * TRENCH.LIFT_METRES);
}

/** How far forward this side's own barrage is falling now, or null when there is none. */
export function barrageLine(b: Battle, side: Side): number | null {
  const g = b.batteries[side];
  if (!g || g.left < 1 || !g.type.creeping || !b.attacking[side] || !b.companies[side].trenches) return null;
  return b.t < TRENCH.BOMBARDMENT ? g.z : null;
}

/**
 * Men who press too close behind their own creeping barrage get caught by it. A squad that has walked
 * inside the safe distance has, in the time between one lift of the barrage and the next, about one
 * shell fall among it, and that shell does half the usual blast because it is falling short rather than
 * being aimed at them.
 */
export function ownShells(b: Battle) {
  for (const side of [0, 1] as Side[]) {
    const line = barrageLine(b, side), gun = b.batteries[side];
    if (line === null || !gun) continue;
    const dir = ahead(side);
    for (const s of b.squads) {
      if (s.side !== side || !inFight(s) || s.hull) continue;
      if (dir * s.z < dir * line - TRENCH.LIFT_FOLLOW) continue;
      if (b.rng() > b.dt / TRENCH.LIFT_SECONDS) continue;
      const m = s.ok[Math.floor(b.rng() * s.ok.length)];
      if (!m) continue;
      b.bombs.push({ lands: b.t + 0.4, x: m.x, z: m.z, by: m, blast: gun.type.blast * TRENCH.OWN_SHELLS, what: "howitzer" });
      b.log(side, "short", `${s.name} is walking into its own barrage.`, s.i);
    }
  }
}

/** An officer who can still look up and talk into a radio. */
const observer = (b: Battle, side: Side): Man | undefined =>
  b.squads.filter((s) => s.side === side && s.kind === "hq" && inFight(s) && s.pin < FIRE.PIN_HALTS).flatMap((s) => s.ok).find((m) => m.leader);

/** The thickest knot of enemies that somebody has seen lately, well away from our own men. */
function target(b: Battle, side: Side): Squad | null {
  let best: Squad | null = null, most = 0;
  const seen = b.squads.filter((e) => e.side !== side && inFight(e) && !e.hull && known(b, e, 40)), mine = b.squads.filter((s) => s.side === side && inFight(s));
  for (const e of seen) {
    const at = { x: e.seenX, z: e.seenZ };
    if (mine.some((s) => within(s, at, FIRE.SHELL_SAFETY))) continue;
    const worth = seen.reduce((n, o) => n + (within(at, { x: o.seenX, z: o.seenZ }, 55) ? o.ok.length : 0), 0) + (e.kind === "mg" || e.tube ? 6 : 0);
    if (worth > most) [best, most] = [e, worth];
  }
  return best;
}
