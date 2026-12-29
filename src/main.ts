import { loadRoster } from "./data/loader";
import type { Featured } from "./data/roster";
import { loadFronts } from "./data/frontFiles";
import { loadModern } from "./data/modernFiles";
import { runBoot } from "./ui/boot";
import { startBattle } from "./ui/battle/flow";
import { takePending } from "./ui/battle/maps";
import { startBracket } from "./ui/bracket/flow";
import { onwardFrom, started } from "./ui/featured/order";
import { openFeatured } from "./ui/featured/window";
import { startFront } from "./ui/front/flow";
import { reopenGeneral, startHistory } from "./ui/history/flow";
import { bindMenu, justScouted, renderMenu } from "./ui/menu";
import { startFirefight } from "./ui/modern/flow";

const app = document.querySelector<HTMLDivElement>("#app")!;
const roster = loadRoster();
const { maps } = roster;
const modern = loadModern();
const front = loadFronts(modern.battalions.map((b) => b.id));
// Files that don't load are simply left out. The reasons go to the browser console and `npm run validate`.
for (const e of [...roster.errors, ...modern.errors, ...front.errors]) console.warn(`Left out ${e.file}: ${e.problems.join("; ")}`);

/** A ready-made fight begins at once. When it is over, a button leads straight to the next one. */
function playFeatured(fight: Featured) {
  started(fight);
  startBracket(app, roster.warriors, roster.squads, showMenu, { fight, onward: () => onwardFrom(roster.featured, fight, playFeatured) });
}
const showFeatured = () => openFeatured(roster.featured, playFeatured);

function showMenu() {
  renderMenu(app, roster);
  bindMenu(app, {
    featured: showFeatured,
    duel: () => startBracket(app, roster.warriors, roster.squads, showMenu),
    battle: () => startBattle(app, roster.armies, maps, showMenu),
    firefight: () => startFirefight(app, modern, showMenu),
    front: () => startFront(app, front.fronts, modern, showMenu),
    history: () => startHistory(app, roster, showMenu),
  });
}

/** The menu as somebody sees it who has just arrived: with the ready-made fights in front of it. */
function welcome() {
  const news = justScouted();
  showMenu();
  if (!news) showFeatured();
}

// Boot sequence once per browser tab, then the menu.
const reopen = reopenGeneral(); // the page reloads itself when a general is saved
const pending = takePending(maps);
if (pending) startBattle(app, roster.armies, maps, showMenu, pending); // back from adding a battlefield
else if (sessionStorage.getItem("booted")) reopen ? startHistory(app, roster, showMenu, reopen) : welcome();
else
  runBoot(app).then(() => {
    sessionStorage.setItem("booted", "1");
    welcome();
  });
