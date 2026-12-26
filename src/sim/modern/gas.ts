/**
 * Gas shells and gas masks, as they mattered to a fight.
 *
 * Gas is modelled as a cloud that drifts with the wind and thins out: it blinds men, slows them, frightens
 * them and forces them into masks they can barely see or aim through. It rarely kills. That is the main
 * thing the record agrees on: gas caused about a million casualties and roughly 90,000 deaths, so most men
 * it touched were out of the fight for days or weeks and then came back. Nothing here describes how any
 * agent is made or used; the numbers are game weights, in balance.ts under GAS.
 */
import { FIRE, GAS } from "../balance";
import type { Cloud } from "./ground";
import { inFight, inside, type Man, type Side } from "./men";
import { scare } from "./shooting";
import type { Battle } from "./squad";

/** Lay a cloud of gas where a gas shell has burst. */
export function gasCloud(b: Battle, x: number, z: number, strength: number) {
  (b.field.gas ??= []).push({ x, z, r: GAS.RADIUS[0] * strength, thick: Math.min(1, strength), until: b.t + GAS.SECONDS * strength });
  b.onShot({ t: b.t, from: 0, x, z, rounds: 0, hit: false, what: "gas" });
}

/** Is a man in gas thick enough to matter, and how thick? */
function inGas(clouds: Cloud[], m: Man): number {
  let worst = 0;
  for (const c of clouds) {
    const d2 = (c.x - m.x) ** 2 + (c.z - m.z) ** 2;
    if (d2 > c.r * c.r) continue;
    // Thickest in the middle, thinning to nothing at the edge.
    worst = Math.max(worst, c.thick * (1 - Math.sqrt(d2) / c.r));
  }
  return worst;
}

/** Every step: clouds drift and thin, men mask up, and whoever is in the gas suffers for it. */
export function driftGas(b: Battle) {
  const clouds = b.field.gas;
  if (!clouds?.length) return;
  const wind = b.field.wind ?? { x: 0, z: 0 };
  for (const c of clouds) {
    c.x += wind.x * b.dt;
    c.z += wind.z * b.dt;
    // It spreads as it drifts, and goes on thinning until there is nothing left of it.
    c.r = Math.min(GAS.RADIUS[1], c.r + 0.35 * b.dt);
    c.thick = Math.max(0, c.thick - GAS.FADES * b.dt);
  }
  b.field.gas = clouds.filter((c) => c.thick > 0.02 && c.until > b.t);

  for (const s of b.squads) {
    if (!inFight(s) || inside(s)) continue; // men buttoned up inside a vehicle are out of it
    let worst = 0;
    for (const m of s.ok) {
      const thick = inGas(b.field.gas, m);
      if (thick > 0) {
        worst = Math.max(worst, thick);
        // The alarm: gongs, shouting, an empty shell case beaten with a bayonet. Then the mask goes on.
        if (m.maskAt < 0) m.maskAt = b.t + GAS.MASK_SECONDS * (1.4 - b.companies[s.side].stats.training / 150);
        if (!m.masked && b.t >= m.maskAt) m.masked = true;
        m.gassed += b.dt;
        // Down in a trench the gas settles and lies, so there is no shelter in being low.
        const odds = (m.masked ? GAS.HURT_MASKED : GAS.HURT_UNMASKED) * thick * b.dt;
        if (b.rng() < odds) gasHit(b, m);
      } else if (m.masked && b.t - m.maskAt > 60) {
        // Clear air for a while: masks come off, because nobody could fight in one for long.
        m.masked = false;
        m.maskAt = -1;
      }
    }
    if (worst <= 0) continue;
    s.nerve -= GAS.NERVE * worst * b.dt;
    scare(b, s, s.x, s.z, GAS.PIN * worst * b.dt, 40);
  }
}

/** A man the gas has caught. Most are blinded or choking rather than killed. */
function gasHit(b: Battle, m: Man) {
  if (m.life !== "ok") return;
  b.onHit(m, m, "gas"); // nobody aimed this at him in particular, so he counts as his own side's business
  // onHit settles killed or wounded by rifle-fire odds; gas was far less deadly than that, so most are sent back as wounded.
  if ((m.life as string) === "dead" && b.rng() > GAS.KILLED_SHARE / FIRE.KILLED_SHARE) m.life = "wounded";
}

/** How well a man can shoot and how fast he can move with his mask on. */
export const maskedAim = (m: Man) => (m.masked ? GAS.MASKED_AIM : 1);
export const maskedSpeed = (m: Man) => (m.masked ? GAS.MASKED_SPEED : 1);

/** Is this a good spot to drop gas: enemies there, and none of ours anywhere near? */
export function gasWorth(b: Battle, side: Side, at: { x: number; z: number }): boolean {
  if (b.squads.some((s) => s.side === side && inFight(s) && (s.x - at.x) ** 2 + (s.z - at.z) ** 2 < GAS.SAFETY ** 2)) return false;
  // Gas drifts: never put it upwind of our own men either.
  const wind = b.field.wind ?? { x: 0, z: 0 }, blown = { x: at.x + wind.x * 60, z: at.z + wind.z * 60 };
  return !b.squads.some((s) => s.side === side && inFight(s) && (s.x - blown.x) ** 2 + (s.z - blown.z) ** 2 < (GAS.SAFETY * 0.7) ** 2);
}
