import { el } from "../dom";

export interface Choice { label: string; sub?: string; go: () => void }

/** The way forward: one big button at the bottom of the window (or at the top, if the bar is given the class "at-top"), always in sight however far the page is scrolled. Smaller ones may stand beside it. */
export function bottomBar(main: Choice, ...others: Choice[]): { bar: HTMLElement; main: HTMLButtonElement } {
  const make = (c: Choice, cls: string) => {
    const b = el("button", { class: cls }, el("strong", {}, c.label), c.sub ? el("span", {}, c.sub) : "");
    b.addEventListener("click", c.go);
    return b;
  };
  const big = make(main, "bar-main");
  return { bar: el("div", { class: "bottom-bar" }, ...others.map((c) => make(c, "bar-other")), big), main: big };
}
