// Synchronisation avec les fichiers du dépôt (docs/arbitr), appliquée par cli/wiki-files.mjs.
import { decided, maturities, scopes, typeProps, undecided } from "../shared/model.js";
import { commentText } from "./comments.js";
import { first, id, now, option, Problem, project, requireThat, rows, sql, str } from "./core.js";
import { numberEntries, revision } from "./fiches.js";
import { cardType, tagList } from "./properties.js";
import { numberQuestions } from "./questions.js";

// Synchronisation avec les fiches Markdown du dépôt. Le serveur local lit et
// écrit les fichiers ; ces opérations tiennent la base à jour.
export async function repoState(db, p) {
  await project(db, p);
  const entries = await rows(
    db,
    `SELECT e.id,e.rev AS revision,e.ref,e.wiki,e.synced_rev,e.external_ticket,p.title,p.body,p.category,p.maturity,p.priority,
    p.stakeholders,p.tags,p.scope,p.delivery,p.quote,p.archived_at,p.archive_reason,s.title AS source_title,s.url AS source_url
    FROM entries e JOIN proposals p ON p.id=e.proposal JOIN sources s ON s.id=p.source WHERE e.project=?`,
    p,
  );
  const edits = await rows(
    db,
    `SELECT id,status,target,base_rev,title,body,category,maturity,priority,stakeholders,tags,scope,delivery,quote,
    archived_at,archive_reason
    FROM proposals WHERE project=? AND origin='repo' AND target IS NOT NULL AND status<>'approved'`,
    p,
  );
  // Fil de chaque fiche, écrit à la suite de son fichier.
  const threads = new Map();
  for (const c of await rows(
    db,
    "SELECT id,entry,rev,author,agent,body,created FROM comments WHERE project=? AND entry IS NOT NULL ORDER BY created,rowid",
    p,
  ))
    threads.set(c.entry, [...(threads.get(c.entry) ?? []), { id: c.id, rev: c.rev, author: c.author, agent: !!c.agent, body: c.body, created: c.created }]);
  // Questions, écrites chacune dans un fichier : ce qui est partagé (pas
  // l'hypothèse IA ni la réponse proposée, travail local).
  const questions = await rows(
    db,
    `SELECT q.id,q.ref,q.rev AS revision,q.synced_rev,q.title,q.body,q.asked_by,q.asked_to,q.priority,q.status,q.answer,
    q.created,q.answered_at,q.quote,q.entry,e.ref AS entry_ref,ep.title AS entry_title,s.title AS source_title,s.url AS source_url
    FROM questions q LEFT JOIN sources s ON s.id=q.source LEFT JOIN entries e ON e.id=q.entry
    LEFT JOIN proposals ep ON ep.id=e.proposal WHERE q.project=? ORDER BY q.created,q.rowid`,
    p,
  );
  return { entries: entries.map((e) => ({ ...e, comments: threads.get(e.id) ?? [] })), edits, questions };
}
// Fiche lue dans le dépôt, qui fait foi : les valeurs paramétrables
// (priorité, livraison, parties prenantes) ne sont pas recoupées avec les
// paramètres. Une propriété absente du fichier garde la valeur de la base.
function ficheFields(f, current = {}) {
  const label = (v, what) => {
    requireThat(typeof v === "string" && v.length <= 60, "Champ incorrect : " + what);
    return v.trim();
  };
  const category = cardType(f.category);
  const applies = typeProps[category];
  // Propriété absente du fichier (ou type changé) : celle de la base, sinon la valeur par défaut.
  const pick = (k, fallback) => f[k] || current[k] || fallback;
  const scope = applies.includes("scope") ? option(pick("scope", scopes[0]), scopes, "périmètre") : "";
  const parties = f.stakeholders ?? (current.stakeholders ? JSON.parse(current.stakeholders) : []);
  requireThat(Array.isArray(parties), "Champ incorrect : parties prenantes");
  return {
    title: str(f.title, "titre", 250),
    body: str(f.body, "contenu"),
    category,
    maturity: applies.includes("maturity")
      ? option(pick("maturity", decided), maturities, "maturité")
      : "",
    priority: applies.includes("priority") ? label(f.priority ?? current.priority ?? "", "priorité") : "",
    stakeholders: applies.includes("stakeholders")
      ? JSON.stringify([...new Set(parties.map((v) => label(v, "partie prenante")))])
      : "[]",
    scope,
    delivery: scope === "Inclus" ? label(f.delivery ?? current.delivery ?? undecided, "livraison") || undecided : undecided,
    // Absents du fichier : aucun tag (la ligne n'est écrite que s'il y en a).
    tags: JSON.stringify(tagList(f.tags ?? current.tags, false)),
    quote: typeof f.quote === "string" ? f.quote : "",
    // Archivage : seul le fichier en décide (absent : fiche en vigueur).
    archived_at: f.archived_at ? str(f.archived_at, "date d'archivage", 40) : null,
    archive_reason: f.archived_at && typeof f.archive_reason === "string" ? f.archive_reason.trim() : "",
  };
}
const ficheColumns =
  "title,body,category,maturity,priority,stakeholders,tags,scope,delivery,quote,archived_at,archive_reason";
