/**
 * Vite plugin: adds three local-only routes to `npm run dev`.
 *   GET  /api/ai/status      → { enabled }
 *   POST /api/ai/commentary  { summary } → { text }
 *   POST /api/ai/scout       { name }    → { warrior, file }
 * Uses your installed Claude Code (your plan), or an API key from .env. Nothing leaves this machine except the AI request itself.
 */
import type { IncomingMessage, ServerResponse } from "node:http";
import { loadEnv, type Plugin } from "vite";
import { AiError, commentary, pickBackend, scoutWarrior } from "./ai";

function readBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (c) => {
      data += c;
      if (data.length > 50_000) reject(new AiError("Request too large."));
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

export function aiApi(): Plugin {
  return {
    name: "clash-ai-api",
    configureServer(server) {
      const root = server.config.root;
      const env = { ...loadEnv(server.config.mode, root, ""), ...process.env };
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
          send(res, 404, { error: "Not found" });
        } catch (err) {
          send(res, err instanceof AiError ? 400 : 500, { error: err instanceof Error ? err.message : String(err) });
        }
      });
    },
  };
}
