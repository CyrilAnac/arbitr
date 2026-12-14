// Runner : signes de vie et agent disponible (table runner, une ligne).
import { first, now, requireThat, sql, str } from "./core.js";

export async function runnerSeen(db, name) {
  await sql(
    db,
    "INSERT INTO runner(id,seen,name) VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET seen=excluded.seen,name=excluded.name",
    now(),
    name ? str(name, "runner", 120) : "runner",
  ).run();
}
// Le runner signale au démarrage si son agent répond, puis à chaque
// changement ; tant qu'il est indisponible, ce signal tient lieu de présence.
export async function reportRunnerAgent(db, a) {
  const error = a.error ? str(a.error, "erreur", 600) : null;
  const agent = !error && a.agent ? str(a.agent, "agent", 120) : null;
  requireThat(agent || error, "Agent ou erreur attendu.");
  await runnerSeen(db, a.runner);
  await sql(db, "UPDATE runner SET agent=?,agent_error=? WHERE id=1", agent, error).run();
  return { agent, error };
}
// Dernier signe de vie du runner et son agent.
export const runnerState = async (db) => (await first(db, "SELECT seen,name,agent,agent_error FROM runner WHERE id=1")) ?? {};
// Appels du runner d'arbitr (cli/runner.mjs), hors MCP.
export const runnerTools = {
  report_runner_agent: reportRunnerAgent,
};
