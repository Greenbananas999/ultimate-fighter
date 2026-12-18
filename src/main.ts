import { loadRoster } from "./data/loader";
import { renderDuel } from "./ui/duel";
import { bindMenu, renderMenu } from "./ui/menu";

const app = document.querySelector<HTMLDivElement>("#app")!;
const roster = loadRoster();

function showMenu() {
  renderMenu(app, roster);
  bindMenu(app, { duel: showDuel });
}
function showDuel() {
  renderDuel(app, roster.warriors, showMenu);
}
showMenu();
