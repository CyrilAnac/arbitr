// Demandes à l'IA depuis un onglet du panneau latéral : une question à
// laquelle elle répond avec ce que contient le projet (answer), ou le début
// d'une question ou d'une fiche qu'elle rédige (question, fiche), à reprendre
// par un humain dans le formulaire de création. Travail du runner (jobs,
// sorte ask) ; locales, jamais écrites dans le dépôt.
import { categories, maturities, questionRef, wikiRef } from "../shared/model.js";
import { first, id, now, option, requireThat, rows, sql, squash, str } from "./core.js";
import { bookQuery, knownTags } from "./fiches.js";
import { gone, heldBy, jobKind, requestJob, retryJob } from "./jobs.js";
import { tagList } from "./properties.js";
import { settings } from "./settings.js";
import { sourceText } from "./sources.js";

export const askModes = ["answer", "question", "fiche"];
export async function requestAsk(db, b) {
  const mode = option(b.mode, askModes, "demande");
  const text = str(b.text, "texte", 4000);
  const ask = id();
  await db.batch([
    sql(db, "INSERT INTO asks(id,mode,text,created) VALUES(?,?,?,?)", ask, mode, text, now()),
    requestJob(db, "ask", ask),
  ]);
  return { id: ask };
}
export const askRows = (db) =>
  rows(db, "SELECT id,mode,text,result,created,answered_at FROM asks ORDER BY created DESC,rowid DESC LIMIT 200");

// Réponse : toutes les sources (texte compris) ; rédaction : documents clés.
jobKind("ask", async (db, target, env) => {
  const job = await first(db, "SELECT id,mode,text FROM asks WHERE id=? AND result IS NULL", target);
  if (!job) return null;
  const sources = [];
  for (const s of await rows(db, `SELECT * FROM sources ${job.mode === "answer" ? "" : "WHERE key_document=1"} ORDER BY created`))
    sources.push({ id: s.id, title: s.title, kind: s.kind, key_document: !!s.key_document, url: s.url, text: await sourceText(db, s) });
  const questions = (
    await rows(db, "SELECT ref,title,body,asked_to,status,answer FROM questions ORDER BY created,rowid")
  ).map((q) => ({
    ref: questionRef(q.ref),
    question: q.title,
    context: q.body,
    asked_to: q.asked_to,
    status: { open: "ouverte", answered: "répondue", dropped: "sans suite" }[q.status],
    answer: q.answer || undefined,
  }));
  const set = settings(env);
  return {
    job,
    sources,
    questions,
    choices: { stakeholders: set.stakeholders, priorities: set.priorities, tags: await knownTags(db) },
  };
});

// Fiche citée : identifiant WIKI-<n> ou id, parmi les fiches publiées.
async function ficheIndex(db) {
  const all = await rows(db, bookQuery + " WHERE e.wiki=1");
  const map = new Map();
  for (const e of all) {
    map.set(e.entry_id, e);
    if (e.ref) map.set(wikiRef(e.ref), e);
  }
  return map;
}
const list = (v, max) => (Array.isArray(v) ? v : []).slice(0, max);
const note = (v) => str(typeof v === "string" && v.trim() ? v : "-", "note", 2000);

// Résultat recoupé : fiches, questions, sources, partie prenante et priorité
// inconnues retirées, citation absente de sa source effacée.
async function checkedResult(db, mode, r, env) {
  const fiches = await ficheIndex(db);
  if (mode === "answer") {
    const questions = new Map((await rows(db, "SELECT id,ref,title FROM questions WHERE ref IS NOT NULL")).map((q) => [questionRef(q.ref), q]));
    const sources = new Map((await rows(db, "SELECT * FROM sources")).map((s) => [s.id, s]));
    const cited = [];
    for (const s of list(r.sources, 8)) {
      const doc = sources.get(s?.id);
      if (!doc || cited.some((c) => c.id === doc.id && c.quote === (s.quote ?? "").trim())) continue;
      const quote = typeof s.quote === "string" ? s.quote.trim() : "";
      cited.push({
        id: doc.id,
        title: doc.title,
        note: note(s.note),
        quote: quote && squash(await sourceText(db, doc)).includes(squash(quote)) ? quote.slice(0, 1200) : "",
      });
    }
    const seen = new Set();
    return {
      answer: str(r.answer, "réponse", 8000),
      wiki: list(r.wiki, 8)
        .map((w) => [fiches.get(w?.id), w])
        .filter(([e]) => e && !seen.has(e.entry_id) && seen.add(e.entry_id))
        .map(([e, w]) => ({ id: e.entry_id, title: e.title, note: note(w.note) })),
      questions: list(r.questions, 8)
        .map((q) => [questions.get(q?.id), q])
        .filter(([q]) => q && !seen.has(q.id) && seen.add(q.id))
        .map(([q, w]) => ({ id: q.id, title: q.title, note: note(w.note) })),
      sources: cited,
    };
  }
  const set = settings(env);
  const draft = {
    title: str(r.title, "titre", mode === "question" ? 500 : 250),
    body: typeof r.body === "string" ? r.body.trim().slice(0, 8000) : "",
    tags: tagList(list(r.tags, 5), false),
    note: note(r.note),
  };
  if (mode === "question") {
    const entry = fiches.get(r.entry);
    return {
      ...draft,
      asked_to: set.stakeholders.includes(r.asked_to) ? r.asked_to : "",
      priority: set.priorities.includes(r.priority) ? r.priority : "",
      entry: entry && !entry.archived_at ? entry.entry_id : "",
    };
  }
  return {
    ...draft,
    category: option(r.category, categories, "type"),
    maturity: option(r.maturity || maturities[0], maturities, "maturité"),
  };
}
export async function reportAsk(db, a, env) {
  const ask = await first(db, "SELECT id,mode FROM asks WHERE id=?", str(a.id, "demande", 250));
  requireThat(ask, gone, 409);
  const result = await checkedResult(db, ask.mode, a.result || {}, env);
  const time = now();
  const [held, ...heldArgs] = heldBy("ask", "asks.id", str(a.operation_id, "operation_id", 160), time);
  const r = await sql(
    db,
    `UPDATE asks SET result=?,answered_at=? WHERE id=? AND result IS NULL AND ${held}`,
    JSON.stringify(result),
    time,
    ask.id,
    ...heldArgs,
  ).run();
  requireThat(r.changes === 1, gone, 409);
  return result;
}
// Appels du runner d'arbitr (cli/runner.mjs), hors MCP.
export const runnerTools = {
  report_ask: reportAsk,
};
// Routes POST de l'interface : (db, corps, env).
export const routes = {
  "/api/asks": requestAsk,
  "/api/asks/retry": async (db, b) => {
    const r = await retryJob(db, "ask", str(b.id, "demande", 250)).run();
    requireThat(r.changes === 1, "Demande introuvable ou pas en échec.", 404);
    return { id: b.id };
  },
};
