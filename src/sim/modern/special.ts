/** Specialists: engineers with explosives, and gun crews with a cannon on wheels. */
import { FIRE } from "../balance";
import { barrier, breakThrough, hides } from "./ground";
import { burst } from "./heavy";
import { gap, type Squad } from "./men";
import { localWords } from "./places";
import { shootCannon } from "./tank";
import { ahead, known, type Battle } from "./squad";

/** Engineers in an attack: blow a hole in the bank they are lying behind, and throw a charge at whoever is close beyond it. */
export function useCharges(b: Battle, s: Squad) {
  if (s.charges < 1 || s.pinnedNow || !s.ok.length || s.orders?.steps[s.step].do !== "assault") return void (s.fuseAt = -1);
  const e = b.squads[s.target];
  if (e && !e.hull && known(b, e, 6) && gap(s, e) < FIRE.CHARGE_THROW && !b.squads.some((o) => o.side === s.side && o.ok.some((m) => gap(m, e) < 6))) {
    s.charges--;
    b.log(s.side, "charge", `${s.name} throw a charge at ${e.name}.`, s.i);
    return burst(b, s.ok[0], e.x, e.z, FIRE.CHARGE_BLAST, "charge");
  }
  if (!s.arrived || s.rush || !b.attacking[s.side]) return void (s.fuseAt = -1);
  const by = s.ok.reduce((p, m) => (Math.abs(m.x - s.x) < Math.abs(p.x - s.x) ? m : p)), beyond = { x: by.x, z: by.z + ahead(s.side) * 7 }, wall = barrier(b.field, by.x, by.z, beyond.x, beyond.z);
  if (!wall || !hides(wall)) return void (s.fuseAt = -1);
  if (s.fuseAt < 0) return void (s.fuseAt = b.t + FIRE.CHARGE_SECONDS);
  if (b.t < s.fuseAt) return;
  const hole = breakThrough(b.field, by, beyond, FIRE.TANK_GAP + 1);
  s.fuseAt = -1;
  s.charges--;
  if (!hole) return;
  b.onGap(hole);
  b.onShot({ t: b.t, from: by.i, x: hole.x, z: hole.z, rounds: 0, hit: false, what: "charge" });
  b.log(s.side, "charge", `${s.name} blow a hole in the ${localWords("hedge", b.field)}.`, s.i);
}

/** A towed gun: the crew push it up to the hedge, then serve it like a tank's cannon. */
export function serveGun(b: Battle, s: Squad) {
  const p = s.piece!;
  if (p.towed || s.ok.length < 2 || s.pinnedNow || s.state === "fallingBack" || s.state === "rallying") return;
  const d = gap(p, s);
  if (d > 1.5 && s.arrived) {
    if (s.ok.length < 3) return;
    const go = Math.min(d, FIRE.PUSH_GUN * b.dt);
    p.x += ((s.x - p.x) / d) * go;
    p.z += ((s.z - p.z) / d) * go;
    return;
  }
  if (!s.arrived) return;
  // Lying in wait for tanks, the crew let anything smaller go by.
  if (s.heldFire && b.squads.some((e) => e.side !== s.side && e.hull && !e.hull.dead && known(b, e, 5) && gap(s, e) < FIRE.GUN_WAITS)) s.heldFire = false;
  if (!s.heldFire) shootCannon(b, s, p);
}
