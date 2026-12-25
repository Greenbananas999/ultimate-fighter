/** The built-in captains: sound textbook plans, used when no AI is planning and for working out the odds. */
import type { Company, UnitKind } from "../../data/companies";
import { toOwn } from "../plan";
import { hides, type FireField } from "./ground";
import { commandable, type FirePlan, type FOrder, type Stance } from "./orders";
import { overTheTop } from "./whistle";

/** Which side of the middle fields has more hedge to creep up behind: 1 = his right, -1 = his left. */
function hiddenSide(field: FireField, side: 0 | 1, middle = 0): 1 | -1 {
  let score = 0;
  for (const l of field.lines) {
    if (!hides(l.style)) continue;
    const own = toOwn(side, (l.ax + l.bx) / 2, (l.az + l.bz) / 2), mid = { right: own.right - middle, forward: own.forward };
    const runsForward = Math.abs(l.bz - l.az) > Math.abs(l.bx - l.ax);
    if (runsForward && Math.abs(mid.forward) < 60 && Math.abs(mid.right) > 90 && (!field.half || Math.abs(mid.right) < 270)) score += Math.sign(mid.right) * Math.hypot(l.bx - l.ax, l.bz - l.az);
  }
  return score >= 0 ? 1 : -1;
}

/** The troops one captain has to work with, as the numbers his plan calls them by. */
export interface Hand { platoons: number[][]; guns: number[]; mortars: number[]; tanks: number[]; engineers: number[]; scouts: number[]; snipers: number[]; cars: number[]; antitank: number[] }
/** Sort a pile of units into a hand. `find` lists the ones of a kind. */
export const handOf = (platoons: number[][], find: (kind: UnitKind) => number[]): Hand => ({ platoons, guns: find("mg"), mortars: find("mortar"), tanks: find("tank"), engineers: find("engineer"), scouts: find("scout"), snipers: find("sniper"), cars: find("car"), antitank: find("gun") });

export function builtInFirePlan(c: Company, side: 0 | 1, stance: Stance, field: FireField, way = c.captain.signature): FirePlan {
  const ids = commandable(c), no = (test: (u: Company["units"][number]) => boolean) => ids.map((i, k) => ({ u: c.units[i], k: k + 1 })).filter(({ u }) => test(u)).map(({ k }) => k);
  const platoons = [...new Set(ids.filter((i) => c.units[i].kind === "rifle").map((i) => c.units[i].platoon))].map((p) => no((u) => u.kind === "rifle" && u.platoon === p));
  return companyPlan(handOf(platoons, (kind) => no((u) => u.kind === kind)), side, stance, field, way, 0, c);
}

