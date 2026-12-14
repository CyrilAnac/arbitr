// Fiches du wiki : révisions, numérotation, archivage, création directe, lecture.
import { ficheRank, ficheStatus, questionRef, wikiRef } from "../shared/model.js";
import { commentRows, commentText } from "./comments.js";
import { first, id, now, project, requireThat, rows, sql, str } from "./core.js";
import { cardType, properties, tagList } from "./properties.js";
import { droppedQuestions } from "./questions.js";
import { me, settings } from "./settings.js";
import { sourceText } from "./sources.js";
import { newTicket, ticketAllowed } from "./tickets.js";

export const bookQuery =
  "SELECT p.*, e.id AS entry_id,e.rev AS entry_rev,e.ref AS ref,e.wiki AS published,e.external_ticket,s.title AS source_title,s.url AS source_url FROM entries e JOIN proposals p ON p.id=e.proposal JOIN sources s ON s.id=p.source WHERE e.project=?";
// Tags portés par les fiches publiées, du plus au moins utilisé.
export async function knownTags(db, p) {
  const list = await rows(
    db,
    `SELECT t.value AS tag,COUNT(*) AS n FROM entries e JOIN proposals p ON p.id=e.proposal,json_each(p.tags) t
    WHERE e.project=? AND e.wiki=1 GROUP BY t.value ORDER BY n DESC,t.value`,
    p,
  );
  return list.map((x) => x.tag);
}
// Une fiche reçoit son numéro en entrant dans le wiki, sauf au glossaire (le
// terme suffit) ; il ne change plus, même si la fiche change de type ou sort
// du wiki. Deux fiches au même numéro (publiées en parallèle puis réunies par
// git) : celle au plus petit id le garde, l'autre en reçoit un nouveau ; la
// règle donne le même résultat sur chaque poste. Rend le nombre de fiches
// (re)numérotées.
export async function numberEntries(db, p) {
  const taken = await rows(
    db,
    `SELECT e.id FROM entries e WHERE e.project=? AND e.ref IS NOT NULL
    AND EXISTS(SELECT 1 FROM entries o WHERE o.project=e.project AND o.ref=e.ref AND o.id<e.id)`,
    p,
  );
  const todo = await rows(
    db,
    `SELECT e.id FROM entries e JOIN proposals pr ON pr.id=e.proposal
    WHERE e.project=? AND e.wiki=1 AND pr.category<>'Glossaire' AND (e.ref IS NULL OR e.id IN (SELECT value FROM json_each(?)))
    ORDER BY (SELECT MIN(r.at) FROM revisions r WHERE r.entry=e.id), e.rowid`,
    p,
    JSON.stringify(taken.map((r) => r.id)),
  );
  if (!todo.length) return 0;
  let { last } = await first(db, "SELECT COALESCE(MAX(ref),0) AS last FROM entries WHERE project=?", p);
  await db.batch(todo.map((r) => sql(db, "UPDATE entries SET ref=? WHERE id=? AND project=?", ++last, r.id, p)));
  return todo.length;
}
// Révision publiée d'une fiche : celle dont la carte vient de devenir la
// version courante (sans effet si l'écriture de la fiche a échoué).
export const revision = (db, p, proposal, origin, at) =>
  sql(
    db,
    "INSERT OR REPLACE INTO revisions(entry,rev,proposal,origin,at) SELECT id,rev,proposal,?,? FROM entries WHERE proposal=? AND project=?",
    origin,
    at,
    proposal,
    p,
  );
