// Sources déposées dans l'interface : transcription et analyse par le runner.
import { tools as cardTools, ingest } from "./cards.js";
import { first, now, Problem, project, requireThat, rows, sql, str, toolSchema } from "./core.js";
import { knownTags } from "./fiches.js";
import { cardRules } from "./instructions.js";
import { agentOrigin, answersChecked, answerSchema, openQuestions, proposeAnswers, questionsChecked, tools as questionTools } from "./questions.js";
import { runnerSeen } from "./runner.js";
import { sourceText } from "./sources.js";

// Sources déposées dans l'interface : file de travaux pour le runner. Un PDF
// est d'abord transcrit (report_source_text), puis les cartes proposées passent
// par les contrôles de submit_proposals (report_source_analysis).
const sourceLease = 2 * 60 * 1000;
export const sourceJobColumns =
  "id,title,kind,key_document,propose,file_name,file_type,url,source,requested,claim_until,done_at,count,error";
const jobClaim = (a) => [
  str(a.id, "travail", 250),
  str(a.project, "projet", 250),
  str(a.operation_id, "operation_id", 160),
];
async function claimedJob(db, a) {
  const job = await first(
    db,
    "SELECT * FROM source_jobs WHERE id=? AND project=? AND claim=? AND done_at IS NULL AND error IS NULL",
    ...jobClaim(a),
  );
  requireThat(job, "Travail annulé ou repris ailleurs.", 409);
  return job;
}
// Schéma d'une question ouverte par le runner (open_questions, plus l'extrait).
const questionSchema = (env) => {
  const item = toolSchema(questionTools.find((t) => t.name === "open_questions"), env).properties.questions.items;
  item.properties.quote = { type: "string", description: "Extrait exact de la source qui soulève la question ; vide sinon." };
  item.required = ["question", "context", "asked_to", "priority", "quote"];
  return item;
};
// Schéma d'une carte, complété par les valeurs paramétrées du projet et les tags du wiki.
const pointSchema = (env, tags) =>
  toolSchema(cardTools.find((t) => t.name === "submit_proposals"), env, tags).properties.points.items;
