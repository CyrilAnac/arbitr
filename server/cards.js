// Cartes : dépôt d'une source avec ses cartes, arbitrage.
import { bodyMax, categories, citedRefs, citesOwnRef, defaultSharing, maturities, scopes, sharings, undecided, unspecified, wikiRef } from "../shared/model.js";
import { commentText } from "./comments.js";
import { first, id, now, option, Problem, requireThat, sql, str } from "./core.js";
import { numberEntries, revision } from "./fiches.js";
import { maxImportBytes, maxImportPoints } from "./import-limits.js";
import { cardType, properties } from "./properties.js";
import { agentOrigin, answersChecked, answerSchema, fileAnswers, proposeAnswers } from "./questions.js";
import { me, settings } from "./settings.js";
import { partLength, storeText, textParts } from "./sources.js";
import { newTicket, ticketAllowed } from "./tickets.js";

const sharingOption = (v) => (v == null || v === "" ? undefined : option(v, Object.keys(sharings), "partage de la source"));
export async function ingest(db, b, env = {}, { empty = false } = {}) {
  const title = str(b.source?.title, "titre de la source", 250),
    transcript = str(b.source?.transcript, "transcription", maxImportBytes);
  const url = b.source.url ? str(b.source.url, "lien", 2000) : "";
  requireThat(!url || /^https?:\/\//i.test(url), "Lien source invalide.");
  // Un document clé (devis, cahier des charges…) peut être déposé sans carte.
  const keyDocument = b.source.key_document === true;
  const kind = b.source.kind
    ? option(b.source.kind, settings(env).sourceKinds, "catégorie de source")
    : "";
  sharingOption(b.source.sharing);
  // Réponses aux questions ouvertes trouvées dans le document : proposées, un
  // humain les confirme. Un envoi peut n'apporter qu'elles.
  // Fichier de réponses d'une partie prenante : ses réponses sont reprises
  // telles quelles, et l'emportent sur celles d'un agent pour la même question.
  const filed = await fileAnswers(db, transcript);
  const answering = (Array.isArray(b.answers) && b.answers.length > 0) || filed.length > 0;
  b.points ??= keyDocument || empty || answering ? [] : undefined;
  requireThat(
    Array.isArray(b.points) &&
      b.points.length >= (keyDocument || empty || answering ? 0 : 1) &&
      b.points.length <= maxImportPoints,
    "Prévoir entre 1 et " + maxImportPoints + " points par import.",
  );
  requireThat(
    b.points.every((x) => x && typeof x === "object" && !Array.isArray(x)),
    "Chaque point doit être un objet JSON.",
  );
  // Envoi tout ou rien : chaque point est contrôlé, et le refus liste toutes
  // les erreurs, avec le numéro et le titre du point.
  const errors = [];
  const label = (x, i) =>
    "Point " +
    (i + 1) +
    (typeof x.title === "string" && x.title.trim()
      ? " « " + x.title.trim().slice(0, 120) + " »"
      : "");
  const items = [];
  b.points.forEach((x, i) => {
    const fields = [
      () => str(x.title, "titre", 250),
      () => str(x.body, "contenu", bodyMax),
      () => cardType(x.category),
      // Une révision de fiche sans extrait garde la source de la fiche.
      () => (x.target && (x.quote ?? "") === "" ? "" : str(x.quote, "extrait")),
      () => properties(x, env),
    ];
    const problems = [];
    const [title, body, category, quote, props] = fields.map((f) => {
      try {
        return f();
      } catch (e) {
        if (!(e instanceof Problem)) throw e;
        problems.push(e.message);
      }
    });
    if (quote && !transcript.includes(quote))
      problems.push("extrait absent de la transcription (citation exacte et contiguë attendue)");
    // Doute sur la transcription : il devient un commentaire de l'agent sur la carte.
    const doubt = x.doubt == null || x.doubt === "" ? "" : typeof x.doubt === "string" ? x.doubt.trim() : null;
    if (doubt === null) problems.push("doubt doit être un texte");
    else if (doubt.length > 2000) problems.push("doubt trop long (2000 caractères au plus)");
    const target = x.target ?? null,
      baseRev = x.base_rev ?? null;
    if (target !== null && (typeof target !== "string" || !target.trim()))
      problems.push("target doit être l'id d'une fiche du wiki, ou absent pour une nouvelle carte");
    else if (target !== null && !(Number.isInteger(baseRev) && baseRev > 0))
      problems.push(
        "base_rev manquant ou invalide : avec target, donner la révision de la fiche (revision dans read_wiki)",
      );
    else if (target === null && baseRev !== null)
      problems.push("base_rev sans target : base_rev ne sert qu'à réviser une fiche existante");
    if (problems.length) errors.push(label(x, i) + " : " + problems.join(" ; ") + ".");
    else
      items.push({
        index: i,
        title,
        body,
        category,
        quote,
        ...props,
        target: target?.trim() || null,
        base_rev: target ? baseRev : null,
        doubt,
      });
  });
  let found = [];
  try {
    found = await answersChecked(db, b.answers ?? [], transcript);
  } catch (e) {
    if (!(e instanceof Problem)) throw e;
    errors.push(e.message);
  }
  found = [...filed, ...found.filter((x) => !filed.some((f) => f.id === x.id))];
  const refuse = (conflict) => {
    throw new Problem(
      conflict ? 409 : 400,
      (errors.length > 1 ? errors.length + " points refusés" : "Point refusé") +
        ", aucun point enregistré :\n- " +
        errors.join("\n- "),
    );
  };
  const fingerprint = async (value) => {
    const digest = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(JSON.stringify(value)),
    );
    return Array.from(new Uint8Array(digest), (n) =>
      n.toString(16).padStart(2, "0"),
    ).join("");
  };
  const key = await fingerprint([
    title,
    transcript,
    url,
    items.map(({ index, ...item }) => item),
    keyDocument,
    kind,
    found,
  ]);
  const previous = () =>
    first(
      db,
      "SELECT source,first_point FROM imports WHERE fingerprint=?",
      key,
    );
  if (!errors.length) {
    const existing = await previous();
    if (existing) return { ...existing, duplicate: true };
  }
  // target : id d'une fiche du wiki à réviser ; base_rev : sa révision lue.
  const destinations = new Map();
  let conflicts = 0;
  for (const x of items) {
    if (!x.target) continue;
    // Fiche désignée par son identifiant court (WIKI-12).
    const short = /^WIKI-(\d{1,9})$/i.exec(x.target);
    if (short) {
      const found = await first(db, "SELECT id FROM entries WHERE ref=?", +short[1]);
      if (found) x.target = found.id;
    }
    const t =
      destinations.get(x.target) ??
      (await first(
        db,
        "SELECT e.rev,e.wiki,e.ref,p.title,p.archived_at FROM entries e JOIN proposals p ON p.id=e.proposal WHERE e.id=?",
        x.target,
      ));
    if (!t)
      errors.push(
        label(x, x.index) +
          " : target « " +
          x.target.slice(0, 120) +
          " » n'est l'id d'aucune fiche du wiki. target sert uniquement à réviser une fiche existante : son id ou son identifiant WIKI-<n> (id et ref dans read_wiki, arbitr: et ref: dans le fichier Markdown). Pour une nouvelle carte, ne pas renseigner target.",
      );
    else if (t.archived_at)
      errors.push(
        label(x, x.index) +
          " : la fiche « " +
          t.title +
          " » est archivée (plus en vigueur). Ne pas la réviser : si le sujet revient, le signaler à l'utilisateur, ou proposer une nouvelle carte sans target.",
      );
    else if (!citesOwnRef(x.quote, "WIKI", t.ref))
      errors.push(
        label(x, x.index) +
          " : l'extrait cite " +
          citedRefs(x.quote, "WIKI").join(", ") +
          ", pas la fiche révisée (" +
          (wikiRef(t.ref) || "sans identifiant") +
          "). Réviser la fiche que cite l'extrait, ou citer le passage qui porte sur celle-ci.",
      );
    else if (t.rev !== x.base_rev) {
      conflicts++;
      errors.push(
        label(x, x.index) +
          " : la fiche « " +
          t.title +
          " » a été modifiée depuis la révision " +
          x.base_rev +
          " ; révision actuelle : " +
          t.rev +
          ". Relire la fiche avec read_wiki, puis proposer à nouveau.",
      );
    } else destinations.set(x.target, t);
  }
  if (errors.length) refuse(conflicts === errors.length);
  const sourceKey = await fingerprint([title, transcript, url]);
  const large = transcript.length > partLength;
  const source = large
    ? await first(
        db,
        "SELECT id FROM sources WHERE fingerprint=?",
        sourceKey,
      )
    : await first(
        db,
        "SELECT id FROM sources WHERE title=? AND transcript=? AND url=?",
        title,
        transcript,
        url,
      );
  const sid = source?.id || sourceKey,
    date = now();
  // Partage dans le dépôt, à la création : choisi, sinon selon le dépôt.
  const sharing = sharingOption(b.source.sharing) ?? defaultSharing({ key_document: keyDocument, propose: items.length > 0 });
  const batch = [
    sql(
      db,
      `INSERT OR IGNORE INTO sources(id,title,transcript,url,created,fingerprint,sharing,author,analyzed_at)
      VALUES(?,?,?,?,?,?,?,?,?)`,
      sid,
      title,
      large ? "" : transcript,
      url,
      date,
      sourceKey,
      sharing,
      await me(db, env),
      items.length ? date : null,
    ),
  ];
  // Source connue ici par le dépôt (extraits, ou citation d'une fiche) et
  // déposée de nouveau en entier : ce poste en a désormais le texte.
  if (!source) {
    const known = await first(db, "SELECT received FROM sources WHERE id=?", sid);
    if (known?.received && known.received !== "full")
      batch.push(
        ...storeText(db, sid, transcript),
        sql(
          db,
          "UPDATE sources SET received=NULL,sharing=CASE WHEN received='quote' THEN ? ELSE sharing END,rev=rev+1 WHERE id=?",
          sharing,
          sid,
        ),
      );
  }
  // Propriétés partagées changées, nouvelles cartes : une révision de la source.
  if (keyDocument)
    batch.push(sql(db, "UPDATE sources SET key_document=1,rev=rev+1 WHERE id=? AND key_document=0", sid));
  if (kind)
    batch.push(sql(db, "UPDATE sources SET kind=?,rev=rev+1 WHERE id=? AND kind<>?", kind, sid, kind));
  if (items.length)
    batch.push(sql(db, "UPDATE sources SET analyzed_at=?,rev=rev+1 WHERE id=? AND analyzed_at IS NOT ?", date, sid, date));
  if (large && !source)
    textParts(transcript).forEach((part, position) =>
      batch.push(sql(db, "INSERT OR IGNORE INTO transcript_parts VALUES(?,?,?)", sid, position, part)),
    );
  // Limit each binding while keeping the entire import in one atomic DB batch.
  const insertPoints = `INSERT INTO proposals(id,source,title,body,category,quote,delivery,scope,milestone,
    maturity,priority,stakeholders,tags,target,base_rev,created)
    SELECT value->>'$.id',?,value->>'$.title',value->>'$.body',value->>'$.category',
    value->>'$.quote',value->>'$.delivery',value->>'$.scope',value->>'$.milestone',value->>'$.maturity',value->>'$.priority',
    value->>'$.stakeholders',value->>'$.tags',value->>'$.target',value->>'$.base_rev',?
    FROM json_each(?) ORDER BY CAST(key AS INTEGER)`;
  let group = [],
    length = 0,
    firstPoint;
  function flush() {
    if (group.length)
      batch.push(
        sql(db, insertPoints, sid, date, "[" + group.join(",") + "]"),
      );
    group = [];
    length = 0;
  }
  const doubts = [];
  for (const item of items) {
    const pointId = id();
    firstPoint ??= pointId;
    const { index, doubt, ...point } = item;
    if (doubt) doubts.push([pointId, doubt]);
    const value = JSON.stringify({ ...point, id: pointId });
    if (length + value.length > partLength) flush();
    group.push(value);
    length += value.length + 1;
  }
  flush();
  for (const [pointId, doubt] of doubts)
    batch.push(
      sql(
        db,
        "INSERT INTO comments(id,entry,proposal,rev,author,agent,body,created) VALUES(?,?,?,?,?,?,?,?)",
        id(),
        null,
        pointId,
        null,
        agentOrigin,
        1,
        doubt,
        date,
      ),
    );
  if (firstPoint)
    batch.push(
      sql(db, "INSERT INTO imports(fingerprint,source,first_point) VALUES(?,?,?)", key, sid, firstPoint),
    );
  const proposed = proposeAnswers(db, found, sid, date);
  batch.push(...proposed);
  let results;
  try {
    results = await db.batch(batch);
  } catch (e) {
    const other = await previous();
    if (other) return { ...other, duplicate: true };
    throw e;
  }
  return {
    source: sid,
    first_point: firstPoint ?? null,
    count: items.length,
    key_document: keyDocument,
    ...(found.length ? { answers: results.slice(-proposed.length).filter((r) => r.changes === 1).length } : {}),
  };
}
// Sortie d'une carte : wiki (fiche, ou fiche en réflexion), wiki + ticket,
// écartée, ou brouillon enregistré (pending).
const outcomes = { wiki: "approved", ticket: "approved", rejected: "rejected", pending: "pending" };
export async function review(db, b, env = {}) {
  const item = await first(
    db,
    "SELECT * FROM proposals WHERE id=?",
    b.id,
  );
  requireThat(item, "Proposition introuvable.", 404);
  const outcome = option(b.outcome, Object.keys(outcomes), "sortie"),
    status = outcomes[outcome];
  requireThat(Number.isInteger(b.rev), "Révision invalide.");
  const withTicket = outcome === "ticket";
  // Commentaire écrit au moment de trancher : il rejoint le fil de la carte.
  const added = typeof b.add_comment === "string" && b.add_comment.trim() ? commentText(b.add_comment) : "";
  const reviewToken = id(),
    props = properties(b, env, item),
    time = now();
  if (item.target && status === "approved") {
    const target = await first(
      db,
      "SELECT c.archived_at FROM entries e JOIN proposals c ON c.id=e.proposal WHERE e.id=?",
      item.target,
    );
    requireThat(!target?.archived_at, "Fiche archivée : la restaurer avant d'appliquer une mise à jour.", 409);
  }
  if (withTicket) await ticketAllowed(db, props, item.target, env);
  const args = [
    str(b.title, "titre", 250),
    str(b.body, "contenu", bodyMax),
    cardType(b.category),
    props.delivery,
    props.scope,
    props.milestone,
    props.maturity,
    props.priority,
    props.stakeholders,
    props.tags,
    status === "pending" ? null : time,
    status,
    reviewToken,
    item.id,
    b.rev,
  ];
  let guard = "";
  if (item.target && status === "approved") {
    guard =
      " AND EXISTS(SELECT 1 FROM entries WHERE id=? AND rev=?)";
    args.push(item.target, item.base_rev);
  }
  const batch = [
    sql(
      db,
      "UPDATE proposals SET title=?,body=?,category=?,delivery=?,scope=?,milestone=?,maturity=?,priority=?,stakeholders=?,tags=?,decided_at=?,status=?,review_token=?,rev=rev+1 WHERE id=? AND rev=? AND status='pending'" +
        guard,
      ...args,
    ),
  ];
  if (added)
    batch.push(
      sql(
        db,
        `INSERT INTO comments(id,entry,proposal,rev,author,agent,body,created)
        SELECT ?,NULL,?,NULL,?,0,?,? WHERE EXISTS(SELECT 1 FROM proposals WHERE id=? AND review_token=?)`,
        id(),
        item.id,
        await me(db, env),
        added,
        time,
        item.id,
        reviewToken,
      ),
    );
  // Une carte validée devient une fiche, ou la révision suivante de sa fiche.
  // Fiche retirée par une annulation, pas encore effacée : elle est reprise.
  const withdrawn = !item.target && (await first(db, "SELECT id FROM entries WHERE proposal=? AND wiki=0", item.id));
  const entry = item.target || withdrawn?.id || id();
  if (status === "approved") {
    if (item.target || withdrawn)
      batch.push(
        sql(
          db,
          "UPDATE entries SET proposal=?,rev=rev+1,wiki=1 WHERE id=? AND EXISTS(SELECT 1 FROM proposals WHERE id=? AND review_token=?)",
          item.id,
          entry,
          item.id,
          reviewToken,
        ),
      );
    else
      batch.push(
        sql(
          db,
          "INSERT INTO entries(id,proposal,rev,wiki) SELECT ?,?,1,1 WHERE EXISTS(SELECT 1 FROM proposals WHERE id=? AND review_token=?)",
          entry,
          item.id,
          item.id,
          reviewToken,
        ),
      );
    batch.push(revision(db, item.id, "arbitrage", time));
    // Les commentaires de la carte rejoignent le fil de la fiche, rattachés à
    // la révision qu'elle devient.
    batch.push(
      sql(
        db,
        `UPDATE comments SET entry=?,rev=(SELECT rev FROM entries WHERE id=?)
        WHERE proposal=? AND entry IS NULL
        AND EXISTS(SELECT 1 FROM entries WHERE id=? AND proposal=?)`,
        entry,
        entry,
        item.id,
        entry,
        item.id,
      ),
    );
  }
  // Le ticket part après le délai d'annulation de la décision.
  if (withTicket)
    batch.push(
      newTicket(db, entry, item.id, time),
      sql(
        db,
        "UPDATE jobs SET requested=? WHERE kind='ticket' AND target IN (SELECT id FROM ticket_exports WHERE proposal=? AND exported_at IS NULL)",
        new Date(Date.now() + undoDelay).toISOString(),
        item.id,
      ),
    );
  const result = await db.batch(batch);
  requireThat(
    result[0].changes === 1,
    "La proposition ou la fiche a changé. Recharge les données avant de poursuivre.",
    409,
  );
  await numberEntries(db);
  return { status };
}
// Annulation d'une décision (interface seulement) : la carte revient à
// trancher, avec ce qui a été décidé. Écartée : rien d'autre. Nouvelle fiche :
// retirée du wiki (wiki=0, révision suivante : la synchronisation efface son
// fichier puis la fiche, opération forget de server/repo.js), son numéro
// libéré. Mise à jour : la version précédente redevient courante, en révision
// suivante (origine undo). Les commentaires de la carte la suivent. Refusée
// si la fiche a changé depuis, si une question porte sur la nouvelle fiche,
// si le ticket demandé est déjà en cours de création, ou pour une retouche du
// dépôt (le fichier fait foi).
export const undoDelay = 15_000;
export async function undoReview(db, b) {
  const item = await first(db, "SELECT * FROM proposals WHERE id=?", str(b.id, "carte", 250));
  requireThat(item, "Proposition introuvable.", 404);
  requireThat(item.status !== "pending", "Carte pas encore tranchée.", 409);
  requireThat(!item.origin?.startsWith("repo"), "Retouche du dépôt : sa décision ne s'annule pas.", 409);
  const changed = "La fiche a changé depuis la décision : elle ne s'annule plus.";
  // La carte revient d'abord ; le reste ne s'applique que si elle est revenue.
  const token = id();
  const card = (baseRev = null) =>
    sql(
      db,
      "UPDATE proposals SET status='pending',decided_at=NULL,review_token=?,rev=rev+1,base_rev=COALESCE(?,base_rev) WHERE id=? AND rev=? AND status=?",
      token,
      baseRev,
      item.id,
      item.rev,
      item.status,
    );
  const back = " AND EXISTS(SELECT 1 FROM proposals WHERE id=? AND review_token=?)",
    mine = [item.id, token];
  const run = async (batch) =>
    requireThat((await db.batch(batch))[0].changes === 1, "La carte a changé. Recharge les données avant de poursuivre.", 409);
  if (item.status === "rejected") {
    await run([card()]);
    return { status: "pending" };
  }
  // Fiche issue de la décision, encore dans cette révision.
  const e = await first(
    db,
    `SELECT e.id,e.rev FROM entries e JOIN revisions r ON r.entry=e.id AND r.rev=e.rev
    WHERE e.proposal=? AND e.wiki=1 AND r.proposal=? AND r.origin='arbitrage'`,
    item.id,
    item.id,
  );
  requireThat(e, changed, 409);
  const ticket = await first(
    db,
    `SELECT t.id,t.exported_at,COALESCE(j.claim_until>?,0) AS claimed FROM ticket_exports t
    LEFT JOIN jobs j ON j.kind='ticket' AND j.target=t.id WHERE t.proposal=?`,
    now(),
    item.id,
  );
  requireThat(!ticket?.exported_at && !ticket?.claimed, "Le ticket est déjà créé ou en cours de création : la décision ne s'annule plus.", 409);
  const at = [e.id, e.rev, item.id];
  if (!item.target) {
    requireThat(!(await first(db, "SELECT 1 AS ok FROM questions WHERE entry=?", e.id)), "Une question porte sur cette fiche : la décision ne s'annule plus.", 409);
    // Tout le fil de la fiche revient à la carte.
    await run([
      card(),
      sql(db, "UPDATE comments SET entry=NULL,rev=NULL,proposal=? WHERE entry=?" + back, item.id, e.id, ...mine),
      sql(db, "DELETE FROM ticket_exports WHERE proposal=? AND exported_at IS NULL" + back, item.id, ...mine),
      sql(db, "DELETE FROM revisions WHERE entry=?" + back, e.id, ...mine),
      sql(db, "UPDATE entries SET wiki=0,rev=rev+1 WHERE id=? AND rev=? AND proposal=?" + back, ...at, ...mine),
    ]);
  } else {
    const before = await first(db, "SELECT proposal FROM revisions WHERE entry=? AND rev=?", e.id, e.rev - 1);
    requireThat(before, changed, 409);
    // La carte suit la version rétablie (base_rev), pour être tranchée de nouveau.
    await run([
      card(e.rev + 1),
      sql(db, "UPDATE comments SET entry=NULL,rev=NULL WHERE proposal=? AND entry=?" + back, item.id, e.id, ...mine),
      sql(db, "DELETE FROM ticket_exports WHERE proposal=? AND exported_at IS NULL" + back, item.id, ...mine),
      sql(db, "UPDATE entries SET proposal=?,rev=rev+1 WHERE id=? AND rev=? AND proposal=?" + back, before.proposal, ...at, ...mine),
      revision(db, before.proposal, "undo", now()),
    ]);
  }
  return { status: "pending" };
}
// Même sortie pour plusieurs cartes d'une pile (wiki ou écartées), chacune
// tranchée comme seule (b.cards : ce que l'interface affiche, brouillons
// compris). Une carte refusée (changée entre-temps, fiche archivée) est passée
// et nommée ; les autres sont tranchées.
export async function reviewBatch(db, b, env = {}) {
  const outcome = option(b.outcome, ["wiki", "rejected"], "sortie");
  requireThat(Array.isArray(b.cards) && b.cards.length && b.cards.length <= 1000, "cards : liste de cartes attendue (1 000 au plus).");
  let done = 0;
  const skipped = [];
  for (const card of b.cards) {
    requireThat(card && typeof card === "object" && typeof card.id === "string", "Carte incorrecte.");
    const item = await first(db, "SELECT status,title FROM proposals WHERE id=?", card.id);
    requireThat(item, "Proposition introuvable.", 404);
    if (item.status !== "pending") {
      skipped.push({ id: card.id, title: item.title, reason: "déjà tranchée" });
      continue;
    }
    try {
      await review(db, { ...card, outcome, add_comment: "" }, env);
      done++;
    } catch (e) {
      if (!(e instanceof Problem)) throw e;
      skipped.push({ id: card.id, title: item.title, reason: e.message });
    }
  }
  return { done, skipped };
}
// Outils MCP des agents : définition et appel (db, arguments, env).
export const tools = [
  {
    name: "submit_proposals",
    description:
      "Soumettre une transcription et ses propositions à la revue humaine : des cartes (points) et les réponses qu'elle apporte aux questions ouvertes (answers). Envoi tout ou rien : si un point ou une réponse est invalide, rien n'est enregistré et la réponse liste chaque refus avec la raison. Renvoyer le même lot ne crée pas de doublon.",
    inputSchema: {
      type: "object",
      properties: {
        source: {
          type: "object",
          properties: {
            title: { type: "string" },
            transcript: { type: "string" },
            url: { type: "string" },
            key_document: {
              type: "boolean",
              description: "Document de référence du projet (devis, cahier des charges…). points peut alors être vide.",
            },
            kind: {
              type: "string",
              description: "Catégorie de la source, parmi celles des paramètres du projet.",
            },
            sharing: {
              type: "string",
              enum: Object.keys(sharings),
              description:
                "Partage dans le dépôt (docs/arbitr/sources/, partagé par git) : full (texte entier), excerpts (passages cités par les cartes et les questions, avec leur contexte) ou local (document confidentiel). Par défaut : full pour un document clé ou sans carte, excerpts sinon. Ne vaut qu'au premier dépôt ; ensuite set_source_sharing.",
            },
          },
          required: ["title", "transcript"],
        },
        points: {
          type: "array",
          items: {
            type: "object",
            properties: {
              title: { type: "string" },
              body: { type: "string" },
              quote: { type: "string" },
              category: {
                type: "string",
                enum: categories,
                description:
                  "Type de l'information : Fonctionnalité (ce que l'utilisateur peut faire, un parcours), Règle métier (contrainte, calcul, condition), Décision projet (organisation, technique, planning, contrat), Glossaire (définition d'un terme). Un point à trancher n'est pas une carte : le poser avec open_questions.",
              },
              maturity: {
                type: "string",
                enum: maturities,
                description:
                  "Fonctionnalité, Règle métier et Décision projet seulement. Réflexion par défaut ; « Décidé » si la source acte la décision ; « Implémenté » si elle indique que c'est déjà en place.",
              },
              scope: {
                type: "string",
                enum: scopes,
                description:
                  "Fonctionnalité et Règle métier seulement. « Inclus » si le devis ou le contrat l'inclut explicitement ; sinon « Évolution » (demande d'évolution de la plateforme, pas encore facturée : hors wiki).",
              },
              delivery: {
                type: "string",
                description: "Livraison prévue, seulement avec scope « Inclus » ; « À définir » sans indication explicite.",
              },
              milestone: {
                type: "string",
                description: "Jalon de l'évolution, seulement avec scope « Évolution » ; « À préciser » sans indication explicite.",
              },
              priority: {
                type: "string",
                description: "Priorité, seulement si la source l'indique.",
              },
              stakeholders: {
                type: "array",
                items: { type: "string" },
                description: "Parties prenantes concernées, parmi celles des paramètres du projet.",
              },
              tags: {
                type: "array",
                items: { type: "string" },
                description:
                  "Thèmes de la carte, pour tous les types : 1 à 3 en général, 10 au plus, courts et en minuscules (module, domaine ou parcours : « paiement », « espace client »). Réutilise un tag du wiki quand il convient ; n'en crée un nouveau que pour un thème absent.",
              },
              target: {
                type: "string",
                description:
                  "Uniquement pour réviser une fiche validée existante : son id ou son identifiant WIKI-<n> (champs id et ref de read_wiki, ou arbitr: et ref: dans le fichier Markdown du wiki). Absent pour une nouvelle carte. Ce n'est pas un fichier de code.",
              },
              base_rev: {
                type: "integer",
                minimum: 1,
                description:
                  "Avec target, et seulement avec lui : révision de la fiche sur laquelle la modification se base (champ revision de read_wiki, ou revision: dans le fichier). Si la fiche a changé depuis, l'envoi est refusé.",
              },
              doubt: {
                type: "string",
                description:
                  "Doute sur la transcription d'un passage dont dépend la carte (mot incompréhensible, nom, chiffre ou terme métier douteux) : le passage, la lecture retenue et les autres possibles. Ajouté en commentaire de la carte. Vide sans doute.",
              },
            },
            required: ["title", "body", "quote", "category"],
          },
        },
        answers: {
          type: "array",
          description:
            "Réponses que le document apporte aux questions ouvertes (list_questions), directement et sans déduction. Un humain confirme chacune ; la question reste ouverte d'ici là.",
          items: answerSchema,
        },
      },
      required: ["source"],
    },
    // Valeurs paramétrées du projet et tags déjà utilisés dans le wiki.
    adapt(schema, env, tags) {
      const set = settings(env);
      const point = schema.properties.points.items.properties;
      point.delivery.enum = [undecided, ...set.deliveries];
      point.milestone.enum = [unspecified, ...set.milestones];
      point.priority.enum = ["", ...set.priorities];
      if (set.stakeholders.length) point.stakeholders.items.enum = set.stakeholders;
      else point.stakeholders.description += " Aucune n'est paramétrée : ne pas renseigner.";
      point.tags.description += tags.length
        ? " Tags du wiki : " + tags.slice(0, 100).map((t) => "« " + t + " »").join(", ") + "."
        : " Aucun tag dans le wiki pour l'instant.";
      if (set.sourceKinds.length) schema.properties.source.properties.kind.enum = set.sourceKinds;
    },
    run: (db, a, env) => ingest(db, a, env),
  },
];
// Routes POST de l'interface : (db, corps, env).
export const routes = {
  "/api/import": ingest,
  "/api/review": review,
  "/api/review/batch": reviewBatch,
  "/api/review/undo": undoReview,
};