// Fiche archivée (plus en vigueur, mais toujours lisible avec son identifiant,
// ici, dans le dépôt et pour les agents) ou restaurée : nouvelle révision, au
// même contenu. Archiver écarte les mises à jour en attente sur la fiche.
export async function archiveFiche(db, p, b) {
  const item = await first(
    db,
    "SELECT p.*,e.id AS entry_id,e.rev AS entry_rev FROM entries e JOIN proposals p ON p.id=e.proposal WHERE e.id=? AND e.project=? AND e.wiki=1",
    str(b.entry, "fiche", 250),
    p,
  );
  requireThat(item, "Fiche introuvable.", 404);
  requireThat(item.entry_rev === b.base_rev, "La fiche a changé. Recharge les données avant de poursuivre.", 409);
  requireThat(typeof b.archived === "boolean", "archived attendu (true pour archiver, false pour restaurer).");
  requireThat(b.archived !== !!item.archived_at, b.archived ? "Fiche déjà archivée." : "Fiche en vigueur.", 409);
  requireThat(b.reason == null || typeof b.reason === "string", "Motif : texte attendu.");
  const reason = b.archived ? (b.reason ?? "").trim() : "";
  requireThat(reason.length <= 2000, "Motif trop long.");
  const proposal = id(),
    time = now(),
    origin = b.archived ? "archive" : "restore";
  const batch = [
    sql(
      db,
      `INSERT INTO proposals(id,project,source,title,body,category,quote,delivery,scope,maturity,priority,stakeholders,tags,
      status,target,base_rev,created,decided_at,origin,archived_at,archive_reason,${keptCheck.columns})
      SELECT ?,project,source,title,body,category,quote,delivery,scope,maturity,priority,stakeholders,tags,
      'approved',?,?,?,?,?,?,?,${keptCheck.values(1)}
      FROM proposals WHERE id=? AND EXISTS(SELECT 1 FROM entries WHERE id=? AND rev=? AND proposal=?)`,
      proposal,
      item.entry_id,
      item.entry_rev,
      time,
      time,
      origin,
      b.archived ? time : null,
      reason,
      item.id,
      item.entry_id,
      item.entry_rev,
      item.id,
    ),
    sql(
      db,
      "UPDATE entries SET proposal=?,rev=rev+1 WHERE id=? AND project=? AND rev=?",
      proposal,
      item.entry_id,
      p,
      item.entry_rev,
    ),
    revision(db, p, proposal, origin, time),
    ...droppedQuestions(db, p, item.entry_id, b.archived ? b.drop_questions : undefined, proposal),
  ];
  // Les mises à jour en attente sont écartées, avec un commentaire qui le dit.
  if (b.archived)
    batch.push(
      sql(
        db,
        `INSERT INTO comments(id,project,entry,proposal,rev,author,agent,body,created)
        SELECT lower(hex(randomblob(16))),project,NULL,id,NULL,'arbitr',0,'Fiche archivée : mise à jour écartée.',?
        FROM proposals WHERE project=? AND target=? AND status='pending' AND EXISTS(SELECT 1 FROM entries WHERE id=? AND proposal=?)`,
        time,
        p,
        item.entry_id,
        item.entry_id,
        proposal,
      ),
      sql(
        db,
        `UPDATE proposals SET status='rejected',decided_at=?,rev=rev+1
        WHERE project=? AND target=? AND status='pending' AND EXISTS(SELECT 1 FROM entries WHERE id=? AND proposal=?)`,
        time,
        p,
        item.entry_id,
        item.entry_id,
        proposal,
      ),
    );
  const result = await db.batch(batch);
  requireThat(result[0].changes === 1, "La fiche a changé. Recharge les données avant de poursuivre.", 409);
  return { entry: item.entry_id, rev: item.entry_rev + 1, archived: b.archived };
}
// Fiche publiée modifiée directement (ticket retravaillé, carte déplacée dans
// une vue) : nouvelle révision, décidée par l'humain qui la modifie. Une mise à
// jour en attente sur cette fiche suit les propriétés changées et reste applicable.
const revisable = ["title", "body", "category", "maturity", "priority", "stakeholders", "scope", "delivery", "tags"];
// Champs examinés par la vérification du code : si l'un d'eux change, son constat
// ne vaut plus. Sinon, la nouvelle version reprend le constat terminé.
const checkedFields = ["title", "body", "category"];
const keptCheck = {
  columns: "check_code,code_status,code_comment,checked_at",
  values: (keep) =>
    `CASE WHEN ${keep} AND code_status IS NOT NULL THEN 1 ELSE 0 END,CASE WHEN ${keep} THEN code_status END,` +
    `CASE WHEN ${keep} AND code_status IS NOT NULL THEN code_comment END,CASE WHEN ${keep} AND code_status IS NOT NULL THEN checked_at END`,
};
const followed = ["maturity", "priority", "stakeholders", "scope", "delivery", "tags"];
export async function reviseFiche(db, p, b, env) {
  const item = await first(
    db,
    "SELECT p.*,e.id AS entry_id,e.rev AS entry_rev FROM entries e JOIN proposals p ON p.id=e.proposal WHERE e.id=? AND e.project=? AND e.wiki=1",
    str(b.entry, "fiche", 250),
    p,
  );
  requireThat(item, "Fiche introuvable.", 404);
  requireThat(item.entry_rev === b.base_rev, "La fiche a changé. Recharge les données avant de poursuivre.", 409);
  requireThat(!item.archived_at, "Fiche archivée : la restaurer avant de la modifier.", 409);
  const asked = b.changes && typeof b.changes === "object" ? b.changes : {};
  const unknown = Object.keys(asked).filter((k) => !revisable.includes(k));
  requireThat(!unknown.length, "Champ non modifiable : " + unknown.join(", ") + ".");
  const next = { ...item, ...asked },
    props = properties(next, env, item),
    fields = {
      title: str(next.title, "titre", 250),
      body: str(next.body, "contenu"),
      category: cardType(next.category),
      ...props,
    };
  const changed = revisable.filter((k) => String(fields[k] ?? "") !== String(item[k] ?? ""));
  if (!changed.length) return { entry: item.entry_id, rev: item.entry_rev };
  // Le constat de vérification du code vaut tant que le contenu ne change pas.
  const keep = !changed.some((k) => checkedFields.includes(k));
  const proposal = id(),
    time = now();
  const batch = [
    sql(
      db,
      `INSERT INTO proposals(id,project,source,title,body,category,quote,delivery,scope,maturity,priority,stakeholders,tags,
      status,target,base_rev,created,decided_at,origin,${keptCheck.columns})
      SELECT ?,project,source,?,?,?,quote,?,?,?,?,?,?,'approved',?,?,?,?,'direct',${keptCheck.values(+keep)}
      FROM proposals WHERE id=? AND EXISTS(SELECT 1 FROM entries WHERE id=? AND rev=? AND proposal=?)`,
      proposal,
      fields.title,
      fields.body,
      fields.category,
      fields.delivery,
      fields.scope,
      fields.maturity,
      fields.priority,
      fields.stakeholders,
      fields.tags,
      item.entry_id,
      item.entry_rev,
      time,
      time,
      item.id,
      item.entry_id,
      item.entry_rev,
      item.id,
    ),
    sql(
      db,
      "UPDATE entries SET proposal=?,rev=rev+1 WHERE id=? AND project=? AND rev=?",
      proposal,
      item.entry_id,
      p,
      item.entry_rev,
    ),
    revision(db, p, proposal, "direct", time),
    ...droppedQuestions(db, p, item.entry_id, b.drop_questions, proposal),
  ];
  const follow = followed.filter((k) => changed.includes(k));
  for (const open of await rows(
    db,
    "SELECT * FROM proposals WHERE target=? AND project=? AND status='pending' AND base_rev=?",
    item.entry_id,
    p,
    item.entry_rev,
  )) {
    const moved = properties({ ...open, ...Object.fromEntries(follow.map((k) => [k, fields[k]])) }, env, open);
    batch.push(
      sql(
        db,
        `UPDATE proposals SET delivery=?,scope=?,maturity=?,priority=?,stakeholders=?,tags=?,base_rev=base_rev+1,rev=rev+1
        WHERE id=? AND rev=? AND EXISTS(SELECT 1 FROM entries WHERE id=? AND proposal=?)`,
        moved.delivery,
        moved.scope,
        moved.maturity,
        moved.priority,
        moved.stakeholders,
        moved.tags,
        open.id,
        open.rev,
        item.entry_id,
        proposal,
      ),
    );
  }
  const result = await db.batch(batch);
  requireThat(result[0].changes === 1, "La fiche a changé. Recharge les données avant de poursuivre.", 409);
  await numberEntries(db, p);
  return { entry: item.entry_id, rev: item.entry_rev + 1 };
}
const dayFormat = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric" });
// Fiche créée directement dans le wiki, sans passer par une pile. Sa source est
// une source existante (extrait facultatif, recoupé) ou un arbitrage du jour
// (« Arbitrage Cyril – 11 déc. 2026 »), qui regroupe les fiches de la journée.
export async function createFiche(db, p, b, env) {
  await project(db, p);
  const title = str(b.title, "titre", 250),
    body = str(b.body, "contenu"),
    category = cardType(b.category),
    props = properties({ ...b, category }, env),
    // Commentaire facultatif : premier du fil de la fiche.
    comment = typeof b.comment === "string" && b.comment.trim() ? commentText(b.comment) : "",
    time = now(),
    batch = [];
  let source,
    quote = "";
  if (b.source?.id) {
    const found = await first(
      db,
      "SELECT * FROM sources WHERE id=? AND project=?",
      str(b.source.id, "source", 250),
      p,
    );
    requireThat(found, "Source inconnue.", 404);
    if (b.quote) {
      quote = str(b.quote, "extrait");
      requireThat((await sourceText(db, found)).includes(quote), "Extrait absent de la source.");
    }
    source = found.id;
  } else {
    const name = b.source?.title
      ? str(b.source.title, "titre de la source", 250)
      : "Arbitrage" + ((await me(db, env)) ? " " + (await me(db, env)) : "") + " – " + dayFormat.format(new Date());
    const text = title + "\n" + body;
    const found = await first(
      db,
      "SELECT id FROM sources WHERE project=? AND title=? AND fingerprint LIKE 'wiki:%' ORDER BY rowid DESC LIMIT 1",
      p,
      name,
    );
    source = found?.id || id();
    if (found)
      batch.push(
        sql(db, "UPDATE sources SET transcript=transcript || ? WHERE id=?", "\n\n" + text, source),
      );
    else
      batch.push(
        sql(
          db,
          "INSERT INTO sources(id,project,title,transcript,url,created,fingerprint,kind) VALUES(?,?,?,?,?,?,?,?)",
          source,
          p,
          name,
          text,
          "",
          time,
          "wiki:" + source,
          settings(env).sourceKinds.includes("Arbitrage") ? "Arbitrage" : "",
        ),
      );
  }
  const proposal = id(),
    entry = id();
  batch.push(
    sql(
      db,
      `INSERT INTO proposals(id,project,source,title,body,category,quote,delivery,scope,maturity,priority,stakeholders,tags,
      status,created,decided_at,origin) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,'approved',?,?,'wiki')`,
      proposal,
      p,
      source,
      title,
      body,
      category,
      quote,
      props.delivery,
      props.scope,
      props.maturity,
      props.priority,
      props.stakeholders,
      props.tags,
      time,
      time,
    ),
    sql(db, "INSERT INTO entries(id,project,proposal,rev,wiki) VALUES(?,?,?,1,1)", entry, p, proposal),
    revision(db, p, proposal, "wiki", time),
  );
  if (comment)
    batch.push(
      sql(
        db,
        "INSERT INTO comments(id,project,entry,proposal,rev,author,agent,body,created) VALUES(?,?,?,?,1,?,0,?,?)",
        id(),
        p,
        entry,
        proposal,
        await me(db, env),
        comment,
        time,
      ),
    );
  if (b.ticket) {
    await ticketAllowed(db, p, props.maturity, null, env);
    batch.push(newTicket(db, p, entry, proposal, time));
  }
  await db.batch(batch);
  await numberEntries(db, p);
  return { entry, proposal, source };
}
// Historique d'une fiche : les révisions enregistrées ici, complétées par les
// versions de son fichier dans git (env.HISTORY), qui font foi pour l'équipe.
// committed : true (dans git), false (pas encore commitée), null (pas de git).
export async function ficheHistory(db, p, entry, env) {
  const found = await first(db, "SELECT id FROM entries WHERE id=? AND project=?", str(entry, "fiche", 250), p);
  requireThat(found, "Fiche introuvable.", 404);
  const local = await rows(
    db,
    `SELECT r.rev,r.origin,r.at,pr.title,pr.body,pr.category,pr.maturity,pr.priority,pr.stakeholders,pr.tags,pr.scope,
    pr.delivery,pr.quote,pr.archived_at,pr.archive_reason,s.title AS source_title
    FROM revisions r JOIN proposals pr ON pr.id=r.proposal JOIN sources s ON s.id=pr.source WHERE r.entry=?`,
    found.id,
  );
  let shared = null;
  try {
    shared = env.HISTORY ? await env.HISTORY(found.id) : null;
  } catch {}
  const byRev = new Map(local.map((r) => [r.rev, { ...r, committed: shared ? false : null }]));
  for (const v of shared?.versions || []) {
    const mine = byRev.get(v.revision);
    byRev.set(v.revision, {
      ...(mine || {
        rev: v.revision,
        origin: "repo",
        at: v.date,
        title: v.title,
        body: v.body,
        category: v.category,
        maturity: v.maturity,
        priority: v.priority,
        stakeholders: JSON.stringify(v.stakeholders || []),
        tags: JSON.stringify(v.tags || []),
        scope: v.scope,
        delivery: v.delivery,
        quote: v.quote,
        archived_at: v.archived_at || null,
        archive_reason: v.archive_reason || "",
        source_title: v.source,
      }),
      committed: true,
      author: v.author,
      commit: v.commit.slice(0, 7),
      committed_at: v.date,
    });
  }
  return { git: !!shared, revisions: [...byRev.values()].sort((a, b) => b.rev - a.rev) };
}
export async function wiki(db, p, query = "", tag = "") {
  await project(db, p);
  const data = await rows(db, bookQuery + " AND e.wiki=1", p);
  // Questions ouvertes qui portent sur chaque fiche.
  const open = new Map();
  for (const q of await rows(db, "SELECT ref,title,asked_to,entry FROM questions WHERE project=? AND status='open' AND entry IS NOT NULL ORDER BY ref", p))
    open.set(q.entry, [...(open.get(q.entry) ?? []), { ref: questionRef(q.ref), question: q.title, asked_to: q.asked_to || undefined }]);
  // Fil de commentaires de chaque fiche.
  const threads = new Map();
  for (const c of await commentRows(db, p))
    if (c.entry)
      threads.set(c.entry, [
        ...(threads.get(c.entry) ?? []),
        { author: c.author || "Sans nom", at: c.created, revision: c.rev ?? undefined, text: c.body },
      ]);
  const q = String(query ?? "").toLocaleLowerCase("fr");
  const only = tag ? tagList([String(tag)], false)[0] : "";
  return data
    .filter((r) => !only || JSON.parse(r.tags).includes(only))
    .filter((r) =>
      // « WIKI-12 » : cette fiche seulement (pas WIKI-120).
      /^wiki-\d+$/.test(q.trim())
        ? wikiRef(r.ref).toLowerCase() === q.trim()
        : (wikiRef(r.ref) + " " + r.title + " " + r.body + " " + r.category + " " + JSON.parse(r.tags).join(" "))
            .toLocaleLowerCase("fr")
            .includes(q),
    )
    // Fiches en vigueur d'abord, puis en réflexion (rien de décidé) ; les
    // archivées restent lisibles, marquées.
    .sort((a, b) => ficheRank(a) - ficheRank(b))
    .map((r) => ({
      id: r.entry_id,
      ref: wikiRef(r.ref) || undefined,
      status: ficheStatus(r),
      ...(open.has(r.entry_id) ? { open_questions: open.get(r.entry_id) } : {}),
      ...(r.archived_at ? { archived_at: r.archived_at, archive_reason: r.archive_reason || undefined } : {}),
      revision: r.entry_rev,
      title: r.title,
      body: r.body,
      category: r.category,
      maturity: r.maturity,
      priority: r.priority,
      stakeholders: JSON.parse(r.stakeholders),
      tags: JSON.parse(r.tags),
      scope: r.scope,
      delivery: r.scope === "Inclus" ? r.delivery : undefined,
      comments: threads.get(r.entry_id) ?? [],
      ...(r.check_code
        ? {
            code_check: {
              status: r.code_status,
              comment: r.code_comment,
              checked_at: r.checked_at,
            },
          }
        : {}),
      source: {
        id: r.source,
        title: r.source_title,
        url: r.source_url,
        quote: r.quote,
      },
    }));
}
// Outils MCP des agents : définition et appel. a.project : le projet du dépôt.
export const tools = [
  {
    name: "read_wiki",
    description:
      "Consulter les fiches validées et leurs sources. status : « en vigueur » (décidée ou implémentée, fait foi), « en réflexion » (rien n'est décidé : ne pas implémenter ; open_questions donne les questions qui la débloquent) ou « archivée » (plus en vigueur, consultable).",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string" },
        tag: { type: "string", description: "Seulement les fiches qui portent ce tag." },
      },
      required: [],
    },
    run: (db, a) => wiki(db, a.project, a.query, a.tag),
  },
];
// Routes POST de l'interface : (db, projet, corps, env).
export const routes = {
  "/api/wiki/create": createFiche,
  "/api/wiki/update": reviseFiche,
  "/api/wiki/archive": archiveFiche,
};
// Routes GET de l'interface : (db, projet, url, env).
export const reads = {
  "/api/wiki": (db, p, url) => wiki(db, p, url.searchParams.get("q") || "", url.searchParams.get("tag") || ""),
  "/api/wiki/history": (db, p, url, env) => ficheHistory(db, p, url.searchParams.get("entry"), env),
};
