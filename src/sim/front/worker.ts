/** Works out rounds of Front mode off the main thread, so the map keeps moving. The first message brings the battle and its map. */
import type { Front, FrontOrder, Region } from "../../data/fronts";
import { runRound, type Watched } from "./round";
import type { State } from "./state";
import { makeWorld, type World } from "./world";

export interface RoundAsk { state: State; orders: [FrontOrder[], FrontOrder[]]; seed: number; watched: Watched[] }
let world: World;
self.onmessage = (e: MessageEvent<{ front: Front; region: Region } | RoundAsk>) => {
  if ("front" in e.data) world = makeWorld(e.data.front, e.data.region);
  else self.postMessage(runRound(world, e.data.state, e.data.orders, e.data.seed, e.data.watched));
};
