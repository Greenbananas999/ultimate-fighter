import { CompanySchema, type Company } from "./companies";
import { checkIdMatchesFile, parseDataFile, type LoadError } from "./parse";

const files = import.meta.glob("/data/companies/*.json", { query: "?raw", import: "default", eager: true }) as Record<string, string>;

/** Every rifle company in data/companies. Broken files are reported, never fatal. */
export function loadCompanies(): { companies: Company[]; errors: LoadError[] } {
  const companies: Company[] = [], errors: LoadError[] = [];
  for (const [file, raw] of Object.entries(files)) {
    const r = parseDataFile(file, raw, CompanySchema as unknown as import("zod").z.ZodType<Company>);
    const wrongName = r.ok ? checkIdMatchesFile(file, r.value.id) : null;
    if (!r.ok) errors.push(r.error);
    else if (wrongName) errors.push({ file, problems: [wrongName] });
    else companies.push(r.value);
  }
  return { companies: companies.sort((a, b) => b.id.localeCompare(a.id)), errors };
}
