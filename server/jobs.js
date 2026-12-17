// Travaux du runner : une seule file (table jobs). Une ligne par travail
// demandé, réservé ou en échec ; elle disparaît quand le résultat est écrit
// dans la table du domaine (déclencheurs de la migration 0019) ou avec sa
// cible. Chaque domaine déclare sa sorte de travail (jobKind) : ce que
// reçoit le runner et la durée de réservation.
import { id, now, Problem, requireThat, rows, sql, str } from "./core.js";
import { runnerSeen } from "./runner.js";

// Ordre de priorité du runner.
export const jobKinds = ["check", "review", "fix", "hypothesis", "ask", "source", "ticket"];
const lease = 2 * 60 * 1000;
export const gone = "Travail annulé ou repris ailleurs.";
const kinds = new Map();
// prepare(db, target, env) : ce que reçoit le runner ; null si la cible n'a
// plus besoin du travail (il est retiré) ; { error } s'il ne peut pas aboutir.
export function jobKind(kind, prepare, ms = lease) {
  kinds.set(kind, { prepare, ms });
}
const until = (ms) => new Date(Date.now() + ms).toISOString();

// Travail demandé, ou redemandé : réservation et erreur effacées.
export const requestJob = (db, kind, target, time = now()) =>
  sql(
    db,
    `INSERT INTO jobs(id,kind,target,requested) VALUES(?,?,?,?)
    ON CONFLICT(kind,target) DO UPDATE SET requested=excluded.requested,claim=NULL,claim_until=NULL,error=NULL`,
    id(),
    kind,
    target,
    time,
  );
// Même demande pour plusieurs cartes (interface seulement) : chacune comme
// seule ; une carte refusée (écartée, archivée…) est passée et nommée.
export async function requestEach(db, ids, request) {
  requireThat(Array.isArray(ids) && ids.length && ids.length <= 1000, "ids : liste de cartes attendue (1 000 au plus).");
  let done = 0;
  const skipped = [];
  for (const raw of ids) {
    const target = str(raw, "carte", 250);
    try {
      await request(db, target);
      done++;
    } catch (e) {
      if (!(e instanceof Problem)) throw e;
      skipped.push({ id: target, reason: e.message });
    }
  }
  return { done, skipped };
}
// Travail en échec relancé.
export const retryJob = (db, kind, target) =>
  sql(
    db,
    "UPDATE jobs SET error=NULL,claim=NULL,claim_until=NULL,requested=? WHERE kind=? AND target=? AND error IS NOT NULL",
    now(),
    kind,
    target,
  );
export const dropJob = (db, kind, target) => sql(db, "DELETE FROM jobs WHERE kind=? AND target=?", kind, target);
// Condition SQL : le travail de cette cible (expression SQL) est réservé par
// key ; sans key (agent qui rend un résultat sans réserver), libre ou expiré.
export const heldBy = (kind, target, key, time) => [
  `EXISTS(SELECT 1 FROM jobs WHERE kind='${kind}' AND target=${target} AND error IS NULL
  AND (claim=? OR (? IS NULL AND (claim IS NULL OR claim_until<=?))))`,
  key,
  key,
  time,
];
// Condition SQL : pas de réservation en cours sur cette cible.
export const notRunning = (kind, target, time) => [
  `NOT EXISTS(SELECT 1 FROM jobs WHERE kind='${kind}' AND target=${target} AND error IS NULL AND claim_until>?)`,
  time,
];
export async function claimJob(db, kind, target, key) {
  const time = now();
  const r = await sql(
    db,
    `UPDATE jobs SET claim=?,claim_until=? WHERE kind=? AND target=? AND error IS NULL
    AND (claim IS NULL OR claim=? OR claim_until<=?)`,
    key,
    until(kinds.get(kind).ms),
    kind,
    target,
    key,
    time,
  ).run();
  return r.changes === 1;
}
// Prochain travail, par sorte (jobKinds) puis par ancienneté.
export async function claimNextJob(db, a, env) {
  const key = str(a.operation_id, "operation_id", 160);
  await runnerSeen(db, a.runner);
  const order = "CASE kind " + jobKinds.map((k, i) => `WHEN '${k}' THEN ${i}`).join(" ") + " END";
  const candidates = await rows(
    db,
    `SELECT kind,target FROM jobs WHERE error IS NULL AND (claim IS NULL OR claim_until<=?) AND requested<=?
    ORDER BY ${order},requested,rowid LIMIT 20`,
    now(),
    now(),
  );
  for (const { kind, target } of candidates) {
    if (!(await claimJob(db, kind, target, key))) continue;
    const ready = await kinds.get(kind).prepare(db, target, env);
    if (!ready) {
      await dropJob(db, kind, target).run();
      continue;
    }
    if (ready.error) {
      await failJob(db, { kind, id: target, operation_id: key, error: ready.error });
      continue;
    }
    return { kind, ...ready, operation_id: key };
  }
  return { job: null };
}
const knownKind = (kind) => {
  requireThat(kinds.has(kind), "Sorte de travail inconnue.");
  return kind;
};
const claimed = (a) => [knownKind(a.kind), str(a.id, "travail", 250), str(a.operation_id, "operation_id", 160)];
export async function renewJob(db, a) {
  await runnerSeen(db, a.runner);
  const [kind, target, key] = claimed(a);
  const r = await sql(
    db,
    "UPDATE jobs SET claim_until=? WHERE kind=? AND target=? AND claim=? AND error IS NULL",
    until(kinds.get(kind).ms),
    kind,
    target,
    key,
  ).run();
  requireThat(r.changes === 1, gone, 409);
  return { kind, id: target };
}
export async function failJob(db, a) {
  const [kind, target, key] = claimed(a);
  const r = await sql(
    db,
    "UPDATE jobs SET error=?,claim=NULL,claim_until=NULL WHERE kind=? AND target=? AND claim=?",
    str(a.error, "erreur", 12000),
    kind,
    target,
    key,
  ).run();
  requireThat(r.changes === 1, gone, 409);
  return { kind, id: target };
}
// Travaux en cours, pour l'interface.
export const jobRows = (db) => rows(db, "SELECT kind,target,requested,claim_until,error FROM jobs ORDER BY requested");
// Appels du runner d'arbitr (cli/runner.mjs), hors MCP.
export const runnerTools = {
  claim_next_job: claimNextJob,
  renew_job: renewJob,
  fail_job: failJob,
};
