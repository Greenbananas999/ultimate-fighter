/**
 * The two ways a trench army fought: going over the top behind a barrage, and holding a trench line in depth.
 *
 * These stand beside the 1944 plans in captain.ts and are written in the same language of orders, so an AI
 * captain can still overrule them. The shape comes from the 1916-1918 manuals: wave after wave leaves the
 * jumping-off trench a minute apart, walks to keep behind its own shells, bunches at the gaps in the wire,
 * and goes in with the bomb and the bayonet at the end. The defence holds the front trench thinly and keeps
 * its weight back for a counterattack, the way the Germans did from 1917.
 */
import type { Company } from "../../data/companies";
import { TRENCH } from "../balance";
import type { Hand } from "./captain";
import type { FireField } from "./ground";
import type { FirePlan, FOrder, Stance } from "./orders";

/** Which way round the field a flank attack goes, by where the wire is thinnest. Any gap is better than none. */
function thinnestWire(field: FireField, middle: number): 1 | -1 {
  let left = 0, right = 0;
  for (const l of field.lines) {
    if (l.style !== "wire") continue;
    const at = (l.ax + l.bx) / 2 - middle, len = Math.hypot(l.bx - l.ax, l.bz - l.az);
    if (at < 0) left += len;
    else right += len;
  }
  return right <= left ? 1 : -1;
}

/**
 * Over the top: waves of men walking behind the barrage, bombers for the trench itself, machine guns and
 * mortars firing them in from behind, and one company's worth of men kept back to hold whatever is taken.
 */
