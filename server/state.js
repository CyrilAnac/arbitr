// État complet du projet pour l'interface.
import { askRows } from "./asks.js";
import { commentRows } from "./comments.js";
import { rows } from "./core.js";
import { bookQuery } from "./fiches.js";
import { jobRows } from "./jobs.js";
import { questionRows } from "./questions.js";
import { runnerState } from "./runner.js";
import { me, settings } from "./settings.js";
import { sourceJobColumns } from "./source-jobs.js";
import { ticketDestination, ticketRows } from "./tickets.js";

export async function state(db, env = {}) {
  const [runner, sources, proposals, entries, tickets, revisions, name, sourceJobs, questions, comments, jobs, asks] = await Promise.all([
    runnerState(db),
    rows(
      db,
      // answer : réponse donnée à une question dans arbitr (answerQuestion).
      `SELECT id,title,url,created,key_document,kind,fingerprint LIKE 'question:%' AS answer,sharing,received,author,analyzed_at
      FROM sources ORDER BY rowid DESC`,
    ),
    rows(
      db,
      "SELECT * FROM proposals ORDER BY created DESC,rowid",
    ),
    // Sans les fiches retirées par une annulation, en attente d'effacement.
    rows(db, bookQuery + " WHERE e.wiki=1 OR p.status='approved' ORDER BY e.rowid DESC"),
    ticketRows(db),
    rows(
      db,
      "SELECT r.entry,r.rev,r.proposal,r.origin,r.at FROM revisions r JOIN entries e ON e.id=r.entry ORDER BY r.at DESC,r.rev DESC",
    ),
    me(db, env),
    rows(db, "SELECT " + sourceJobColumns + " FROM source_jobs ORDER BY requested DESC"),
    questionRows(db),
    commentRows(db),
    jobRows(db),
    askRows(db),
  ]);
  return {
    // Projet du dépôt et état du runner qui exécute les travaux de l'interface.
    project: {
      id: env.PROJECT.id,
      name: env.PROJECT.name,
      runner_seen: runner.seen ?? null,
      runner_name: runner.name ?? null,
      runner_agent: runner.agent ?? null,
      runner_agent_error: runner.agent_error ?? null,
    },
    sources,
    source_jobs: sourceJobs,
    // Travaux du runner demandés, en cours ou en échec (kind, target).
    jobs,
    // Demandes à l'IA des onglets du panneau (locales).
    asks,
    questions,
    comments,
    proposals,
    entries,
    tickets,
    revisions,
    settings: settings(env),
    me: name,
    ticketDestination: ticketDestination(env),
    ticketSuggestion: env.TICKETS?.suggest?.() ?? null,
  };
}
// Route GET de l'interface : (db, url, env).
export const reads = { "/api/state": (db, url, env) => state(db, env) };
