/**
 * Vite plugin: adds local-only routes to `npm run dev`.
 *   GET  /api/ai/status      → { enabled }
 *   POST /api/ai/commentary  { summary } → { text }
 *   POST /api/ai/scout       { name }    → { warrior, file }
 *   POST /api/ai/map         { request } → { id, name, confidence }, after saving data/maps/<id>.json
 *   POST /api/ai/general     { brief }   → one JSON line per update: { add } or { text } while he writes, then { done } or { error }
 *   POST /api/ai/coach       { brief }   → { text }
 *   POST /api/lab/general    { id, habits, lessons, training } → { file }   (saves what a general learned; needs no AI)
 *   POST /api/log         an entry     → { fights } (the battle log, see battleLog.ts; needs no AI)
 *   POST /api/ai/captain     { brief }   → the same, for a modern firefight
 *   POST /api/ai/colonel     { brief }   → the same, for a battalion
 *   POST /api/ai/front       { brief }   → the same, for one side's orders in Front mode
 * Uses your installed Claude Code (your plan), or an API key from .env. Nothing leaves this machine except the AI request itself.
 */
import type { IncomingMessage, ServerResponse } from "node:http";
import { loadEnv, type Plugin } from "vite";
import { AiError, commentary, pickBackend, scoutWarrior } from "./ai";
import { battleLog } from "./battleLog";
import { planFirefight } from "./captains";
import { planBattalion } from "./colonels";
import { planFront } from "./frontGenerals";
import { coachGeneral, planBattle } from "./generals";
import { saveGeneral } from "./lab";
import { makeMap } from "./maps";

function readBody(req: IncomingMessage, most = 80_000): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (c) => {
      data += c;
      if (data.length > most) reject(new AiError("Request too large."));
    });
    req.on("end", () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch {
        reject(new AiError("Bad JSON."));
      }
    });
  });
}

function send(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(body));
}

/** Send the general's words to the page as he writes them. Stops asking if the page goes away. */
async function streamGeneral(res: ServerResponse, env: Record<string, string | undefined>, brief: string, plan = planBattle) {
  const gone = new AbortController();
  res.on("close", () => gone.abort());
  res.setHeader("Content-Type", "application/x-ndjson");
  res.setHeader("Cache-Control", "no-cache");
  const line = (body: unknown) => res.writable && res.write(JSON.stringify(body) + "\n");
  let sent = "";
  try {
    await plan(env, brief, (sofar) => {
      // Usually just the new words; a corrected full text replaces everything.
      line(sofar.startsWith(sent) ? { add: sofar.slice(sent.length) } : { text: sofar });
      sent = sofar;
    }, gone.signal);
    line({ done: true });
  } catch (err) {
    line({ error: err instanceof Error ? err.message : String(err) });
  }
  res.end();
}

export function aiApi(): Plugin {
  return {
    name: "clash-ai-api",
    configureServer(server) {
      const root = server.config.root;
      const env = { ...loadEnv(server.config.mode, root, ""), ...process.env };
      const log = battleLog(root);
      let told = false;
      server.middlewares.use("/api/log", async (req, res) => {
        try {
          // (Only our own page sends JSON: a browser won't let another website do it.)
          if (req.method !== "POST" || !req.headers["content-type"]?.startsWith("application/json")) return send(res, 404, { error: "Not found" });
          send(res, 200, { fights: await log(await readBody(req, 8_000_000)) });
        } catch (err) {
          const error = err instanceof Error ? err.message : String(err);
          if (!told) server.config.logger.warn(`Battle log: ${error}`);
          told = true;
          send(res, 400, { error });
        }
      });
      server.middlewares.use("/api/lab/general", async (req, res) => {
        try {
          if (req.method !== "POST") return send(res, 404, { error: "Not found" });
          send(res, 200, { file: saveGeneral(root, await readBody(req)) });
        } catch (err) {
          send(res, 400, { error: err instanceof Error ? err.message : String(err) });
        }
      });
      server.middlewares.use("/api/ai", async (req, res) => {
        try {
          if (req.method === "GET" && req.url === "/status") {
            const backend = pickBackend(env);
            return send(res, 200, { enabled: backend !== null, backend });
          }
          if (req.method !== "POST") return send(res, 404, { error: "Not found" });
          if (!pickBackend(env)) return send(res, 503, { error: "AI isn't set up. Install Claude Code (or add ANTHROPIC_API_KEY to .env) and restart." });
          const body = await readBody(req);
          if (req.url === "/commentary") return send(res, 200, { text: await commentary(env, String(body.summary ?? "")) });
          if (req.url === "/scout") return send(res, 200, await scoutWarrior(env, String(body.name ?? ""), root));
          if (req.url === "/colonel") return await streamGeneral(res, env, String(body.brief ?? ""), planBattalion);
          if (req.url === "/front") return await streamGeneral(res, env, String(body.brief ?? ""), planFront);
          if (req.url === "/captain") return await streamGeneral(res, env, String(body.brief ?? ""), planFirefight);
          if (req.url === "/map") return send(res, 200, await makeMap(env, String(body.request ?? ""), root));
          if (req.url === "/general") return await streamGeneral(res, env, String(body.brief ?? ""));
          if (req.url === "/coach") {
            const gone = new AbortController();
            res.on("close", () => gone.abort());
            return send(res, 200, { text: await coachGeneral(env, String(body.brief ?? ""), gone.signal) });
          }
          send(res, 404, { error: "Not found" });
        } catch (err) {
          send(res, err instanceof AiError ? 400 : 500, { error: err instanceof Error ? err.message : String(err) });
        }
      });
    },
  };
}
