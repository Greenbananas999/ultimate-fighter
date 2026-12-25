/** The row of buttons that says where the firefight takes place. */
import { GROUNDS, type Company, type GroundKind } from "../../data/companies";
import { commonGround, PLACES } from "../../sim/modern/places";
import { el } from "../dom";

export function groundRow(sides: [Company, Company] | null, pick: { ground: GroundKind | "auto" }, changed: () => void): HTMLElement {
  const suits = sides && commonGround(...sides), now = pick.ground === "auto" ? suits : pick.ground;
  const button = (kind: GroundKind | "auto", label: string, small?: string) => {
    const on = kind === pick.ground, b = el("button", { class: on ? "on" : "", "aria-pressed": String(on) }, label, small ? el("small", {}, small) : null);
    b.addEventListener("click", () => {
      pick.ground = kind;
      changed();
    });
    return b;
  };
  return el("div", { class: "ground-pick" },
    el("div", { class: "pop-row", role: "group", "aria-label": "BATTLEFIELD" }, el("span", { class: "meta" }, "BATTLEFIELD"), button("auto", "TO SUIT THEM", suits ? PLACES[suits].label.toLowerCase() : ""), ...GROUNDS.map((g) => button(g, PLACES[g].label))),
    el("p", { class: "blurb" }, now ? PLACES[now].about : ""));
}
