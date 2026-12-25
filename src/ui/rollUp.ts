import { el } from "./dom";

/** A list that starts rolled up under its heading. Clicking the heading opens and closes it. */
export function rollUp(heading: string, cls: string, list: HTMLElement): HTMLDetailsElement {
  return el("details", { class: `roll-up ${cls}` }, el("summary", {}, heading), list);
}
