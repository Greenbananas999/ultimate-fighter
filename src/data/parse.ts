import type { z } from "zod";

/** A data file that failed to load, with a human-readable reason per problem. */
export interface LoadError {
  file: string;
  problems: string[];
}

export type ParseResult<T> = { ok: true; value: T } | { ok: false; error: LoadError };

/**
 * Parse raw JSON text and validate it against a zod schema.
 * Never throws: bad files come back as a LoadError the UI can show.
 */
export function parseDataFile<T>(file: string, raw: string, schema: z.ZodType<T>): ParseResult<T> {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch (e) {
    return { ok: false, error: { file, problems: [`Not valid JSON: ${(e as Error).message}`] } };
  }
  const result = schema.safeParse(json);
  if (!result.success) {
    const problems = result.error.issues.map((i) => {
      const path = i.path.length ? i.path.join(".") : "(root)";
      return `${path}: ${i.message}`;
    });
    return { ok: false, error: { file, problems } };
  }
  return { ok: true, value: result.data };
}

/** Check the file name matches the id inside it, so ids stay unique. */
export function checkIdMatchesFile(file: string, id: string): string | null {
  const base = file.split("/").pop()!.replace(/\.json$/, "");
  return base === id ? null : `id "${id}" should match file name "${base}.json"`;
}
