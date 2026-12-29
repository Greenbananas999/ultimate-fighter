import { getDetail, setDetail, type Detail } from "../render/detail";
import { el } from "./dom";

const NEXT: Record<Detail, Detail> = { auto: "full", full: "plain", plain: "auto" };
const SAYS: Record<Detail, string> = {
  auto: "Men are drawn in full until this computer can't keep up, then plainly from there on",
  full: "Men are always drawn in full",
  plain: "Men are always drawn plainly, which is much faster on a slow computer",
};

/** The button that chooses how the men are drawn. What is chosen is remembered for the next fight. */
export function detailButton(): HTMLElement {
  const btn = el("button", {});
  const show = () => {
    btn.textContent = `◈ DETAIL: ${getDetail().toUpperCase()}`;
    btn.title = SAYS[getDetail()];
    btn.classList.toggle("on", getDetail() !== "plain");
  };
  btn.addEventListener("click", () => {
    setDetail(NEXT[getDetail()]);
    show();
    btn.blur(); // (so that the space bar pauses the fight again)
  });
  show();
  return btn;
}
