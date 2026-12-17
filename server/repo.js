// Synchronisation avec les fichiers du dépôt (docs/arbitr), appliquée par cli/wiki-files.mjs.
import { bodyMax, decided, evolution, included, maturities, newerAnalysis, scopes, typeProps, undecided, unspecified } from "../shared/model.js";
import { sharedAiReview } from "./ai.js";
import { codeStatuses } from "./checks.js";
import { commentText } from "./comments.js";
import { first, id, now, option, Problem, requireThat, rows, sql, str } from "./core.js";
import { numberEntries, revision } from "./fiches.js";
import { cardType, tagList } from "./properties.js";
import { maxImportBytes } from "./import-limits.js";
import { numberQuestions } from "./questions.js";
import { sharedText, storeText } from "./sources.js";

// Synchronisation avec les fiches Markdown du dépôt. Le serveur local lit et
// écrit les fichiers ; ces opérations tiennent la base à jour.
export async function repoState(db) {
  const entries = await rows(
    db,
    `SELECT e.id,e.rev AS revision,e.ref,e.wiki,e.synced_rev,e.external_ticket,p.status,p.title,p.body,p.category,p.maturity,p.priority,
    p.stakeholders,p.tags,p.scope,p.delivery,p.milestone,p.quote,p.archived_at,p.archive_reason,s.title AS source_title,s.url AS source_url,
    p.source AS source_id,p.code_status,p.code_comment,p.checked_at,p.code_rev,p.ai_review,p.ai_at,p.ai_rev
    FROM entries e JOIN proposals p ON p.id=e.proposal JOIN sources s ON s.id=p.source`,
  );
  const edits = await rows(
    db,
    `SELECT id,status,target,base_rev,title,body,category,maturity,priority,stakeholders,tags,scope,delivery,milestone,quote,
    archived_at,archive_reason
    FROM proposals WHERE origin='repo' AND target IS NOT NULL AND status<>'approved'`,
  );
  // Fil de chaque fiche, écrit à la suite de son fichier.
  const threads = new Map();
  for (const c of await rows(
    db,
    "SELECT id,entry,rev,author,agent,body,created FROM comments WHERE entry IS NOT NULL ORDER BY created,rowid",
  ))
    threads.set(c.entry, [...(threads.get(c.entry) ?? []), { id: c.id, rev: c.rev, author: c.author, agent: !!c.agent, body: c.body, created: c.created }]);
  // Questions, écrites chacune dans un fichier : ce qui est partagé (pas
  // l'hypothèse IA ni la réponse proposée, travail local).
  const questions = await rows(
    db,
    `SELECT q.id,q.ref,q.rev AS revision,q.synced_rev,q.title,q.body,q.asked_by,q.asked_to,q.priority,q.tags,q.status,q.answer,
    q.created,q.answered_at,q.quote,q.entry,e.ref AS entry_ref,ep.title AS entry_title,s.title AS source_title,s.url AS source_url,
    q.source AS source_id FROM questions q LEFT JOIN sources s ON s.id=q.source LEFT JOIN entries e ON e.id=q.entry
    LEFT JOIN proposals ep ON ep.id=e.proposal ORDER BY q.created,q.rowid`,
  );
  // Commentaires revenus à une carte (décision annulée) : ceux du fichier ne
  // rejoignent plus la fiche.
  const held = (await rows(db, "SELECT id FROM comments WHERE entry IS NULL")).map((c) => c.id);
  // Fiches et questions supprimées ici : leur fichier, s'il reste, est retiré.
  const deleted = (await rows(db, "SELECT id FROM deletions")).map((r) => r.id);
  // Sources, avec le texte écrit dans le dépôt (aucun pour une source locale).
  const sources = [];
  for (const s of await rows(
    db,
    `SELECT id,title,transcript,url,created,fingerprint,key_document,kind,sharing,received,rev AS revision,synced_rev,author,analyzed_at
    FROM sources ORDER BY rowid`,
  )) {
    const { transcript, ...rest } = s;
    sources.push({ ...rest, key_document: !!s.key_document, text: s.sharing === "local" ? "" : await sharedText(db, s) });
  }
  return { entries: entries.map((e) => ({ ...e, comments: threads.get(e.id) ?? [] })), edits, questions, sources, held, deleted };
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
  const scope = applies.includes("scope") ? option(pick("scope", evolution), scopes, "périmètre") : "";
  const parties = f.stakeholders ?? (current.stakeholders ? JSON.parse(current.stakeholders) : []);
  requireThat(Array.isArray(parties), "Champ incorrect : parties prenantes");
  return {
    title: str(f.title, "titre", 250),
    body: str(f.body, "contenu", bodyMax),
    category,
    maturity: applies.includes("maturity")
      ? option(pick("maturity", decided), maturities, "maturité")
      : "",
    priority: applies.includes("priority") ? label(f.priority ?? current.priority ?? "", "priorité") : "",
    stakeholders: applies.includes("stakeholders")
      ? JSON.stringify([...new Set(parties.map((v) => label(v, "partie prenante")))])
      : "[]",
    scope,
    delivery: scope === included ? label(f.delivery ?? current.delivery ?? undecided, "livraison") || undecided : undecided,
    milestone:
      scope === evolution ? label(f.milestone ?? current.milestone ?? unspecified, "jalon") || unspecified : unspecified,
    // Absents du fichier : aucun tag (la ligne n'est écrite que s'il y en a).
    tags: JSON.stringify(tagList(f.tags ?? current.tags, false)),
    quote: typeof f.quote === "string" ? f.quote : "",
    // Archivage : seul le fichier en décide (absent : fiche en vigueur).
    archived_at: f.archived_at ? str(f.archived_at, "date d'archivage", 40) : null,
    archive_reason: f.archived_at && typeof f.archive_reason === "string" ? f.archive_reason.trim() : "",
  };
}
const ficheColumns =
  "title,body,category,maturity,priority,stakeholders,tags,scope,delivery,milestone,quote,archived_at,archive_reason";