const fichePlaceholders = ficheColumns.replace(/[a-z_]+/g, "?");
const ficheValues = (fields) => ficheColumns.split(",").map((k) => fields[k]);
async function repoSource(db, p, f) {
  const title = str(f.source, "source", 250);
  const found = await first(
    db,
    "SELECT id FROM sources WHERE project=? AND title=? ORDER BY rowid LIMIT 1",
    p,
    title,
  );
  if (found) return found.id;
  const key = id();
  await sql(
    db,
    "INSERT INTO sources(id,project,title,transcript,url,created,fingerprint) VALUES(?,?,?,?,?,?,?)",
    key,
    p,
    title,
    f.quote || "",
    f.url || "",
    now(),
    "repo:" + key,
  ).run();
  return key;
}
function repoTicket(t) {
  requireThat(t && typeof t === "object", "Ticket incorrect.");
  return JSON.stringify({
    tool: str(t.tool, "outil du ticket", 160),
    ref: str(t.ref, "référence du ticket", 400),
    url: typeof t.url === "string" ? t.url.slice(0, 2000) : "",
    at: str(t.at, "date du ticket", 40),
  });
}
const setRepoTicket = (db, p, entry, ticket) =>
  sql(
    db,
    `UPDATE entries SET external_ticket=? WHERE id=? AND project=?
    AND (external_ticket IS NULL OR json_extract(external_ticket,'$.at') < ?)`,
    ticket,
    entry,
    p,
    JSON.parse(ticket).at,
  ).run();
