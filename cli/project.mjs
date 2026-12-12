// Dépôt du projet : racine, configuration et base locale.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { basename, dirname, join } from "node:path";
import { database } from "../scripts/sqlite.mjs";
import worker from "../dist/server/index.js";

export const configFile = "arbitr.config.json";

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
    get: () => readConfig(root).tickets || null,
    set(destination) {
      const current = readConfig(root);
      current.tickets = destination;
      writeFileSync(join(root, configFile), JSON.stringify(current, null, 2) + "\n");
    },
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
    const res = await worker.fetch(
      new Request("http://arbitr.local" + path, {
        method: body ? "POST" : "GET",
        headers: { "Content-Type": "application/json" },
        body: body && JSON.stringify(body),
      }),
      env,
    );
    return res;
  }
  let rpc = 0;
  async function tool(toolName, args) {
    const res = await call("/mcp", {
      jsonrpc: "2.0",
      id: ++rpc,
      method: "tools/call",
      params: { name: toolName, arguments: args },
    });
    const body = await res.json();
    const text = body.result?.content?.[0]?.text;
    if (body.result?.isError) throw new Error(text);
    return JSON.parse(text);
  }
  const project = { root, config, env, db, worker, call, tool, project: env.PROJECT };
  return project;
}
