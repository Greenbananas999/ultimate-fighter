import type { Entry } from "./schema";

/**
 * Hand an entry to the local server, which writes it into the battle log. It waits until the page has nothing better to do,
 * and if it fails nobody is bothered: a fight must never suffer from being written down. Without `npm run dev` there is no log.
 */
export function writeDown(make: () => Entry) {
  if (!import.meta.env.DEV) return;
  const send = () => {
    try {
      const body = JSON.stringify(make());
      void fetch("/api/log", { method: "POST", headers: { "Content-Type": "application/json" }, body })
        .then(async (r) => void (r.ok || console.warn("Battle log:", await r.text())))
        .catch((err: unknown) => console.warn("Battle log:", err));
    } catch (err) {
      console.warn("Battle log:", err);
    }
  };
  "requestIdleCallback" in window ? requestIdleCallback(send, { timeout: 3000 }) : setTimeout(send, 500);
}
