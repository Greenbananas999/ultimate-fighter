/** Broken troops who stop running. If nobody is chasing them, officers can sometimes form them up again. Numbers in balance.ts under RALLYING. */
import * as B from "./balance";
import { active, dist, type BattleEvent, type Reg, type Side } from "./battle";
import type { Rng } from "./rng";

/** One step for a running regiment. True once the men have stopped to form up. */
export function tryRally(r: Reg, regs: Reg[], leadership: number, t: number, dt: number, rng: Rng, log: (t: number, side: Side, kind: BattleEvent["kind"], text: string) => unknown): boolean {
  if (t - r.brokeAt < B.RUN_AT_LEAST || r.rallies >= (r.combat.grit >= B.RALLY_TWICE_GRIT ? 2 : 1) || r.alive < r.info.start * B.RALLY_MIN_MEN) return false;
  if (regs.some((f) => f.info.side !== r.info.side && active(f) && dist(r, f) < B.RALLY_SAFE)) return false;
  const general = regs.some((g) => g.info.side === r.info.side && g.info.isGeneral && active(g) && dist(g, r) < B.RALLY_GENERAL);
  if (rng() > B.RALLY_CHANCE * (0.5 + leadership / 100) * (0.5 + r.combat.grit / 100) * (general ? 2 : 1) * dt) return false;
  r.rallies++;
  r.state = "rallying";
  r.formedAt = t + B.RALLY_FORM_SECONDS * (1.5 - r.form.cohesion / 100);
  r.morale = B.RALLIED_MORALE;
  r.disorder = 1;
  r.target = r.breakOff = r.bayonet = r.squareAt = -1;
  r.facing = r.info.side === 0 ? 0 : Math.PI;
  log(t, r.info.side, "rally", `${r.info.name} stop running and form up again.`);
  return true;
}
