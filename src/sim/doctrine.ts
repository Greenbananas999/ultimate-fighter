/**
 * Built-in battle plans, one per way of fighting. Used when no AI is available, for the
 * "run 100 battles" odds, and as the safety net if an AI general's plan can't be read.
 * They write the same kind of plan an AI general does (see plan.ts).
 */
import type { Army, Style } from "../data/schemas";
import { CROSSING_SECONDS } from "./balance";
import { wallToHold, type Field, type Hill } from "./field";
import { formationFor } from "./formation";
import { bend, type Job, type Tasked } from "./habits";
import { adapted, sizeUp } from "./situation";
import { toOwn, type BattlePlan, type Step } from "./plan";

type Signature = Style["signature"];
const HORSE_KILLERS: Step["prefer"] = ["cavalry"];
const SOFT: Step["prefer"] = ["archer", "skirmisher", "artillery"];

/** Sort an army's regiment numbers into jobs. */
function muster(army: Army) {
  const all = army.regiments.map((r, i) => ({ r, u: i + 1, worth: r.attack + r.defense + r.morale }));
  const best = (xs: typeof all) => [...xs].sort((a, b) => b.worth - a.worth).map((x) => x.u);
  const of = (...t: string[]) => all.filter((x) => t.includes(x.r.type));
  const horse = [...of("cavalry"), ...of("elephant")];
  return {
    foot: best(of("infantry", "spear", "line")),
    shooters: best(horse.filter((x) => (x.r.ranged?.ammo ?? 0) >= 10)),
    horse: best(horse.filter((x) => (x.r.ranged?.ammo ?? 0) < 10)),
    light: best(of("archer", "skirmisher")),
    guns: best(of("artillery")),
  };
}
/** Put the best at the right-hand end, the next best at the left, and the rest between. */
const strongEnds = (us: number[]) => (us.length < 3 ? [...us].reverse() : [us[1], ...us.slice(2), us[0]]);
const step = (when: Step["when"], act: Step["do"], extra: Partial<Step> = {}): Step => ({ when, do: act, ...extra });

