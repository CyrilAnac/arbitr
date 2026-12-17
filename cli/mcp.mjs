// Serveur MCP en stdio pour l'agent du dépôt. Rien d'autre que du JSON-RPC sur stdout.
// Il ne démarre pas l'interface. Si elle est ouverte, les appels lui sont
// transmis (elle seule écrit alors dans la base) ; sinon ce processus les
// traite lui-même et tient docs/arbitr à jour.
import { createInterface } from "node:readline";
import { findInterface } from "./server.mjs";
import { syncWiki } from "./wiki-files.mjs";

// Appels qui ne changent rien de partagé : pas d'écriture des fichiers après.
const quiet = new Set(["read_wiki", "list_questions", "list_sources", "read_source", "list_ready_tickets", "list_pending_code_checks", "party_document"]);

export async function mcp(p) {
  const log = (...m) => console.error("arbitr ·", ...m);
  const sync = () => syncWiki(p, log).catch((e) => log("Wiki non synchronisé :", e.message));
  // Base recréée pendant que ce processus tourne : le wiki du dépôt la remplit.
  p.afterChange = sync;
  // seen : dernière adresse annoncée dans le journal (undefined : aucune).
  let remote = null,
    seen;
  // Réponse de l'interface, ou null si elle ne répond plus (arrêtée, ou port
  // repris par un autre dépôt).
  async function forward(msg) {
    try {
      const res = await fetch(remote + "/mcp", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Arbitr-Root": encodeURIComponent(p.root),
        },
        body: JSON.stringify(msg),
        signal: AbortSignal.timeout(10 * 60 * 1000),
      });
      return res.status === 421 ? null : res;
    } catch (e) {
      if (e.name === "TimeoutError") throw e;
      return null;
    }
  }
  async function handle(msg) {
    if (remote) {
      const res = await forward(msg);
      if (res) return res;
      remote = null;
    }
    const found = await findInterface(p);
    if (found !== seen) log(found ? "Interface ouverte : " + found : "Interface fermée : appels traités dans ce processus.");
    remote = seen = found;
    if (remote) {
      const res = await forward(msg);
      if (res) return res;
      remote = null;
    }
    const call = msg.method === "tools/call";
    // Le dossier a pu changer depuis (git, à la main, autre poste) : relu avant.
    if (call) await sync();
    const res = await p.call("/mcp", msg);
    if (call && !quiet.has(msg.params?.name)) await sync();
    return res;
  }
  const send = (msg) => process.stdout.write(JSON.stringify(msg) + "\n");
  const lines = createInterface({ input: process.stdin });
  for await (const line of lines) {
    if (!line.trim()) continue;
    let msg;
    try {
      msg = JSON.parse(line);
    } catch {
      send({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "JSON invalide." } });
      continue;
    }
    try {
      const res = await handle(msg);
      if (msg.id === undefined || res.status === 202) continue;
      send(await res.json());
    } catch (e) {
      if (msg.id !== undefined)
        send({ jsonrpc: "2.0", id: msg.id, error: { code: -32603, message: e.message } });
    }
  }
  process.exit(0);
}
