import { loadRoster } from "./data/loader";
import { loadCompanies } from "./data/companyLoader";
import { loadMaps } from "./data/maps";
import { runBoot } from "./ui/boot";
import { startBattle } from "./ui/battle/flow";
import { takePending } from "./ui/battle/maps";
import { startDuel } from "./ui/duel/flow";
import { bindMenu, renderMenu } from "./ui/menu";
import { startFirefight } from "./ui/modern/flow";

const app = document.querySelector<HTMLDivElement>("#app")!;
const roster = loadRoster();
const { maps, errors } = loadMaps();
const modern = loadCompanies();
roster.errors.push(...errors, ...modern.errors);

function showMenu() {
  renderMenu(app, roster);
  bindMenu(app, { duel: () => startDuel(app, roster.warriors, showMenu), battle: () => startBattle(app, roster.armies, maps, showMenu), firefight: () => startFirefight(app, modern.companies, showMenu) });
}

// Boot sequence once per browser tab, then the menu.
const pending = takePending(maps);
if (pending) startBattle(app, roster.armies, maps, showMenu, pending); // back from adding a battlefield
else if (sessionStorage.getItem("booted")) showMenu();
else
  runBoot(app).then(() => {
    sessionStorage.setItem("booted", "1");
    showMenu();
  });
