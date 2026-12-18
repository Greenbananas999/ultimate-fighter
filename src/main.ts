import { loadRoster } from "./data/loader";
import { bindMenu, renderMenu } from "./ui/menu";

const app = document.querySelector<HTMLDivElement>("#app")!;
renderMenu(app, loadRoster());
bindMenu(app);
