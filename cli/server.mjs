// Interface locale d'arbitr pour un dépôt. Une seule instance par dépôt : si
// l'interface tourne déjà, on la réutilise.
import http from "node:http";
import { mkdirSync, watch } from "node:fs";
import { join } from "node:path";
import { hostname } from "node:os";
import { handleLocalRequest } from "./local-http.mjs";
import { startRunner } from "./runner.mjs";
import { syncWiki } from "./wiki-files.mjs";

// Dépôt servi sur ce port : sa racine, "" pour autre chose, null si le port est libre.
async function whoIsListening(port) {
  try {
    const res = await fetch(`http://127.0.0.1:${port}/__arbitr`, {
      signal: AbortSignal.timeout(1500),
    });
    return res.ok ? (await res.json()).root : "";
  } catch (e) {
    return e.cause?.code === "ECONNREFUSED" ? null : "";
  }
}

// Adresse de l'interface ouverte pour ce dépôt, ou null. L'interface prend
// le premier port libre à partir de celui de la configuration : on s'arrête
// au premier port libre.
export async function findInterface(p) {
  for (let port = Number(p.config.port); port < Number(p.config.port) + 20; port++) {
    const root = await whoIsListening(port);
    if (root === null) return null;
    if (root === p.root) return `http://127.0.0.1:${port}`;
  }
  return null;
}

function listen(server, port) {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => {
      server.off("error", reject);
      resolve();
    });
  });
}

// Retourne { url, hosted, close } : hosted indique que ce processus sert
// l'interface ; close l'arrête (serveur, suivi du dossier, runner).
// Appels du runner qui ne changent rien de partagé : pas d'écriture des fichiers.
const quiet = new Set(["claim_next_job", "renew_job", "report_runner_agent", "read_wiki", "list_questions"]);

export async function serve(p, log) {
  // docs/arbitr est écrit avant de répondre à toute modification, qu'elle
  // vienne de l'interface, d'un agent (MCP) ou du runner.
  const write = () => syncWiki(p, log).catch((e) => log("Wiki non synchronisé :", e.message));
  p.afterChange = write;
  const tool = p.tool;
  p.tool = async (name, args) => {
    const r = await tool(name, args);
    if (!quiet.has(name)) await write();
    return r;
  };
  // Changements reçus par git ou faits à la main : lus peu après.
  let timer;
  const sync = () => {
    clearTimeout(timer);
    timer = setTimeout(write, 300);
  };
  for (let port = Number(p.config.port); port < Number(p.config.port) + 20; port++) {
    const server = http.createServer(async (req, res) => {
      if (req.url === "/__arbitr") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ root: p.root, project: p.project }));
        return;
      }
      // Appel transmis par le serveur MCP d'un dépôt : il doit viser celui-ci.
      const root = req.headers["x-arbitr-root"];
      if (root !== undefined && root !== encodeURIComponent(p.root)) {
        req.resume();
        res.writeHead(421, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Autre dépôt arbitr." }));
        return;
      }
      await handleLocalRequest(req, res, port, p.env, req.method === "POST" ? write : null);
    });
    try {
      await listen(server, port);
    } catch (e) {
      if (e.code !== "EADDRINUSE") throw e;
      if ((await whoIsListening(port)) === p.root)
        return { url: `http://127.0.0.1:${port}`, hosted: false };
      continue;
    }
    await syncWiki(p, log).catch((e) => log("Wiki non synchronisé :", e.message));
    // Les fiches changent aussi par git ou à la main : on suit le dossier.
    const wikiDir = join(p.root, p.config.wiki);
    mkdirSync(wikiDir, { recursive: true });
    // Récursif : les fiches en réflexion sont dans un sous-dossier.
    const watcher = watch(wikiDir, { persistent: false, recursive: true }, sync);
    const stopRunner = startRunner({
      tool: p.tool,
      repo: p.root,
      agent: p.config.agent,
      model: p.config.model,
      name: hostname(),
      log,
    });
    const close = () => {
      stopRunner();
      watcher.close();
      clearTimeout(timer);
      return new Promise((r) => server.close(r));
    };
    return { url: `http://127.0.0.1:${port}`, hosted: true, close };
  }
  throw new Error("Aucun port libre à partir de " + p.config.port + ".");
}