/** A company's plan on its own stretch of the front, `middle` metres to the right of the field's centre. */
export function companyPlan(hand: Hand, side: 0 | 1, stance: Stance, field: FireField, way: Company["captain"]["signature"], middle = 0, c?: Company): FirePlan {
  // An army that fights from trenches has its own two plans, in whistle.ts.
  if (c?.trenches && (way === "over-the-top" || way === "stormtroop")) return overTheTop(hand, stance, field, c, middle);
  const { platoons, guns, mortars, tanks } = hand;
  // With a single platoon the squads take the platoons' jobs.
  const parts = platoons.length > 1 ? platoons : platoons[0].map((u) => [u]);
  const [first, second = [], ...rest] = parts, spare = rest.flat();
  const small = platoons.length === 1, wide = small ? 46 : 75, s = hiddenSide(field, side, middle);
  const order = (units: number[], right: number, forward: number, why: string, steps: FOrder["steps"]): FOrder[] => (units.length ? [{ units, right: right + middle, forward, why, steps: steps.map((q) => (q.right == null ? q : { ...q, right: q.right + middle })) }] : []);

  /** Mortars fire from behind the last hedge whatever the plan is. */
  const bombs = (right: number) => order(mortars, right, -234, "Back here nobody can see the tubes, and the bombs reach every hedge in front.", [{ when: "start", do: "support" }]);

  const { engineers, scouts, snipers, cars, antitank } = hand;
  /** Snipers, scouts and anti-tank guns have the same work in every attack. */
  const eyes = [
    ...order(scouts, s * (small ? 95 : 215), -190, "Somebody has to look before we all go.", [{ when: "start", do: "move", right: s * (small ? 95 : 215), forward: -52, note: "see what's over there" }]),
    ...order(snipers, -s * (small ? 60 : 130), -190, "A good shot in the hedge is worth a machine gun.", [{ when: "start", do: "support", right: -s * (small ? 60 : 130), forward: -50 }]),
    ...order(antitank, 12, -225, "If their armor shows itself, these are waiting for it.", [{ when: "start", do: "hold" }, { when: "contact", do: "support", right: 12, forward: -50, note: "get those guns up to the hedge" }]),
    ...order(cars, s * (small ? 70 : 120), -240, "Fast enough to be wherever they are needed.", [{ when: "start", do: "hold" }, { when: "contact", do: "support", right: s * (small ? 70 : 120), forward: -50 }]),
  ];

  if (stance === "defend") {
    return {
      name: "Hold the hedgerow",
      idea: "Line the hedge, let them come into the open field, then open fire together. Keep a reserve to hit back.",
      orders: [
        ...order(first, -wide, -50, "This hedge looks straight across the open field.", [{ when: "start", do: "ambush", note: "hold your fire" }]),
        ...order(second, wide, -50, "Side by side with the first group, so there's no gap to slip through.", [{ when: "start", do: "ambush", note: "wait for it" }]),
        ...order(guns.slice(0, 1), small ? 0 : -165, -50, small ? "From the middle the gun reaches both ends of the field." : "From the corner its fire crosses the whole field.", [{ when: "start", do: "ambush" }]),
        ...order(guns.slice(1), 165, -50, "The other corner, so the two guns cross.", [{ when: "start", do: "ambush" }]),
        ...order(spare, 0, -132, "Close enough to counterattack, far enough back to stay out of it.", [{ when: "start", do: "hold" }, { when: "we_waver", do: "assault", note: "counterattack now" }]),
        ...order(tanks, small ? 45 : 85, -128, "One hedge back it is out of sight until they have shown themselves.", [{ when: "start", do: "hold" }, { when: "contact", do: "support", right: small ? 45 : 85, forward: -50, note: "bring up the armor" }]),
        ...order(antitank, small ? -30 : 20, -50, "Hidden in the hedge, waiting for their tanks.", [{ when: "start", do: "ambush" }]),
        ...order(snipers, small ? 60 : 120, -50, "Officers and gunners first.", [{ when: "start", do: "support" }]),
        ...order(scouts, small ? -80 : -215, -50, "Our eyes on the open side.", [{ when: "start", do: "ambush" }]),
        ...order(engineers, small ? 0 : -60, -132, "Good men to have when something has to be put right.", [{ when: "start", do: "hold" }, { when: "we_waver", do: "assault" }]),
        ...order(cars, small ? -45 : -85, -140, "One hedge back until there is something to shoot at.", [{ when: "start", do: "hold" }, { when: "contact", do: "support", right: small ? -45 : -85, forward: -50 }]),
        ...bombs(0),
      ],
    };
  }
  if (way === "frontal") {
    const all = [first, second, spare].filter((p) => p.length);
    return {
      name: "Straight across",
      idea: "Everyone forward together and into them before they can settle.",
      orders: [
        ...all.flatMap((p, k) => order(p, all.length === 1 ? 0 : (k - (all.length - 1) / 2) * (small ? 60 : 145), -205, "Straight ahead is the shortest way.", [{ when: "start", do: "assault", note: "forward, everybody" }])),
        ...order(guns, 0, -180, "Follow up and shoot them in.", [{ when: "start", do: "support", right: 0, forward: -52 }]),
        ...order(tanks, 45, -205, "Armor in front makes them keep their heads down.", [{ when: "start", do: "assault", note: "tanks, lead off" }]),
        ...order(engineers, 0, -215, "Right behind the first wave with the charges.", [{ when: "start", do: "assault" }]),
        ...eyes,
        ...bombs(0),
      ],
    };
  }
  // Where nobody can see across, there is no pinning them from afar: walk forward until somebody meets them.
  if (field.thick) return { name: "Advance to contact", idea: "Move up through the trees with two groups side by side. Whoever meets them holds on, and the group behind goes round the side.", orders: [
    ...order(first, -wide * 0.7, -205, "Straight up the middle until we bump into them.", [{ when: "start", do: "assault", note: "spread out and move up" }]),
    ...order(second, wide * 0.7, -205, "Level with the first group so neither has an open side.", [{ when: "start", do: "assault", note: "keep level with them" }]),
    ...order(guns, 0, -222, "The guns follow close, because in here they can only help from close by.", [{ when: "start", do: "move", right: 0, forward: -95 }, { when: "contact", do: "assault", note: "guns forward" }]),
    ...order(spare, s * (small ? 95 : 170), -222, "Behind and to one side, ready to come in on their flank.", [{ when: "start", do: "move", right: s * (small ? 95 : 170), forward: -80 }, { when: "contact", do: "move", right: s * (small ? 95 : 170), forward: 20, note: "round the side, quietly" }, { when: "arrived", do: "assault", note: "roll them up" }]),
    ...order(tanks, 0, -235, "Armor can crush a path and knock out the bunkers.", [{ when: "start", do: "assault" }]),
    ...order(engineers, -s * 30, -222, "Charges for the bunkers.", [{ when: "start", do: "move", right: -s * 30, forward: -110 }, { when: "contact", do: "assault", note: "bring up the charges" }]),
    ...eyes,
    ...bombs(0),
  ] };
  // With mortars and tanks to hand it pays to let them work for a few minutes before anyone moves.
  const wait = mortars.length || tanks.length ? [{ when: "time" as const, value: 200, do: "hold" as const, note: "wait for the shells to do their work" }] : [];
  const german = way === "ambush-and-counterattack";
  return {
    name: german ? "Let the guns do the work" : `Fix them and go ${s > 0 ? "right" : "left"}`,
    idea: german
      ? "Get the machine guns onto the middle hedge first, shoot the enemy to a standstill, then hit him from the side."
      : "One group and the machine guns pin them from the front while another works up the hedges and hits them from the side.",
    orders: [
      ...order(first, -s * (small ? 10 : 45), -205, "They keep the enemy busy so the others can move.", [{ when: "start", do: "support", right: -s * (small ? 10 : 45), forward: -50, note: "line the hedge and pour it on" }, { when: "flank_in", do: "assault", note: "now go with them" }]),
      ...order(guns, s * (small ? 45 : 70), -205, "Guns on the bank keep more heads down than a whole squad of rifles.", [{ when: "start", do: "move", right: s * (small ? 45 : 70), forward: -135 }, { when: "contact", do: "support", right: s * (small ? 45 : 70), forward: -50, note: "guns up to the hedge" }]),
      ...order(second, s * (small ? 110 : 150), -208, `The hedges on the ${s > 0 ? "right" : "left"} hide them most of the way.`, [
        { when: "start", do: "move", right: s * (small ? 130 : 190), forward: -52, note: "keep behind the hedges" },
        ...(german ? [{ when: "contact" as const, do: "hold" as const }] : []),
        ...wait,
        { when: "enemy_pinned", do: "move", right: s * 222, forward: 56, note: "go now, round the side" },
        { when: "arrived", do: "assault", note: "roll them up" },
      ]),
      ...order(spare, 0, -215, "Somebody has to be left when it goes wrong.", [{ when: "start", do: "move", right: 0, forward: -132 }, { when: german ? "enemy_pinned" : "flank_in", do: "assault", note: "finish it" }, { when: "we_waver", do: "assault", note: "the reserve goes in" }]),
      ...order(tanks, -s * (small ? 60 : 95), -230, "They smash the machine guns from the hedge, then make us a hole to go through.", [{ when: "start", do: "move", right: -s * (small ? 45 : 60), forward: -132 }, { when: "contact", do: "support", right: -s * (small ? 45 : 60), forward: -50, note: "tanks up to the hedge" }, { when: "enemy_pinned", do: "assault", note: "take the tanks through" }]),
      ...order(engineers, -s * (small ? 20 : 30), -222, "They blow the holes the tanks and the rest of us go through.", [{ when: "start", do: "move", right: -s * (small ? 20 : 30), forward: -132 }, { when: "enemy_pinned", do: "assault", note: "engineers, open that hedge" }, { when: "flank_in", do: "assault" }]),
      ...eyes,
      ...bombs(s * 28),
    ],
  };
}

const STOCK = {
  attack: ["That's a lot of open ground.", "Watch the gates.", "Smoke or no smoke, we go."],
  defend: ["Good field of fire here.", "Dig in deeper.", "They have to come to us."],
};
export function captainThoughts(c: Company, stance: Stance): string[] {
  const own = c.captain.musings, stock = STOCK[stance];
  return own.flatMap((m, i) => (i % 3 === 2 && stock[(i - 2) / 3] ? [m, stock[(i - 2) / 3]] : [m]));
}
