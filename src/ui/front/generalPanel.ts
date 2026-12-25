/** One general's corner of the screen: what is going through his head, what he means to do, and the orders he has given. */
import { unitId, type FrontOrder, type Side } from "../../data/fronts";
import type { World } from "../../sim/front/world";
import { el } from "../dom";
import { rollUp } from "../rollUp";
import type { Desk } from "./campaign";

const KEEP = 3, EVERY_MS = 3_800;
const VERB: Record<FrontOrder["do"], string> = { attack: "ATTACK", surround: "SURROUND", hold: "HOLD", delay: "SLOW THEM", withdraw: "PULL BACK", reserve: "RESERVE" };

export class GeneralPanel {
  readonly box: HTMLElement;
  private thoughts = el("div", { class: "front-thoughts" });
  private idea = el("p", { class: "front-idea" });
  private orders = el("div", { class: "reg-list front-orders" });
  private status = el("p", { class: "front-status" });
  private desk: Desk | null = null;
  private shown = 0;
  private saidAt = 0;
  private listed: FrontOrder[] | null = null;

  constructor(private w: World, private side: Side, private onOrder: (o: FrontOrder | null) => void) {
    const s = w.front.sides[side];
    const list = rollUp("ORDERS", "front-order-box", this.orders);
    list.open = true;
    this.box = el("aside", { class: `front-general ${side ? "right" : "left"}`, style: `--side:${s.color}` }, el("h2", {}, s.commander.name), el("p", { class: "meta" }, s.army), this.thoughts, this.status, this.idea, list);
  }
  /** Called every frame with the plan he is carrying out, or the one he is writing. */
  update(desk: Desk, waiting: boolean, now: number) {
    if (desk !== this.desk) (this.desk = desk), (this.shown = 0), (this.saidAt = 0);
    if (this.shown < desk.thoughts.length && now - this.saidAt > EVERY_MS) {
      this.saidAt = now;
      this.thoughts.append(el("p", {}, `“${desk.thoughts[this.shown++]}”`));
      while (this.thoughts.children.length > KEEP) this.thoughts.firstElementChild!.remove();
    }
    const say = waiting ? (desk.done ? "ORDERS READY" : "WRITING HIS ORDERS…") : desk.note ? "THE AI DIDN'T ANSWER, SO HE FOLLOWS THE REAL GENERAL'S ORDERS" : desk.ai ? "" : "FOLLOWING THE REAL GENERAL'S ORDERS";
    if (this.status.textContent !== say) (this.status.textContent = say), (this.status.title = desk.note);
    if (waiting || this.listed === desk.orders) return;
    this.listed = desk.orders;
    this.idea.textContent = desk.idea;
    const f = this.w.front.sides[this.side], name = (id?: string) => this.w.places.find((p) => p.id === id)?.name ?? "";
    this.orders.replaceChildren(...desk.orders.map((o) => {
      // A division all of whose units got the same order is shown by its short name.
      const who = f.divisions.flatMap((d) => {
        const units = d.units.filter((u) => o.who.includes(unitId(d.id, u.name)));
        return o.who.includes(d.id) || units.length === d.units.length ? [d.short] : units.map((u) => u.name);
      });
      const row = el("div", { class: `front-order${o.effort === "main" ? " main" : ""}` }, el("strong", {}, who.join(", ")), el("span", {}, `${VERB[o.do]} ${name(o.at)}${o.to ? ` TO ${name(o.to)}` : ""}${o.then ? `, THEN ${name(o.then)}` : ""}`), o.why ? el("em", {}, o.why) : null);
      row.addEventListener("mouseenter", () => this.onOrder(o));
      row.addEventListener("mouseleave", () => this.onOrder(null));
      return row;
    }));
  }
}
