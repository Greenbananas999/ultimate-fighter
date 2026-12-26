/** The distance and the cover that come with a map, for the scripts that fight without the screen. */
import { mapName, PLACES, startGap } from "../src/render/arena/places";
import type { DuelSliders } from "../src/sim/sliders";

export function onMap(id?: string): Partial<DuelSliders> {
  const place = PLACES.find((p) => p.id === id);
  if (id && !place) {
    console.error(`No map "${id}". Try: ${PLACES.map((p) => p.id).join(", ")}`);
    process.exit(1);
  }
  return place ? { distance: startGap(place), map: mapName(place) } : {};
}
