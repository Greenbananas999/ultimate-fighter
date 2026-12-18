/** Browser side of the optional AI extras. Talks only to the local dev server. */
import type { Warrior } from "../data/schemas";

let status: Promise<boolean> | null = null;

/** Is the local AI server running with a key? Cached for the page's lifetime. */
export function aiEnabled(): Promise<boolean> {
  status ??= fetch("/api/ai/status")
    .then((r) => (r.ok ? r.json() : { enabled: false }))
    .then((j: { enabled?: boolean }) => !!j.enabled)
    .catch(() => false);
  return status;
}

async function post<T>(path: string, body: unknown): Promise<T> {
  const r = await fetch(`/api/ai/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({ error: `Server error ${r.status}` }));
  if (!r.ok) throw new Error(j.error ?? `Server error ${r.status}`);
  return j as T;
}

export const getCommentary = (summary: string) => post<{ text: string }>("commentary", { summary }).then((j) => j.text);
export const scout = (name: string) => post<{ warrior: Warrior; file: string }>("scout", { name });
