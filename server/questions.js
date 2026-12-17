// Questions ouvertes : ouverture, réponse, réponses trouvées dans une source.
import { citedRefs, citesOwnRef, questionRef, wikiRef } from "../shared/model.js";
import { first, id, now, option, Problem, requireThat, rows, sql, str } from "./core.js";
import { dropJob } from "./jobs.js";
import { parseAnswerFile } from "./answer-file.js";
import { tagList } from "./properties.js";
import { settings } from "./settings.js";

// Schéma d'une réponse trouvée dans la source pour une question ouverte.
export const answerSchema = {
  type: "object",
  properties: {
    question: { type: "string", description: "Identifiant Q-<n> d'une question ouverte (list_questions, ou questions.json)." },
    answer: { type: "string", description: "La réponse que donne la source, formulée comme une réponse à la question." },
    quote: { type: "string", description: "Extrait exact de la source qui contient la réponse." },
  },
  required: ["question", "answer", "quote"],
};
// Contrôle des questions proposées par un agent, sans rien enregistrer.
export function questionsChecked(list, env, transcript) {
  requireThat(Array.isArray(list) && list.length <= 100, "questions : liste attendue (100 au plus).");
  const errors = [];
  list.forEach((x, i) => {
    try {
      requireThat(x && typeof x === "object", "objet attendu");
      questionFields({ title: x.question, body: x.context, asked_to: x.asked_to, priority: x.priority, tags: x.tags, asked_by: agentOrigin }, env);
      requireThat(!x.quote || transcript.includes(x.quote), "extrait absent de la source (citation exacte attendue)");
    } catch (e) {
      if (!(e instanceof Problem)) throw e;
      errors.push("Question " + (i + 1) + " : " + e.message);
    }
  });
  requireThat(!errors.length, "Questions refusées :\n- " + errors.join("\n- "));
}
// Réponse proposée par une source pour chaque question encore ouverte ; elle
// remplace celle d'une source précédente.
export const proposeAnswers = (db, found, source, time) =>
  found.map((x) =>
    sql(
      db,
      `UPDATE questions SET proposed_answer=?,proposed_quote=?,proposed_source=?,proposed_at=?
      WHERE id=? AND status='open'`,
      x.answer,
      x.quote,
      source,
      time,
      x.id,
    ),
  );