export function builtInPlan(army: Army, side: 0 | 1, field: Field, enemy?: Army): BattlePlan {
  const m = muster(army);
  const span = (us: number[]) => us.reduce((s, u) => s + formationFor(army.regiments[u - 1]).width + 10, 0);
  const orders: Tasked[] = [];
  const as = (job: Job) => (units: number[], right: number, forward: number, why: string, ...steps: Step[]) => units.length && orders.push({ units, right, forward, why, steps, job });
  const add = as("other");
  const kind: Signature = army.general.habits?.plan ?? adapted(army.general.style, sizeUp(army, side, field, enemy)) ?? army.general.style?.signature ?? guess(m);

  // Ground worth having: a hill we can reach before the enemy does.
  const hill = field.features.filter((f): f is Hill => f.kind === "hill").map((h) => ({ ...toOwn(side, h.x, h.z), h: h.h })).filter((h) => h.forward < 40 && Math.abs(h.right) < 300).sort((a, b) => b.h - a.h)[0];
  // A river between the armies is a gift to whoever waits behind it.
  const river = field.features.some((f) => f.kind === "river" && f.run === "across" && !f.wet && Math.abs(f.at) < 150);

  // So is a stone wall or a trench on our side of the field.
  const found = river ? null : wallToHold(field, side), wall = found && { name: found.name, ...toOwn(side, found.x, found.z) };

  const screen = () => add(m.light, 0, -165, "Skirmishers go first. They sting the enemy and hide what the rest of us are doing.", step("start", "attack"));
  // Field guns stand in the infantry line, so nobody has to march through them.
  const withGuns = (us: number[]) => {
    const cut = Math.ceil(us.length / 2);
    return [...us.slice(0, cut), ...m.guns, ...us.slice(cut)];
  };
  const wing = (job: Job, us: number[], s: 1 | -1, inner: number, forward: number, why: string, ...steps: Step[]) => as(job)(us, s * (inner / 2 + span(us) / 2 + 20), forward, why, ...steps);
  let name = "", idea = "", posture: BattlePlan["posture"] = "attack";

  switch (kind) {
    case "hammer": {
      name = "Hammer and anvil";
      idea = "Pin them with the infantry, hold the left back, and strike with the best cavalry on the right once the lines lock.";
      const back = m.foot.length > 5 ? m.foot.slice(-2) : [], front = strongEnds(m.foot.filter((u) => !back.includes(u)));
      const left = front.slice(0, Math.floor(front.length / 3)), right = front.slice(left.length);
      const w = span(front);
      as("front")(right, w / 2 - span(right) / 2, -210, "This is the anvil. They hold the enemy in place so he can't turn to face my cavalry.", step("start", "attack", { note: "the phalanx goes forward" }));
      as("weak-front")(left, -w / 2 + span(left) / 2, -245, "The left hangs back at an angle, so it meets the enemy last and is hard to get around.", step("start", "attack"));
      as("reserve")(back, 0, -310, "A second line, in case they break through or get behind us.", step("start", "hold"), step("lines_locked", "attack", { note: "second line, close up behind them" }));
      const hammer = m.horse.filter((_, i) => i % 2 === 0), shield = m.horse.filter((_, i) => i % 2 === 1);
      wing("strike", hammer, 1, w, -200, "My best horsemen are the hammer. They ride wide and wait for a gap to open.", step("start", "move", { right: w / 2 + span(hammer) / 2 + 60, forward: -110 }), step("lines_locked", "attack", { prefer: SOFT, note: "now, the cavalry! Into the gap!" }));
      wing("guard", shield, -1, w, -240, "These horsemen only have to protect the left until the right has won.", step("start", "hold"), step("enemy_near", "attack", { value: 130, prefer: HORSE_KILLERS }), step("lines_locked", "attack"));
      break;
    }
    case "reserves": {
      name = "Lines in reserve";
      idea = "Fight with the front line, keep fresh troops behind it, and set a hidden guard against their cavalry.";
      const guard = m.foot.length > 4 ? m.foot.slice(2, 3) : [], rest = m.foot.filter((u) => !guard.includes(u));
      const second = rest.length > 5 ? rest.slice(-Math.floor(rest.length / 3)) : [], front = strongEnds(rest.filter((u) => !second.includes(u)));
      const w = span(front);
      as("front")(front, 0, -205, "The front line starts the fight and wears them down.", step("start", "attack", { note: "first line, forward" }));
      as("reserve")(second, 0, -280, "Tired men lose battles. Fresh men behind them win it.", step("start", "move", { right: 0, forward: -90 }), step("battle_joined", "attack", { note: "fresh men into the line" }));
      wing("other", guard, 1, w, -255, "A hidden line on the flank, waiting for their cavalry to ride into it.", step("start", "move", { right: w / 2 + 50, forward: -110 }), step("enemy_near", "attack", { value: 90, prefer: HORSE_KILLERS, note: "the hidden line strikes" }), step("lines_locked", "attack"));
      wing("strike", m.horse, 1, w + span(guard), -250, "My cavalry stays close to the infantry until their flank is open.", step("start", "hold"), step("enemy_near", "attack", { value: 120, prefer: HORSE_KILLERS }), step("lines_locked", "attack", { note: "cavalry, round their flank" }));
      break;
    }
    case "envelop": {
      name = "The closing jaws";
      idea = "Offer them a weak centre, let it give ground, then swing the veterans in from both ends while the cavalry takes the rear.";
      const jaws = m.foot.slice(0, 2), bait = m.foot.slice(2);
      const w = span(bait), out = w / 2 + 60;
      as("front")(bait, 0, -185, "The centre is the bait. The deeper they push in, the worse it gets for them.", step("start", "hold"), step("enemy_near", "attack", { value: 70, note: "the centre takes the shock" }));
      if (jaws[0]) as("guard")([jaws[0]], out, -225, "Veterans on the end of the line, ready to turn in on their side.", step("start", "hold"), step("battle_joined", "move", { right: out + 30, forward: -110, note: "veterans, wheel inwards" }), step("arrived", "attack"));
      if (jaws[1]) as("guard")([jaws[1]], -out, -225, "The other jaw. Both must close together.", step("start", "hold"), step("battle_joined", "move", { right: -out - 30, forward: -110 }), step("arrived", "attack"));
      const heavy = m.horse.slice(0, 2), quick = m.horse.slice(2);
      wing("strike", heavy, -1, w + 180, -190, "Heavy cavalry clears their horsemen away, then rides round behind them.", step("start", "attack", { prefer: HORSE_KILLERS, note: "clear their cavalry away" }), step("lines_locked", "attack", { note: "cavalry, into their backs" }));
      wing("guard", quick, 1, w + 180, -190, "Fast riders keep their other wing too busy to help.", step("start", "attack", { prefer: HORSE_KILLERS }));
      break;
    }
    case "feint": {
      name = "The false retreat";
      idea = "Shoot, run, and draw them out of order. The wings ride wide, and the lancers finish it.";
      const bows = m.shooters, lancers = m.horse, third = Math.max(1, Math.floor(bows.length / 3));
      const right = bows.slice(0, third), left = bows.slice(third, third * 2), mid = bows.slice(third * 2);
      as("front")(mid, 0, -150, "They shoot, then run. An enemy who chases loses his order.", step("start", "attack"), step("enemy_near", "withdraw", { value: 75, right: 0, forward: -330, note: "turn and run! Make them believe it" }), step("arrived", "attack", { note: "turn on them now!" }));
      as("strike")(right, 300, -200, "Ride wide and shoot into their side.", step("start", "move", { right: 470, forward: 40, note: "ride wide round both flanks" }), step("arrived", "attack"));
      as("strike")(left, -300, -200, "The same on the other side, so they never know where to face.", step("start", "move", { right: -470, forward: 40 }), step("arrived", "attack"));
      add(lancers, 0, -340, "The lancers stay out of sight. They only charge men who are already shaken.", step("start", "hold"), step("enemy_shaken", "attack", { note: "lancers, finish it" }), step("time", "attack", { value: CROSSING_SECONDS * 5 }));
      add(m.foot, 0, -260, "The men on foot guard the camp until the riders have done their work.", step("start", "hold"), step("enemy_shaken", "attack"));
      break;
    }
    case "turn-flank": {
      name = "Round the flank";
      idea = "Hold their attention in front with half the army while the best regiments march round the right.";
      const n = Math.max(1, Math.round(m.foot.length * 0.4)), strike = m.foot.slice(0, n), pin = m.foot.slice(n);
      const base = withGuns(pin), w = span(base), out = Math.min(560 - span(strike) / 2, w / 2 + span(strike) / 2 + 40);
      as("front")(base, -60, -200, "They keep the enemy looking to his front.", step("start", "attack", { note: "hold them in front" }));
      as("strike")(strike, out - 60, -230, "My best regiments go round the end of his line. Going straight at him costs too many men.", step("start", "move", { right: out + 30, forward: -30, note: "the flanking column steps off" }), step("arrived", "attack", { note: "onto their flank!" }));
      wing("guard", m.horse, -1, w + 120, -260, "The cavalry guards the other flank and chases them when they break.", step("start", "hold"), step("enemy_shaken", "attack", { note: "dragoons, ride them down" }), step("lines_locked", "attack"));
      break;
    }
    case "defend": {
      name = river ? "Hold the river" : wall ? "Hold the wall" : hill ? "Hold the high ground" : "Stand and strike back";
      idea = `${river ? "Make them wade to us" : wall ? `Line up behind ${wall.name} and let them come` : hill ? "Take the hill and make them climb" : "Let them come to us"}, keep brigades in hand for any gap, then counterattack when they break.`;
      posture = "defend";
      const spare = Math.floor(m.foot.length / 3), reserve = m.foot.slice(m.foot.length - spare), front = withGuns(strongEnds(m.foot.slice(0, m.foot.length - spare)));
      const at = wall ? wall.right : hill && !river ? hill.right * 0.7 : 0, line = river ? -75 : wall ? wall.forward - 10 : hill ? Math.max(-150, Math.min(-20, hill.forward)) : -170;
      as("front")(front, at, Math.min(-190, line), river ? "They'll be slow and helpless in the water. We wait on our bank." : wall ? `Behind ${wall.name} one man is worth two. Let them cross the open ground.` : hill ? "From up here we see everything, and they arrive out of breath." : "Let them do the walking. We shoot from a steady line.", step("start", "hold", { right: at, forward: line, note: "take up the position and hold it" }), step("enemy_shaken", "attack", { note: "they waver. Now forward!" }));
      as("reserve")(reserve, at, Math.min(-260, line - 75), "Brigades kept behind the line, close enough to fill any gap.", step("start", "hold", { right: at, forward: line - 75 }), step("lines_locked", "attack", { note: "reserves into the line" }), step("we_waver", "attack", { note: "fill that gap!" }));
      wing("strike", m.horse, 1, span(front), -270, "The cavalry waits. It's for the counterattack.", step("start", "hold"), step("enemy_shaken", "attack"), step("lines_locked", "attack"));
      break;
    }
    case "horse-wing": {
      name = "Win it with the horse";
      idea = "The foot stands still and takes the charge while nearly all the cavalry masses on one wing and rides round their flank.";
      posture = "defend";
      const spare = Math.floor(m.foot.length / 4), reserve = m.foot.slice(m.foot.length - spare), front = withGuns(strongEnds(m.foot.slice(0, m.foot.length - spare)));
      const w = span(front), line = river ? -90 : -200, most = m.horse.length > 2 ? m.horse.slice(0, -1) : m.horse, last = m.horse.slice(most.length);
      as("front")(front, 0, Math.min(-190, line), "Stand still and let them come. The foot only has to last until the horse has won.", step("start", "hold", { right: 0, forward: line, note: "stand, and take the charge" }), step("enemy_near", "attack", { value: 45 }));
      as("reserve")(reserve, 0, -275, "A second line, to stop anyone who breaks through.", step("start", "hold"), step("lines_locked", "attack"));
      wing("strike", most, 1, w, -195, "Nearly all my horsemen on one wing. Nothing he has on that side can stop them.", step("start", "attack", { prefer: HORSE_KILLERS, note: "the whole wing, ride them down" }), step("lines_locked", "attack", { note: "now into the side of their foot" }));
      wing("guard", last, -1, w, -210, "A few riders keep watch on the other end.", step("start", "hold"), step("enemy_near", "attack", { value: 120, prefer: HORSE_KILLERS }));
      break;
    }
    case "sledgehammer": {
      name = "One great blow";
      idea = "Let the guns work, hold the left with a thin line, then send stacked brigades through one spot on the right.";
      const n = Math.max(2, Math.ceil(m.foot.length * 0.6)), blow = m.foot.slice(0, n), hold = withGuns(m.foot.slice(n));
      const lead = blow.slice(0, Math.ceil(blow.length / 2)), follow = blow.slice(lead.length);
      const w = span(hold) + span(lead), x = w / 2 - span(lead) / 2;
      as("front")(hold, -w / 2 + span(hold) / 2, -200, "A thin line and the guns hold here, so everyone else can go to the right.", step("start", "hold"), step("battle_joined", "attack", { note: "the rest of the line goes in" }));
      as("strike")(lead, x, -200, "One heavy blow at one spot. Small attacks all along the line win nothing.", step("start", "hold"), step("time", "attack", { value: CROSSING_SECONDS * 0.7, note: "send them in, all together" }));
      as("strike")(follow, x, -250, "Right behind the first wave, so the blow doesn't lose its force.", step("start", "hold"), step("time", "attack", { value: CROSSING_SECONDS * 0.95, note: "second wave, straight behind them" }));
      wing("guard", m.horse, 1, w, -250, "The cavalry covers the outside of the attack.", step("start", "hold"), step("lines_locked", "attack"));
      break;
    }
  }
  if (kind !== "feint" && m.shooters.length) wing("other", m.shooters, -1, 500, -200, "Riders with bows harass them from the side.", step("start", "attack"));
  screen();
  if (!orders.some((o) => m.guns.some((g) => o.units.includes(g)))) add(m.guns, -240, -200, "The guns stay where they can see the field.", step("start", "hold", { note: "the guns open up" }));
  return bend({ name, idea, posture, orders, natural: kind === "envelop" ? "left" : "right" }, army);
}

