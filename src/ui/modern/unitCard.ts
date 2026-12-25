import { menIn, onWheels, strength, type Company, type UnitKind } from "../../data/companies";
import { el } from "../dom";

const SPECIAL: [UnitKind, string, string][] = [["engineer", "engineer squad", "engineer squads"], ["scout", "scout section", "scout sections"], ["sniper", "sniper team", "sniper teams"], ["gun", "anti-tank gun crew", "anti-tank gun crews"]];

/** Everything about a side as it will take the field: men, weapons, officers and what the numbers rest on. */
export function companyCard(shown: Company) {
  const c = shown, guns = new Map<string, number>();
  for (const u of shown.units) if (!onWheels(u.kind)) for (const m of c.squads[u.squad]) guns.set(c.guns[m.gun].name, (guns.get(c.guns[m.gun].name) ?? 0) + m.count);
  for (const u of shown.units) {
    const heavy = u.kind === "mortar" ? c.mortars[u.weapon!].name : u.kind === "gun" ? c.fieldGuns[u.weapon!].name : onWheels(u.kind) ? c.vehicles[u.weapon!].name : null, r = u.rockets;
    if (heavy) guns.set(heavy, (guns.get(heavy) ?? 0) + 1);
    if (r) guns.set(c.rockets[r.type].name, (guns.get(c.rockets[r.type].name) ?? 0) + r.men * (r.each > 2 ? 1 : r.each));
  }
  const rifles = shown.units.filter((u) => u.kind === "rifle"), mgs = shown.units.filter((u) => u.kind === "mg"), special = SPECIAL.flatMap(([kind, one, more]) => {
    const n = shown.units.filter((u) => u.kind === kind).length;
    return n ? [`${n} ${n > 1 ? more : one}`] : [];
  });
  return el("div", { class: "card" },
    el("header", {}, el("h3", {}, shown.name), el("span", { class: `badge conf-${c.confidence}` }, `CONF: ${c.confidence.toUpperCase()}`)),
    el("p", { class: "meta" }, `${c.captain.name} · ${c.era}`),
    el("p", { class: "blurb" }, c.blurb),
    el("p", { class: "blurb" }, `${strength(shown)} men: ${shown.parts ? `${shown.parts.length} rifle companies with ` : ""}${rifles.length} rifle squads of ${menIn(c, rifles[0].squad)}, ${mgs.length} machine gun team${mgs.length === 1 ? "" : "s"}, ${special.length ? `${special.join(", ")}, ` : ""}and headquarters.`),
    shown.parts ? el("p", { class: "blurb" }, shown.parts.map((p) => `${p.letter} Company: ${p.captain.name}`).join(" · "), shown.artillery ? `. On the radio: ${shown.artillery.guns} ${shown.artillery.name}.` : "") : null,
    el("p", { class: "blurb" }, `Training ${c.stats.training} · nerve ${c.stats.nerve} · fieldcraft ${c.stats.fieldcraft}`),
    el("p", { class: "weapons" }, [...guns].map(([g, n]) => `${n} ${g}`).join(" · ")),
    el("details", {}, el("summary", {}, "WHERE THE NUMBERS COME FROM"), el("p", { class: "blurb" }, c.notes)));
}
