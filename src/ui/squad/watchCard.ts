/** The small card in the corner of a squad duel that says who is in the picture. On a view of the whole field it is one line: how many of each team still stand. */
import { FIGHTER_COLORS } from "../../render/duelScene";
import type { SquadScene } from "../../render/squad/scene";
import { teamOf, type Team } from "../../sim/squad/types";
import { el } from "../dom";
import { namesOf, type SquadState } from "./state";

/** What a man is said to be doing stays at least this long (seconds of the fight), so that it can be read. */
const READ = 0.8;

export function watchCard(teams: SquadState["teams"], labels: string[]) {
  const men = teams.flat(), names = namesOf(teams), box = el("div", { class: "watch-card", hidden: "" });
  const lines = men.map((_, i) => {
    const color = FIGHTER_COLORS[teamOf(i, teams)], fill = el("div", { class: "fill", style: `background:${color}` }), hp = el("span", { class: "watch-hp" }), doing = el("div", { class: "watch-doing" }), more = el("span", { class: "watch-more" });
    const row = el("div", { class: "watch-man", style: `border-color:${color}` }, el("div", { class: "watch-team", style: `color:${color}` }, labels[teamOf(i, teams)]), el("div", { class: "watch-name" }, names[i], more), el("div", { class: "watch-health" }, el("div", { class: "bar" }, fill), hp), doing);
    // His line in a crowd: only his name and his health.
    const thin = el("div", { class: "fill", style: `background:${color}` }), left = el("span", { class: "watch-hp" }), small = el("div", { class: "watch-row" }, el("span", { class: "watch-who" }, names[i]), el("div", { class: "bar" }, thin), left);
    return { small, thin, left, row, fill, hp, doing, more, since: -Infinity };
  });
  const left = ([0, 1] as Team[]).map(() => el("span", {}));
  const field = el("div", { class: "watch-field" }, ...left.map((n, t) => el("div", {}, el("strong", { style: `color:${FIGHTER_COLORS[t]}` }, labels[t]), n)));
  /** Three or more fighting close together: one small line for each man, a stack for each team. */
  const crowd = (on: number[]) => ([0, 1] as Team[]).filter((t) => on.some((i) => teamOf(i, teams) === t)).map((t) => el("div", { class: "watch-man watch-stack", style: `border-color:${FIGHTER_COLORS[t]}` }, el("div", { class: "watch-team", style: `color:${FIGHTER_COLORS[t]}` }, labels[t]), ...on.filter((i) => teamOf(i, teams) === t).map((i) => lines[i].small)));
  let shown = "";

  return {
    box,
    /** `over`: the end screen is up. */
    update(scene: SquadScene, time: number, over: boolean) {
      box.hidden = over || scene.presenting(time) !== null;
      if (box.hidden) return;
      const vitals = scene.vitals(time), watched = scene.watched(time), on = watched?.men, now = on ? `${watched!.crowd ?? ""}${on}` : "field", fresh = now !== shown;
      if (fresh) {
        shown = now;
        box.replaceChildren(...(!on ? [field] : watched!.crowd ? crowd(on) : on.map((i) => lines[i].row)));
      }
      if (!on) {
        left.forEach((n, t) => (n.textContent = ` ${vitals.filter((m, i) => teamOf(i, teams) === t && m.state === "fighting").length} of ${teams[t].length} standing`));
        return;
      }
      // Two men at blows: what counts is what each has in his hands. Otherwise: what he is doing.
      for (const i of on) {
        const l = lines[i], health = Math.max(0, Math.round(vitals[i].hp)), down = scene.choreo.fallen(i, time), armed = on.length > 1 && !down, text = armed ? scene.weapon(i) : scene.doing(i, time);
        l.fill.style.width = l.thin.style.width = `${(health / men[i].stats.health) * 100}%`;
        l.left.textContent = `${health}`;
        l.small.classList.toggle("out", down);
        l.hp.textContent = `${health} / ${men[i].stats.health}`;
        l.more.textContent = watched!.more ? ` +${watched!.more}` : "";
        l.row.classList.toggle("out", down);
        if (text !== l.doing.textContent && (fresh || down || armed || Math.abs(time - l.since) > READ)) {
          l.doing.textContent = text;
          l.since = time;
        }
      }
    },
  };
}