// Réponses relevées dans une source : chaque question doit être ouverte (une
// question close entre-temps est ignorée), une seule fois, et l'extrait doit
// figurer tel quel dans la source.
export async function answersChecked(db, list, transcript) {
  requireThat(Array.isArray(list) && list.length <= 100, "answers : liste attendue (100 au plus).");
  if (!list.length) return [];
  const byRef = new Map(
    (await rows(db, "SELECT id,ref,status FROM questions")).map((q) => [questionRef(q.ref), q]),
  );
  const errors = [],
    seen = new Set(),
    found = [];
  list.forEach((x, i) => {
    try {
      requireThat(x && typeof x === "object", "objet attendu");
      const ref = typeof x.question === "string" ? x.question.trim().toUpperCase() : "";
      const q = byRef.get(ref);
      requireThat(q, "question « " + (x.question ?? "") + " » inconnue (identifiant Q-<n> de questions.json attendu)");
      requireThat(!seen.has(q.id), "question " + ref + " déjà donnée");
      seen.add(q.id);
      const answer = str(x.answer, "réponse", 4000),
        quote = str(x.quote, "extrait", 4000);
      requireThat(transcript.includes(quote), "extrait absent de la source (citation exacte attendue)");
      requireThat(
        citesOwnRef(quote, "Q", q.ref),
        "l'extrait cite " + citedRefs(quote, "Q").join(", ") + ", pas " + ref + " : rattacher la réponse à la question que cite l'extrait",
      );
      if (q.status === "open") found.push({ id: q.id, answer, quote });
    } catch (e) {
      if (!(e instanceof Problem)) throw e;
      errors.push("Réponse " + (i + 1) + " : " + e.message);
    }
  });
  requireThat(!errors.length, "Réponses refusées :\n- " + errors.join("\n- "));
  return found;
}
// Réponses d'un fichier rempli par une partie prenante (server/answer-file.js) :
// rattachées par leur identifiant, sans analyse ; l'extrait est la réponse
// elle-même. Seulement les questions encore ouvertes ; le reste est ignoré.
export async function fileAnswers(db, transcript) {
  const list = parseAnswerFile(transcript).filter((x) => x.ref.startsWith("Q-") && x.text.length <= 12000);
  if (!list.length) return [];
  const open = new Map((await rows(db, "SELECT id,ref FROM questions WHERE status='open'")).map((q) => [questionRef(q.ref), q.id]));
  const seen = new Set();
  return list.flatMap((x) => {
    const id = open.get(x.ref);
    if (!id || seen.has(id)) return [];
    seen.add(id);
    return [{ id, answer: x.text, quote: x.text }];
  });
}
// Même règle pour les questions (Q-<n>) : partagées par git, deux questions
// ouvertes en parallèle peuvent recevoir le même numéro.
export async function numberQuestions(db) {
  const todo = await rows(
    db,
    `SELECT q.id FROM questions q WHERE (q.ref IS NULL
    OR EXISTS(SELECT 1 FROM questions o WHERE o.ref=q.ref AND o.id<q.id))
    ORDER BY q.created,q.rowid`,
  );
  if (!todo.length) return 0;
  let { last } = await first(db, "SELECT COALESCE(MAX(ref),0) AS last FROM questions");
  await db.batch(todo.map((r) => sql(db, "UPDATE questions SET ref=? WHERE id=?", ++last, r.id)));
  return todo.length;
}
// Questions ouvertes d'une fiche classées sans suite en même temps qu'elle est
// décidée ou archivée : seulement si la nouvelle version (proposal) a bien été
// écrite. ids : celles que l'humain a choisies.
export function droppedQuestions(db, entry, ids, proposal) {
  if (ids === undefined) return [];
  requireThat(
    Array.isArray(ids) && ids.length <= 100 && ids.every((x) => typeof x === "string"),
    "drop_questions : liste d'identifiants de questions attendue.",
  );
  if (!ids.length) return [];
  return [
    sql(
      db,
      `UPDATE questions SET status='dropped',rev=rev+1 WHERE entry=? AND status='open'
      AND id IN (SELECT value FROM json_each(?)) AND EXISTS(SELECT 1 FROM entries WHERE id=? AND proposal=?)`,
      entry,
      JSON.stringify(ids),
      entry,
      proposal,
    ),
  ];
}
// Questions ouvertes. Origine (asked_by) : une partie prenante, ou « Agent »
// pour une question posée par un agent ; destinataire (asked_to) : une partie
// prenante. Vide : à définir. Une valeur retirée des paramètres reste acceptée
// sur la question qui la porte.
export const agentOrigin = "Agent";
export const questionRows = (db) =>
  rows(
    db,
    `SELECT q.*,s.title AS source_title,e.ref AS entry_ref FROM questions q LEFT JOIN sources s ON s.id=q.source
    LEFT JOIN entries e ON e.id=q.entry ORDER BY q.created,q.rowid`,
  );
