// Commentaire IA d'une carte et hypothèse IA d'une question, par le runner.
import { review } from "./cards.js";
import { threadOf } from "./comments.js";
import { now, option, project, requireThat, rows, sql, squash, str } from "./core.js";
import { bookQuery } from "./fiches.js";
import { runnerSeen } from "./runner.js";
import { sourceText } from "./sources.js";

// Commentaire IA d'une carte : file de travaux pour le runner, comme la
// vérification du code.
const aiLease = 2 * 60 * 1000;
const aiRecommendations = ["Valider", "À préciser", "Écarter", "Sans avis"];
const aiRelations = ["Confirme", "Complète", "Contredit", "Doublon"];
export async function requestAiReview(db, p, cardId) {
  const r = await sql(
    db,
    `UPDATE proposals SET ai_requested=?,ai_review=NULL,ai_at=NULL,ai_claim=NULL,ai_claim_until=NULL,ai_error=NULL
    WHERE id=? AND project=? AND status IN ('pending','approved')`,
    now(),
    cardId,
    p,
  ).run();
  requireThat(r.changes === 1, "Carte introuvable ou écartée.", 404);
  return { id: cardId };
}
export async function claimNextAiReview(db, a) {
  const p = str(a.project, "projet", 250),
    key = str(a.operation_id, "operation_id", 160);
  await project(db, p);
  await runnerSeen(db, p, a.runner);
  const time = now();
  const candidates = await rows(
    db,
    `SELECT p.id,p.title,p.body,p.category,p.maturity,p.priority,p.stakeholders,p.tags,p.scope,p.delivery,${threadOf("p")} AS comments,p.status,p.target,
    p.quote,p.check_code,p.code_status,p.code_comment,p.checked_at,s.id AS source_id,s.title AS source_title
    FROM proposals p JOIN sources s ON s.id=p.source
    WHERE p.project=? AND p.ai_requested IS NOT NULL AND p.ai_review IS NULL AND p.ai_error IS NULL
    AND p.status IN ('pending','approved') AND (p.ai_claim IS NULL OR p.ai_claim_until<=?)
    ORDER BY p.ai_requested LIMIT 5`,
    p,
    time,
  );
  for (const job of candidates) {
    const result = await sql(
      db,
      `UPDATE proposals SET ai_claim=?,ai_claim_until=? WHERE id=? AND project=?
      AND ai_review IS NULL AND ai_error IS NULL AND (ai_claim IS NULL OR ai_claim_until<=?)`,
      key,
      new Date(Date.now() + aiLease).toISOString(),
      job.id,
      p,
      time,
    ).run();
    if (result.changes !== 1) continue;
    const docs = await rows(
      db,
      "SELECT * FROM sources WHERE project=? AND key_document=1 ORDER BY rowid",
      p,
    );
    const key_documents = [];
    for (const d of docs)
      key_documents.push({ id: d.id, title: d.title, url: d.url, text: await sourceText(db, d) });
    return { job, key_documents, operation_id: key };
  }
  return { job: null };
}
export async function renewAiReview(db, a) {
  const p = str(a.project, "projet", 250);
  await runnerSeen(db, p, a.runner);
  const r = await sql(
    db,
    "UPDATE proposals SET ai_claim_until=? WHERE id=? AND project=? AND ai_claim=? AND ai_review IS NULL AND ai_error IS NULL",
    new Date(Date.now() + aiLease).toISOString(),
    str(a.id, "carte", 250),
    p,
    str(a.operation_id, "operation_id", 160),
  ).run();
  requireThat(r.changes === 1, "Commentaire annulé ou repris ailleurs.", 409);
  return { id: a.id };
}
export async function failAiReview(db, a) {
  const r = await sql(
    db,
    "UPDATE proposals SET ai_error=?,ai_claim=NULL,ai_claim_until=NULL WHERE id=? AND project=? AND ai_claim=? AND ai_review IS NULL",
    str(a.error, "erreur", 4000),
    str(a.id, "carte", 250),
    str(a.project, "projet", 250),
    str(a.operation_id, "operation_id", 160),
  ).run();
  requireThat(r.changes === 1, "Commentaire annulé ou repris ailleurs.", 409);
  return { id: a.id };
}
// Documents clés cités par l'IA : document connu seulement ; une citation
// absente du document est retirée.
async function keyDocumentRefs(db, docs, list) {
  const documents = [];
  for (const d of (Array.isArray(list) ? list : []).slice(0, 8)) {
    const doc = docs.get(d?.id);
    if (!doc) continue;
    const quote = typeof d.quote === "string" ? d.quote.trim() : "";
    const text = squash(await sourceText(db, doc));
    documents.push({
      id: doc.id,
      title: doc.title,
      note: str(d.note || "-", "note", 2000),
      quote: quote && text.includes(squash(quote)) ? quote.slice(0, 1200) : "",
    });
  }
  return documents;
}
const keyDocuments = async (db, p) =>
  new Map((await rows(db, "SELECT * FROM sources WHERE project=? AND key_document=1", p)).map((d) => [d.id, d]));
