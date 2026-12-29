import { buildRoster, type Roster } from "./roster";

export type { Roster };

// Vite bundles every JSON file as raw text, so a broken file can't crash the build.
const files = (g: unknown) => g as Record<string, string>;

export function loadRoster(): Roster {
  return buildRoster({
    warriors: files(import.meta.glob("/data/warriors/*.json", { query: "?raw", import: "default", eager: true })),
    generals: files(import.meta.glob("/data/generals/*.json", { query: "?raw", import: "default", eager: true })),
    armies: files(import.meta.glob("/data/armies/*.json", { query: "?raw", import: "default", eager: true })),
    battles: files(import.meta.glob("/data/battles/*.json", { query: "?raw", import: "default", eager: true })),
    maps: files(import.meta.glob("/data/maps/*.json", { query: "?raw", import: "default", eager: true })),
    squads: files(import.meta.glob("/data/squads.json", { query: "?raw", import: "default", eager: true })),
    featured: files(import.meta.glob("/data/featured.json", { query: "?raw", import: "default", eager: true })),
    troops: files(import.meta.glob("/data/troops.json", { query: "?raw", import: "default", eager: true })),
  });
}
