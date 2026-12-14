// État complet du projet pour l'interface.
import { commentRows } from "./comments.js";
import { first, project, rows } from "./core.js";
import { bookQuery } from "./fiches.js";
import { questionRows } from "./questions.js";
import { me, settings } from "./settings.js";
import { sourceJobColumns } from "./source-jobs.js";
import { ticketDestination, ticketRows } from "./tickets.js";

export async function state(db, p, env = {}) {
  await project(db, p);
  const [project_, sources, proposals, entries, tickets, revisions, name, sourceJobs, questions, comments] = await Promise.all([
    first(db, "SELECT id,name,runner_seen,runner_name,runner_agent,runner_agent_error FROM projects WHERE id=?", p),
    rows(
      db,
      "SELECT id,title,url,created,key_document,kind FROM sources WHERE project=? ORDER BY rowid DESC",
      p,
    ),
    rows(
      db,
      "SELECT * FROM proposals WHERE project=? ORDER BY created DESC,rowid",
      p,
    ),
    rows(db, bookQuery + " ORDER BY e.rowid DESC", p),
    ticketRows(db, p),
    rows(
      db,
      "SELECT r.entry,r.rev,r.proposal,r.origin,r.at FROM revisions r JOIN entries e ON e.id=r.entry WHERE e.project=? ORDER BY r.at DESC,r.rev DESC",
      p,
    ),
    me(db, env),
    rows(db, "SELECT " + sourceJobColumns + " FROM source_jobs WHERE project=? ORDER BY requested DESC", p),
    questionRows(db, p),
    commentRows(db, p),
  ]);
  return {
    project: project_,
    sources,
    source_jobs: sourceJobs,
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
// Route GET de l'interface : (db, projet, url, env).
export const reads = { "/api/state": (db, p, url, env) => state(db, p, env) };
