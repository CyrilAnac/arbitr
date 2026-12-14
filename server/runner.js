// Runner : signes de vie et agent disponible.
import { now, project, requireThat, sql, str } from "./core.js";

export async function runnerSeen(db, p, name) {
  await sql(
    db,
    "UPDATE projects SET runner_seen=?,runner_name=? WHERE id=?",
    now(),
    name ? str(name, "runner", 120) : "runner",
    p,
  ).run();
}
// Le runner signale au démarrage si son agent répond, puis à chaque
// changement ; tant qu'il est indisponible, ce signal tient lieu de présence.
export async function reportRunnerAgent(db, a) {
  const p = str(a.project, "projet", 250);
  await project(db, p);
  const error = a.error ? str(a.error, "erreur", 600) : null;
  const agent = !error && a.agent ? str(a.agent, "agent", 120) : null;
  requireThat(agent || error, "Agent ou erreur attendu.");
  await runnerSeen(db, p, a.runner);
  await sql(
    db,
    "UPDATE projects SET runner_agent=?,runner_agent_error=? WHERE id=?",
    agent,
    error,
    p,
  ).run();
  return { agent, error };
}
// Appels du runner d'arbitr (cli/runner.mjs), hors MCP.
export const runnerTools = {
  report_runner_agent: reportRunnerAgent,
};