// Fiche concernée par une question : son id ou son identifiant WIKI-<n> ; vide : aucune.
async function questionEntry(db, v) {
  if (v === undefined || v === null || v === "") return null;
  const key = str(v, "fiche", 250);
  const m = key.match(/^WIKI-(\d+)$/i);
  const e = await first(
    db,
    "SELECT e.id,p.archived_at FROM entries e JOIN proposals p ON p.id=e.proposal WHERE e.wiki=1 AND " +
      (m ? "e.ref=?" : "e.id=?"),
    m ? Number(m[1]) : key,
  );
  requireThat(e, "fiche « " + key + " » inconnue du wiki");
  requireThat(!e.archived_at, "fiche « " + key + " » archivée : elle n'est plus en vigueur");
  return e.id;
}
function questionFields(x, env, current = {}) {
  const set = settings(env);
  const keep = (list, value) => (value && !list.includes(value) ? [...list, value] : list);
  const body = x.body ?? current.body ?? "";
  requireThat(typeof body === "string" && body.length <= 4000, "Contexte trop long (4 000 caractères au plus).");
  const problems = [];
  const check = (f) => {
    try {
      return f();
    } catch (e) {
      if (!(e instanceof Problem)) throw e;
      problems.push(e.message);
    }
  };
  const fields = {
    title: check(() => str(x.title ?? current.title, "question", 500)),
    body: body.trim(),
    asked_by: check(() =>
      option(x.asked_by ?? current.asked_by ?? "", ["", agentOrigin, ...keep(set.stakeholders, current.asked_by)], "origine"),
    ),
    asked_to: check(() =>
      option(x.asked_to ?? current.asked_to ?? "", ["", ...keep(set.stakeholders, current.asked_to)], "destinataire"),
    ),
    priority: check(() =>
      option(x.priority ?? current.priority ?? "", ["", ...keep(set.priorities, current.priority)], "priorité"),
    ),
    tags: JSON.stringify(check(() => tagList(x.tags ?? current.tags)) ?? []),
  };
  requireThat(!problems.length, problems.join(" ; "));
  return fields;
}
// Questions ouvertes d'un coup ; une question déjà ouverte (même texte) n'est
// pas reposée. source/quote : la source d'où vient la question, si elle est connue.
export async function openQuestions(db, list, env, { origin, source = null, transcript = "" } = {}) {
  requireThat(Array.isArray(list) && list.length <= 100, "questions : liste attendue (100 au plus).");
  const errors = [],
    items = [];
  list.forEach((x, i) => {
    try {
      requireThat(x && typeof x === "object", "objet attendu");
      const fields = questionFields(
        { title: x.question ?? x.title, body: x.context ?? x.body, asked_to: x.asked_to, priority: x.priority, tags: x.tags, asked_by: origin ?? x.asked_by },
        env,
      );
      const quote = source && x.quote ? str(x.quote, "extrait") : "";
      requireThat(!quote || transcript.includes(quote), "extrait absent de la source");
      items.push({ ...fields, quote, fiche: x.fiche ?? x.entry });
    } catch (e) {
      if (!(e instanceof Problem)) throw e;
      errors.push("Question " + (i + 1) + " : " + e.message);
    }
  });
  for (const [i, q] of items.entries())
    try {
      q.entry = await questionEntry(db, q.fiche);
    } catch (e) {
      if (!(e instanceof Problem)) throw e;
      errors.push("Question " + (i + 1) + " : " + e.message);
    }
  requireThat(!errors.length, "Aucune question enregistrée :\n- " + errors.join("\n- "));
  const open = new Set(
    (await rows(db, "SELECT title FROM questions WHERE status='open'")).map((q) =>
      q.title.toLocaleLowerCase("fr"),
    ),
  );
  const opened = [],
    duplicates = [],
    batch = [];
  const time = now();
  for (const q of items) {
    const key = q.title.toLocaleLowerCase("fr");
    if (open.has(key)) {
      duplicates.push(q.title);
      continue;
    }
    open.add(key);
    const qid = id();
    opened.push(qid);
    batch.push(
      sql(
        db,
        `INSERT INTO questions(id,title,body,asked_by,asked_to,priority,tags,source,quote,created,entry,ref)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,(SELECT COALESCE(MAX(ref),0)+1 FROM questions))`,
        qid,
        q.title,
        q.body,
        q.asked_by,
        q.asked_to,
        q.priority,
        q.tags,
        source,
        q.quote,
        time,
        q.entry,
      ),
    );
  }
  if (batch.length) await db.batch(batch);
  return { opened, duplicates };
}
export async function openQuestion(db, b, env) {
  const r = await openQuestions(db, [{ ...b, question: b.title, context: b.body }], env, { origin: b.asked_by ?? "" });
  requireThat(r.opened.length, "Cette question est déjà ouverte.", 409);
  return { id: r.opened[0] };
}
async function openQuestionFor(db, qid) {
  const q = await first(db, "SELECT * FROM questions WHERE id=?", str(qid, "question", 250));
  requireThat(q, "Question introuvable.", 404);
  return q;
}
export async function updateQuestion(db, b, env) {
  const q = await openQuestionFor(db, b.id);
  const f = questionFields(b, env, q);
  // Fiche inchangée : gardée, même archivée depuis.
  const entry = b.entry === undefined || b.entry === q.entry ? q.entry : await questionEntry(db, b.entry);
  // Question reformulée : son hypothèse IA ne vaut plus.
  const rephrased = f.title !== q.title || f.body !== q.body;
  const [r] = await db.batch([
    sql(
      db,
      `UPDATE questions SET title=?,body=?,asked_by=?,asked_to=?,priority=?,tags=?,entry=?,rev=rev+1${
        rephrased ? ",ai_hypothesis=NULL,ai_at=NULL" : ""
      }
      WHERE id=? AND rev=? AND status='open'`,
    f.title,
    f.body,
    f.asked_by,
    f.asked_to,
    f.priority,
    f.tags,
      entry,
      q.id,
      b.rev,
    ),
    ...(rephrased ? [dropJob(db, "hypothesis", q.id)] : []),
  ]);
  requireThat(r.changes === 1, "La question a changé ou n'est plus ouverte. Recharge les données.", 409);
  return { id: q.id };
}
// Réponse : la question est close, et la réponse devient une source dont le
// runner propose des cartes à arbitrer.
export async function answerQuestion(db, b, env) {
  const q = await openQuestionFor(db, b.id);
  requireThat(q.status === "open" && q.rev === b.rev, "La question a changé ou n'est plus ouverte. Recharge les données.", 409);
  const answer = str(b.answer, "réponse", 12000);
  const time = now(),
    source = id(),
    job = id();
  // Fiche concernée : la réponse peut permettre de la décider ou de la réviser.
  const fiche =
    q.entry &&
    (await first(db, "SELECT e.id,e.ref,p.title FROM entries e JOIN proposals p ON p.id=e.proposal WHERE e.id=?", q.entry));
  const transcript =
    [
      "Question " + questionRef(q.ref) + " : " + q.title,
      q.body ? "Contexte : " + q.body : "",
      fiche ? "Fiche concernée : " + (wikiRef(fiche.ref) || fiche.id) + " – " + fiche.title : "",
      "Posée par : " + (q.asked_by || "—") + " · Pour : " + (q.asked_to || "—"),
    ]
      .filter(Boolean)
      .join("\n") +
    "\n\nRéponse : " +
    answer;
  const title = ("Réponse à " + questionRef(q.ref) + " – " + q.title).slice(0, 250);
  // La source d'abord (la question y renvoie), seulement si la question est
  // toujours ouverte à cette révision.
  const [, closed] = await db.batch([
    sql(
      db,
      `INSERT INTO sources(id,title,transcript,url,created,fingerprint,kind,sharing)
      SELECT ?,?,?,'',?,?,'','local' WHERE EXISTS(SELECT 1 FROM questions WHERE id=? AND rev=? AND status='open')`,
      source,
      title,
      transcript,
      time,
      "question:" + q.id + ":" + time,
      q.id,
      b.rev,
    ),
    sql(
      db,
      `UPDATE questions SET status='answered',answer=?,answered_at=?,answer_source=?,rev=rev+1,
      proposed_answer='',proposed_quote='',proposed_source=NULL,proposed_at=NULL
      WHERE id=? AND rev=? AND status='open' AND EXISTS(SELECT 1 FROM sources WHERE id=?)`,
      answer,
      time,
      source,
      q.id,
      b.rev,
      source,
    ),
    sql(
      db,
      `INSERT INTO source_jobs(id,title,kind,key_document,propose,file_type,source,requested)
      SELECT ?,?,'',0,1,'text',?,? WHERE EXISTS(SELECT 1 FROM questions WHERE id=? AND answer_source=?)`,
      job,
      title,
      source,
      time,
      q.id,
      source,
    ),
  ]);
  requireThat(closed.changes === 1, "La question a changé ou n'est plus ouverte. Recharge les données.", 409);
  return { id: q.id, source, job };
}
// Réponse trouvée dans une source : confirmée, elle clôt la question avec
// cette source, déjà analysée (aucun nouveau travail) ; écartée, la question
// reste ouverte. b.source : la source de la réponse affichée, pour ne pas
// trancher une réponse remplacée entre-temps.
export async function settleProposedAnswer(db, b) {
  const q = await openQuestionFor(db, b.id);
  const source = str(b.source, "source", 250);
  requireThat(q.status === "open" && q.proposed_source === source, "Réponse proposée remplacée ou déjà traitée. Recharge les données.", 409);
  const confirm = b.confirm === true;
  const r = await sql(
    db,
    `UPDATE questions SET ${confirm ? "status='answered',answer=proposed_answer,answered_at=?,answer_source=proposed_source,rev=rev+1," : ""}
    proposed_answer='',proposed_quote='',proposed_source=NULL,proposed_at=NULL
    WHERE id=? AND status='open' AND proposed_source=?`,
    ...(confirm ? [now()] : []),
    q.id,
    source,
  ).run();
  requireThat(r.changes === 1, "Réponse proposée remplacée ou déjà traitée. Recharge les données.", 409);
  return { id: q.id, status: confirm ? "answered" : "open" };
}
// Tags d'une question, quel que soit son état : ils ne changent pas ce qu'elle demande.
export async function setQuestionTags(db, b) {
  const q = await openQuestionFor(db, b.id);
  const tags = JSON.stringify(tagList(b.tags));
  const r = await sql(db, "UPDATE questions SET tags=?,rev=rev+1 WHERE id=? AND rev=?", tags, q.id, b.rev).run();
  requireThat(r.changes === 1, "La question a changé. Recharge les données.", 409);
  return { id: q.id };
}
// Question classée sans suite, ou rouverte.
export async function setQuestionStatus(db, b) {
  const q = await openQuestionFor(db, b.id);
  const to = option(b.status, ["open", "dropped"], "statut");
  requireThat(to === "dropped" ? q.status === "open" : q.status === "dropped", "Question déjà traitée.", 409);
  const r = await sql(
    db,
    "UPDATE questions SET status=?,rev=rev+1 WHERE id=? AND rev=?",
    to,
    q.id,
    b.rev,
  ).run();
  requireThat(r.changes === 1, "La question a changé. Recharge les données.", 409);
  return { id: q.id, status: to };
}
// Suppression d'une question classée sans suite. Son fichier quitte
// docs/arbitr à la synchronisation (deletions).
export async function deleteQuestion(db, b) {
  const q = await openQuestionFor(db, b.id);
  requireThat(q.status === "dropped", "Seule une question classée sans suite se supprime.", 409);
  const result = await db.batch([
    sql(db, "DELETE FROM questions WHERE id=? AND rev=? AND status='dropped'", q.id, b.rev),
    sql(db, "INSERT INTO deletions(id,kind,at) SELECT ?,'question',? WHERE NOT EXISTS(SELECT 1 FROM questions WHERE id=?)", q.id, now(), q.id),
  ]);
  requireThat(result[0].changes === 1, "La question a changé. Recharge les données.", 409);
  return { id: q.id, deleted: true };
}
// Outils MCP des agents : définition et appel (db, arguments, env).
export const tools = [
  {
    name: "open_questions",
    description:
      "Ouvrir des questions pour éclaircir des points du projet : elles vont directement dans la section Questions d'arbitr, avec l'origine « Agent ». Une question déjà ouverte (même texte) n'est pas reposée. 100 questions au plus par appel ; question de 500 caractères au plus, contexte de 4 000 au plus. Une question refusée fait refuser tout le lot, avec chaque question fautive nommée.",
    inputSchema: {
      type: "object",
      properties: {
        questions: {
          type: "array",
          maxItems: 100,
          items: {
            type: "object",
            properties: {
              question: { type: "string", maxLength: 500, description: "La question, autonome et précise, en une phrase." },
              context: { type: "string", maxLength: 4000, description: "Pourquoi elle se pose : ce qui manque ou se contredit, avec les fiches ou sources concernées." },
              asked_to: { type: "string", description: "À qui la poser : une partie prenante du projet ; vide si on ne sait pas." },
              priority: { type: "string", description: "Priorité, seulement si elle est évidente." },
              tags: {
                type: "array",
                items: { type: "string" },
                description:
                  "Thèmes de la question, comme ceux des cartes : 1 à 3 en général, 10 au plus, courts et en minuscules. Réutilise un tag du wiki quand il convient.",
              },
              fiche: {
                type: "string",
                description:
                  "Fiche du wiki que la question permettra de décider ou de préciser : son identifiant WIKI-<n> ou son id (read_wiki) ; vide si aucune.",
              },
            },
            required: ["question", "context"],
          },
        },
      },
      required: ["questions"],
    },
    adapt(schema, env, tags = []) {
      const set = settings(env);
      const q = schema.properties.questions.items.properties;
      q.tags.description += tags.length
        ? " Tags déjà utilisés : " + tags.slice(0, 100).map((t) => "« " + t + " »").join(", ") + "."
        : " Aucun tag pour l'instant.";
      q.priority.enum = ["", ...set.priorities];
      if (set.stakeholders.length) q.asked_to.enum = ["", ...set.stakeholders];
      else q.asked_to.description += " Aucune partie prenante n'est paramétrée : laisser vide.";
    },
    run: async (db, a, env) => {
      return openQuestions(db, a.questions, env, { origin: agentOrigin });
    },
  },
  {
    name: "list_questions",
    description:
      "Lister les questions ouvertes du projet, et les questions répondues avec leur réponse. Consulter avant d'en ouvrir de nouvelles.",
    inputSchema: { type: "object", properties: {}, required: [] },
    run: async (db, a) => {
      return (await questionRows(db))
        .filter((q) => q.status !== "dropped")
        .map((q) => ({
          id: q.id,
          ref: questionRef(q.ref),
          question: q.title,
          context: q.body,
          asked_by: q.asked_by,
          asked_to: q.asked_to,
          priority: q.priority,
          tags: JSON.parse(q.tags || "[]"),
          status: q.status === "open" ? "ouverte" : "répondue",
          answer: q.answer || undefined,
          // Réponse trouvée dans une source, en attente de confirmation humaine.
          proposed_answer: (q.status === "open" && q.proposed_answer) || undefined,
          source: q.source_title || undefined,
          fiche: q.entry ? wikiRef(q.entry_ref) || q.entry : undefined,
        }));
    },
  },
];
// Routes POST de l'interface : (db, corps, env).
export const routes = {
  "/api/questions/open": openQuestion,
  "/api/questions/update": updateQuestion,
  "/api/questions/answer": answerQuestion,
  "/api/questions/proposed": settleProposedAnswer,
  "/api/questions/status": setQuestionStatus,
  "/api/questions/delete": deleteQuestion,
  "/api/questions/tags": setQuestionTags,
};
