import { readModern } from "./companyLoader";

const glob = (files: unknown) => files as Record<string, string>;
export const loadModern = () => readModern(
  glob(import.meta.glob("/data/companies/*.json", { query: "?raw", import: "default", eager: true })),
  glob(import.meta.glob("/data/battalions/*.json", { query: "?raw", import: "default", eager: true })),
);
