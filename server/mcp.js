// Serveur MCP des agents (JSON-RPC) : consignes, liste des outils, appels.
// Chaque outil est déclaré dans le module de son domaine (tools), avec son
// schéma et la fonction appelée ; le runner a ses propres appels (runnerTools).
import { runnerTools as aiRunner } from "./ai.js";
import { tools as cardTools } from "./cards.js";
import { runnerTools as checkRunner, tools as checkTools } from "./checks.js";
import { tools as commentTools } from "./comments.js";
import { bootstrap, json, Problem, toolSchema } from "./core.js";
import { tools as feedbackTools } from "./feedback.js";
import { tools as ficheTools, knownTags } from "./fiches.js";
import { agentInstructions } from "./instructions.js";
import { tools as partyTools } from "./party.js";
import { tools as questionTools } from "./questions.js";
import { runnerTools as runnerRunner } from "./runner.js";
import { runnerTools as sourceJobRunner } from "./source-jobs.js";
import { tools as sourceTools } from "./sources.js";
import { runnerTools as ticketRunner, tools as ticketTools } from "./tickets.js";

const tools = [
  ...cardTools,
  ...ficheTools,
  ...commentTools,
  ...questionTools,
  ...partyTools,
  ...sourceTools,
  ...checkTools,
  ...ticketTools,
  ...feedbackTools,
];
const byName = new Map(tools.map((t) => [t.name, t]));
if (byName.size !== tools.length) throw new Error("Outil MCP déclaré deux fois.");
const runnerOnly = { ...checkRunner, ...ticketRunner, ...aiRunner, ...sourceJobRunner, ...runnerRunner };

// Outils listés aux agents, complétés par les paramètres du projet.
export async function toolList(db, env) {
  const tags = env.PROJECT?.id ? await knownTags(db, env.PROJECT.id) : [];
  return tools.map((t) => ({ name: t.name, description: t.description, inputSchema: toolSchema(t, env, tags) }));
}

// Appel du runner d'arbitr, dans le processus qui sert l'interface : ses
// travaux, et les outils des agents dont il a besoin (read_wiki…).
export async function runnerCall(db, env, name, args = {}) {
  const run = Object.hasOwn(runnerOnly, name) ? runnerOnly[name] : byName.get(name)?.run;
  if (!run) throw new Problem(404, "Appel inconnu : " + name);
  await bootstrap(db, env);
  return run(db, { ...args, project: env.PROJECT.id }, env);
}

export async function mcp(db, b, env = {}) {
  const reply = (result) => json({ jsonrpc: "2.0", id: b.id, result });
  if (b.method === "initialize")
    return reply({
      protocolVersion: "2025-03-26",
      serverInfo: { name: "arbitr", version: "1.0.0" },
      capabilities: { tools: {} },
      instructions: agentInstructions,
    });
  if (b.method === "notifications/initialized") return new Response(null, { status: 202 });
  if (b.method === "tools/list") return reply({ tools: await toolList(db, env) });
  if (b.method === "tools/call") {
    try {
      const tool = byName.get(b.params.name);
      if (!tool) throw new Problem(404, "Outil inconnu.");
      const a = { ...(b.params.arguments || {}), project: env.PROJECT.id };
      const result = await tool.run(db, a, env);
      return reply({ content: [{ type: "text", text: JSON.stringify(result) }] });
    } catch (e) {
      if (!(e instanceof Problem)) console.error(e);
      return reply({
        isError: true,
        content: [{ type: "text", text: e instanceof Problem ? e.message : "Échec de la requête." }],
      });
    }
  }
  return json({ jsonrpc: "2.0", id: b.id, error: { code: -32601, message: "Méthode inconnue" } });
}