export async function claimNextSourceJob(db, a, env) {
  const p = str(a.project, "projet", 250),
    key = str(a.operation_id, "operation_id", 160);
  await project(db, p);
  await runnerSeen(db, p, a.runner);
  const time = now();
  const candidates = await rows(
    db,
    `SELECT * FROM source_jobs WHERE project=? AND done_at IS NULL AND error IS NULL
    AND (claim IS NULL OR claim_until<=?) ORDER BY requested LIMIT 5`,
    p,
    time,
  );
  for (const j of candidates) {
    const result = await sql(
      db,
      `UPDATE source_jobs SET claim=?,claim_until=? WHERE id=? AND project=?
      AND done_at IS NULL AND error IS NULL AND (claim IS NULL OR claim_until<=?)`,
      key,
      new Date(Date.now() + sourceLease).toISOString(),
      j.id,
      p,
      time,
    ).run();
    if (result.changes !== 1) continue;
    const job = {
      id: j.id,
      title: j.title,
      kind: j.kind,
      key_document: !!j.key_document,
      propose: !!j.propose,
      file_name: j.file_name,
      file_type: j.file_type,
      url: j.url,
    };
    if (j.source) {
      const s = await first(db, "SELECT * FROM sources WHERE id=?", j.source);
      job.text = await sourceText(db, s);
    } else if (j.file_type === "pdf")
      job.pdf = (
        await rows(db, "SELECT content FROM source_job_parts WHERE job=? ORDER BY position", j.id)
      )
        .map((x) => x.content)
        .join("");
    return { job, rules: cardRules, point_schema: pointSchema(env, await knownTags(db, p)), question_schema: questionSchema(env), answer_schema: answerSchema, operation_id: key };
  }
  return { job: null };
}
export async function renewSourceJob(db, a) {
  await runnerSeen(db, str(a.project, "projet", 250), a.runner);
  const r = await sql(
    db,
    "UPDATE source_jobs SET claim_until=? WHERE id=? AND project=? AND claim=? AND done_at IS NULL AND error IS NULL",
    new Date(Date.now() + sourceLease).toISOString(),
    ...jobClaim(a),
  ).run();
  requireThat(r.changes === 1, "Travail annulé ou repris ailleurs.", 409);
  return { id: a.id };
}
export async function failSourceJob(db, a) {
  const r = await sql(
    db,
    "UPDATE source_jobs SET error=?,claim=NULL,claim_until=NULL WHERE id=? AND project=? AND claim=? AND done_at IS NULL",
    str(a.error, "erreur", 4000),
    ...jobClaim(a),
  ).run();
  requireThat(r.changes === 1, "Travail annulé ou repris ailleurs.", 409);
  return { id: a.id };
}
// Texte d'un PDF transcrit ou d'une page lue : la source est créée, le fichier
// n'est plus gardé. title : titre de la page, si le dépôt n'en donnait pas.
export async function reportSourceText(db, a, env) {
  const job = await claimedJob(db, a);
  requireThat(!job.source, "Source déjà transcrite.", 409);
  const title = job.title || str(a.title, "titre", 250);
  const saved = await ingest(
    db,
    job.project,
    {
      source: {
        title,
        transcript: a.text,
        url: job.url || undefined,
        kind: job.kind || undefined,
        key_document: !!job.key_document,
      },
      points: [],
    },
    env,
    { empty: true },
  );
  const done = job.propose ? null : now();
  await db.batch([
    sql(
      db,
      `UPDATE source_jobs SET title=?,source=?,done_at=?,count=?,claim=CASE WHEN ? IS NULL THEN claim END,
      claim_until=CASE WHEN ? IS NULL THEN claim_until END WHERE id=?`,
      title,
      saved.source,
      done,
      done ? 0 : null,
      done,
      done,
      job.id,
    ),
    sql(db, "DELETE FROM source_job_parts WHERE job=?", job.id),
  ]);
  return { source: saved.source, done: !!done };
}
// Cartes proposées par le runner : mêmes contrôles que submit_proposals. Un
// refus est rendu (refused) pour que l'agent corrige son envoi.
export async function reportSourceAnalysis(db, a, env) {
  const job = await claimedJob(db, a);
  requireThat(job.source, "Source pas encore transcrite.", 409);
  requireThat(Array.isArray(a.points), "points : liste attendue.");
  const s = await first(db, "SELECT * FROM sources WHERE id=?", job.source);
  // Questions ouvertes par le runner pour éclaircir la source : contrôlées
  // avant les cartes, enregistrées après.
  const asked = a.questions ?? [];
  if (asked.length)
    try {
      questionsChecked(asked, env, await sourceText(db, s));
    } catch (e) {
      if (e instanceof Problem) return { refused: e.message };
      throw e;
    }
  // Réponses aux questions ouvertes trouvées dans la source : proposées, un
  // humain les confirme.
  let found;
  try {
    found = await answersChecked(db, job.project, a.answers ?? [], await sourceText(db, s));
  } catch (e) {
    if (e instanceof Problem) return { refused: e.message };
    throw e;
  }
  if (a.points.length) {
    try {
      await ingest(
        db,
        job.project,
        { source: { title: s.title, transcript: await sourceText(db, s), url: s.url || undefined }, points: a.points },
        env,
      );
    } catch (e) {
      if (e instanceof Problem && (e.status === 400 || e.status === 409)) return { refused: e.message };
      throw e;
    }
  }
  const { opened } = asked.length
    ? await openQuestions(db, job.project, asked, env, {
        origin: agentOrigin,
        source: job.source,
        transcript: await sourceText(db, s),
      })
    : { opened: [] };
  const time = now();
  let answers = 0;
  if (found.length)
    answers = (await db.batch(proposeAnswers(db, job.project, found, job.source, time))).filter(
      (r) => r.changes === 1,
    ).length;
  await sql(
    db,
    "UPDATE source_jobs SET done_at=?,count=?,claim=NULL,claim_until=NULL WHERE id=?",
    time,
    a.points.length,
    job.id,
  ).run();
  return { source: job.source, count: a.points.length, questions: opened.length, answers };
}
// Appels du runner d'arbitr (cli/runner.mjs), hors MCP.
export const runnerTools = {
  claim_next_source_job: claimNextSourceJob,
  renew_source_job: renewSourceJob,
  fail_source_job: failSourceJob,
  report_source_text: reportSourceText,
  report_source_analysis: reportSourceAnalysis,
};
