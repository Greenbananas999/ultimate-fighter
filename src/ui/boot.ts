import { el } from "./dom";

const LINES = [
  "CLASH OF AGES COMBAT LAB  v0.3",
  "(c) DEPARTMENT OF HYPOTHETICAL WARFARE",
  "",
  "POWER ON SELF TEST ............ OK",
  "LOADING WARRIOR REGISTRY ...... OK",
  "CALIBRATING BLADE PHYSICS ..... OK",
  "MEASURING SPEAR REACH ......... OK",
  "SHARPENING KATANAS ............ OK",
  "POLISHING BRONZE .............. OK",
  "WARMING UP RANDOM NUMBER GODS . OK",
  "",
  "INITIALIZING COMBAT ENGINE…",
  "ALL SYSTEMS NOMINAL. LET THEM FIGHT.",
];

/** Fake terminal boot. Resolves after ~3 s, or right away on click/key. */
export function runBoot(root: HTMLElement): Promise<void> {
  const pre = el("pre", { class: "boot-text" });
  const skip = el("p", { class: "boot-skip" }, "[ CLICK OR PRESS ANY KEY TO SKIP ]");
  const screen = el("div", { class: "boot" }, pre, skip);
  root.replaceChildren(screen);

  return new Promise((resolve) => {
    let i = 0;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      clearInterval(timer);
      window.removeEventListener("keydown", finish);
      screen.removeEventListener("click", finish);
      resolve();
    };
    const timer = setInterval(() => {
      if (i < LINES.length) pre.textContent += LINES[i++] + "\n";
      else setTimeout(finish, 500);
    }, 200);
    window.addEventListener("keydown", finish);
    screen.addEventListener("click", finish);
  });
}
