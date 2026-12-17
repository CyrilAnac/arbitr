// Serveur d'arbitr : interface, API et MCP, pour le projet du dépôt.
// handle(req, env) reçoit une requête HTTP (Request) et rend une Response.
// env : DB (server/db.js), PROJECT, TICKETS, SETTINGS, AUTHOR, HISTORY,
// FEEDBACK, fournis par cli/project.mjs (ou scripts/test-env.mjs).
// Chaque module déclare ses routes : POST (routes) et GET (reads).
import { readdirSync, readFileSync } from "node:fs";
import { routes as aiRoutes } from "./ai.js";
import { routes as askRoutes } from "./asks.js";
import { routes as cardRoutes } from "./cards.js";
import { routes as checkRoutes } from "./checks.js";
import { routes as commentRoutes } from "./comments.js";
import { json, Problem, requireThat } from "./core.js";
import { routes as feedbackRoutes } from "./feedback.js";
import { reads as ficheReads, routes as ficheRoutes } from "./fiches.js";
import { maxImportBytes, sizeError } from "./import-limits.js";
import { mcp, runnerCall } from "./mcp.js";
import { reads as partyReads } from "./party.js";
import { routes as questionRoutes } from "./questions.js";
import { reads as repoReads, routes as repoRoutes } from "./repo.js";
import { routes as settingRoutes } from "./settings.js";
import { reads as sourceReads, routes as sourceRoutes } from "./sources.js";
import { reads as stateReads } from "./state.js";
import { routes as ticketRoutes } from "./tickets.js";

function merge(...maps) {
  const all = {};
  for (const map of maps)
    for (const [path, handler] of Object.entries(map)) {
      if (Object.hasOwn(all, path)) throw new Error("Route déclarée deux fois : " + path);
      all[path] = handler;
    }
  return all;
}
const posts = merge(
  cardRoutes,
  ficheRoutes,
  commentRoutes,
  questionRoutes,
  sourceRoutes,
  aiRoutes,
  askRoutes,
  checkRoutes,
  ticketRoutes,
  settingRoutes,
  feedbackRoutes,
  repoRoutes,
);
const gets = merge(stateReads, ficheReads, sourceReads, repoReads, partyReads);

// Interface : fichiers de public/ (modules dans public/js/) et modèle commun,
// lus au démarrage. Le paquet est souvent un lien vers le dossier d'arbitr :
// relus à chaque demande, ils suivraient le dossier et pourraient ne plus
// correspondre au code de ce serveur (interface plus récente que son API).
const modules = new Set(readdirSync(new URL("../public/js/", import.meta.url)));
const shared = readdirSync(new URL("../shared/", import.meta.url)).filter((f) => f.endsWith(".js"));
const assets = {
  "/": ["public/index.html", "text/html"],
  "/arbitre.svg": ["public/arbitre.svg", "image/svg+xml"],
  "/app.js": ["public/app.js", "text/javascript"],
  "/styles.css": ["public/styles.css", "text/css"],
  ...Object.fromEntries(shared.map((f) => ["/shared/" + f, ["shared/" + f, "text/javascript"]])),
  ...Object.fromEntries([...modules].map((f) => ["/js/" + f, ["public/js/" + f, "text/javascript"]])),
};
for (const path in assets) assets[path] = [readFileSync(new URL("../" + assets[path][0], import.meta.url)), assets[path][1]];
const asset = ([bytes, type]) =>
  new Response(bytes, {
    headers: { "Content-Type": type + "; charset=utf-8", "X-Content-Type-Options": "nosniff" },
  });

async function readJsonText(req) {
  requireThat(!(Number(req.headers.get("content-length")) > maxImportBytes), sizeError, 413);
  if (!req.body) return "";
  const reader = req.body.getReader(),
    decoder = new TextDecoder();
  let length = 0,
    parts = [];
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > maxImportBytes) {
        void reader.cancel().catch(() => {});
        throw new Problem(413, sizeError);
      }
      parts.push(decoder.decode(value, { stream: true }));
    }
    parts.push(decoder.decode());
    return parts.join("");
  } finally {
    reader.releaseLock();
  }
}

export async function handle(req, env) {
  try {
    const u = new URL(req.url),
      path = u.pathname,
      db = env.DB;
    if (req.method === "GET" && Object.hasOwn(assets, path)) return asset(assets[path]);
    requireThat(path.startsWith("/api/") || path === "/mcp", "Page introuvable.", 404);
    if (req.method === "GET" && Object.hasOwn(gets, path)) return json(await gets[path](db, u, env));
    requireThat(req.method === "POST", "Méthode inconnue.", 405);
    requireThat(req.headers.get("content-type")?.includes("application/json"), "Format JSON requis.", 415);
    const origin = req.headers.get("origin");
    requireThat(!origin || origin === u.origin, "Origine invalide.", 403);
    const raw = await readJsonText(req);
    let b;
    try {
      b = JSON.parse(raw);
    } catch {
      throw new Problem(400, "JSON invalide.");
    }
    requireThat(b && typeof b === "object", "Objet JSON attendu.");
    if (path === "/mcp") return await mcp(db, b, env);
    requireThat(Object.hasOwn(posts, path), "Route inconnue.", 404);
    return json(await posts[path](db, b, env));
  } catch (e) {
    if (!(e instanceof Problem)) console.error(e);
    return json({ error: e instanceof Problem ? e.message : "Erreur de traitement." }, e.status || 500);
  }
}

// Appel direct du runner, sans HTTP ni MCP.
export const runner = (env, name, args) => runnerCall(env.DB, env, name, args);
