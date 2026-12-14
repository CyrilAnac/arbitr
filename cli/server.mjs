// Interface locale d'arbitr pour un dépôt. Une seule instance par dépôt : si
// l'interface tourne déjà, on la réutilise.
import http from "node:http";
import { mkdirSync, watch } from "node:fs";
import { join } from "node:path";
import { hostname } from "node:os";
import { handleLocalRequest } from "../scripts/local-http.mjs";
import { startRunner } from "./runner.mjs";
import { syncWiki } from "./wiki-files.mjs";

async function whoIsListening(port) {
  try {
    const res = await fetch(`http://127.0.0.1:${port}/__arbitr`, {
      signal: AbortSignal.timeout(1500),
    });
    return res.ok ? (await res.json()).root : "";
  } catch {
    return "";
  }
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

// Retourne { url, hosted } : hosted indique que ce processus sert l'interface.
export async function serve(p, log) {
  let timer;
  const sync = () => {
    clearTimeout(timer);
    timer = setTimeout(
      () => syncWiki(p, log).catch((e) => log("Wiki non synchronisé :", e.message)),
      300,
    );
  };
  p.afterChange = sync;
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
      await handleLocalRequest(req, res, port, p.worker, p.env);
      if (req.method === "POST") sync();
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
    watch(wikiDir, { persistent: false, recursive: true }, sync);
    startRunner({
      tool: p.tool,
      repo: p.root,
      agent: p.config.agent,
      model: p.config.model,
      name: hostname(),
      log,
    });
    return { url: `http://127.0.0.1:${port}`, hosted: true };
  }
  throw new Error("Aucun port libre à partir de " + p.config.port + ".");
}
