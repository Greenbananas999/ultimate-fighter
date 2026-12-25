/** Guns miles away, called up by the officers' radios: a barrage before the attack, then whatever the observers can see. */
import type { Artillery } from "../../data/companies";
import { FIRE } from "../balance";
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
}
/** Seconds in the air, once fired. */
const FLIGHT = 16;

export function startGuns(b: Battle) {
  b.batteries = b.companies.map((c) => (c.artillery ? { type: c.artillery, left: c.artillery.salvos, next: 10, more: 0, x: 0, z: 0 } : null)) as Battle["batteries"];
}

export function callArtillery(b: Battle) {
  b.batteries.forEach((g, k) => {
    const side = k as Side;
    if (!g || g.left < 1 || b.t < g.next) return;
    const eyes = observer(b, side);
    if (!eyes) return void (g.next = b.t + 10);
    if (b.attacking[side] && b.t < FIRE.BARRAGE_SECONDS) barrage(b, g, side);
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
    for (let n = 0; n < g.type.guns; n++) {
      const a = b.rng() * Math.PI * 2, d = FIRE.SHELL_SPREAD * Math.sqrt(b.rng());
      b.bombs.push({ lands: b.t + FLIGHT + b.rng() * 3, x: g.x + Math.sin(a) * d, z: g.z + Math.cos(a) * d, by: eyes, blast: g.type.blast, what: "howitzer" });
    }
  });
}

/** Nobody has seen the enemy yet, but everyone knows which hedge he must be behind. */
function barrage(b: Battle, g: Battery, side: Side) {
  const wide = b.field.half ? 0.62 : 0.4;
  g.x = (b.rng() * 2 - 1) * wide * (b.field.half?.width ?? FIRE.HALF_WIDTH);
  g.z = ahead(side) * (50 + (b.rng() < 0.25 ? 82 : 0));
  g.more = 1;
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
