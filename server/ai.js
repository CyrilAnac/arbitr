// Commentaire IA d'une carte et hypothèse IA d'une question, par le runner.
import { bodyMax } from "../shared/model.js";
import { threadOf } from "./comments.js";
import { first, now, option, requireThat, rows, sql, squash, str } from "./core.js";
import { bookQuery } from "./fiches.js";
import { gone, heldBy, jobKind, requestEach, requestJob } from "./jobs.js";
import { sourceText } from "./sources.js";

// Commentaire IA d'une carte : travail du runner (jobs, sorte review).
const aiRecommendations = ["Valider", "À préciser", "Écarter", "Sans avis"];
const aiRelations = ["Confirme", "Complète", "Contredit", "Doublon"];
export async function requestAiReview(db, cardId) {
  requireThat(
    await first(db, "SELECT 1 AS ok FROM proposals WHERE id=? AND status IN ('pending','approved')", cardId),
    "Carte introuvable ou écartée.",
    404,
  );
  // Le commentaire précédent reste affiché jusqu'au nouveau.
  await requestJob(db, "review", cardId).run();
  return { id: cardId };
}
const keyDocumentTexts = async (db) => {
  const docs = [];
  for (const d of (await keyDocuments(db)).values())
    docs.push({ id: d.id, title: d.title, url: d.url, text: await sourceText(db, d) });
  return docs;
};
jobKind("review", async (db, target) => {
  const job = await first(
    db,
    `SELECT p.id,p.title,p.body,p.category,p.maturity,p.priority,p.stakeholders,p.tags,p.scope,p.delivery,p.milestone,${threadOf("p")} AS comments,p.status,p.target,
    p.quote,p.code_status,p.code_comment,p.checked_at,s.id AS source_id,s.title AS source_title
    FROM proposals p JOIN sources s ON s.id=p.source
    WHERE p.id=? AND p.status IN ('pending','approved')`,
    target,
  );
  return job && { job, key_documents: await keyDocumentTexts(db) };
});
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
// Commentaire IA lu dans le fichier d'une fiche (écrit sur un autre poste) :
// fiches citées recoupées avec celles connues ici ; documents clés gardés tels
// quels (un document local à l'autre poste n'a pas d'équivalent ici).
export async function sharedAiReview(db, r) {
  requireThat(r && typeof r === "object", "Commentaire IA incorrect.");
  const known = new Set((await rows(db, "SELECT id FROM entries")).map((e) => e.id));
  const text = (v, label, max) => str(typeof v === "string" && v.trim() ? v : "-", label, max);
  return {
    recommendation: option(r.recommendation, aiRecommendations),
    summary: str(r.summary, "avis", 6000),
    wiki: (Array.isArray(r.wiki) ? r.wiki : [])
      .filter((w) => known.has(w?.id) && aiRelations.includes(w.relation))
      .slice(0, 8)
      .map((w) => ({ id: w.id, title: text(w.title, "titre", 250), relation: w.relation, note: text(w.note, "note", 2000) })),
    documents: (Array.isArray(r.documents) ? r.documents : [])
      .filter((d) => d && typeof d.id === "string")
      .slice(0, 8)
      .map((d) => ({
        id: d.id.slice(0, 250),
        title: text(d.title, "titre", 250),
        note: text(d.note, "note", 2000),
        quote: typeof d.quote === "string" ? d.quote.slice(0, 1200) : "",
      })),
  };
}
const keyDocuments = async (db) =>
  new Map((await rows(db, "SELECT * FROM sources WHERE key_document=1")).map((d) => [d.id, d]));
