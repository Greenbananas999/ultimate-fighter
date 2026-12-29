import { el } from "../dom";

/** A way on from the final stats. */
export interface Exit { label: string; go: () => void; main?: boolean }

export const exitButtons = (exits: Exit[]): HTMLElement[] => exits.map(({ label, go, main }) => {
  const b = el("button", { class: main ? "back watch" : "back" }, label);
  b.addEventListener("click", go);
  return b;
});