/** No style on file? Judge by what the army is made of. */
function guess(m: ReturnType<typeof muster>): Signature {
  if (m.shooters.length > m.foot.length) return "feint";
  if (m.guns.length) return "defend";
  return m.horse.length >= 3 ? "hammer" : "reserves";
}

/** Short passing thoughts for the war council, built from the ground, the enemy and the man himself. */
export function idleThoughts(army: Army, enemy: Army, side: 0 | 1, field: Field): string[] {
  const ground: string[] = [], foe: string[] = [];
  for (const f of field.features) {
    if (f.kind === "hill") {
      const h = toOwn(side, f.x, f.z);
      ground.push(h.forward < 0 ? `${f.name} is on my side. I should take it.` : `He's closer to ${f.name}. That's a problem.`, `Whoever holds ${f.name} sees everything.`);
    } else if (f.kind === "wall") ground.push(`${cap(f.name)} is worth a thousand men.`, `Whoever stands behind ${f.name} won't want to leave it.`);
    else if (f.kind === "wood") ground.push(`Is someone hiding in ${f.name}?`, `No horses near ${f.name}.`);
    else if (f.kind === "marsh") ground.push(`Keep the horses out of ${f.name}.`);
    else if (f.kind === "village") ground.push(`A few good men could hold ${f.name} all day.`);
    else if (f.wet) ground.push(`Nobody gets round me through ${f.name}.`);
    else ground.push(f.run === "across" ? `He'll probably hold the far bank of ${f.name}.` : `${cap(f.name)} can guard my ${toOwn(side, f.at, 0).right > 0 ? "right" : "left"}.`, "Where are the fords?");
  }
  const weather = { heat: "This heat will kill as many as they do.", rain: "Rain. Keep the bowstrings and powder dry.", mud: "Mud. Nobody will charge far in this.", fog: "I can't see a thing. Neither can he." } as Record<string, string>;
  if (field.sky && weather[field.sky.weather]) ground.unshift(weather[field.sky.weather]);
  if (field.sky && field.sky.start > 15) ground.unshift("Not much daylight left.");
  if (!field.features.length) ground.push("Nowhere to hide out here.", "Flat ground. It'll come down to the men.");
  const has = (t: string) => enemy.regiments.some((r) => r.type === t);
  const men = (a: Army) => a.regiments.reduce((s, r) => s + r.count, 0);
  if (has("artillery")) foe.push("Those cannon will hurt.");
  if (has("line")) foe.push("Muskets. Close the distance fast, or don't close at all.");
  if (enemy.regiments.filter((r) => r.type === "cavalry").length >= 3) foe.push("So many horses.");
  if (has("spear")) foe.push("I'm not walking into those spears.");
  foe.push(men(enemy) > men(army) * 1.2 ? "They have more men. So be it." : men(army) > men(enemy) * 1.2 ? "We outnumber them. Use it." : "Even numbers. It'll be decided by timing.");
  foe.push(`What would ${enemy.general.name.split(" ").at(-1) === "Great" ? "Alexander" : enemy.general.name} do?`);
  const own = army.general.style?.musings ?? [];
  // Mix the three kinds so it doesn't read like a list.
  const out: string[] = [];
  for (let i = 0; i < Math.max(own.length, ground.length, foe.length); i++) for (const l of [ground, own, foe]) if (l[i]) out.push(l[i]);
  return out;
}
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
