// Serveur MCP en stdio pour l'agent du dépôt. Il démarre aussi l'interface
// arbitr si elle ne tourne pas déjà. Rien d'autre que du JSON-RPC sur stdout.
import { createInterface } from "node:readline";
import { serve } from "./server.mjs";

export async function mcp(p) {
  const log = (...m) => console.error("arbitr ·", ...m);
  serve(p, log)
    .then(({ url, hosted }) => log(hosted ? "Interface : " + url : "Interface déjà ouverte : " + url))
    .catch((e) => log("Interface non démarrée :", e.message));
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
      const res = await p.call("/mcp", msg);
      if (msg.id === undefined || res.status === 202) continue;
      send(await res.json());
      if (msg.method === "tools/call") p.afterChange?.();
    } catch (e) {
      if (msg.id !== undefined)
        send({ jsonrpc: "2.0", id: msg.id, error: { code: -32603, message: e.message } });
    }
  }
  process.exit(0);
}
