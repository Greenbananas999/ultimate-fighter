/**
 * Runs a battle in Front mode behind the screen. Both generals write their next orders while the current round is still
 * playing, and the next round is worked out as soon as they are done, so the war rarely has to wait for them.
 */
import type { Front, FrontOrder, Region, Side } from "../../data/fronts";
import { readPlan, readThoughts } from "../../sim/brief";
import { frontBrief, parseFrontPlan, stockThoughts } from "../../sim/front/brief";
import { snap, type Round, type Watched } from "../../sim/front/round";
import { standingOrders } from "../../sim/front/staff";
import { muster, type FrontEvent, type State } from "../../sim/front/state";
import type { RoundAsk } from "../../sim/front/worker";
import { makeWorld, type World } from "../../sim/front/world";
import { aiEnabled, askGeneral } from "../ai";

/** What one general has decided for one round, or is still deciding. */
export interface Desk { thoughts: string[]; idea: string; orders: FrontOrder[]; done: boolean; ai: boolean; note: string }
/** A general who hasn't answered after this long gets his chief of staff's plan. */
const PATIENCE_MS = 150_000;

export class Campaign {
  readonly world: World;
  /** The round on screen, its number, and the orders behind it. */
  round: Round | null = null;
  number = -1;
  desks: [Desk, Desk] | null = null;
  /** The round being planned. */
  coming!: [Desk, Desk];
  /** Hours into the battle on screen. */
  time = 0;
  /** Rounds whose biggest clash was already offered as a Firefight. */
  readonly offered = new Set<number>();
  readonly watched: Watched[] = [];
  /** News from the rounds before this one. */
  readonly past: FrontEvent[] = [];
  trouble = "";
  /** Rounds that each AI general planned himself, and whether the battle is in the log. */
  readonly planned: [number, number] = [0, 0];
  logged = false;
  private next: Round | null = null;
  private planning = new AbortController();
  private worker = new Worker(new URL("../../sim/front/worker.ts", import.meta.url), { type: "module" });
  private readonly seed = (Math.random() * 2 ** 32) >>> 0;

  /** The armies as they stood before the first order, for the map to show while the generals think. */
  readonly opening: Round;

  constructor(readonly front: Front, region: Region) {
    this.world = makeWorld(front, region);
    const s = muster(this.world), still = snap(this.world, s);
    this.opening = { from: s, to: s, snaps: [still, still], events: [], key: null };
    this.worker.postMessage({ front, region });
    this.plan(s);
  }
  get over() {
    return !!this.round && this.time >= this.front.hours;
  }
  /** The last round has nothing after it. */
  get last() {
    return !!this.round && this.round.to.hour >= this.front.hours;
  }
  get ready() {
    return !!this.next;
  }
  /** Put the next round on screen. */
  advance() {
    if (!this.next) return;
    if (this.round) this.past.push(...this.round.events);
    this.round = this.next;
    this.desks = this.coming;
    this.desks.forEach((d, k) => d.ai && this.planned[k]++);
    this.number++;
    this.next = null;
    this.time = this.round.from.hour;
    if (!this.last) this.plan(this.round.to);
  }
  /** Stop waiting for the AI: whoever hasn't answered follows the orders his army really had. */
  hurry() {
    this.planning.abort();
  }
  close() {
    this.planning.abort();
    this.worker.terminate();
  }

  /** Put a Firefight's result into the battle and work out again what happened after it. */
  async change(x: Watched) {
    const r = this.round!;
    this.watched.push(x);
    this.planning.abort();
    this.next = null;
    this.round = await this.work({ state: r.from, orders: [this.desks![0].orders, this.desks![1].orders], seed: this.seedFor(this.number), watched: this.watched });
    if (!this.last) this.plan(this.round.to);
  }

  private seedFor = (n: number) => (this.seed + n * 104729) >>> 0;
  /** Rounds come back in the order they were asked for. */
  private asked: { done: (r: Round) => void; failed: (e: Error) => void }[] = [];
  private work(ask: RoundAsk): Promise<Round> {
    this.worker.onmessage = (e: MessageEvent<Round>) => this.asked.shift()?.done(e.data);
    this.worker.onerror = (e) => this.asked.shift()?.failed(new Error(e.message || "the simulation stopped"));
    return new Promise((done, failed) => {
      this.asked.push({ done, failed });
      this.worker.postMessage(ask);
    });
  }

  /** Both generals decide at once, then the round is worked out. */
  private async plan(state: State) {
    const stop = (this.planning = new AbortController()), n = this.number + 1, desk = (): Desk => ({ thoughts: [], idea: "", orders: [], done: false, ai: false, note: "" }), desks = (this.coming = [desk(), desk()]);
    const token = desks;
    await Promise.all(([0, 1] as const).map((side) => this.decide(state, side, n, desks[side], stop.signal)));
    if (this.coming !== token) return;
    try {
      const round = await this.work({ state, orders: [desks[0].orders, desks[1].orders], seed: this.seedFor(n), watched: this.watched });
      if (this.coming === token) this.next = round;
    } catch (err) {
      this.trouble = (err as Error).message;
    }
  }
  private async decide(state: State, side: Side, n: number, desk: Desk, hurry: AbortSignal) {
    const w = this.world, own = () => {
      desk.orders = standingOrders(w, state, side, n);
      if (!desk.thoughts.length) desk.thoughts = stockThoughts(w, state, side, n);
      desk.done = true;
    };
    if (!(await aiEnabled()) || hurry.aborted) return own();
    const stop = new AbortController(), quit = () => stop.abort(), clock = setTimeout(quit, PATIENCE_MS);
    hurry.addEventListener("abort", quit);
    try {
      const reply = await askGeneral(frontBrief(w, state, side, this.round?.events ?? []), (sofar) => (desk.thoughts = readThoughts(sofar)), stop.signal, "front");
      const { plan, problem } = parseFrontPlan(w, state, side, readPlan(reply));
      if (!plan) throw new Error(`his orders couldn't be read (${problem})`);
      Object.assign(desk, { idea: plan.idea, orders: [...plan.orders, ...forgotten(w, state, side, n, plan.orders)], ai: true, done: true });
    } catch (err) {
      if (!hurry.aborted) {
        console.warn(`AI general ${this.front.sides[side].commander.name}:`, err);
        desk.note = stop.signal.aborted ? "No answer in time." : (err as Error).message;
      }
      own();
    } finally {
      clearTimeout(clock);
      hurry.removeEventListener("abort", quit);
    }
  }
}

/** Units he never mentioned and that have no orders yet, such as a division just arriving, do what they did in history rather than stand idle. */
function forgotten(w: World, state: State, side: Side, n: number, given: FrontOrder[]): FrontOrder[] {
  const named = new Set(given.flatMap((o) => o.who)), idle = state.units.filter((u) => u.side === side && !u.order && u.status !== "gone" && !named.has(u.id) && !named.has(u.division)), left = new Set(idle.map((u) => u.id));
  return standingOrders(w, state, side, n).flatMap((o) => {
    const who = idle.filter((u) => left.has(u.id) && (o.who.includes(u.id) || (o.who.includes(u.division) && !standsAlone(u.id)))).map((u) => u.id);
    who.forEach((id) => left.delete(id));
    return who.length ? [{ ...o, who }] : [];
  });
  function standsAlone(id: string) {
    return standingOrders(w, state, side, n).some((o) => o.who.includes(id));
  }
}
