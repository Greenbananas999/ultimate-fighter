import { el } from "./dom";

/** Opens a box over the page. Escape, the ✕ or a click beside it closes it. Returns a function that closes it. */
export function openPopup(title: string, body: HTMLElement, onClose: () => void = () => {}): () => void {
  const x = el("button", { class: "back", "aria-label": "Close" }, "✕"), box = el("dialog", { class: "pop-box", "aria-label": title }, el("div", { class: "pop-in" }, el("header", {}, el("h2", {}, title), x), body));
  x.addEventListener("click", () => box.close());
  box.addEventListener("click", (e) => e.target === box && box.close());
  box.addEventListener("close", () => {
    box.remove();
    onClose();
  });
  document.body.append(box);
  box.showModal();
  return () => box.close();
}
