/** Saves what a general learned in the History Lab to data/generals/<id>.json. Everything else in his file stays as it is. */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { GeneralSchema } from "../src/data/schemas";
import { AiError } from "./ai";

export function saveGeneral(root: string, body: Record<string, unknown>): string {
  const id = GeneralSchema.shape.id.safeParse(body.id);
  if (!id.success) throw new AiError("That isn't a general's id.");
  const name = `data/generals/${id.data}.json`, file = join(root, name);
  if (!existsSync(file)) throw new AiError(`There is no ${name}.`);
  const next: Record<string, unknown> = JSON.parse(readFileSync(file, "utf8"));
  // Leaving a key out of the request keeps it; null removes it.
  for (const key of ["habits", "lessons", "training"]) {
    if (body[key] === null) delete next[key];
    else if (body[key] !== undefined) next[key] = body[key];
  }
  const checked = GeneralSchema.safeParse(next);
  if (!checked.success) throw new AiError(`Not saved: ${checked.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`);
  writeFileSync(file, JSON.stringify(next, null, 2) + "\n");
  return name;
}
