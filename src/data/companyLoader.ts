import { assemble, BattalionSchema, type Battalion } from "./battalions";
import { CompanySchema, type Company } from "./companies";
import { checkIdMatchesFile, parseDataFile, type LoadError } from "./parse";

export interface Modern { companies: Company[]; /** Battalions, put together and ready to fight. */ battalions: Company[]; errors: LoadError[] }

/** Every rifle company and battalion. Broken files are reported, never fatal. */
export function readModern(companyFiles: Record<string, string>, battalionFiles: Record<string, string>): Modern {
  const errors: LoadError[] = [];
  const read = <T extends { id: string }>(files: Record<string, string>, schema: { safeParse: unknown }) => Object.entries(files).flatMap(([file, raw]) => {
    const r = parseDataFile(file, raw, schema as unknown as import("zod").z.ZodType<T>), wrongName = r.ok ? checkIdMatchesFile(file, r.value.id) : null;
    if (r.ok && !wrongName) return [{ file, value: r.value }];
    errors.push(r.ok ? { file, problems: [wrongName!] } : r.error);
    return [];
  });
  const companies = read<Company>(companyFiles, CompanySchema).map((x) => x.value).sort((a, b) => b.id.localeCompare(a.id)), battalions: Company[] = [];
  for (const { file, value } of read<Battalion>(battalionFiles, BattalionSchema))
    try {
      battalions.push(assemble(value, companies));
    } catch (err) {
      errors.push({ file, problems: (err as Error).message.split("; ") });
    }
  return { companies, battalions: battalions.sort((a, b) => b.id.localeCompare(a.id)), errors };
}
