// Sources déposées dans l'interface : transcription et analyse par le runner.
import { tools as cardTools, ingest } from "./cards.js";
import { first, now, Problem, requireThat, rows, sql, str, toolSchema } from "./core.js";
import { knownTags } from "./fiches.js";
import { defaultSharing } from "../shared/model.js";
import { cardRules } from "./instructions.js";
import { gone, jobKind } from "./jobs.js";
import { agentOrigin, answersChecked, answerSchema, fileAnswers, openQuestions, proposeAnswers, questionsChecked, tools as questionTools } from "./questions.js";
import { sourceText } from "./sources.js";

// Sources déposées dans l'interface : travaux du runner (jobs, sorte source).
// Un PDF est d'abord transcrit (report_source_text), puis les cartes proposées
// passent par les contrôles de submit_proposals (report_source_analysis).
export const sourceJobColumns = "id,title,kind,key_document,propose,sharing,file_name,file_type,url,source,requested,done_at,count";
async function claimedJob(db, a) {
  const job = await first(
    db,
    `SELECT * FROM source_jobs WHERE id=? AND done_at IS NULL
    AND EXISTS(SELECT 1 FROM jobs WHERE kind='source' AND target=source_jobs.id AND claim=? AND error IS NULL)`,
    str(a.id, "travail", 250),
    str(a.operation_id, "operation_id", 160),
  );
  requireThat(job, gone, 409);
  return job;
}
// Schéma d'une question ouverte par le runner (open_questions, plus l'extrait).
const questionSchema = (env, tags) => {
  const item = toolSchema(questionTools.find((t) => t.name === "open_questions"), env, tags).properties.questions.items;
  item.properties.quote = { type: "string", description: "Extrait exact de la source qui soulève la question ; vide sinon." };
  item.required = ["question", "context", "asked_to", "priority", "tags", "quote"];
  return item;
};
// Schéma d'une carte, complété par les valeurs paramétrées du projet et les tags du wiki.
const pointSchema = (env, tags) =>
  toolSchema(cardTools.find((t) => t.name === "submit_proposals"), env, tags).properties.points.items;
jobKind("source", async (db, target, env) => {
  const j = await first(db, "SELECT * FROM source_jobs WHERE id=? AND done_at IS NULL", target);
  if (!j) return null;
  const tags = await knownTags(db);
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
    job.pdf = (await rows(db, "SELECT content FROM source_job_parts WHERE job=? ORDER BY position", j.id))
      .map((x) => x.content)
      .join("");
  return {
    job,
    rules: cardRules,
    point_schema: pointSchema(env, tags),
    question_schema: questionSchema(env, tags),
    answer_schema: answerSchema,
  };
});
// Texte d'un PDF transcrit ou d'une page lue : la source est créée, le fichier
// n'est plus gardé. title : titre de la page, si le dépôt n'en donnait pas.
export async function reportSourceText(db, a, env) {
  const job = await claimedJob(db, a);
  requireThat(!job.source, "Source déjà transcrite.", 409);
  const title = job.title || str(a.title, "titre", 250);
  const saved = await ingest(
    db,
    {
      source: {
        title,
        transcript: a.text,
        url: job.url || undefined,
        kind: job.kind || undefined,
        key_document: !!job.key_document,
        sharing: job.sharing || defaultSharing({ key_document: !!job.key_document, propose: !!job.propose }),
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
      "UPDATE source_jobs SET title=?,source=?,done_at=?,count=? WHERE id=?",
      title,
      saved.source,
      done,
      done ? 0 : null,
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
    // Un fichier de réponses a déjà rattaché les siennes au dépôt.
    const filed = new Set((await fileAnswers(db, await sourceText(db, s))).map((x) => x.id));
    found = (await answersChecked(db, a.answers ?? [], await sourceText(db, s))).filter((x) => !filed.has(x.id));
  } catch (e) {
    if (e instanceof Problem) return { refused: e.message };
    throw e;
  }
  if (a.points.length) {
    try {
      await ingest(
        db,
        { source: { title: s.title, transcript: await sourceText(db, s), url: s.url || undefined }, points: a.points },
        env,
      );
    } catch (e) {
      if (e instanceof Problem && (e.status === 400 || e.status === 409)) return { refused: e.message };
      throw e;
    }
  }
  const { opened } = asked.length
    ? await openQuestions(db, asked, env, {
        origin: agentOrigin,
        source: job.source,
        transcript: await sourceText(db, s),
      })
    : { opened: [] };
  const time = now();
  let answers = 0;
  if (found.length)
    answers = (await db.batch(proposeAnswers(db, found, job.source, time))).filter(
      (r) => r.changes === 1,
    ).length;
  await db.batch([
    sql(db, "UPDATE source_jobs SET done_at=?,count=? WHERE id=?", time, a.points.length, job.id),
    // Analysée, même sans carte : une révision de la source (date écrite dans le dépôt).
    sql(db, "UPDATE sources SET analyzed_at=?,rev=rev+1 WHERE id=?", time, job.source),
  ]);
  return { source: job.source, count: a.points.length, questions: opened.length, answers };
}
// Appels du runner d'arbitr (cli/runner.mjs), hors MCP.
export const runnerTools = {
  report_source_text: reportSourceText,
  report_source_analysis: reportSourceAnalysis,
};
