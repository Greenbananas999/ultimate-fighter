/** Browser side of the optional AI extras. Talks only to the local dev server. */
import type { General, Warrior } from "../data/schemas";

let status: Promise<boolean> | null = null;

/** Is the local AI server running with a key? Cached for the page's lifetime. */
export function aiEnabled(): Promise<boolean> {
  status ??= fetch("/api/ai/status")
    .then((r) => (r.ok ? r.json() : { enabled: false }))
    .then((j: { enabled?: boolean }) => !!j.enabled)
    .catch(() => false);
  return status;
}

async function post<T>(path: string, body: unknown, signal?: AbortSignal): Promise<T> {
  const r = await fetch(`/api/${path}`, {
    signal,
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({ error: `Server error ${r.status}` }));
  if (!r.ok) throw new Error(j.error ?? `Server error ${r.status}`);
  return j as T;
}

export const getCommentary = (summary: string) => post<{ text: string }>("ai/commentary", { summary }).then((j) => j.text);
export const scout = (name: string) => post<{ warrior: Warrior; file: string }>("ai/scout", { name });

export const askCoach = (brief: string, signal: AbortSignal) => post<{ text: string }>("ai/coach", { brief }, signal).then((j) => j.text);
/** Write what a general learned into his data file. Leave a key out to keep it, or send null to remove it. */
export const saveGeneral = (g: { id: string } & { [K in "habits" | "lessons" | "training"]?: General[K] | null }) => post<{ file: string }>("lab/general", g).then((j) => j.file);

/** Research a real battlefield and save it. Takes a few minutes. */
export const surveyMap = (request: string) => post<{ id: string; name: string; confidence: string }>("map", { request });

/** Ask one AI general for his plan. `onText` gets everything he has written so far. Resolves with the full reply. */
export async function askGeneral(brief: string, onText: (sofar: string) => void, signal: AbortSignal, who: "general" | "captain" | "colonel" | "front" = "general"): Promise<string> {
  const r = await fetch(`/api/ai/${who}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ brief }), signal });
  if (!r.ok || !r.body) throw new Error((await r.json().catch(() => null))?.error ?? `Server error ${r.status}`);
  const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
  let pending = "", text = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) throw new Error("The line went dead before the plan arrived.");
    const lines = (pending + value).split("\n");
    pending = lines.pop()!;
    for (const l of lines) {
      const j = JSON.parse(l) as { add?: string; text?: string; done?: boolean; error?: string };
      if (j.error) throw new Error(j.error);
      if (j.done) return text;
      text = j.text ?? text + (j.add ?? "");
      onText(text);
    }
  }
}

/**
 * Show a "working" animation in `box`: a sweeping radar, a progress bar that
 * keeps moving, rotating status lines and an elapsed-seconds counter.
 * Returns a function that stops it.
 */
export function showLoading(box: HTMLElement, lines: string[]): () => void {
  const status = document.createElement("span");
  const clock = document.createElement("span");
  clock.className = "ai-clock";
  const wrap = document.createElement("div");
  wrap.className = "ai-loading";
  wrap.innerHTML = '<div class="radar"><div class="sweep"></div><div class="blip"></div></div>';
  const text = document.createElement("div");
  text.className = "ai-loading-text";
  const bar = document.createElement("div");
  bar.className = "ai-bar";
  bar.innerHTML = "<div></div>";
  text.append(status, clock, bar);
  wrap.append(text);
  box.replaceChildren(wrap);

  const start = Date.now();
  let i = 0;
  status.textContent = lines[0];
  const tick = setInterval(() => {
    const s = Math.floor((Date.now() - start) / 1000);
    clock.textContent = ` ${s}s`;
    if (s > 0 && s % 6 === 0) status.textContent = lines[++i % lines.length];
  }, 1000);
  return () => {
    clearInterval(tick);
    wrap.remove();
  };
}
