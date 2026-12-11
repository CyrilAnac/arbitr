// Runner distant : prend les vérifications d'une instance arbitr par HTTP et
// les confie à l'agent, en lecture seule, dans le dépôt indiqué. En local,
// `arbitr` exécute déjà les vérifications sans runner séparé.
//
//   node scripts/arbitr-runner.mjs --project demo --repo ~/Downloads/portail-client
//
// Options : --url (http://127.0.0.1:4173), --model (alias Claude Code), --name.
import { existsSync } from "node:fs";
import { hostname, homedir } from "node:os";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { startRunner } from "../cli/runner.mjs";

const { values: opt } = parseArgs({
  options: {
    project: { type: "string" },
    repo: { type: "string" },
    url: { type: "string", default: "http://127.0.0.1:4173" },
    model: { type: "string" },
    name: { type: "string", default: hostname() },
  },
});
if (!opt.project || !opt.repo) {
  console.error(
    "Usage : node scripts/arbitr-runner.mjs --project <id> --repo <dossier> [--url] [--model] [--name]",
  );
  process.exit(1);
}
const repo = resolve(opt.repo.replace(/^~(?=$|\/)/, homedir()));
if (!existsSync(repo)) {
  console.error("Dépôt introuvable : " + repo);
  process.exit(1);
}
const log = (...m) =>
  console.log(new Date().toLocaleTimeString("fr-FR"), "·", ...m);

let rpc = 0;
async function tool(name, args) {
  const res = await fetch(opt.url + "/mcp", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: ++rpc,
      method: "tools/call",
      params: { name, arguments: { project: opt.project, ...args } },
    }),
  });
  const body = await res.json();
  const text = body.result?.content?.[0]?.text ?? body.error?.message;
  if (!res.ok || body.result?.isError) throw new Error(text || "HTTP " + res.status);
  return JSON.parse(text);
}

log(`Runner « ${opt.name} » · projet ${opt.project} · ${repo} · ${opt.url}`);
startRunner({ tool, repo, model: opt.model, name: opt.name, log });
