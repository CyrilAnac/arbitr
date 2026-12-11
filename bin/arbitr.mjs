#!/usr/bin/env node
// arbitr : arbitrage des décisions d'un projet, à côté de son code.
//   arbitr init        installe arbitr dans le dépôt courant
//   arbitr             ouvre l'interface (--no-open pour ne pas lancer le navigateur)
//   arbitr mcp         serveur MCP pour les agents (démarre aussi l'interface)
import { spawn } from "node:child_process";
import { findRoot, openProject } from "../cli/project.mjs";

const [command = "ui", ...rest] = process.argv.slice(2);
const log = (...m) => console.log(...m);

function openBrowser(url) {
  const cmd =
    process.platform === "darwin" ? "open" : process.platform === "win32" ? "explorer" : "xdg-open";
  spawn(cmd, [url], { stdio: "ignore", detached: true }).on("error", () => {}).unref();
}

function project() {
  const root = findRoot();
  if (!root) {
    console.error("Aucun projet arbitr dans ce dossier ni au-dessus. Lance d'abord : npx arbitr init");
    process.exit(1);
  }
  return openProject(root);
}

const usage = `arbitr : arbitrage des décisions d'un projet, à côté de son code.

  npx arbitr init        installe arbitr dans le dépôt courant
  npx arbitr             ouvre l'interface
  npx arbitr --no-open   démarre l'interface sans ouvrir le navigateur
  npx arbitr mcp         serveur MCP pour les agents (démarre aussi l'interface)
  npx arbitr --help      affiche cette aide`;

if (["--help", "-h", "help"].includes(command)) {
  log(usage);
} else if (command === "init") {
  const { init } = await import("../cli/init.mjs");
  await init(process.cwd(), log);
} else if (command === "mcp") {
  const { mcp } = await import("../cli/mcp.mjs");
  await mcp(project());
} else if (command === "ui" || command === "--no-open") {
  const { serve } = await import("../cli/server.mjs");
  const p = project();
  const stamp = (...m) => log(new Date().toLocaleTimeString("fr-FR"), "·", ...m);
  const { url, hosted } = await serve(p, stamp);
  log((hosted ? "arbitr · " : "arbitr tourne déjà · ") + p.project.name + " · " + url);
  if (![command, ...rest].includes("--no-open")) openBrowser(url);
  if (!hosted) process.exit(0);
} else {
  console.error("Commande inconnue : " + command + "\n\n" + usage);
  process.exit(1);
}