const fichePlaceholders = ficheColumns.replace(/[a-z_]+/g, "?");
const ficheValues = (fields) => ficheColumns.split(",").map((k) => fields[k]);
// Source d'une fiche ou d'une question lue dans le dépôt : par son id, sinon
// (fichier écrit à la main) par son titre. Inconnue ici (locale sur un autre
// poste, ou pas encore lue) : créée avec la seule citation, sous son id ;
// son fichier, s'il arrive, la complète.
async function repoSource(db, f) {
  const title = str(f.source, "source", 250),
    known = f.source_id ? str(f.source_id, "source", 250) : null;
  const found = await first(
    db,
    known ? "SELECT id FROM sources WHERE id=?" : "SELECT id FROM sources WHERE title=? ORDER BY rowid LIMIT 1",
    known ?? title,
  );
  if (found) return found.id;
  const key = known ?? id();
  await sql(
    db,
    `INSERT INTO sources(id,title,transcript,url,created,fingerprint,sharing,received,synced_rev)
    VALUES(?,?,?,?,?,?,'local','quote',NULL)`,
    key,
    title,
    f.quote || "",
    f.url || "",
    now(),
    "repo:" + key,
  ).run();
  return key;
}
// Source lue dans un fichier du dépôt (sources/).
const receivedSharings = ["full", "excerpts"];
function sourceFile(f) {
  requireThat(f && typeof f === "object", "Source incorrecte.");
  const text = (v, what, max) => {
    requireThat(v == null || (typeof v === "string" && v.length <= max), "Champ incorrect : " + what);
    return (v ?? "").trim();
  };
  requireThat(Number.isInteger(f.revision) && f.revision > 0, "Révision de source incorrecte.");
  requireThat(typeof f.text === "string" && f.text.length <= maxImportBytes, "Texte de la source incorrect.");
  return {
    id: str(f.id, "source", 250),
    revision: f.revision,
    title: str(f.title, "titre de la source", 250),
    sharing: option(f.sharing, receivedSharings, "partage de la source"),
    kind: text(f.kind, "catégorie", 80),
    key_document: f.key_document === true,
    url: text(f.url, "lien", 2000),
    created: text(f.created, "date", 40) || now(),
    author: text(f.author, "déposée par", 80),
    analyzed_at: text(f.analyzed_at, "date d'analyse", 40) || null,
    fingerprint: text(f.fingerprint, "empreinte", 200),
    text: f.text,
  };
}
function repoTicket(t) {
  requireThat(t && typeof t === "object", "Ticket incorrect.");
  // Ticket retiré de la fiche : le retrait, daté, l'emporte s'il est plus récent.
  if (t.removed) return JSON.stringify({ removed: true, at: str(t.at, "date du retrait", 40) });
  return JSON.stringify({
    tool: str(t.tool, "outil du ticket", 160),
    ref: str(t.ref, "référence du ticket", 400),
    url: typeof t.url === "string" ? t.url.slice(0, 2000) : "",
    at: str(t.at, "date du ticket", 40),
  });
}
const setRepoTicket = (db, entry, ticket) =>
  sql(
    db,
    `UPDATE entries SET external_ticket=? WHERE id=?
    AND (external_ticket IS NULL OR json_extract(external_ticket,'$.at') < ?)`,
    ticket,
    entry,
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
    tags: JSON.stringify(tagList(f.tags, false)),
    status,
    answer: status === "answered" ? str(f.answer, "réponse", 12000) : "",
    answered_at: status === "answered" ? text(f.answered_at, "date de réponse", 40) || now() : null,
    created: text(f.created, "date", 40) || now(),
    entry: f.entry ? str(f.entry, "fiche", 250) : null,
    source: f.source ? str(f.source, "source", 250) : "",
    source_id: f.source_id ? str(f.source_id, "source", 250) : null,
    url: text(f.url, "lien", 2000),
    quote: text(f.quote, "extrait", 10000),
  };
}
const repoOps = {
  // Numéro de la fiche changé dans le dépôt (doublon renuméroté sur un autre poste).
  async ref(db, o) {
    await sql(db, "UPDATE entries SET ref=? WHERE id=?", repoRef(o.ref), str(o.id, "fiche", 250)).run();
  },
  async ticket(db, o) {
    await setRepoTicket(db, str(o.id, "fiche", 250), repoTicket(o.ticket));
  },
  async synced(db, o) {
    await sql(db, "UPDATE entries SET synced_rev=? WHERE id=?", o.rev, o.id).run();
  },
  async unpublish(db, o) {
    await sql(db, "UPDATE entries SET wiki=0 WHERE id=?", o.id).run();
  },
  // Fiche retirée par l'annulation de sa décision, son fichier effacé : elle
  // disparaît, son numéro est libéré. Ce qui s'y rattache encore revient à sa carte.
  async forget(db, o) {
    const e = await first(
      db,
      "SELECT e.id,e.proposal FROM entries e JOIN proposals p ON p.id=e.proposal WHERE e.id=? AND e.wiki=0 AND p.status<>'approved' AND e.synced_rev=e.rev",
      str(o.id, "fiche", 250),
    );
    if (!e) return;
    await db.batch([
      sql(db, "UPDATE comments SET entry=NULL,rev=NULL,proposal=COALESCE(proposal,?) WHERE entry=?", e.proposal, e.id),
      sql(db, "UPDATE questions SET entry=NULL,rev=rev+1 WHERE entry=?", e.id),
      sql(db, "DELETE FROM ticket_exports WHERE entry=? AND exported_at IS NULL", e.id),
      sql(db, "DELETE FROM revisions WHERE entry=?", e.id),
      sql(db, "DELETE FROM entries WHERE id=?", e.id),
    ]);
  },
  // La fiche du dépôt devient la version publiée, telle qu'elle a été arbitrée ailleurs.
  async adopt(db, o) {
    const f = o.fiche,
      current = await first(
        db,
        "SELECT pr.* FROM entries e JOIN proposals pr ON pr.id=e.proposal WHERE e.id=?",
        f.id,
      ),
      fields = ficheFields(f, current || {}),
      rev = f.revision,
      time = now();
    requireThat(Number.isInteger(rev) && rev > 0, "Révision invalide.");
    const source = await repoSource(db, f),
      proposal = id();
    await sql(
      db,
      `INSERT INTO proposals(id,source,${ficheColumns},status,target,base_rev,created,decided_at,origin)
      VALUES(?,?,${fichePlaceholders},'approved',?,?,?,?,'repo')`,
      proposal,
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
      "UPDATE entries SET proposal=?,rev=?,wiki=1,synced_rev=?,ref=COALESCE(?,ref) WHERE id=?",
      proposal,
      rev,
      rev,
      ref,
      f.id,
    ).run();
    if (!updated.changes)
      await sql(
        db,
        "INSERT INTO entries(id,proposal,rev,wiki,synced_rev,ref) VALUES(?,?,?,1,?,?)",
        f.id,
        proposal,
        rev,
        rev,
        ref,
      ).run();
    await revision(db, proposal, "repo", time).run();
    if (f.ticket) await setRepoTicket(db, f.id, repoTicket(f.ticket));
  },
  // Une retouche à la main devient une carte à trancher sur la fiche publiée.
  async propose(db, o) {
    const f = o.fiche;
    const entry = await first(
      db,
      "SELECT e.rev,pr.* FROM entries e JOIN proposals pr ON pr.id=e.proposal WHERE e.id=?",
      f.id,
    );
    requireThat(entry, "Fiche inconnue.", 404);
    const fields = ficheFields(f, entry);
    const open = await first(
      db,
      "SELECT id FROM proposals WHERE origin='repo' AND target=? AND status='pending'",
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
      `INSERT INTO proposals(id,source,${ficheColumns},status,target,base_rev,created,origin)
      VALUES(?,?,${fichePlaceholders},'pending',?,?,?,'repo')`,
      id(),
      entry.source,
      ...ficheValues(fields),
      f.id,
      entry.rev,
      now(),
    ).run();
  },
  // Vérification du code ou commentaire IA lu dans le fichier d'une fiche
  // (fait sur un autre poste, reçu par git) : il remplace celui de la base
  // s'il porte sur une révision plus récente, ou sur la même mais plus tard.
  async analysis(db, o) {
    const entry = str(o.id, "fiche", 250),
      kind = option(o.kind, ["code", "ai"], "analyse"),
      at = str(o.at, "date de l'analyse", 40);
    requireThat(o.rev == null || (Number.isInteger(o.rev) && o.rev > 0), "Révision de l'analyse incorrecte.");
    const cur = await first(
      db,
      "SELECT e.rev,p.id,p.checked_at,p.code_rev,p.ai_at,p.ai_rev FROM entries e JOIN proposals p ON p.id=e.proposal WHERE e.id=?",
      entry,
    );
    requireThat(cur, "Fiche inconnue.", 404);
    const rev = o.rev && o.rev < cur.rev ? o.rev : null;
    const [mineAt, mineRev] = kind === "code" ? [cur.checked_at, cur.code_rev] : [cur.ai_at, cur.ai_rev];
    if (mineAt && !newerAnalysis({ at, rev: rev ?? cur.rev }, { at: mineAt, rev: mineRev ?? cur.rev })) return;
    if (kind === "code")
      await sql(
        db,
        "UPDATE proposals SET code_status=?,code_comment=?,checked_at=?,code_rev=? WHERE id=?",
        option(o.status, codeStatuses, "constat"),
        str(o.comment, "commentaire de vérification", 12000),
        at,
        rev,
        cur.id,
      ).run();
    else
      await sql(
        db,
        "UPDATE proposals SET ai_review=?,ai_at=?,ai_rev=? WHERE id=?",
        JSON.stringify(await sharedAiReview(db, o.review)),
        at,
        rev,
        cur.id,
      ).run();
  },
  // Commentaires lus dans le fichier d'une fiche (écrits sur un autre poste,
  // reçus par git) : le fichier fait foi pour chacun.
  async comments(db, o) {
    const entry = str(o.id, "fiche", 250);
    requireThat(await first(db, "SELECT 1 AS ok FROM entries WHERE id=?", entry), "Fiche inconnue.", 404);
    requireThat(Array.isArray(o.comments), "Commentaires attendus.");
    for (const c of o.comments) {
      requireThat(c && typeof c.id === "string" && /^[\w-]{1,100}$/.test(c.id), "Identifiant de commentaire incorrect.");
      requireThat(c.rev == null || (Number.isInteger(c.rev) && c.rev > 0), "Révision de commentaire incorrecte.");
      const author = typeof c.author === "string" ? c.author.trim().slice(0, 80) : "",
        created = typeof c.created === "string" ? c.created.slice(0, 40) : "";
      await sql(
        db,
        `INSERT INTO comments(id,entry,proposal,rev,author,agent,body,created) VALUES(?,?,NULL,?,?,?,?,?)
        ON CONFLICT(id) DO UPDATE SET entry=excluded.entry,rev=excluded.rev,author=excluded.author,
        agent=excluded.agent,body=excluded.body,created=excluded.created`,
        c.id,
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
  async question(db, o) {
    const f = questionFile(o.question);
    const entry = f.entry && (await first(db, "SELECT id FROM entries WHERE id=?", f.entry));
    const source = f.source ? await repoSource(db, { source: f.source, source_id: f.source_id, quote: f.quote, url: f.url }) : null;
    // Question reformulée dans le dépôt : l'hypothèse IA demandée ne vaut plus.
    await sql(
      db,
      "DELETE FROM jobs WHERE kind='hypothesis' AND target=? AND EXISTS(SELECT 1 FROM questions WHERE id=? AND (title<>? OR body<>?))",
      f.id,
      f.id,
      f.title,
      f.body,
    ).run();
    await sql(
      db,
      `INSERT INTO questions(id,title,body,asked_by,asked_to,priority,tags,source,quote,created,rev,synced_rev,status,
      answer,answered_at,entry,ref) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET title=excluded.title,body=excluded.body,asked_by=excluded.asked_by,
      asked_to=excluded.asked_to,priority=excluded.priority,tags=excluded.tags,source=excluded.source,quote=excluded.quote,
      created=excluded.created,rev=excluded.rev,synced_rev=excluded.synced_rev,status=excluded.status,
      answer=excluded.answer,answered_at=excluded.answered_at,entry=excluded.entry,ref=COALESCE(excluded.ref,questions.ref),
      answer_source=CASE WHEN excluded.status='answered' AND questions.status='answered' THEN questions.answer_source END,
      proposed_answer=CASE WHEN excluded.status='open' THEN questions.proposed_answer ELSE '' END,
      proposed_quote=CASE WHEN excluded.status='open' THEN questions.proposed_quote ELSE '' END,
      proposed_source=CASE WHEN excluded.status='open' THEN questions.proposed_source END,
      proposed_at=CASE WHEN excluded.status='open' THEN questions.proposed_at END,
      ai_hypothesis=CASE WHEN excluded.title=questions.title AND excluded.body=questions.body THEN questions.ai_hypothesis END,
      ai_at=CASE WHEN excluded.title=questions.title AND excluded.body=questions.body THEN questions.ai_at END`,
      f.id,
      f.title,
      f.body,
      f.asked_by,
      f.asked_to,
      f.priority,
      f.tags,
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
  // Source lue dans le dépôt. Déposée ici : ses propriétés seulement (le texte
  // écrit vient de ce poste) ; sinon tout, texte compris.
  async source(db, o) {
    const f = sourceFile(o.source);
    const cur = await first(db, "SELECT received FROM sources WHERE id=?", f.id);
    const props = [f.title, f.kind, +f.key_document, f.url, f.sharing, f.revision, f.revision];
    if (cur && !cur.received) {
      await sql(
        db,
        "UPDATE sources SET title=?,kind=?,key_document=?,url=?,sharing=?,rev=?,synced_rev=? WHERE id=?",
        ...props,
        f.id,
      ).run();
      return;
    }
    // Empreinte déjà prise par une autre source : celle du dépôt n'est pas reprise.
    const taken = f.fingerprint && (await first(db, "SELECT id FROM sources WHERE fingerprint=? AND id<>?", f.fingerprint, f.id));
    const fingerprint = f.fingerprint && !taken ? f.fingerprint : "repo:" + f.id;
    await db.batch([
      sql(
        db,
        `INSERT INTO sources(id,title,transcript,url,created,fingerprint,sharing,received,rev,synced_rev,author,analyzed_at,kind,key_document)
        VALUES(?,?,'',?,?,?,?,?,?,?,?,?,?,?)
        ON CONFLICT(id) DO UPDATE SET title=excluded.title,url=excluded.url,created=excluded.created,fingerprint=excluded.fingerprint,
        sharing=excluded.sharing,received=excluded.received,rev=excluded.rev,synced_rev=excluded.synced_rev,author=excluded.author,
        analyzed_at=excluded.analyzed_at,kind=excluded.kind,key_document=excluded.key_document`,
        f.id,
        f.title,
        f.url,
        f.created,
        fingerprint,
        f.sharing,
        f.sharing,
        f.revision,
        f.revision,
        f.author,
        f.analyzed_at,
        f.kind,
        +f.key_document,
      ),
      ...storeText(db, f.id, f.text),
    ]);
  },
  async "source-synced"(db, o) {
    await sql(db, "UPDATE sources SET synced_rev=? WHERE id=?", o.rev, str(o.id, "source", 250)).run();
  },
  // Source retirée du dépôt (rendue locale sur un autre poste, changement de
  // branche) après y avoir été écrite : locale ici aussi, sans révision (son
  // fichier, s'il revient, la partage de nouveau).
  async "source-unshared"(db, o) {
    await sql(db, "UPDATE sources SET sharing='local' WHERE id=? AND synced_rev IS NOT NULL", str(o.id, "source", 250)).run();
  },
  async "question-synced"(db, o) {
    await sql(db, "UPDATE questions SET synced_rev=? WHERE id=?", o.rev, str(o.id, "question", 250)).run();
  },
  // Question absente du dépôt (changement de branche, fichier supprimé) après
  // y avoir été écrite : elle n'existe plus.
  async "question-removed"(db, o) {
    await sql(db, "DELETE FROM questions WHERE id=? AND synced_rev IS NOT NULL", str(o.id, "question", 250)).run();
  },
  // Retouche refusée : le fichier a repris la version publiée. La carte reste
  // dans l'historique mais ne correspond plus au dépôt.
  async reverted(db, o) {
    await sql(
      db,
      "UPDATE proposals SET origin='repo-reverted' WHERE id=? AND origin='repo' AND status='rejected'",
      o.proposal,
    ).run();
  },
  // La retouche a été défaite dans le dépôt : la carte, jamais tranchée, quitte
  // l'arbitrage ; elle reste écartée, avec ses commentaires.
  async cancel(db, o) {
    await sql(
      db,
      `UPDATE proposals SET status='rejected',origin='repo-cancelled',decided_at=?,rev=rev+1
      WHERE id=? AND origin='repo' AND status='pending'`,
      now(),
      o.proposal,
    ).run();
  },
};
export async function repoApply(db, ops) {
  requireThat(Array.isArray(ops), "Opérations attendues.");
  const errors = [];
  for (const o of ops) {
    try {
      requireThat(Object.hasOwn(repoOps, o?.op), "Opération inconnue.");
      await repoOps[o.op](db, o);
    } catch (e) {
      if (!(e instanceof Problem)) throw e;
      errors.push({ op: o?.op, id: o?.id || o?.fiche?.id || o?.question?.id || o?.source?.id, error: e.message });
    }
  }
  return { errors, renumbered: (await numberEntries(db)) + (await numberQuestions(db)) };
}
// Routes POST de l'interface : (db, corps, env).
export const routes = {
  "/api/repo/apply": (db, b) => repoApply(db, b.ops),
};
// Routes GET de l'interface : (db, url, env).
export const reads = {
  "/api/repo/state": (db) => repoState(db),
};
