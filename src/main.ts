import { loadRoster } from "./data/loader";
import { runBoot } from "./ui/boot";
import { startDuel } from "./ui/duel/flow";
import { bindMenu, renderMenu } from "./ui/menu";

const app = document.querySelector<HTMLDivElement>("#app")!;
const roster = loadRoster();

function showMenu() {
  renderMenu(app, roster);
  bindMenu(app, { duel: () => startDuel(app, roster.warriors, showMenu) });
}

// Boot sequence once per browser tab, then the menu.
if (sessionStorage.getItem("booted")) showMenu();
else
  runBoot(app).then(() => {
    sessionStorage.setItem("booted", "1");
    showMenu();
  });
