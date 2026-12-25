/** Half-tracks, trucks and jeeps: bring a squad or a gun up behind the last hedge, let it out, then help or get out of the way. */
import { FIRE } from "../balance";
import { sight, sizeOf, takeCover, type Spot } from "./ground";
import { drive, onField, ownSpace, sendTo, type Driven } from "./drive";
import { inFight, refresh, within, type Squad } from "./men";
import { shootCannon } from "./tank";
import { ahead, followPlan, known, type Battle } from "./squad";

/** Before the fight: passengers get in if they have somewhere to go, otherwise the vehicle parks behind them. */
export function board(b: Battle) {
  for (const s of b.squads) {
    if (s.kind !== "carrier" || !s.hull) continue;
    const name = b.companies[s.side].units[s.i - b.squads.find((o) => o.side === s.side)!.i].carries, load = b.squads.find((o) => o.side === s.side && o.company === s.company && o.name === name);
    if (!load) continue;
    const dir = ahead(s.side), h = s.hull, rides = b.attacking[s.side] && !!load.orders?.steps.some((q) => q.x !== null && q.do !== "hold");
    const at = ownSpace(b, s as Driven, onField(b, rides ? load : { x: load.x + 6, z: load.z - dir * 42 }));
    [h.x, h.z] = [at.x, at.z];
    if (rides) {
      s.load = load;
      load.aboard = s;
      load.dugIn = false;
      if (load.piece) load.piece.towed = true;
    }
    sitIn(s as Driven);
  }
}
/** Crew and passengers are wherever the vehicle is. */
function sitIn(s: Driven) {
  const h = s.hull;
  for (const q of [s, s.load])
    if (q && (q === s || q.aboard === s)) {
      for (const m of q.men) if (m.life === "ok") [m.x, m.z, m.pose, m.facing] = [h.x, h.z, "kneel", h.yaw];
      [q.x, q.z] = [h.x, h.z];
    }
  const p = s.load?.piece;
  if (p?.towed) [p.x, p.z, p.yaw, p.aim] = [h.x - Math.sin(h.yaw) * 5.4, h.z - Math.cos(h.yaw) * 5.4, h.yaw + Math.PI, h.yaw + Math.PI];
}

export function commandCarrier(b: Battle, s: Driven) {
  const h = s.hull, load = s.load, dir = ahead(s.side);
  if (load?.aboard === s) {
    followPlan(b, load);
    const step = load.orders!.steps[load.step];
    if (!load.ok.length || step.do === "assault" || inDanger(b, s)) letOut(b, s, load);
    else {
      load.state = "riding";
      if (step.x !== null && s.placed !== `ride${load.step}`) {
        s.placed = `ride${load.step}`;
        // Stop one short run behind the hedge the men are to line.
        sendTo(s, onField(b, { x: step.x, z: step.z! - dir * (load.piece ? 9 : FIRE.DROP_SHORT) }));
      }
      if (step.x !== null && s.arrived && s.placed === `ride${load.step}`) letOut(b, s, load);
    }
  } else if (s.placed !== "after" && b.t > s.boundAt + 4 && load) {
    s.placed = "after";
    if (h.type.bulletproof > 0) {
      // Its machine gun is worth having at the hedge.
      const { spots, covered } = takeCover(b.field, h, { x: h.x, z: h.z + dir * 60 }, 1, 30);
      sendTo(s, covered ? { x: spots[0].x, z: spots[0].z - dir * 2.2 } : ownSpace(b, s, h));
    } else sendTo(s, onField(b, { x: h.x, z: -dir * (sizeOf(b.field).depth - 25) }));
  }
  drive(b, s);
  if (h.type.cannon) shootCannon(b, s, h);
  sitIn(s);
  s.state = h.speed > 0.1 ? "moving" : s.target >= 0 ? "firing" : "holding";
}

/** Thin sides and a load of men: at the first sign of trouble everybody gets out. */
function inDanger(b: Battle, s: Driven): boolean {
  if (b.t - s.underFire < 3) return true;
  return b.squads.some((e) => {
    if (e.side === s.side || !inFight(e) || !known(b, e, 5)) return false;
    const at: Spot = { x: e.seenX, z: e.seenZ };
    return within(s, at, FIRE.CARRIER_DANGER) && sight(b.field, s.hull.x, s.hull.z, at.x, at.z).clear;
  });
}

export function letOut(b: Battle, s: Driven, load: Squad) {
  const h = s.hull, back = { x: -Math.sin(h.yaw), z: -Math.cos(h.yaw) };
  load.aboard = null;
  load.state = "moving";
  load.placed = "";
  load.arrived = false;
  load.ok.forEach((m, k) => {
    const side = (k % 2 ? 1 : -1) * (1.6 + Math.floor(k / 4) * 1.1), off = 2.2 + (k % 4) * 1.2;
    [m.x, m.z] = [h.x + back.x * off + back.z * side, h.z + back.z * off - back.x * side];
    m.to = { x: m.x, z: m.z };
    m.reload = Math.max(m.reload, 2);
  });
  if (load.piece?.towed) {
    load.piece.towed = false;
    load.piece.yaw = load.piece.aim = ahead(load.side) > 0 ? 0 : Math.PI;
  }
  refresh(load);
  h.goal = null;
  s.boundAt = b.t;
  b.log(s.side, "dismount", `${load.name} get out of the ${h.type.name}.`, load.i);
}
