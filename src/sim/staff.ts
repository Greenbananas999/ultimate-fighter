/**
 * The general during the battle. Every so often he looks at what he can see and what has been reported to him,
 * and may change his mind: fill a gap, guard a flank, or push fresh troops through a hole in the enemy line.
 * How quickly he looks and how much he notices depends on his tactics score. Numbers in balance.ts under THE GENERAL'S EYE.
 */
import type { Army } from "../data/schemas";
import * as B from "./balance";
import { active, attackAngle, dist, isRanged, type Reg, type Side } from "./battle";
import type { Command } from "./command";
import { isFoot } from "./march";
import type { Ranks } from "./ranks";
import type { Rng } from "./rng";
import type { Sight } from "./sight";

export class Staff {
  private next: [number, number] = [B.FIRST_LOOK, B.FIRST_LOOK + 3];
  /** Holes already dealt with, so he doesn't send everyone to the same one. */
  private handled = new Set<string>();

  constructor(private armies: Army[], private regs: Reg[], private command: Command, private sight: Sight, private ranks: Ranks, private rng: Rng) {}

  update(t: number, fallen: [boolean, boolean], leaving: [boolean, boolean]) {
    for (const s of [0, 1] as Side[]) {
      if (t < this.next[s]) continue;
      const wits = fallen[s] ? B.DEPUTY_TACTICS : this.armies[s].general.tactics;
      this.next[s] = t + B.LOOK_SECONDS * (2 - wits / 100);
      if (leaving[s] || this.rng() > wits / 100) continue; // missed it
      this.think(s, t);
    }
  }

  private think(s: Side, t: number) {
    const own = this.regs.filter((r) => r.info.side === s), foes = this.regs.filter((f) => f.info.side !== s && active(f) && this.sight.reported(f, t));
    const spare = own.filter((r) => active(r) && r.state === "idle" && !r.away && !r.wild && !r.passage && r.tired < 0.55 && r.morale > 45 && r.data.type !== "artillery" && !isRanged(r) && !this.command.expecting(r, t) && !this.ranks.holdsLine(r)); // never pull a regiment out of the line: that is how gaps are made
    if (!spare.length || !foes.length) return;
    const near = (rs: Reg[], p: Reg) => rs.filter((r) => dist(r, p) < B.RESERVE_REACH).sort((a, b) => dist(a, p) - dist(b, p))[0];
    const send = (key: string, who: Reg | undefined, at: Reg, note: string) => {
      if (!who) return false;
      this.handled.add(key);
      this.command.send(who, { when: "start", value: 0, do: "attack", x: null, z: null, prefer: [], target: at.i, note }, t);
      return true;
    };

    // 1. Someone is about to be hit from the side or behind.
    for (const f of foes) {
      const victim = f.target >= 0 ? this.regs[f.target] : null;
      if (!victim || victim.info.side !== s || victim.state !== "engaged" || f.state === "engaged" || isRanged(f) || dist(f, victim) > B.FLANK_ALARM || attackAngle(f, victim) === "front" || this.handled.has(`flank${f.i}`)) continue;
      if (send(`flank${f.i}`, near(spare, victim), f, `Stop ${f.info.name} before they reach our flank!`)) return;
    }
    // 2. One of ours has broken, or is about to: put someone in its place.
    for (const r of own) {
      if (r.data.type === "archer" || r.data.type === "skirmisher") continue; // light troops are meant to fall back
      const gone = r.state === "routing" || r.state === "destroyed" || r.state === "fled";
      if (!(gone ? t - r.brokeAt < B.GAP_NEWS_SECONDS : r.state === "engaged" && r.morale < B.SHAKY) || this.handled.has(`gap${r.i}`)) continue;
      const foe = near(foes.filter((f) => !isRanged(f)), gone ? { ...r, x: r.brokeX, z: r.brokeZ } : r);
      if (foe && send(`gap${r.i}`, near(spare.filter((x) => isFoot(x) || foe.data.type === "cavalry"), foe), foe, "Fill that gap!")) return;
    }
    // 3. One of theirs has broken: drive fresh men into the hole and onto its neighbours.
    for (const f of this.regs) {
      if (f.info.side === s || f.state !== "routing" || t - f.brokeAt > B.GAP_NEWS_SECONDS || this.handled.has(`hole${f.i}`)) continue;
      const next = near(foes.filter((x) => x.state === "engaged"), { ...f, x: f.brokeX, z: f.brokeZ });
      if (next && send(`hole${f.i}`, near(spare.sort((a, b) => Number(b.data.type === "cavalry") - Number(a.data.type === "cavalry")), next), next, "They've broken there. Into the hole!")) return;
    }
  }
}
