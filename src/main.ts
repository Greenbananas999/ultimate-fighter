import { loadRoster } from "./data/loader";
import { loadFronts } from "./data/frontFiles";
import { loadModern } from "./data/modernFiles";
import { runBoot } from "./ui/boot";
import { startBattle } from "./ui/battle/flow";
import { takePending } from "./ui/battle/maps";
import { startBracket } from "./ui/bracket/flow";
import { startDuel } from "./ui/duel/flow";
import { startFront } from "./ui/front/flow";
import { reopenGeneral, startHistory } from "./ui/history/flow";
import { startSquad } from "./ui/squad/flow";
import { bindMenu, renderMenu } from "./ui/menu";
import { startFirefight } from "./ui/modern/flow";

const app = document.querySelector<HTMLDivElement>("#app")!;
const roster = loadRoster();
const { maps } = roster;
const modern = loadModern();
const front = loadFronts(modern.battalions.map((b) => b.id));
// Files that don't load are simply left out. The reasons go to the browser console and `npm run validate`.
for (const e of [...roster.errors, ...modern.errors, ...front.errors]) console.warn(`Left out ${e.file}: ${e.problems.join("; ")}`);

function showMenu() {
  renderMenu(app, roster);
  bindMenu(app, {
    duel: () => startDuel(app, roster.warriors, showMenu),
    squad: () => startSquad(app, roster.warriors, showMenu),
    bracket: () => startBracket(app, roster.warriors, roster.squads, showMenu),
    battle: () => startBattle(app, roster.armies, maps, showMenu),
    firefight: () => startFirefight(app, modern, showMenu),
    front: () => startFront(app, front.fronts, modern, showMenu),
    history: () => startHistory(app, roster, showMenu),
  });
}

// Boot sequence once per browser tab, then the menu.
const reopen = reopenGeneral(); // the page reloads itself when a general is saved
const pending = takePending(maps);
if (pending) startBattle(app, roster.armies, maps, showMenu, pending); // back from adding a battlefield
else if (sessionStorage.getItem("booted")) reopen ? startHistory(app, roster, showMenu, reopen) : showMenu();
else
  runBoot(app).then(() => {
    sessionStorage.setItem("booted", "1");
    showMenu();
  });
