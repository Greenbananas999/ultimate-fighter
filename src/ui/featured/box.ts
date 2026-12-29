import type { Featured, Squad } from "../../data/roster";
import type { FeaturedKind } from "../../data/schemas";
import { PLACES } from "../../render/arena/places";
import { el } from "../dom";
import { inOrder } from "./order";

/** How long a card stays before the next one comes, in milliseconds. */
const TURN = 7000;
const KINDS: { label: string; kind: FeaturedKind | null }[] = [{ label: "ALL", kind: null }, { label: "1 ON 1", kind: "duel" }, { label: "ODD MATCH-UPS", kind: "odd" }, { label: "BRACKETS", kind: "bracket" }];

// (Made by scripts/portraits.mjs. A warrior or a map without a picture is left blank.)
const files = import.meta.glob("./pictures/*.webp", { query: "?url", import: "default", eager: true }) as Record<string, string>;
const picture = (name: string): string | undefined => files[`./pictures/${name}.webp`];

const crowd = (men: Squad["men"], cls: string) => el("div", { class: `featured-men ${cls}` }, ...men.map((w) => {
  const src = picture(w.id);
  return el("span", {}, src ? el("img", { src, alt: "", draggable: "false" }) : null);
}));

function scene(f: Featured): HTMLElement {
  // (A bracket is fought all over the world. Its card shows the arena.)
  const back = picture(`place-${f.place?.id ?? PLACES.find((p) => p.id === "sands")!.id}`), box = el("div", { class: `featured-scene ${f.kind}`, ...(back && { style: `--back:url("${back}")` }) });
  if (f.kind === "bracket") box.append(crowd(f.teams.flatMap((t) => (f.teams.length > 4 ? t.men.slice(0, 1) : t.men.slice(0, 2))), "everybody"));
  else box.append(crowd(f.teams[0].men, "left"), el("span", { class: "featured-vs" }, "VS"), crowd(f.teams[1].men, "right"));
  return box;
}
const about = (f: Featured): string => {
  if (f.kind !== "bracket") return f.place?.title ?? "A random map";
  const most = Math.max(...f.teams.map((t) => t.men.length));
  return `${f.teams.length} ${most > 1 ? `teams of ${most}` : "fighters"} · ${f.teams.length - 1} fights · a new map every time`;
};

/** The big box at the top of the home page: ready-made fights, one card at a time. The cards turn by themselves until somebody shows interest in one. */
export function featuredBox(all: Featured[], play: (f: Featured) => void, own: () => void): HTMLElement | null {
  if (!all.length) return null;
  const sorted = inOrder(all), box = el("section", { class: "featured", "aria-label": "Featured fights" });
  let list = sorted, at = 0, since = performance.now(), held = false;
  const button = (label: string, cls: string, go: () => void, name?: string) => {
    const b = el("button", { class: cls, type: "button", ...(name && { "aria-label": name }) }, label);
    b.addEventListener("click", go);
    return b;
  };
  const card = el("div", { class: "featured-card" }), dots = el("div", { class: "featured-dots" });
  const fight = button("FIGHT ▶", "featured-go", () => start()), tabs = KINDS.filter(({ kind }) => !kind || all.some((f) => f.kind === kind)).map(({ label, kind }) => {
    const b = button(label, "", () => {
      list = kind ? sorted.filter((f) => f.kind === kind) : sorted;
      for (const t of tabs) t.classList.toggle("on", t === b);
      show(0);
    });
    return b;
  });
  const start = () => play(list[at]);
  const show = (n: number) => {
    at = (n + list.length) % list.length;
    since = performance.now();
    const f = list[at], picture = scene(f);
    picture.addEventListener("click", start);
    card.replaceChildren(picture, el("div", { class: "featured-words" }, el("h2", {}, f.title), el("p", {}, f.hook), el("p", { class: "meta" }, about(f))));
    fight.replaceChildren(f.kind === "bracket" ? "START BRACKET ▶" : "FIGHT ▶");
    dots.replaceChildren(...list.map((x, i) => button("", i === at ? "on" : "", () => show(i), x.title)));
  };
  tabs[0].classList.add("on");
  box.append(
    el("header", {}, el("strong", {}, "PICK A FIGHT"), el("div", { class: "featured-tabs" }, ...tabs)),
    el("div", { class: "featured-row" }, button("‹", "featured-arrow", () => show(at - 1), "The one before"), card, button("›", "featured-arrow", () => show(at + 1), "The next one")),
    dots,
    el("footer", {}, fight, button("SET UP MY OWN", "featured-own", own)),
  );
  // Somebody using the keyboard or a finger decides for himself when the card changes; a mouse only holds it while it is over the box.
  box.addEventListener("keydown", (e) => {
    held = true;
    if (e.key === "ArrowLeft") show(at - 1);
    if (e.key === "ArrowRight") show(at + 1);
  });
  box.addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "mouse") held = true;
  });
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const timer = setInterval(() => {
    if (!box.isConnected) return clearInterval(timer); // (the home page has made way for something else)
    if (held || still || document.hidden || box.matches(":hover")) since = performance.now();
    else if (performance.now() - since > TURN) show(at + 1);
  }, 250);
  show(0);
  return box;
}
