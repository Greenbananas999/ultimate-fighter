import { BRACKET } from "../../sim/balance";
import { rollDie } from "../../sim/bracket/dice";
import { roundName, topToBottom } from "../../sim/bracket/tree";
import type { Team } from "../../sim/squad/types";
import { el } from "../dom";
import { teamLine } from "../squad/state";
import { crunch } from "./crunch";
import { champion, membersOf, nameOf, pairOf, save, teamAt, winnerSide, type Tournament } from "./state";

const ROLL_MS = 1500;
const button = (label: string, title: string, fn: () => void, cls = "back") => {
  const b = el("button", { title, class: cls }, label);
  b.addEventListener("click", fn);
  return b;
};
const share = (chance: number, side: Team) => (side ? 100 - chance : chance);

/** The bracket itself. Any match whose teams are known can be rolled for at once, or watched in 3D. `look` is the match shown on top. */
export function renderBoard(root: HTMLElement, t: Tournament, look: number | null, go: { watch: (match: number) => void; setup: () => void; again: () => void; menu: () => void }, problem?: string) {
  const top = el("section", { class: "bracket-now" }), actions = el("div", { class: "actions" }), tree = el("section", { class: "bracket-tree", style: `--rounds:${t.matches[t.matches.length - 1].round + 1}` }), note = el("p", { class: "hint" }, problem ?? "");
  let rolling = 0, left = false;
  const name = (n: number) => nameOf(t.teams[n]), seedTag = (n: number) => (t.draw === "SEEDED" ? `${n + 1}` : "");
  const open = () => t.matches.map((_, m) => m).filter((m) => t.played[m].roll === null && pairOf(t, m));
  const nextOpen = () => open()[0] ?? null;
  let shown = look ?? nextOpen() ?? t.matches.length - 1;

  const odds = crunch(t, () => refresh(), (m, part) => {
    if (m === shown) top.querySelector<HTMLElement>(".bracket-crunch .fill")?.style.setProperty("width", `${part * 100}%`);
  }, (why) => (note.textContent = `The odds could not be worked out: ${why}. Go back and start the bracket again.`));
  const leave = (then: () => void) => () => {
    left = true;
    window.clearInterval(rolling);
    odds.stop();
    then();
  };
  const settle = (m: number) => {
    t.played[m].roll = rollDie((t.seed + m * 104729) >>> 0);
    save(t);
    odds.go();
  };
  /** The number spins for a moment and stops where the die fell. */
  const roll = (m: number) => {
    if (rolling || t.played[m].chance === null) return;
    shown = m;
    const until = performance.now() + ROLL_MS, spin = () => {
      if (left) return;
      if (performance.now() < until) return point(1 + Math.floor(Math.random() * 100));
      window.clearInterval(rolling);
      rolling = 0;
      settle(m);
      refresh();
    };
    rolling = window.setInterval(spin, 70);
    refresh();
    spin();
  };
  const point = (n: number) => {
    const die = top.querySelector<HTMLElement>(".bracket-die"), at = top.querySelector<HTMLElement>(".bracket-mark");
    if (die) die.textContent = String(n);
    at?.style.setProperty("left", `${n - 0.5}%`);
  };
  const rollRound = () => {
    const now = open();
    for (const m of now.filter((x) => t.matches[x].round === t.matches[now[0]].round)) settle(m);
    shown = nextOpen() ?? t.matches.length - 1;
    refresh();
  };

  const drawTop = () => {
    const pair = pairOf(t, shown), p = t.played[shown], won = winnerSide(p);
    if (!pair) return top.replaceChildren(el("p", { class: "meta" }, `${roundName(t.matches[shown].round, t.matches)} · THE TEAMS AREN'T KNOWN YET`));
    const side = (s: Team) => el("div", { class: `tape-name side-${s ? "b" : "a"} ${won !== null && won !== s ? "out" : ""}` }, el("strong", {}, name(pair[s])), el("span", {}, [seedTag(pair[s]) && `SEED ${seedTag(pair[s])}`, membersOf(t.teams[pair[s]])].filter(Boolean).join(" · ")));
    const parts: (Node | string)[] = [el("p", { class: "meta" }, `${roundName(t.matches[shown].round, t.matches)}${won === null ? "" : " · PLAYED"}`), el("div", { class: "tape-head" }, side(0), el("span", { class: "vs" }, "VS"), side(1))];
    if (p.chance === null) parts.push(el("div", { class: "bracket-crunch" }, el("p", { class: "meta" }, `CRUNCHING THE NUMBERS · ${t.conditions.runs} SIMULATED FIGHTS`), el("div", { class: "bar huge" }, el("div", { class: "fill", style: `width:${odds.progress(shown) * 100}%` }))));
    else {
      parts.push(
        el("div", { class: "split bracket-odds" }, el("div", { class: "split-a", style: `width:${p.chance}%` }), el("div", { class: "split-b", style: `width:${100 - p.chance}%` }), ...(rolling || won !== null ? [el("i", { class: "bracket-mark", style: `left:${(p.roll ?? 50) - 0.5}%` })] : [])),
        el("div", { class: "split-labels" }, el("span", { class: "side-a-text" }, `${p.chance}% · WINS ON 1 TO ${p.chance}`), el("span", { class: "side-b-text" }, `WINS ON ${p.chance + 1} TO 100 · ${100 - p.chance}%`)));
      if (rolling) parts.push(el("div", { class: "bracket-die" }, "?"));
      else if (won !== null) {
        const chance = share(p.chance, won), story = chance <= BRACKET.UPSET ? " · UPSET!" : chance < 50 ? " · THE UNDERDOG" : "";
        parts.push(el("div", { class: `bracket-die ${won ? "side-b-text" : "side-a-text"}` }, String(p.roll)), el("p", { class: "bracket-won" }, `${name(pair[won]).toUpperCase()} GOES THROUGH${story}`));
      }
    }
    const act = el("div", { class: "actions" });
    if (won === null) {
      const watch = button("▶ WATCH THE FIGHT", "The dice are rolled in secret, and you find out in 3D", leave(() => go.watch(shown)), "back watch"), dice = button("⚄ JUST ROLL", "Roll the dice now, without the 3D fight", () => roll(shown), "back watch");
      watch.disabled = dice.disabled = p.chance === null || rolling > 0;
      act.append(watch, dice);
    } else {
      const next = nextOpen();
      if (next !== null) act.append(button("NEXT MATCH ▶", "", () => { shown = next; refresh(); }, "back watch"));
      act.append(button("▶ WATCH THIS FIGHT", "See how it went in 3D", leave(() => go.watch(shown))));
    }
    top.replaceChildren(...parts, act);
  };

  const row = (m: number, s: Team) => {
    const n = teamAt(t, t.matches[m].sides[s]), p = t.played[m], won = winnerSide(p), upset = won === s && p.chance !== null && share(p.chance, s) <= BRACKET.UPSET;
    return el("div", { class: `bracket-side ${n === null ? "open" : won === null ? "" : won === s ? "won" : "lost"}` }, el("span", { class: "bracket-seed" }, n === null ? "" : seedTag(n)), el("span", { class: "bracket-team" }, n === null ? "—" : name(n)), el("span", { class: "bracket-chance" }, `${upset ? "⚡" : ""}${p.chance === null ? (n === null ? "" : "…") : `${share(p.chance, s)}%`}`));
  };
  /** Every round is a column. A match stands level with the middle of the teams that can still get there. */
  const drawTree = () => {
    const lines = topToBottom(t.size), from = (m: number): number[] => t.matches[m].sides.flatMap((e) => ("seed" in e ? [lines.indexOf(e.seed)] : from(e.match)));
    const last = t.matches[t.matches.length - 1].round;
    tree.replaceChildren(
      ...Array.from({ length: last + 1 }, (_, r) => el("h2", { style: `grid-column:${r + 1};grid-row:1` }, roundName(r, t.matches))),
      ...t.matches.map((x, m) => {
        const rows = from(m), a = Math.min(...rows), b = Math.max(...rows), pair = pairOf(t, m);
        const box = el("button", { class: `bracket-match ${m === shown ? "on" : ""}`, title: pair ? pair.map((n) => `${name(n)}: ${teamLine(t.teams[n].men)}`).join("\n") : "The teams aren't known yet" }, row(m, 0), row(m, 1));
        box.disabled = !pair || rolling > 0;
        box.addEventListener("click", () => {
          shown = m;
          refresh();
          top.scrollIntoView({ block: "nearest", behavior: "smooth" });
        });
        // The line to the next match: down from the upper of its two feeders and up from the lower one, or straight on if the other team was waiting.
        const next = t.matches.find((y) => y.sides.some((e) => "match" in e && e.match === m)), waited = next?.sides.some((e) => "seed" in e), first = next && "match" in next.sides[0] && next.sides[0].match === m;
        const line = `${!next ? "" : waited ? "straight" : first ? "down" : "up"} ${x.sides.some((e) => "match" in e) ? "fed" : ""}`;
        return el("div", { class: `bracket-cell ${line}`, style: `grid-column:${x.round + 1};grid-row:${a + 2} / ${b + 3}` }, box);
      }));
  };
  const drawActions = () => {
    const now = open(), round = now.length ? now.filter((m) => t.matches[m].round === t.matches[now[0]].round) : [], winner = champion(t);
    const all = button(round.length ? `⚄ ROLL ALL ${round.length} OF THE ${roundName(t.matches[round[0]].round, t.matches)}` : "", "Settle the rest of this round at once", rollRound);
    all.disabled = rolling > 0 || round.some((m) => t.played[m].chance === null);
    actions.replaceChildren(...(round.length > 1 ? [all] : []), ...(winner !== null ? [button("↻ SAME TEAMS AGAIN", "A new draw and new dice for the same teams", leave(go.again), "back watch")] : []), button("⚙ CHANGE THE TEAMS", "Back to the set-up", leave(go.setup)), button("◀ MAIN MENU", "The bracket is kept, and you can go on with it later", leave(go.menu)));
  };
  const crown = el("section", { class: "verdict bracket-crown" });
  const drawCrown = () => {
    const winner = champion(t);
    if (winner === null || rolling) return crown.replaceChildren();
    // The least likely win of the whole bracket.
    const upsets = t.matches.map((_, m) => ({ m, w: winnerSide(t.played[m])! })).map(({ m, w }) => ({ m, w, chance: share(t.played[m].chance!, w) })).sort((a, b) => a.chance - b.chance), big = upsets[0], pair = pairOf(t, big.m)!;
    crown.replaceChildren(el("p", { class: "meta" }, "CHAMPION"), el("div", { class: "banner green" }, name(winner).toUpperCase()), el("p", { class: "verdict-pct" }, membersOf(t.teams[winner])),
      ...(big.chance < 50 ? [el("p", { class: "meta" }, `BIGGEST SURPRISE: ${name(pair[big.w])} beat ${name(pair[1 - big.w])} with a ${big.chance}% chance`)] : []));
  };
  const refresh = () => {
    if (left) return;
    drawCrown();
    drawTop();
    drawActions();
    drawTree();
  };
  root.replaceChildren(el("header", { class: "title" }, el("h1", {}, "BRACKET"), el("p", {}, `// ${t.size} TEAMS. A ROLL OF 1 TO 100 AGAINST THE ODDS DECIDES EVERY MATCH.`)), note, crown, top, tree, actions);
  odds.go();
  refresh();
}