export async function reportAiReview(db, a) {
  const card = str(a.id, "carte", 250),
    r = a.review || {};
  // Les références sont recoupées avec le wiki et les documents clés ; une
  // citation absente du document est retirée.
  const entries = new Map(
    (await rows(db, bookQuery + " WHERE e.wiki=1")).map((e) => [e.entry_id, e]),
  );
  const docs = await keyDocuments(db);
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
  const time = now();
  const [held, ...heldArgs] = heldBy("review", "proposals.id", str(a.operation_id, "operation_id", 160), time);
  const result = await sql(
    db,
    `UPDATE proposals SET ai_review=?,ai_at=?,ai_rev=NULL WHERE id=? AND ${held}`,
    JSON.stringify(review),
    time,
    card,
    ...heldArgs,
  ).run();
  requireThat(result.changes === 1, gone, 409);
  return review;
}
// Correction proposée par l'IA (jobs, sorte fix) : pour une carte à trancher
// ou la version courante d'une fiche en vigueur ou en réflexion, à partir de
// sa vérification du code et de son commentaire IA, et d'une demande libre
// (« l'implémentation a raison »). Elle propose un titre et un contenu, que
// l'humain reprend dans la carte ou dans une mise à jour à arbitrer.
const fixable = `(p.code_status IS NOT NULL OR p.ai_review IS NOT NULL) AND p.archived_at IS NULL
  AND (p.status='pending' OR EXISTS(SELECT 1 FROM entries e WHERE e.proposal=p.id AND e.wiki=1))`;
