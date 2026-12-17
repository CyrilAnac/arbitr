// Dépôt du projet : racine, configuration et base locale.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { basename, dirname, join } from "node:path";
import { database } from "../server/db.js";
import { handle, runner } from "../server/index.js";

export const configFile = "arbitr.config.json";
// Destination des tickets et procédure d'export, écrites par un agent
// (set_ticket_destination), suivies par le runner ; partagées par git.
export const ticketsFile = "arbitr.tickets.md";

export function slug(text) {
  return (
    String(text)
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60)
      .replace(/-+$/, "") || "projet"
  );
}

export function defaultName(root) {
  let name = basename(root);
  try {
    name = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).name || name;
  } catch {}
  name = name.replace(/^@[^/]+\//, "").replace(/[-_]+/g, " ").trim();
  return name.charAt(0).toUpperCase() + name.slice(1);
}

// Remonte depuis le dossier courant jusqu'au fichier de configuration.
export function findRoot(from = process.cwd()) {
  for (let dir = from; ; dir = dirname(dir)) {
    if (existsSync(join(dir, configFile))) return dir;
    if (dirname(dir) === dir) return null;
  }
}

const readConfig = (root) => JSON.parse(readFileSync(join(root, configFile), "utf8"));

// Suggestion de destination à partir du dépôt git d'origine.
export function suggestDestination(root) {
  let url = "";
  try {
    url = execFileSync("git", ["remote", "get-url", "origin"], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return null;
  }
  const hosts = { "github.com": "GitHub Issues", "gitlab.com": "GitLab Issues" };
  const m = url.match(/^(?:https?:\/\/|git@|ssh:\/\/git@)([^/:]+)[/:](.+?)(?:\.git)?\/?$/);
  if (!m || !hosts[m[1]]) return null;
  return { tool: hosts[m[1]], target: m[2], reason: "dépôt git origin" };
}

// Fichier des tickets : en-tête (outil, cible, outils de l'agent), puis la
// procédure en Markdown. null sans fichier, ou sans outil ni cible.
export function readTickets(root) {
  let text;
  try {
    text = readFileSync(join(root, ticketsFile), "utf8");
  } catch {
    return null;
  }
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!m) return null;
  const meta = {};
  for (const line of m[1].split(/\r?\n/)) {
    const i = line.indexOf(":");
    if (i < 0) continue;
    let v = line.slice(i + 1).trim();
    try {
      v = JSON.parse(v);
    } catch {}
    meta[line.slice(0, i).trim()] = v;
  }
  const tool = typeof meta.outil === "string" ? meta.outil.trim() : "",
    target = typeof meta.cible === "string" ? meta.cible.trim() : "";
  if (!tool || !target) return null;
  const destination = { tool, target };
  const tools = Array.isArray(meta.outils_agent) ? meta.outils_agent.filter((t) => typeof t === "string" && t) : [];
  if (tools.length) destination.agentTools = tools;
  const instructions = m[2].replace(/^\s*# Procédure d'export des tickets\s*\n/, "").trim();
  if (instructions) destination.instructions = instructions;
  return destination;
}
export function writeTickets(root, d) {
  const lines = ["---", "outil: " + JSON.stringify(d.tool), "cible: " + JSON.stringify(d.target)];
  if (d.agentTools?.length) lines.push("outils_agent: " + JSON.stringify(d.agentTools));
  lines.push("---", "", "# Procédure d'export des tickets", "", d.instructions || "", "");
  writeFileSync(join(root, ticketsFile), lines.join("\n"));
}

// Nom de la personne d'après git : nom de l'arbitre par défaut.
function gitUser(root) {
  try {
    return execFileSync("git", ["config", "user.name"], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    })
      .trim()
      .split(/\s+/)[0];
  } catch {
    return "";
  }
}

export function openProject(root) {
  const config = {
    wiki: "docs/arbitr",
    port: 4173,
    agent: "claude",
    ...readConfig(root),
  };
  const name = config.name || defaultName(root);
  mkdirSync(join(root, ".arbitr"), { recursive: true });
  // Base recréée pendant que ce processus tourne : le wiki du dépôt la remplit.
  const db = database(join(root, ".arbitr", "arbitr.sqlite"), {
    onReopen: () => project.afterChange?.(),
  });
  // La destination des tickets se relit à chaque appel : elle peut changer
  // par git ou à la main.
  const TICKETS = {
    get: () => readTickets(root),
    set: (destination) => writeTickets(root, destination),
    suggest: () => suggestDestination(root),
  };
  // Paramètres partagés du projet (parties prenantes, priorités, livraisons,
  // catégories de sources), dans la configuration versionnée.
  const SETTINGS = {
    get: () => readConfig(root),
    set(values) {
      const current = readConfig(root);
      writeFileSync(join(root, configFile), JSON.stringify({ ...current, ...values }, null, 2) + "\n");
    },
  };
  // Historique partagé d'une fiche : les versions de son fichier dans git.
  const HISTORY = async (entry) => (await import("./wiki-history.mjs")).gitHistory(root, config.wiki, entry);
  // Retours sur arbitr : issue GitHub dans le dépôt d'arbitr, créée avec gh.
  const feedback = () => import("./feedback.mjs");
  const FEEDBACK = {
    repo: async () => (await feedback()).repo,
    context: async () => (await feedback()).context(),
    similar: async (title) => (await feedback()).similar(title),
    create: async (issue) => (await feedback()).create(issue),
  };
  const env = {
    DB: db,
    PROJECT: { id: slug(name), name },
    TICKETS,
    SETTINGS,
    AUTHOR: gitUser(root),
    HISTORY,
    FEEDBACK,
  };
  // Appels internes au serveur arbitr, sans passer par le réseau.
  async function call(path, body) {
    return handle(
      new Request("http://arbitr.local" + path, {
        method: body ? "POST" : "GET",
        headers: { "Content-Type": "application/json" },
        body: body && JSON.stringify(body),
      }),
      env,
    );
  }
  // Appels du runner (ses travaux, et les outils des agents dont il a besoin).
  const tool = async (name, args) => JSON.parse(JSON.stringify(await runner(env, name, args)));
  const project = { root, config, env, db, call, tool, project: env.PROJECT };
  return project;
}
