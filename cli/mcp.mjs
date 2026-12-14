// Serveur MCP en stdio pour l'agent du dépôt. Rien d'autre que du JSON-RPC sur stdout.
// Une seule instance écrit dans la base du dépôt : celle qui sert l'interface.
// Si l'interface tourne dans un autre processus, les appels lui sont
// transmis ; sinon ce processus la démarre et les traite lui-même.
import { createInterface } from "node:readline";
import { serve } from "./server.mjs";

export async function mcp(p) {
  const log = (...m) => console.error("arbitr ·", ...m);
  let remote = null;
  async function attach() {
    try {
      const { url, hosted } = await serve(p, log);
      remote = hosted ? null : url;
      log(hosted ? "Interface : " + url : "Interface déjà ouverte : " + url);
    } catch (e) {
      remote = null;
      log("Interface non démarrée :", e.message);
    }
  }
  let ready = attach();
  // Réponse de l'instance qui sert l'interface, ou null si elle ne répond plus
  // (arrêtée, ou port repris par un autre dépôt).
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
    await ready;
    if (remote) {
      const res = await forward(msg);
      if (res) return res;
      log("Interface injoignable : reprise dans ce processus.");
      ready = attach();
      await ready;
      if (remote) {
        const again = await forward(msg);
        if (again) return again;
      }
    }
    const res = await p.call("/mcp", msg);
    if (msg.method === "tools/call") await p.afterChange?.();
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