export async function requestFix(db, b) {
  const card = str(b.id, "carte", 250);
  requireThat(b.request == null || typeof b.request === "string", "Demande : texte attendu.");
  const request = (b.request ?? "").trim();
  requireThat(request.length <= 2000, "Demande trop longue (2 000 caractères au plus).");
  requireThat(
    await first(db, `SELECT 1 AS ok FROM proposals p WHERE p.id=? AND ${fixable}`, card),
    "Correction possible sur une carte à trancher ou une fiche en vigueur, après une vérification du code ou un commentaire IA.",
    409,
  );
  // La correction précédente reste affichée jusqu'à la nouvelle.
  await db.batch([sql(db, "UPDATE proposals SET fix_request=? WHERE id=?", request, card), requestJob(db, "fix", card)]);
  return { id: card };
}
// Correction écartée : la carte ou la fiche n'en garde rien.
export async function dismissFix(db, b) {
  const card = str(b.id, "carte", 250);
  await db.batch([
    sql(db, "DELETE FROM jobs WHERE kind='fix' AND target=?", card),
    sql(db, "UPDATE proposals SET fix=NULL,fix_at=NULL,fix_request=NULL WHERE id=?", card),
  ]);
  return { id: card };
}
jobKind("fix", async (db, target) => {
  const job = await first(
    db,
    `SELECT p.id,p.title,p.body,p.category,p.maturity,p.priority,p.stakeholders,p.tags,p.scope,p.delivery,p.milestone,${threadOf("p")} AS comments,
    p.status,p.target,p.quote,p.code_status,p.code_comment,p.checked_at,p.ai_review,p.ai_at,p.fix_request AS request,
    s.title AS source_title,(SELECT e.ref FROM entries e WHERE e.proposal=p.id AND e.wiki=1) AS ref
    FROM proposals p JOIN sources s ON s.id=p.source WHERE p.id=? AND ${fixable}`,
    target,
  );
  if (!job) return null;
  const review = job.ai_review ? JSON.parse(job.ai_review) : null;
  return { job: { ...job, ai_review: review && { recommendation: review.recommendation, summary: review.summary } } };
});
export async function reportFix(db, a) {
  const f = a.fix || {};
  const fix = {
    title: str(f.title, "titre", 250),
    body: str(f.body, "contenu", bodyMax),
    note: str(f.note, "note", 2000),
  };
  const time = now();
  const [held, ...heldArgs] = heldBy("fix", "proposals.id", str(a.operation_id, "operation_id", 160), time);
  const result = await sql(
    db,
    `UPDATE proposals SET fix=?,fix_at=? WHERE id=? AND ${held}`,
    JSON.stringify(fix),
    time,
    str(a.id, "carte", 250),
    ...heldArgs,
  ).run();
  requireThat(result.changes === 1, gone, 409);
  return fix;
}
// Hypothèse IA d'une question ouverte : idée de réponse tirée du wiki, des
// documents clés et des questions déjà répondues. Travail du runner (jobs,
// sorte hypothesis), comme le commentaire IA d'une carte.
const hypothesisLevels = ["Fondée", "Probable", "Sans hypothèse"];
export async function requestQuestionHypothesis(db, b) {
  const question = str(b.id, "question", 250);
  requireThat(
    await first(db, "SELECT 1 AS ok FROM questions WHERE id=? AND status='open'", question),
    "Question introuvable ou plus ouverte.",
    404,
  );
  await db.batch([
    sql(db, "UPDATE questions SET ai_hypothesis=NULL,ai_at=NULL WHERE id=?", question),
    requestJob(db, "hypothesis", question),
  ]);
  return { id: question };
}
jobKind("hypothesis", async (db, target) => {
  const job = await first(
    db,
    `SELECT q.id,q.title,q.body,q.asked_by,q.asked_to,q.priority,q.quote,s.title AS source_title
    FROM questions q LEFT JOIN sources s ON s.id=q.source
    WHERE q.id=? AND q.status='open' AND q.ai_hypothesis IS NULL`,
    target,
  );
  if (!job) return null;
  const answered = (
    await rows(
      db,
      "SELECT title,body,answer,asked_to FROM questions WHERE status='answered' ORDER BY answered_at DESC LIMIT 200",
    )
  ).map((q) => ({ question: q.title, context: q.body, asked_to: q.asked_to, answer: q.answer }));
  return { job, key_documents: await keyDocumentTexts(db), answered };
});
// Les fiches et documents cités sont recoupés avec le wiki publié et les
// documents clés. Sans hypothèse, pas de réponse proposée.
export async function reportQuestionHypothesis(db, a) {
  const h = a.hypothesis || {};
  const entries = new Map((await rows(db, bookQuery + " WHERE e.wiki=1")).map((e) => [e.entry_id, e]));
  const level = option(h.level, hypothesisLevels);
  const hypothesis = {
    level,
    answer: level === "Sans hypothèse" ? "" : str(h.answer, "réponse proposée", 4000),
    reasoning: str(h.reasoning, "raisonnement", 4000),
    wiki: (Array.isArray(h.wiki) ? h.wiki : [])
      .filter((w) => entries.has(w?.id))
      .slice(0, 8)
      .map((w) => ({ id: w.id, title: entries.get(w.id).title, note: str(w.note || "-", "note", 2000) })),
    documents: await keyDocumentRefs(db, await keyDocuments(db), h.documents),
  };
  const time = now();
  const [held, ...heldArgs] = heldBy("hypothesis", "questions.id", str(a.operation_id, "operation_id", 160), time);
  const result = await sql(
    db,
    `UPDATE questions SET ai_hypothesis=?,ai_at=? WHERE id=? AND status='open' AND ai_hypothesis IS NULL AND ${held}`,
    JSON.stringify(hypothesis),
    time,
    str(a.id, "question", 250),
    ...heldArgs,
  ).run();
  requireThat(result.changes === 1, gone, 409);
  return hypothesis;
}
// Appels du runner d'arbitr (cli/runner.mjs), hors MCP.
export const runnerTools = {
  report_ai_review: reportAiReview,
  report_question_hypothesis: reportQuestionHypothesis,
  report_fix: reportFix,
};
// Routes POST de l'interface : (db, corps, env).
export const routes = {
  "/api/ai/request": (db, b) => requestAiReview(db, str(b.id, "carte", 250)),
  "/api/ai/batch": (db, b) => requestEach(db, b.ids, requestAiReview),
  "/api/questions/hypothesis": requestQuestionHypothesis,
  "/api/ai/fix": requestFix,
  "/api/ai/fix/dismiss": dismissFix,
};
