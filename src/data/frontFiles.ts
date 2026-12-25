import { readFronts, readRegion, type Region } from "./fronts";

export const loadFronts = (battalions: string[]) => readFronts(import.meta.glob("/data/fronts/*.json", { query: "?raw", import: "default", eager: true }) as Record<string, string>, battalions);
/** The maps are big, so each one is fetched only when its battle is opened. */
const regions = import.meta.glob("/data/regions/*.json", { query: "?raw", import: "default" }) as Record<string, () => Promise<string>>;
export const hasRegion = (id: string) => !!regions[`/data/regions/${id}.json`];
export async function loadRegion(id: string): Promise<Region> {
  const get = regions[`/data/regions/${id}.json`];
  if (!get) throw new Error(`there is no map called ${id}`);
  return readRegion(await get());
}
