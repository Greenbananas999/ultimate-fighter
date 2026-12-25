import { el } from "./dom";

/** Bigger than the card it belongs to by this much. */
const BIGGER = 1.5, NARROWEST = 340, GAP = 14;

/**
 * Opens a small box right beside a card, on top of the page. It goes to the right, past any other cards in the
 * same row if there is room for that, or else over them. With no room there, it goes to the left or underneath. Escape, the ✕ or a click anywhere else closes it. Returns a function that closes it.
 */
export function openBeside(card: HTMLElement, title: string, body: HTMLElement): () => void {
  const x = el("button", { class: "back", "aria-label": "Close" }, "✕"), box = el("div", { class: "pop-box", role: "dialog", "aria-label": title, tabindex: "-1" }, el("header", {}, el("strong", {}, title), x), body);
  const place = () => {
    const c = card.getBoundingClientRect(), page = document.documentElement.clientWidth, high = window.innerHeight, width = Math.min(Math.max(c.width * BIGGER, NARROWEST), page - 24);
    box.style.width = `${width}px`;
    box.style.minHeight = `${c.height * BIGGER}px`;
    const row = [...(card.parentElement?.children ?? [])].map((o) => o.getBoundingClientRect()).filter((o) => o.top < c.bottom && o.bottom > c.top), end = Math.max(...row.map((o) => o.right));
    const fits = (x: number) => x + GAP + width <= page - 12, from = fits(end) ? end : c.right, right = fits(from), left = c.left - GAP - width >= 12, beside = right || left;
    // Level with the card, but moved up as far as needed to show all of it.
    const top = beside ? Math.max(Math.min(12, c.top), Math.min(c.top, high - box.offsetHeight - 12)) : c.bottom + GAP;
    box.style.left = `${(right ? from + GAP : left ? c.left - GAP - width : 12) + window.scrollX}px`;
    box.style.top = `${top + window.scrollY}px`;
  };
  const away = (e: Event) => !box.contains(e.target as Node) && close();
  const key = (e: KeyboardEvent) => {
    if (e.key !== "Escape") return;
    close();
    card.focus();
  };
  const close = () => {
    box.remove();
    window.removeEventListener("resize", place);
    document.removeEventListener("pointerdown", away, true);
    document.removeEventListener("keydown", key);
  };
  x.addEventListener("click", close);
  window.addEventListener("resize", place);
  document.addEventListener("pointerdown", away, true);
  document.addEventListener("keydown", key);
  document.body.append(box);
  place();
  box.focus({ preventScroll: true });
  if (box.getBoundingClientRect().bottom > window.innerHeight) box.scrollIntoView({ block: "nearest" });
  return close;
}
