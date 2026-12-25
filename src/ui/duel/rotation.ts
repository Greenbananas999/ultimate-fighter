import { PLACES, type Place } from "../../render/arena/places";

const KEY = "duel-places";

/** The places still to come, in order, and the one fought in last. Kept between visits. */
interface Queue {
  next: string[];
  last: string;
}
function remembered(): Queue {
  try {
    const q = JSON.parse(localStorage.getItem(KEY) ?? "") as Queue;
    if (Array.isArray(q.next) && typeof q.last === "string") return q;
  } catch {
    // Nothing remembered yet, or the browser keeps nothing: start afresh.
  }
  return { next: [], last: "" };
}

/**
 * Where the next duel is fought. The places are shuffled like a pack of cards and dealt one by one, so all of them
 * come up before any comes back, and never the same one twice in a row. (Mostly it is only scenery, but in a town men with guns fight from house to house.)
 */
export function nextPlace(): Place {
  // (`?place=ww2` at the end of the address keeps every duel in that place.)
  const asked = PLACES.find((p) => p.id === new URLSearchParams(location.search).get("place"));
  if (asked) return asked;
  const { next, last } = remembered();
  // (A place that no longer exists is passed over.)
  const pack = next.filter((id) => PLACES.some((p) => p.id === id));
  if (!pack.length) {
    pack.push(...PLACES.map((p) => p.id));
    for (let i = pack.length - 1; i > 0; i--) {
      const k = Math.floor(Math.random() * (i + 1));
      [pack[i], pack[k]] = [pack[k], pack[i]];
    }
    if (pack[0] === last) pack.push(pack.shift()!);
  }
  const id = pack.shift()!;
  try {
    localStorage.setItem(KEY, JSON.stringify({ next: pack, last: id } satisfies Queue));
  } catch {
    // Not remembered: the next duel starts a fresh shuffle.
  }
  return PLACES.find((p) => p.id === id)!;
}