// « WIKI-12 » (ou 12) lu dans une fiche du dépôt ; null s'il manque.
function repoRef(v) {
  if (v == null || v === "") return null;
  const m = String(v).match(/^(?:WIKI-)?(\d{1,9})$/i);
  requireThat(m && +m[1] > 0, "Identifiant de fiche incorrect : " + v);
  return +m[1];
}
// Question lue dans un fichier du dépôt, qui fait foi : les valeurs
// paramétrables (origine, destinataire, priorité) ne sont pas recoupées avec
// les paramètres.
const questionStatuses = { ouverte: "open", "répondue": "answered", "sans suite": "dropped" };
function questionFile(f) {
  requireThat(f && typeof f === "object", "Question incorrecte.");
  const label = (v, what) => {
    requireThat(v == null || (typeof v === "string" && v.length <= 80), "Champ incorrect : " + what);
    return (v ?? "").trim();
  };
  const text = (v, what, max) => {
    requireThat(v == null || (typeof v === "string" && v.length <= max), "Champ incorrect : " + what);
    return (v ?? "").trim();
  };
  const ref = f.ref == null ? null : Number(f.ref);
  requireThat(ref === null || (Number.isInteger(ref) && ref > 0), "Identifiant de question incorrect.");
  requireThat(Number.isInteger(f.revision) && f.revision > 0, "Révision de question incorrecte.");
  const status = questionStatuses[f.status];
  requireThat(status, "Statut de question inconnu : " + String(f.status).slice(0, 40));
  return {
    id: str(f.id, "question", 100),
    ref,
    revision: f.revision,
    title: str(f.title, "question", 500),
    body: text(f.body, "contexte", 4000),
    asked_by: label(f.asked_by, "origine"),
    asked_to: label(f.asked_to, "destinataire"),
    priority: label(f.priority, "priorité"),
    status,
    answer: status === "answered" ? str(f.answer, "réponse", 12000) : "",
    answered_at: status === "answered" ? text(f.answered_at, "date de réponse", 40) || now() : null,
    created: text(f.created, "date", 40) || now(),
    entry: f.entry ? str(f.entry, "fiche", 250) : null,
    source: f.source ? str(f.source, "source", 250) : "",
    url: text(f.url, "lien", 2000),
    quote: text(f.quote, "extrait", 10000),
  };
}
const repoOps = {
  // Numéro de la fiche changé dans le dépôt (doublon renuméroté sur un autre poste).
  async ref(db, p, o) {
    await sql(db, "UPDATE entries SET ref=? WHERE id=? AND project=?", repoRef(o.ref), str(o.id, "fiche", 250), p).run();
  },
  async ticket(db, p, o) {
    await setRepoTicket(db, p, str(o.id, "fiche", 250), repoTicket(o.ticket));
  },
  async synced(db, p, o) {
    await sql(db, "UPDATE entries SET synced_rev=? WHERE id=? AND project=?", o.rev, o.id, p).run();
  },
  async unpublish(db, p, o) {
    await sql(db, "UPDATE entries SET wiki=0 WHERE id=? AND project=?", o.id, p).run();
  },
  // La fiche du dépôt devient la version publiée, telle qu'elle a été arbitrée ailleurs.
  async adopt(db, p, o) {
    const f = o.fiche,
      current = await first(
        db,
        "SELECT pr.* FROM entries e JOIN proposals pr ON pr.id=e.proposal WHERE e.id=? AND e.project=?",
        f.id,
        p,
      ),
      fields = ficheFields(f, current || {}),
      rev = f.revision,
      time = now();
    requireThat(Number.isInteger(rev) && rev > 0, "Révision invalide.");
    const source = await repoSource(db, p, f),
      proposal = id();
    await sql(
      db,
      `INSERT INTO proposals(id,project,source,${ficheColumns},status,target,base_rev,created,decided_at,origin)
      VALUES(?,?,?,${fichePlaceholders},'approved',?,?,?,?,'repo')`,
      proposal,
      p,
      source,
      ...ficheValues(fields),
      f.id,
      rev,
      time,
      time,
    ).run();
    // Numéro porté par le fichier : il fait foi (un doublon est renuméroté ensuite).
    const ref = repoRef(f.ref);
    const updated = await sql(
      db,
      "UPDATE entries SET proposal=?,rev=?,wiki=1,synced_rev=?,ref=COALESCE(?,ref) WHERE id=? AND project=?",
      proposal,
      rev,
      rev,
      ref,
      f.id,
      p,
    ).run();
    if (!updated.changes)
      await sql(
        db,
        "INSERT INTO entries(id,project,proposal,rev,wiki,synced_rev,ref) VALUES(?,?,?,?,1,?,?)",
        f.id,
        p,
        proposal,
        rev,
        rev,
        ref,
      ).run();
    await revision(db, p, proposal, "repo", time).run();
    if (f.ticket) await setRepoTicket(db, p, f.id, repoTicket(f.ticket));
  },
  // Une retouche à la main devient une carte à trancher sur la fiche publiée.
  async propose(db, p, o) {
    const f = o.fiche;
    const entry = await first(
      db,
      "SELECT e.rev,pr.* FROM entries e JOIN proposals pr ON pr.id=e.proposal WHERE e.id=? AND e.project=?",
      f.id,
      p,
    );
    requireThat(entry, "Fiche inconnue.", 404);
    const fields = ficheFields(f, entry);
    const open = await first(
      db,
      "SELECT id FROM proposals WHERE project=? AND origin='repo' AND target=? AND status='pending'",
      p,
      f.id,
    );
    if (open) {
      await sql(
        db,
        `UPDATE proposals SET ${ficheColumns.replaceAll(",", "=?,")}=?,base_rev=?,rev=rev+1
        WHERE id=?`,
        ...ficheValues(fields),
        entry.rev,
        open.id,
      ).run();
      return;
    }
    await sql(
      db,
      `INSERT INTO proposals(id,project,source,${ficheColumns},status,target,base_rev,created,origin)
      VALUES(?,?,?,${fichePlaceholders},'pending',?,?,?,'repo')`,
      id(),
      p,
      entry.source,
      ...ficheValues(fields),
      f.id,
      entry.rev,
      now(),
    ).run();
  },
  // Commentaires lus dans le fichier d'une fiche (écrits sur un autre poste,
  // reçus par git) : le fichier fait foi pour chacun.
  async comments(db, p, o) {
    const entry = str(o.id, "fiche", 250);
    requireThat(await first(db, "SELECT 1 AS ok FROM entries WHERE id=? AND project=?", entry, p), "Fiche inconnue.", 404);
    requireThat(Array.isArray(o.comments), "Commentaires attendus.");
    for (const c of o.comments) {
      requireThat(c && typeof c.id === "string" && /^[\w-]{1,100}$/.test(c.id), "Identifiant de commentaire incorrect.");
      requireThat(c.rev == null || (Number.isInteger(c.rev) && c.rev > 0), "Révision de commentaire incorrecte.");
      const author = typeof c.author === "string" ? c.author.trim().slice(0, 80) : "",
        created = typeof c.created === "string" ? c.created.slice(0, 40) : "";
      await sql(
        db,
        `INSERT INTO comments(id,project,entry,proposal,rev,author,agent,body,created) VALUES(?,?,?,NULL,?,?,?,?,?)
        ON CONFLICT(id) DO UPDATE SET entry=excluded.entry,rev=excluded.rev,author=excluded.author,
        agent=excluded.agent,body=excluded.body,created=excluded.created WHERE comments.project=excluded.project`,
        c.id,
        p,
        entry,
        c.rev ?? null,
        author,
        c.agent ? 1 : 0,
        commentText(c.body),
        created,
      ).run();
    }
  },
  // Question lue dans le dépôt (reçue par git ou retouchée à la main) : elle
  // fait foi, sans arbitrage. Ce qui reste local (hypothèse IA, réponse
  // proposée, source de la réponse) est gardé tant qu'il a encore un objet.
  async question(db, p, o) {
    const f = questionFile(o.question);
    const entry = f.entry && (await first(db, "SELECT id FROM entries WHERE id=? AND project=?", f.entry, p));
    const source = f.source ? await repoSource(db, p, { source: f.source, quote: f.quote, url: f.url }) : null;
    await sql(
      db,
      `INSERT INTO questions(id,project,title,body,asked_by,asked_to,priority,source,quote,created,rev,synced_rev,status,
      answer,answered_at,entry,ref) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET title=excluded.title,body=excluded.body,asked_by=excluded.asked_by,
      asked_to=excluded.asked_to,priority=excluded.priority,source=excluded.source,quote=excluded.quote,
      created=excluded.created,rev=excluded.rev,synced_rev=excluded.synced_rev,status=excluded.status,
      answer=excluded.answer,answered_at=excluded.answered_at,entry=excluded.entry,ref=COALESCE(excluded.ref,questions.ref),
      answer_source=CASE WHEN excluded.status='answered' AND questions.status='answered' THEN questions.answer_source END,
      proposed_answer=CASE WHEN excluded.status='open' THEN questions.proposed_answer ELSE '' END,
      proposed_quote=CASE WHEN excluded.status='open' THEN questions.proposed_quote ELSE '' END,
      proposed_source=CASE WHEN excluded.status='open' THEN questions.proposed_source END,
      proposed_at=CASE WHEN excluded.status='open' THEN questions.proposed_at END,
      ai_hypothesis=CASE WHEN excluded.title=questions.title AND excluded.body=questions.body THEN questions.ai_hypothesis END,
      ai_requested=CASE WHEN excluded.title=questions.title AND excluded.body=questions.body THEN questions.ai_requested END,
      ai_at=CASE WHEN excluded.title=questions.title AND excluded.body=questions.body THEN questions.ai_at END,
      ai_error=CASE WHEN excluded.title=questions.title AND excluded.body=questions.body THEN questions.ai_error END
      WHERE questions.project=excluded.project`,
      f.id,
      p,
      f.title,
      f.body,
      f.asked_by,
      f.asked_to,
      f.priority,
      source,
      f.quote,
      f.created,
      f.revision,
      f.revision,
      f.status,
      f.answer,
      f.answered_at,
      entry?.id ?? null,
      f.ref,
    ).run();
  },
  async "question-synced"(db, p, o) {
    await sql(db, "UPDATE questions SET synced_rev=? WHERE id=? AND project=?", o.rev, str(o.id, "question", 250), p).run();
  },
  // Question absente du dépôt (changement de branche, fichier supprimé) après
  // y avoir été écrite : elle n'existe plus.
  async "question-removed"(db, p, o) {
    await sql(db, "DELETE FROM questions WHERE id=? AND project=? AND synced_rev IS NOT NULL", str(o.id, "question", 250), p).run();
  },
  // Retouche refusée : le fichier a repris la version publiée. La carte reste
  // dans l'historique mais ne correspond plus au dépôt.
  async reverted(db, p, o) {
    await sql(
      db,
      "UPDATE proposals SET origin='repo-reverted' WHERE id=? AND project=? AND origin='repo' AND status='rejected'",
      o.proposal,
      p,
    ).run();
  },
  // La retouche a été défaite dans le dépôt : la carte, jamais tranchée, quitte
  // l'arbitrage ; elle reste écartée, avec ses commentaires.
  async cancel(db, p, o) {
    await sql(
      db,
      `UPDATE proposals SET status='rejected',origin='repo-cancelled',decided_at=?,rev=rev+1
      WHERE id=? AND project=? AND origin='repo' AND status='pending'`,
      now(),
      o.proposal,
      p,
    ).run();
  },
};
export async function repoApply(db, p, ops) {
  await project(db, p);
  requireThat(Array.isArray(ops), "Opérations attendues.");
  const errors = [];
  for (const o of ops) {
    try {
      requireThat(Object.hasOwn(repoOps, o?.op), "Opération inconnue.");
      await repoOps[o.op](db, p, o);
    } catch (e) {
      if (!(e instanceof Problem)) throw e;
      errors.push({ op: o?.op, id: o?.id || o?.fiche?.id || o?.question?.id, error: e.message });
    }
  }
  return { errors, renumbered: (await numberEntries(db, p)) + (await numberQuestions(db, p)) };
}
// Routes POST de l'interface : (db, projet, corps, env).
export const routes = {
  "/api/repo/apply": (db, p, b) => repoApply(db, p, b.ops),
};
// Routes GET de l'interface : (db, projet, url, env).
export const reads = {
  "/api/repo/state": (db, p) => repoState(db, p),
};