export function overTheTop(hand: Hand, stance: Stance, field: FireField, c: Company, middle = 0): FirePlan {
  const { platoons, guns, mortars, tanks, engineers, scouts, snipers, cars, antitank } = hand;
  const parts = platoons.length > 1 ? platoons : platoons[0].map((u) => [u]);
  const [first, second = [], third = [], ...rest] = parts, spare = [...third, ...rest.flat()];
  const small = platoons.length === 1, s = thinnestWire(field, middle);
  const order = (units: number[], right: number, forward: number, why: string, steps: FOrder["steps"]): FOrder[] =>
    units.length ? [{ units, right: right + middle, forward, why, steps: steps.map((q) => (q.right == null ? q : { ...q, right: q.right + middle })) }] : [];
  /** Mortars and machine guns stay in the trench line and shoot the attack in. */
  const support = (units: number[], right: number, why: string) => order(units, right, -TRENCH.FRONT - 6, why, [{ when: "start", do: "support", right, forward: -TRENCH.FRONT - 6 }]);

  if (stance === "defend") {
    const back = -TRENCH.FRONT - TRENCH.SUPPORT;
    return {
      name: "Hold the line, then counterattack",
      idea: "Only enough men in the fire trench to work the rifles and the guns. The weight waits in the support trench and takes the trench back before they can consolidate it.",
      orders: [
        ...order(first, -60, -TRENCH.FRONT, "The fire bays on our left. The wire in front funnels them onto the guns.", [{ when: "start", do: "ambush", note: "nobody fires until I fire" }]),
        ...order(second, 60, -TRENCH.FRONT, "The fire bays on our right, so the whole front is held.", [{ when: "start", do: "ambush", note: "wait for them to reach the wire" }]),
        ...order(spare, 0, back, "Back in the support trench, out of the shelling, ready to come up the communication trenches.", [
          { when: "start", do: "hold" },
          { when: "we_waver", do: "assault", note: "up the communication trench and throw them out" },
          { when: "enemy_breaks", do: "assault", note: "now, before they can dig in" },
        ]),
        ...support(guns.slice(0, 1), small ? 0 : -150, small ? "From here the gun sweeps the whole width of the wire." : "On the left, firing across the front of the wire, not out at it."),
        ...support(guns.slice(1), 150, "On the right, so the two guns cross their fire over the wire."),
        ...support(antitank, 14, "Laid on the gap in the wire, in case they bring a tank through it."),
        ...support(snipers, small ? 70 : 120, "Officers, and anyone showing himself on the parapet."),
        ...order(scouts, -s * (small ? 80 : 180), -TRENCH.FRONT, "Listening post out in a shell hole, to hear them coming.", [{ when: "start", do: "ambush" }]),
        ...order(engineers, 0, back, "In the support trench with the charges, to block the trench if they get into it.", [{ when: "start", do: "hold" }, { when: "we_waver", do: "assault" }]),
        ...order(tanks, small ? 45 : 85, back - 40, "Well back and out of sight until there is something to shoot at.", [{ when: "start", do: "hold" }, { when: "contact", do: "support", right: small ? 45 : 85, forward: -TRENCH.FRONT - 10 }]),
        ...order(cars, small ? -45 : -85, back - 40, "Behind the support trench, ready to go where it goes wrong.", [{ when: "start", do: "hold" }, { when: "contact", do: "support", right: small ? -45 : -85, forward: -TRENCH.FRONT - 10 }]),
        ...order(mortars, s * 20, back - 55, "Behind the support trench. Every gap in our own wire is registered.", [{ when: "start", do: "support" }]),
      ],
    };
  }

  // Attacking: out of our own trench, across, and into theirs. The wait is the bombardment.
  const jump = -TRENCH.FRONT * 3.6;
  const wave = (units: number[], right: number, after: number, why: string, note: string): FOrder[] =>
    order(units, right, jump, why, [
      { when: "start", do: "hold", note: after ? "" : "fix bayonets" },
      { when: "time", value: TRENCH.BOMBARDMENT * 0.55 + after, do: "assault", note },
    ]);
  const hasGuns = !!c.artillery;
  return {
    name: hasGuns ? "Over the top behind the barrage" : "Over the top",
    idea: hasGuns
      ? "The guns cut the wire and keep their heads down. The first wave walks across as the barrage lifts, the second takes the trench behind it, and the bombers work along it from the gaps."
      : "The wire has not been properly cut, so the men go in waves for the gaps, with the machine guns firing them in over their heads.",
    orders: [
      ...wave(first, -s * (small ? 25 : 70), 0, "First wave, on the gap we know about in their wire.", "first wave, walk, don't run"),
      ...wave(second, s * (small ? 25 : 70), TRENCH.WAVE_GAP, "Second wave, a minute behind, to take the trench while the first clears it.", "second wave, away"),
      ...order(spare, 0, jump - 30, "Kept in our own trench until the far trench is ours, then sent up to hold it against the counterattack.", [
        { when: "start", do: "hold" },
        { when: "enemy_pinned", do: "assault", note: "up you go, and hold what they took" },
        { when: "we_waver", do: "assault", note: "everything we have left" },
      ]),
      ...support(guns, s * (small ? 50 : 90), "Firing over their heads from our own parapet until the wave masks the gun."),
      ...order(engineers, -s * (small ? 20 : 40), jump, "With the first wave, to blow the wire where the shells have left it standing.", [
        { when: "start", do: "hold" },
        { when: "time", value: TRENCH.BOMBARDMENT * 0.5, do: "assault", note: "get that wire open" },
      ]),
      ...order(tanks, -s * (small ? 55 : 95), jump - 20, "Ahead of the infantry to flatten the wire and sit on the parapet shooting down the trench.", [
        { when: "start", do: "hold" },
        { when: "time", value: TRENCH.BOMBARDMENT * 0.45, do: "assault", note: "tanks away, on the wire" },
      ]),
      ...order(scouts, s * (small ? 90 : 200), jump, "Out first to find whether the wire is really cut.", [{ when: "start", do: "move", right: s * (small ? 90 : 200), forward: -TRENCH.FRONT - 30, note: "see if the wire is cut" }]),
      ...support(snipers, -s * (small ? 60 : 130), "Watching their parapet for the machine guns that will open up on the first wave."),
      ...support(antitank, 12, "Up on the parapet in case their armour comes at the attack."),
      ...order(cars, s * (small ? 70 : 120), jump - 40, "Behind the jumping-off trench, to follow through if the line breaks.", [{ when: "start", do: "hold" }, { when: "enemy_breaks", do: "support", right: s * (small ? 70 : 120), forward: -TRENCH.FRONT - 10 }]),
      ...order(mortars, s * 24, jump - 50, "Dropping bombs on their fire bays until the wave is too close to risk it.", [{ when: "start", do: "support" }]),
    ],
  };
}