export async function reportAiReview(db, a) {
  const p = str(a.project, "projet", 250),
    card = str(a.id, "carte", 250),
    r = a.review || {};
  // Les références sont recoupées avec le wiki et les documents clés ; une
  // citation absente du document est retirée.
  const entries = new Map(
    (await rows(db, bookQuery + " AND e.wiki=1", p)).map((e) => [e.entry_id, e]),
  );
  const docs = await keyDocuments(db, p);
  const wikiRefs = (Array.isArray(r.wiki) ? r.wiki : [])
    .filter((w) => entries.has(w?.id) && aiRelations.includes(w.relation))
    .slice(0, 8)
    .map((w) => ({
      id: w.id,
      title: entries.get(w.id).title,
      relation: w.relation,
      note: str(w.note || "-", "note", 2000),
    }));
  const documents = await keyDocumentRefs(db, docs, r.documents);
  const review = {
    recommendation: option(r.recommendation, aiRecommendations),
    summary: str(r.summary, "avis", 6000),
    wiki: wikiRefs,
    documents,
  };
  const result = await sql(
    db,
    `UPDATE proposals SET ai_review=?,ai_at=?,ai_claim=NULL,ai_claim_until=NULL WHERE id=? AND project=?
    AND ai_claim=? AND ai_review IS NULL AND ai_error IS NULL`,
    JSON.stringify(review),
    now(),
    card,
    p,
    str(a.operation_id, "operation_id", 160),
  ).run();
  requireThat(result.changes === 1, "Commentaire annulé ou repris ailleurs.", 409);
  return review;
}
// Hypothèse IA d'une question ouverte : idée de réponse tirée du wiki, des
// documents clés et des questions déjà répondues. File de travaux pour le
// runner, comme le commentaire IA d'une carte.
const hypothesisLevels = ["Fondée", "Probable", "Sans hypothèse"];
const hypothesisGone = "Hypothèse annulée ou reprise ailleurs.";
export async function requestQuestionHypothesis(db, p, b) {
  const r = await sql(
    db,
    `UPDATE questions SET ai_requested=?,ai_hypothesis=NULL,ai_at=NULL,ai_claim=NULL,ai_claim_until=NULL,ai_error=NULL
    WHERE id=? AND project=? AND status='open'`,
    now(),
    str(b.id, "question", 250),
    p,
  ).run();
  requireThat(r.changes === 1, "Question introuvable ou plus ouverte.", 404);
  return { id: b.id };
}
export async function claimNextQuestionHypothesis(db, a) {
  const p = str(a.project, "projet", 250),
    key = str(a.operation_id, "operation_id", 160);
  await project(db, p);
  await runnerSeen(db, p, a.runner);
  const time = now();
  const candidates = await rows(
    db,
    `SELECT q.id,q.title,q.body,q.asked_by,q.asked_to,q.priority,q.quote,s.title AS source_title
    FROM questions q LEFT JOIN sources s ON s.id=q.source
    WHERE q.project=? AND q.status='open' AND q.ai_requested IS NOT NULL AND q.ai_hypothesis IS NULL AND q.ai_error IS NULL
    AND (q.ai_claim IS NULL OR q.ai_claim_until<=?)
    ORDER BY q.ai_requested LIMIT 5`,
    p,
    time,
  );
  for (const job of candidates) {
    const result = await sql(
      db,
      `UPDATE questions SET ai_claim=?,ai_claim_until=? WHERE id=? AND project=? AND status='open'
      AND ai_hypothesis IS NULL AND ai_error IS NULL AND (ai_claim IS NULL OR ai_claim_until<=?)`,
      key,
      new Date(Date.now() + aiLease).toISOString(),
      job.id,
      p,
      time,
    ).run();
    if (result.changes !== 1) continue;
    const key_documents = [];
    for (const d of (await keyDocuments(db, p)).values())
      key_documents.push({ id: d.id, title: d.title, url: d.url, text: await sourceText(db, d) });
    const answered = (
      await rows(
        db,
        "SELECT title,body,answer,asked_to FROM questions WHERE project=? AND status='answered' ORDER BY answered_at DESC LIMIT 200",
        p,
      )
    ).map((q) => ({ question: q.title, context: q.body, asked_to: q.asked_to, answer: q.answer }));
    return { job, key_documents, answered, operation_id: key };
  }
  return { job: null };
}
export async function renewQuestionHypothesis(db, a) {
  const p = str(a.project, "projet", 250);
  await runnerSeen(db, p, a.runner);
  const r = await sql(
    db,
    "UPDATE questions SET ai_claim_until=? WHERE id=? AND project=? AND ai_claim=? AND ai_hypothesis IS NULL AND ai_error IS NULL",
    new Date(Date.now() + aiLease).toISOString(),
    str(a.id, "question", 250),
    p,
    str(a.operation_id, "operation_id", 160),
  ).run();
  requireThat(r.changes === 1, hypothesisGone, 409);
  return { id: a.id };
}
export async function failQuestionHypothesis(db, a) {
  const r = await sql(
    db,
    "UPDATE questions SET ai_error=?,ai_claim=NULL,ai_claim_until=NULL WHERE id=? AND project=? AND ai_claim=? AND ai_hypothesis IS NULL",
    str(a.error, "erreur", 4000),
    str(a.id, "question", 250),
    str(a.project, "projet", 250),
    str(a.operation_id, "operation_id", 160),
  ).run();
  requireThat(r.changes === 1, hypothesisGone, 409);
  return { id: a.id };
}
// Les fiches et documents cités sont recoupés avec le wiki publié et les
// documents clés. Sans hypothèse, pas de réponse proposée.
export async function reportQuestionHypothesis(db, a) {
  const p = str(a.project, "projet", 250),
    h = a.hypothesis || {};
  const entries = new Map((await rows(db, bookQuery + " AND e.wiki=1", p)).map((e) => [e.entry_id, e]));
  const level = option(h.level, hypothesisLevels);
  const hypothesis = {
    level,
    answer: level === "Sans hypothèse" ? "" : str(h.answer, "réponse proposée", 4000),
    reasoning: str(h.reasoning, "raisonnement", 4000),
    wiki: (Array.isArray(h.wiki) ? h.wiki : [])
      .filter((w) => entries.has(w?.id))
      .slice(0, 8)
      .map((w) => ({ id: w.id, title: entries.get(w.id).title, note: str(w.note || "-", "note", 2000) })),
    documents: await keyDocumentRefs(db, await keyDocuments(db, p), h.documents),
  };
  const result = await sql(
    db,
    `UPDATE questions SET ai_hypothesis=?,ai_at=?,ai_claim=NULL,ai_claim_until=NULL WHERE id=? AND project=?
    AND ai_claim=? AND ai_hypothesis IS NULL AND ai_error IS NULL`,
    JSON.stringify(hypothesis),
    now(),
    str(a.id, "question", 250),
    p,
    str(a.operation_id, "operation_id", 160),
  ).run();
  requireThat(result.changes === 1, hypothesisGone, 409);
  return hypothesis;
}
// Appels du runner d'arbitr (cli/runner.mjs), hors MCP.
export const runnerTools = {
  claim_next_ai_review: claimNextAiReview,
  renew_ai_review: renewAiReview,
  fail_ai_review: failAiReview,
  report_ai_review: reportAiReview,
  claim_next_question_hypothesis: claimNextQuestionHypothesis,
  renew_question_hypothesis: renewQuestionHypothesis,
  fail_question_hypothesis: failQuestionHypothesis,
  report_question_hypothesis: reportQuestionHypothesis,
};
// Routes POST de l'interface : (db, projet, corps, env).
export const routes = {
  "/api/ai/request": (db, p, b) => requestAiReview(db, p, str(b.id, "carte", 250)),
  "/api/questions/hypothesis": requestQuestionHypothesis,
};
