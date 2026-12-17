// Synchronise le wiki d'arbitr avec les fiches Markdown du dépôt (docs/arbitr).
//
// Les fichiers font foi pour ce qui est publié : ils arrivent par git (pull,
// changement de branche, clone) ou par une retouche à la main. La base locale
// garde le travail d'arbitrage. Pour chaque fiche :
// - la base a validé une révision pas encore écrite : on écrit le fichier ;
// - sinon le fichier fait foi : révision différente → la base l'adopte ;
//   même révision mais texte différent → retouche à la main, soumise à
//   l'arbitrage ; fichier disparu → la fiche n'est plus publiée.
//
// Le dossier du wiki ne contient que les fiches en vigueur (décidées ou
// implémentées, incluses au périmètre) ; les fiches en réflexion, où rien
// n'est décidé, sont rangées dans son sous-dossier reflexion/, les évolutions
// (hors du périmètre facturé) dans evolutions/, chacun avec son index.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  allProps,
  categories,
  evolution,
  included,
  isEvolution,
  maxTags,
  newerAnalysis,
  normalTag,
  reflection,
  scopes,
  typeProps,
  unspecified,
  wikiRef,
} from "../shared/model.js";
import { settings } from "../server/settings.js";
import { slug } from "./project.mjs";

const yaml = (v) => JSON.stringify(String(v ?? ""));
// Ligne lisible sous le titre d'une fiche archivée (l'en-tête fait foi).
const archiveLabel = "**Fiche archivée";
// Ligne sous le titre d'une fiche en réflexion.
const reflectionLabel = "**En réflexion**";
export const reflectionDir = "reflexion";
const inReflection = (e) => e.maturity === reflection;
// Ligne sous le titre d'une évolution, avec son jalon.
const evolutionLabel = "**Évolution**";
export const evolutionsDir = "evolutions";
// Chemin d'une fiche, relatif au dossier du wiki.
export const ficheFolder = (e) =>
  inReflection(e) ? reflectionDir + "/" : isEvolution(e) ? evolutionsDir + "/" : "";
const day = (iso) => String(iso).slice(0, 10);
const frenchDay = (iso) => day(iso).split("-").reverse().join("/");

const sourceLabel = "**Source :** ";
// Titre d'une source, lien vers son fichier s'il est dans le dépôt (file :
// relatif au dossier du wiki ; up : chemin de ce dossier depuis le fichier).
const sourceLink = (s, up) => (s.file ? "[" + linkText(s.title) + "](" + up + s.file + ")" : s.title);
const linkText = (t) => oneLine(t).replace(/[[\]]/g, "");
const parties = (v) => (Array.isArray(v) ? v : JSON.parse(v || "[]"));
// Tags : liste JSON en base ; dans le fichier, la ligne n'est écrite que s'il y en a.
const tagsOf = (v) => (Array.isArray(v) ? v : typeof v === "string" && v.startsWith("[") ? JSON.parse(v) : []);
// Dernier ticket exporté : { tool, ref, url, at } en base, clés françaises dans
// le fichier ; retiré de la fiche : { removed, at } (« retire » dans le fichier).
const ticketOf = (v) => (typeof v === "string" ? JSON.parse(v) : v || null);
const newer = (a, b) => !!a && (!b || a.at > b.at);


// Commentaires : section « ## Commentaires » en fin de fichier. Chaque
// commentaire commence par une ligne lisible (auteur, date, révision) qui porte
// un marqueur invisible : identifiant, date exacte, révision, agent. Ils
// s'ajoutent sans se modifier : deux postes qui commentent la même fiche
// gardent les deux (fusion par identifiant ; pour un même identifiant, le
// fichier fait foi).
const commentsTitle = "## Commentaires";
const commentMark = /^\*\*(.*?)\*\*.*<!-- arbitr-commentaire (.*?) -->\s*$/;
const noName = "Sans nom";
const authorLabel = (c) => c.author || noName;
const byDate = (a, b) => (a.created || "").localeCompare(b.created || "") || a.id.localeCompare(b.id);
function renderComments(list) {
  if (!list?.length) return [];
  const lines = [commentsTitle, ""];
  for (const c of [...list].sort(byDate))
    lines.push(
      "**" + authorLabel(c).replace(/\*/g, "") + "**" +
        (c.created ? " · " + frenchDay(c.created) : "") +
        (c.rev ? " · révision " + c.rev : "") +
        " <!-- arbitr-commentaire id=" + c.id +
        (c.created ? " date=" + c.created : "") +
        (c.rev ? " rev=" + c.rev : "") +
        (c.agent ? " agent" : "") +
        " -->",
      "",
      c.body.trim(),
      "",
    );
  return lines;
}
// Début de la section des commentaires dans les lignes d'un fichier (-1 sinon) :
// le titre, suivi d'un commentaire marqué.
const commentsStart = (lines) => sectionStart(lines, commentsTitle, (l) => commentMark.test(l));
// Section des analyses : son titre, suivi du titre d'une analyse.
const analysesStart = (lines) => sectionStart(lines, analysesTitle, (l) => l.startsWith("### "));
function parseComments(lines) {
  const list = [];
  for (const line of lines) {
    const m = line.match(commentMark);
    if (m) {
      const attrs = Object.fromEntries(
        m[2].split(/\s+/).filter(Boolean).map((a) => {
          const i = a.indexOf("=");
          return i < 0 ? [a, true] : [a.slice(0, i), a.slice(i + 1)];
        }),
      );
      if (!attrs.id) continue;
      const created = typeof attrs.date === "string" ? attrs.date : "";
      const author = m[1].trim();
      list.push({
        id: attrs.id,
        author: author === noName ? "" : author,
        agent: attrs.agent === true,
        created,
        rev: /^\d+$/.test(attrs.rev || "") ? Number(attrs.rev) : null,
        body: [],
      });
    } else if (list.length) list.at(-1).body.push(line);
  }
  return list.map((c) => ({ ...c, body: c.body.join("\n").trim() })).filter((c) => c.body);
}

// Analyses : vérification du code et commentaire IA de la fiche, gardés par
// écrit avec leur date, dans la section « ## Analyses » avant les
// commentaires. Une ligne lisible par analyse porte un marqueur invisible :
// sorte, date exacte, révision analysée si le contenu a changé depuis, et pour
// le commentaire IA ses données (fiches et documents cités). Entre deux
// postes, la plus à jour l'emporte (newerAnalysis).
const analysesTitle = "## Analyses";
const analysisMark = /<!-- arbitr-analyse (code|ia) date=(\S+)(?: rev=(\d+))?(?: data=(.*?))? -->\s*$/;
const aiOf = (v) => (typeof v === "string" ? JSON.parse(v) : v || null);
const oneLine = (t) => String(t).replace(/\s*\n\s*/g, " ").trim();
// Données dans un commentaire HTML : « > » échappé, pour ne jamais le fermer.
const markData = (v) => JSON.stringify(v).replace(/>/g, "\\u003e");
function renderAnalyses(e) {
  const lines = [];
  const since = (rev) => (rev ? " · sur la révision " + rev + ", modifiée depuis" : "");
  const mark = (kind, at, rev, data) =>
    " <!-- arbitr-analyse " + kind + " date=" + at + (rev ? " rev=" + rev : "") + (data ? " data=" + markData(data) : "") + " -->";
  if (e.code_status)
    lines.push(
      "### Vérification du code",
      "",
      "**" + e.code_status + "** · " + frenchDay(e.checked_at) + since(e.code_rev) + mark("code", e.checked_at, e.code_rev),
      "",
      e.code_comment.trim(),
      "",
    );
  const ai = aiOf(e.ai_review);
  if (ai) {
    lines.push(
      "### Commentaire IA",
      "",
      "**" + ai.recommendation + "** · " + frenchDay(e.ai_at) + since(e.ai_rev) + mark("ia", e.ai_at, e.ai_rev, ai),
      "",
      ai.summary.trim(),
      "",
    );
    const refs = [
      ...ai.wiki.map((w) => "- " + w.relation + " : « " + oneLine(w.title) + " » — " + oneLine(w.note)),
      ...ai.documents.map((d) => "- Document clé « " + oneLine(d.title) + " » — " + oneLine(d.note) + (d.quote ? " (« " + oneLine(d.quote) + " »)" : "")),
    ];
    if (refs.length) lines.push(...refs, "");
  }
  return lines.length ? [analysesTitle, "", ...lines] : [];
}
// Analyses lues dans les lignes de leur section : { code, ai }, chacune
// { at, rev, … } ou null. Le texte lisible n'est pas relu, sauf le constat
// et le commentaire de la vérification du code.
function parseAnalyses(lines) {
  const found = { code: null, ai: null };
  let open = null;
  for (const line of lines) {
    const m = line.match(analysisMark);
    if (m) {
      const at = m[2],
        rev = m[3] ? Number(m[3]) : null;
      open = null;
      if (m[1] === "code") {
        const status = line.match(/^\*\*(.*?)\*\*/)?.[1];
        if (status) open = found.code = { at, rev, status, comment: [] };
      } else
        try {
          found.ai = { at, rev, review: JSON.parse(m[4]) };
        } catch {}
    } else if (line.startsWith("#")) open = null;
    else if (open) open.comment.push(line);
  }
  if (found.code) found.code.comment = found.code.comment.join("\n").trim();
  if (!found.code?.comment) found.code = null;
  return found;
}
// Début d'une section (titre suivi d'une ligne qui y appartient), -1 sinon.
function sectionStart(lines, title, belongs) {
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].trim() !== title) continue;
    const next = lines.slice(i + 1).find((l) => l.trim());
    if (next && belongs(next)) return i;
  }
  return -1;
}

// e : { id, ref, revision, title, body, category, maturity, priority, stakeholders,
//       tags, scope, delivery, milestone, archived_at, archive_reason, external_ticket,
//       source: { title, url, quote }, comments: [{ id, author, agent, body, created, rev }],
//       code_status, code_comment, checked_at, code_rev, ai_review, ai_at, ai_rev }
export function render(e) {
  const lines = [
    "---",
    "arbitr: " + e.id,
    ...(e.ref ? ["ref: " + wikiRef(e.ref)] : []),
    "revision: " + e.revision,
    "categorie: " + yaml(e.category),
  ];
  if (e.archived_at) {
    lines.push("archivee: " + yaml(day(e.archived_at)));
    if (e.archive_reason) lines.push("motif_archivage: " + yaml(e.archive_reason));
  }
  // Seules les propriétés du type de la fiche sont écrites (maturité et
  // périmètre vides : sans objet pour ce type).
  if (e.maturity) lines.push("maturite: " + yaml(e.maturity));
  if (e.category !== "Glossaire")
    lines.push("priorite: " + yaml(e.priority), "parties: " + JSON.stringify(parties(e.stakeholders)));
  if (e.scope) lines.push("perimetre: " + yaml(e.scope));
  if (e.scope === included) lines.push("livraison: " + yaml(e.delivery));
  if (e.scope === evolution) lines.push("jalon: " + yaml(e.milestone || unspecified));
  if (tagsOf(e.tags).length) lines.push("tags: " + JSON.stringify(tagsOf(e.tags)));
  lines.push("source: " + yaml(e.source.title));
  if (e.source.id) lines.push("source_id: " + yaml(e.source.id));
  if (e.source.url) lines.push("lien: " + yaml(e.source.url));
  const t = ticketOf(e.external_ticket);
  if (t?.removed) lines.push("ticket: " + JSON.stringify({ retire: true, date: t.at }));
  else if (t)
    lines.push("ticket: " + JSON.stringify({ outil: t.tool, reference: t.ref, lien: t.url || "", date: t.at }));
  lines.push("---", "", "# " + e.title, "");
  if (e.archived_at)
    lines.push(
      archiveLabel + " le " + frenchDay(e.archived_at) + "**, elle n'est plus en vigueur." +
        (e.archive_reason ? " Motif : " + e.archive_reason.replace(/\s*\n\s*/g, " ") : ""),
      "",
    );
  if (inReflection(e) && !e.archived_at)
    lines.push(reflectionLabel + " : rien n'est décidé, ne pas implémenter.", "");
  else if (isEvolution(e) && !e.archived_at)
    lines.push(
      evolutionLabel + " · jalon " + (e.milestone || unspecified) + " : hors du périmètre facturé, ne pas implémenter.",
      "",
    );
  lines.push(e.body, "");
  // Source partagée dans le dépôt : un lien vers son fichier.
  const cite = sourceLink(e.source, ficheFolder(e) ? "../" : "");
  if (e.source.quote) lines.push(...e.source.quote.split("\n").map((l) => "> " + l), "> — " + cite, "");
  else lines.push(sourceLabel + cite, "");
  lines.push(...renderAnalyses(e), ...renderComments(e.comments));
  return lines.join("\n");
}

// Propriétés sans objet selon le type.
const unused = (category) => allProps.filter((k) => !(typeProps[category] ?? allProps).includes(k));
// Tags lus dans un fichier, écrits comme le serveur les enregistre (tagList
// dans server/properties.js), sans doublon.
const normalTags = (list) => [
  ...new Set(
    list
      .filter((t) => typeof t === "string")
      .map((t) => normalTag(t).slice(0, 40))
      .filter(Boolean),
  ),
].slice(0, maxTags);
// Lecture tolérante : une fiche retouchée à la main reste lisible.
// En-tête d'un fichier (meta) et la suite (rest) ; null sans en-tête.
function frontMatter(text) {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!m) return null;
  const meta = {};
  for (const line of m[1].split(/\r?\n/)) {
    const i = line.indexOf(":");
    if (i < 0) continue;
    let v = line.slice(i + 1).trim();
    if (v.startsWith('"') || v.startsWith("[") || v.startsWith("{"))
      try {
        v = JSON.parse(v);
      } catch {}
    meta[line.slice(0, i).trim()] = v;
  }
  return { meta, rest: m[2] };
}
// Citation de la source : le dernier bloc de lignes « > », en fin de texte (le
// contenu peut lui-même contenir des citations) ; -1 sans citation.
function quoteStart(lines) {
  let i = lines.findLastIndex((l) => l.startsWith(">"));
  if (i < 0 || lines.slice(i + 1).some((l) => l.trim())) return -1;
  while (i > 0 && lines[i - 1].startsWith(">")) i--;
  return i;
}
export function parse(text) {
  const meta = frontMatter(text)?.meta;
  if (!meta?.arbitr) return null;
  // Commentaires : tout ce qui suit leur titre ; analyses : leur section,
  // avant les commentaires ; head : le fichier sans elles.
  const all = text.split("\n"),
    clean = all.map((l) => l.replace(/\r$/, "")),
    start = commentsStart(clean),
    end = start < 0 ? all.length : start,
    from = analysesStart(clean.slice(0, end)),
    cut = from < 0 ? start : from,
    head = cut < 0 ? text : all.slice(0, cut).join("\n"),
    comments = start < 0 ? [] : parseComments(clean.slice(start + 1)),
    analyses = from < 0 ? { code: null, ai: null } : parseAnalyses(clean.slice(from + 1, end));
  const lines = head.match(/^---\r?\n[\s\S]*?\r?\n---\r?\n?([\s\S]*)$/)[1].split(/\r?\n/);
  const t = lines.findIndex((l) => l.startsWith("# "));
  const rest = lines
    .slice(t + 1)
    .filter((l) => !l.startsWith(archiveLabel) && !l.startsWith(reflectionLabel) && !l.startsWith(evolutionLabel));
  const q = quoteStart(rest);
  const sl = rest.findLastIndex((l) => l.startsWith(sourceLabel));
  const bodyEnd = [q, sl].filter((i) => i >= 0).reduce((a, b) => Math.min(a, b), rest.length);
  const quoteLines = [];
  for (let i = q; q >= 0 && i < rest.length && rest[i].startsWith(">"); i++)
    quoteLines.push(rest[i].replace(/^> ?/, ""));
  if (quoteLines.length > 1 && quoteLines.at(-1).startsWith("— ")) quoteLines.pop();
  const fiche = {
    id: meta.arbitr,
    ref: /^WIKI-\d+$/i.test(meta.ref || "") ? Number(meta.ref.slice(5)) : undefined,
    revision: Number(meta.revision),
    title: t >= 0 ? lines[t].slice(2).trim() : "",
    body: rest.slice(0, bodyEnd).join("\n").trim(),
    category: meta.categorie,
    // Propriété absente du fichier : celle de la base.
    maturity: meta.maturite,
    priority: meta.priorite,
    stakeholders: meta.parties === undefined ? undefined : parties(meta.parties),
    // Absents : aucun tag. Une ligne « tags: a, b » écrite à la main se lit aussi.
    tags: normalTags(Array.isArray(meta.tags) ? meta.tags : typeof meta.tags === "string" ? meta.tags.split(",") : []),
    // Périmètre inconnu (écrit à la main) : celui de la base.
    scope: scopes.includes(meta.perimetre) ? meta.perimetre : undefined,
    delivery: meta.livraison,
    milestone: meta.jalon,
    source: meta.source,
    source_id: meta.source_id || null,
    url: meta.lien || "",
    quote: quoteLines.join("\n"),
    comments,
    analyses,
    head,
    // Absent : fiche en vigueur.
    archived_at: meta.archivee || "",
    archive_reason: meta.archivee ? meta.motif_archivage || "" : "",
    // Ticket retiré : { removed, at }, pour que le retrait l'emporte s'il est plus récent.
    ticket:
      meta.ticket && typeof meta.ticket === "object"
        ? meta.ticket.retire
          ? { removed: true, at: meta.ticket.date }
          : { tool: meta.ticket.outil, ref: meta.ticket.reference, url: meta.ticket.lien || "", at: meta.ticket.date }
        : null,
  };
  // Propriété sans objet pour le type (écrite à la main) : ignorée.
  for (const k of unused(fiche.category)) fiche[k] = undefined;
  return fiche;
}

// b : fiche lue dans le dépôt ; une propriété qu'elle ne porte pas ne compte pas.
const sameFields = (a, b) =>
  ["title", "body", "category", "maturity", "priority", "scope", "quote"].every(
    (k) => b[k] === undefined || (a[k] || "") === (b[k] || ""),
  ) &&
  (b.scope !== included || b.delivery === undefined || a.delivery === b.delivery) &&
  (b.scope !== evolution || b.milestone === undefined || a.milestone === b.milestone) &&
  (b.stakeholders === undefined ||
    JSON.stringify(parties(a.stakeholders)) === JSON.stringify(b.stakeholders)) &&
  JSON.stringify(tagsOf(a.tags)) === JSON.stringify(tagsOf(b.tags)) &&
  !!a.archived_at === !!b.archived_at &&
  (!a.archived_at || (a.archive_reason || "") === (b.archive_reason || ""));
const sameComment = (a, b) =>
  (a.author || "") === (b.author || "") &&
  !!a.agent === !!b.agent &&
  a.body === b.body &&
  (a.created || "") === (b.created || "") &&
  (a.rev ?? null) === (b.rev ?? null);
// Analyses du fichier plus à jour que celles de la base : opérations qui les
// font entrer en base ; e prend leurs valeurs (le fichier n'est pas réécrit
// pour elles). Renvoie vrai si la base en a une que le fichier n'a pas.
function analysisPlan(e, f, ops) {
  const kinds = {
    code: ["checked_at", "code_rev", (a) => ({ code_status: a.status, code_comment: a.comment })],
    ai: ["ai_at", "ai_rev", (a) => ({ ai_review: a.review })],
  };
  let missing = false;
  for (const [kind, [atKey, revKey, values]] of Object.entries(kinds)) {
    const theirs = f.analyses[kind],
      mine = e[atKey] && { at: e[atKey], rev: e[revKey] ?? e.revision };
    if (theirs && (!mine || newerAnalysis({ at: theirs.at, rev: theirs.rev ?? f.revision }, mine))) {
      ops.push({ op: "analysis", id: f.id, kind, ...theirs });
      Object.assign(e, values(theirs), { [atKey]: theirs.at, [revKey]: theirs.rev });
    } else if (mine && (!theirs || theirs.at !== mine.at)) missing = true;
  }
  return missing;
}
// fileOf : fichier de chaque source dans le dépôt, par id (sources/…).
const asEntry = (r, fileOf) => ({
  ...r,
  source: { id: r.source_id, title: r.source_title, url: r.source_url, quote: r.quote, file: fileOf.get(r.source_id) },
});

// Fiches du wiki et de ses sous-dossiers reflexion/ et evolutions/ ; file : chemin relatif.
export function ficheFiles(dir) {
  const files = [];
  for (const folder of ["", reflectionDir + "/", evolutionsDir + "/"]) {
    let list = [];
    try {
      list = readdirSync(join(dir, folder));
    } catch {}
    for (const name of list) if (name.endsWith(".md") && name !== "README.md") files.push(folder + name);
  }
  return files;
}
function readFiches(dir) {
  const fiches = new Map(),
    names = new Map();
  for (const file of ficheFiles(dir)) {
    const text = readFileSync(join(dir, file), "utf8");
    const fiche = parse(text);
    if (!fiche || fiche.id === "index") continue;
    fiches.set(fiche.id, { ...fiche, file, text });
    names.set(file, fiche.id);
  }
  return { fiches, names };
}

async function json(res) {
  const body = await res.json();
  if (!res.ok) throw new Error(body.error || "HTTP " + res.status);
  return body;
}

async function run({ root, config, call }, log = () => {}, depth = 0) {
  const dir = join(root, config.wiki);
  mkdirSync(dir, { recursive: true });
  const { fiches, names } = readFiches(dir);
  const { entries, edits, questions, sources, held, deleted } = await json(await call("/api/repo/state"));
  const withdrawn = new Set(held),
    removed = new Set(deleted);
  // Sources d'abord : une fiche ou une question adoptée trouve sa source, et
  // renvoie à son fichier.
  const sdir = join(dir, sourcesDir),
    kept = sourcePlan(sdir, sources);
  const sourceFileOf = new Map([...kept.names].map(([file, id]) => [id, sourcesDir + "/" + file]));
  const ops = [...kept.ops],
    writes = [],
    removes = [],
    // Après les fiches adoptées : un commentaire suppose sa fiche en base.
    commentOps = [];
  const known = new Set();
  // Fiche adoptée alors que la base a des commentaires absents du fichier : un
  // second passage réécrit le fichier.
  let again = false;
  // Numéro de chaque fiche, celui du fichier s'il en porte un (il fait foi).
  const refOf = (x) => fiches.get(x.id)?.ref ?? x.ref;
  for (const row of entries) {
    const e = asEntry(row, sourceFileOf),
      f = fiches.get(e.id);
    known.add(e.id);
    // Décision annulée : la fiche retirée (fichier effacé, puis fiche oubliée au
    // passage suivant) ; les commentaires revenus à la carte restent hors du fichier.
    const gone = !e.wiki && e.status !== "approved";
    if (f) f.comments = f.comments.filter((c) => !withdrawn.has(c.id));
    // Commentaires : ceux du fichier (nouveaux ou changés) entrent en base ;
    // ceux de la base manquent au fichier → il est réécrit.
    let missing = false;
    if (f) {
      const mine = new Map((e.comments ?? []).map((c) => [c.id, c]));
      const incoming = f.comments.filter((c) => !mine.has(c.id) || !sameComment(mine.get(c.id), c));
      if (incoming.length) commentOps.push({ op: "comments", id: e.id, comments: incoming });
      for (const c of f.comments) mine.set(c.id, c);
      missing = [...mine.keys()].some((k) => !f.comments.some((c) => c.id === k));
      e.comments = [...mine.values()];
      // Analyses : la plus à jour l'emporte ; celle de la base manque au fichier → réécrit.
      if (analysisPlan(e, f, commentOps)) missing = true;
    }
    // Numéro changé dans le dépôt : la base l'adopte, sauf s'il est déjà pris
    // par une fiche au plus petit id (elle le garde ; le fichier est réécrit).
    if (
      f?.ref &&
      f.ref !== e.ref &&
      !entries.some((o) => o.id < e.id && refOf(o) === f.ref)
    ) {
      ops.push({ op: "ref", id: e.id, ref: f.ref });
      e.ref = f.ref;
    }
    // Ticket exporté ailleurs (reçu par git) : le plus récent l'emporte.
    if (f && newer(f.ticket, ticketOf(e.external_ticket))) {
      ops.push({ op: "ticket", id: e.id, ticket: f.ticket });
      e.external_ticket = f.ticket;
    }
    // Le dépôt a reçu une révision plus récente que celle validée ici (git pull
    // pendant l'arbitrage) : la version du dépôt l'emporte.
    if (f && e.synced_rev != null && f.revision > e.synced_rev && f.revision >= e.revision) {
      if (e.revision > e.synced_rev)
        log("« " + e.title + " » : la révision du dépôt remplace la validation locale.");
      ops.push({ op: "adopt", fiche: f });
      again ||= missing;
      continue;
    }
    if (e.synced_rev == null || e.revision > e.synced_rev) {
      // Validation faite dans arbitr : on l'écrit dans le dépôt.
      if (e.wiki) writes.push(e);
      else if (f) removes.push(f.file);
      ops.push({ op: "synced", id: e.id, rev: e.revision });
      again ||= gone;
      continue;
    }
    if (!f) {
      if (gone) ops.push({ op: "forget", id: e.id });
      else if (e.wiki) ops.push({ op: "unpublish", id: e.id });
      continue;
    }
    if (f.revision !== e.revision || !e.wiki) {
      ops.push({ op: "adopt", fiche: f });
      again ||= missing;
      continue;
    }
    const open = edits.filter((x) => x.target === e.id && x.status === "pending");
    // Fiche identique, aux analyses et commentaires près (ils ne font pas de révision).
    if (render({ ...e, comments: [], code_status: null, ai_review: null }) === f.head) {
      for (const x of open) ops.push({ op: "cancel", proposal: x.id });
      // Commentaires à écrire, ou fichier rangé dans le mauvais dossier (déplacé
      // à la main) : on le réécrit.
      if (render(e) !== f.text || !f.file.startsWith(ficheFolder(e)) || (!ficheFolder(e) && f.file.includes("/")))
        writes.push(e);
      continue;
    }
    // Même contenu, autrement écrit (en-tête remis en forme à la main) : on
    // réécrit le fichier, sans retouche à arbitrer.
    if (sameFields(e, f) && !open.length) {
      writes.push(e);
      continue;
    }
    const same = edits.find(
      (x) => x.target === e.id && x.base_rev === e.revision && sameFields(x, f),
    );
    if (same?.status === "rejected") {
      writes.push(e);
      ops.push({ op: "reverted", proposal: same.id });
    }
    else if (!same) ops.push({ op: "propose", fiche: f });
  }
  // Fichier d'une fiche supprimée ici : retiré, pas adopté.
  for (const f of fiches.values())
    if (removed.has(f.id)) removes.push(f.file);
    else if (!known.has(f.id)) {
      ops.push({ op: "adopt", fiche: f });
      if (f.comments.length) commentOps.push({ op: "comments", id: f.id, comments: f.comments });
      analysisPlan({}, f, commentOps);
    }
  ops.push(...commentOps);
  // Questions, après les fiches (une question peut porter sur une fiche adoptée).
  const qdir = join(dir, questionsDir);
  for (const q of questions) q.source_file = sourceFileOf.get(q.source_id);
  const shared = questionPlan(qdir, questions, removed);
  ops.push(...shared.ops);
  again ||= shared.again || kept.again;

  let renumbered = 0;
  if (ops.length) {
    const r = await json(await call("/api/repo/apply", { ops }));
    for (const e of r.errors)
      log((e.op?.startsWith("question") ? "Question " : e.op?.startsWith("source") ? "Source " : "Fiche ") + (e.id || "?") + " ignorée :", e.error);
    renumbered = r.renumbered;
  }
  writeSources(sdir, kept);
  writeQuestions(qdir, shared);
  for (const file of removes) {
    rmSync(join(dir, file), { force: true });
    names.delete(file);
  }
  for (const e of writes) {
    const old = fiches.get(e.id)?.file;
    if (old) names.delete(old);
    // Le dossier suit la maturité et le périmètre : une fiche décidée quitte
    // reflexion/, une évolution incluse quitte evolutions/.
    const folder = ficheFolder(e);
    let name = folder + slug(e.title) + ".md",
      n = 2;
    while ((names.has(name) && names.get(name) !== e.id) || name === folder + "README.md")
      name = folder + slug(e.title) + "-" + n++ + ".md";
    if (old && old !== name) rmSync(join(dir, old), { force: true });
    if (folder) mkdirSync(join(dir, folder), { recursive: true });
    writeFileSync(join(dir, name), render(e));
    names.set(name, e.id);
  }

  // Index des fiches publiées.
  const published = new Map(
    (await json(await call("/api/wiki"))).map((e) => [e.id, e]),
  );
  const all = [...names]
    .filter(([, id]) => published.has(id))
    .map(([file, id]) => ({ file, e: published.get(id) }))
    .sort((a, b) => a.e.title.localeCompare(b.e.title, "fr"));
  const inFolder = (folder) =>
    all.filter((x) => x.file.startsWith(folder + "/")).map((x) => ({ ...x, file: x.file.slice(folder.length + 1) }));
  const wikiFiles = all.filter((x) => !x.file.includes("/")),
    reflectionFiles = inFolder(reflectionDir),
    evolutionFiles = inFolder(evolutionsDir);
  const pending = reflectionFiles.filter((x) => !x.e.archived_at).length,
    asked = evolutionFiles.filter((x) => !x.e.archived_at).length;
  const current = shared.ops.length ? (await json(await call("/api/repo/state"))).questions : questions;
  const opened = current.filter((q) => q.status === "open").length;
  let indexes = writeIndex(
    dir,
    "Wiki du projet",
    wikiFiles,
    "Aucune fiche validée.",
    [
      ...(reflectionFiles.length
        ? [`Les fiches en réflexion (${pending}), où rien n'est encore décidé, sont rangées à part : [${reflectionDir}/README.md](${reflectionDir}/README.md).`, ""]
        : []),
      ...(evolutionFiles.length
        ? [`Les évolutions (${asked}), hors du périmètre facturé, sont rangées à part : [${evolutionsDir}/README.md](${evolutionsDir}/README.md).`, ""]
        : []),
      ...(current.length
        ? [`Les questions du projet (${opened} ouverte${opened > 1 ? "s" : ""}) : [${questionsDir}/README.md](${questionsDir}/README.md).`, ""]
        : []),
      ...(kept.names.size
        ? [`Les sources du projet (${kept.names.size}), en texte entier ou en extraits : [${sourcesDir}/README.md](${sourcesDir}/README.md).`, ""]
        : []),
    ],
  );
  indexes += writeQuestionIndex(qdir, current, shared.names);
  const sourceRows = kept.ops.length ? (await json(await call("/api/repo/state"))).sources : sources;
  indexes += writeSourceIndex(sdir, sourceRows, kept.names);
  const reflectionIndex = join(dir, reflectionDir, "README.md");
  if (reflectionFiles.length)
    indexes += writeIndex(join(dir, reflectionDir), "Fiches en réflexion", reflectionFiles, "", [
      "Rien n'est décidé pour ces fiches : ne pas les implémenter. Une fiche décidée rejoint le [wiki](../README.md), sous le même identifiant.",
      "",
    ]);
  else if (existsSync(reflectionIndex)) {
    rmSync(reflectionIndex);
    indexes++;
  }
  // Évolutions : regroupées par jalon (« À préciser », puis ceux des paramètres).
  const evolutionIndex = join(dir, evolutionsDir, "README.md");
  if (evolutionFiles.length) {
    const order = [unspecified, ...settings({ SETTINGS: { get: () => config } }).milestones];
    const rank = (m) => (order.includes(m) ? order.indexOf(m) : order.length);
    const milestones = [...new Set(evolutionFiles.map((x) => x.e.milestone || unspecified))].sort(
      (a, b) => rank(a) - rank(b) || a.localeCompare(b, "fr"),
    );
    indexes += writeIndex(
      join(dir, evolutionsDir),
      "Évolutions",
      evolutionFiles,
      "",
      [
        "Demandes d'évolution de la plateforme, hors du périmètre facturé : ne pas les implémenter. Une évolution incluse au périmètre rejoint le [wiki](../README.md), sous le même identifiant.",
        "",
      ],
      milestones.map((m) => ["Jalon " + m, (e) => (e.milestone || unspecified) === m]),
    );
  } else if (existsSync(evolutionIndex)) {
    rmSync(evolutionIndex);
    indexes++;
  }
  const done =
    ops.length + writes.length + removes.length + shared.writes.length + shared.removes.length +
    kept.writes.length + kept.removes.length + indexes;
  // Fiches (re)numérotées par le serveur : un second passage réécrit leurs fichiers.
  return (renumbered || again) && depth < 2 ? done + (await run({ root, config, call }, log, depth + 1)) : done;
}

// Questions : une par fichier dans questions/, avec leur index. Partagées par
// git comme les fiches, sans arbitrage : le fichier fait foi dès qu'il diffère
// de la base, sauf si la base a une révision pas encore écrite. L'hypothèse IA
// et la réponse proposée restent locales.
export const questionsDir = "questions";
const questionStatus = { open: "ouverte", answered: "répondue", dropped: "sans suite" };
// Ligne lisible sous le titre (l'en-tête fait foi) et titre de la réponse.
const ficheLine = "**Fiche concernée :** ";
const answerTitle = "## Réponse";
// q : question de /api/repo/state.
export function renderQuestion(q) {
  const lines = ["---", "arbitr: " + q.id];
  if (q.ref) lines.push("ref: Q-" + q.ref);
  lines.push("revision: " + q.revision, "statut: " + yaml(questionStatus[q.status]));
  if (q.asked_by) lines.push("origine: " + yaml(q.asked_by));
  if (q.asked_to) lines.push("destinataire: " + yaml(q.asked_to));
  if (q.priority) lines.push("priorite: " + yaml(q.priority));
  if (tagsOf(q.tags).length) lines.push("tags: " + JSON.stringify(tagsOf(q.tags)));
  if (q.entry) lines.push("fiche: " + yaml(q.entry));
  if (q.source_title) lines.push("source: " + yaml(q.source_title));
  if (q.source_title && q.source_id) lines.push("source_id: " + yaml(q.source_id));
  if (q.source_url) lines.push("lien: " + yaml(q.source_url));
  lines.push("creee: " + yaml(q.created));
  if (q.status === "answered") lines.push("repondue: " + yaml(q.answered_at));
  lines.push("---", "", "# " + oneLine(q.title), "");
  if (q.entry) lines.push(ficheLine + (q.entry_ref ? wikiRef(q.entry_ref) + " · " : "") + oneLine(q.entry_title || q.entry), "");
  if (q.body) lines.push(q.body, "");
  if (q.quote)
    lines.push(
      ...q.quote.split("\n").map((l) => "> " + l),
      ...(q.source_title ? ["> — " + sourceLink({ title: q.source_title, file: q.source_file }, "../")] : []),
      "",
    );
  if (q.status === "answered") lines.push(answerTitle, "", q.answer, "");
  return lines.join("\n");
}
export function parseQuestion(text) {
  const fm = frontMatter(text);
  if (!fm?.meta.arbitr || fm.meta.arbitr === "index") return null;
  const { meta } = fm,
    lines = fm.rest.split(/\r?\n/),
    t = lines.findIndex((l) => l.startsWith("# "));
  let rest = lines.slice(t + 1).filter((l) => !l.startsWith(ficheLine));
  const a = rest.findIndex((l) => l.trim() === answerTitle);
  const answer = a >= 0 ? rest.slice(a + 1).join("\n").trim() : "";
  if (a >= 0) rest = rest.slice(0, a);
  const q = quoteStart(rest);
  const quote = [];
  for (let i = q; q >= 0 && i < rest.length && rest[i].startsWith(">"); i++) quote.push(rest[i].replace(/^> ?/, ""));
  if (quote.length > 1 && quote.at(-1).startsWith("— ")) quote.pop();
  return {
    id: String(meta.arbitr),
    ref: /^Q-\d+$/i.test(meta.ref || "") ? Number(meta.ref.slice(2)) : undefined,
    revision: Number(meta.revision),
    status: meta.statut,
    title: t >= 0 ? lines[t].slice(2).trim() : "",
    body: (q >= 0 ? rest.slice(0, q) : rest).join("\n").trim(),
    asked_by: meta.origine || "",
    asked_to: meta.destinataire || "",
    priority: meta.priorite || "",
    tags: normalTags(Array.isArray(meta.tags) ? meta.tags : typeof meta.tags === "string" ? meta.tags.split(",") : []),
    entry: meta.fiche || null,
    source: meta.source || "",
    source_id: meta.source_id || null,
    url: meta.lien || "",
    quote: quote.join("\n"),
    created: meta.creee || "",
    answered_at: meta.repondue || "",
    answer,
  };
}
// La question de la base (q) et celle du fichier (f) disent la même chose.
const sameQuestion = (q, f) =>
  oneLine(q.title) === f.title &&
  (q.body || "") === f.body &&
  (q.asked_by || "") === f.asked_by &&
  (q.asked_to || "") === f.asked_to &&
  (q.priority || "") === f.priority &&
  JSON.stringify(tagsOf(q.tags)) === JSON.stringify(f.tags) &&
  questionStatus[q.status] === f.status &&
  (q.status !== "answered" || ((q.answer || "") === f.answer && (q.answered_at || "") === f.answered_at)) &&
  (q.entry || null) === f.entry &&
  (q.source_title || "") === f.source &&
  (!f.source_id || f.source_id === q.source_id) &&
  (q.quote || "") === f.quote &&
  (q.created || "") === f.created &&
  (f.ref === undefined || f.ref === q.ref);
// Opérations sur la base et fichiers à écrire, d'après les fichiers du dossier.
function questionPlan(qdir, questions, removed) {
  const files = new Map(),
    names = new Map();
  let list = [];
  try {
    list = readdirSync(qdir);
  } catch {}
  for (const name of list) {
    if (!name.endsWith(".md") || name === "README.md") continue;
    const text = readFileSync(join(qdir, name), "utf8"),
      f = parseQuestion(text);
    if (!f) continue;
    files.set(f.id, { ...f, file: name, text });
    names.set(name, f.id);
  }
  const ops = [],
    writes = [],
    removes = [],
    known = new Set();
  let again = false;
  // Numéro du fichier, sauf s'il est déjà pris par une question au plus petit id.
  const refOf = (x) => files.get(x.id)?.ref ?? x.ref;
  for (const q of questions) {
    known.add(q.id);
    const f = files.get(q.id);
    // Révision plus récente reçue par git : elle l'emporte.
    if (f && q.synced_rev != null && f.revision > q.synced_rev && f.revision >= q.revision) {
      ops.push({ op: "question", question: f });
      again = true;
      continue;
    }
    // Question ouverte, modifiée, répondue ou classée ici : on l'écrit.
    if (q.synced_rev == null || q.revision > q.synced_rev) {
      writes.push(q);
      ops.push({ op: "question-synced", id: q.id, rev: q.revision });
      continue;
    }
    if (!f) {
      ops.push({ op: "question-removed", id: q.id });
      continue;
    }
    const taken = f.ref !== undefined && f.ref !== q.ref && questions.some((o) => o.id < q.id && refOf(o) === f.ref);
    const file = taken ? { ...f, ref: q.ref } : f;
    // Retouche à la main, ou numéro changé ailleurs : le fichier fait foi.
    if (!sameQuestion(q, file)) {
      ops.push({ op: "question", question: file });
      again = true;
    } else if (renderQuestion(q) !== f.text) writes.push(q);
  }
  // Fichier d'une question supprimée ici : retiré, pas relu.
  for (const f of files.values())
    if (removed.has(f.id)) removes.push(f.file);
    else if (!known.has(f.id)) {
      ops.push({ op: "question", question: f });
      again = true;
    }
  return { ops, writes, removes, again, files, names };
}
function writeQuestions(qdir, { writes, removes, files, names }) {
  for (const file of removes) {
    rmSync(join(qdir, file), { force: true });
    names.delete(file);
  }
  for (const q of writes) {
    const old = files.get(q.id)?.file;
    if (old) names.delete(old);
    let name = slug(q.title) + ".md",
      n = 2;
    while ((names.has(name) && names.get(name) !== q.id) || name === "README.md") name = slug(q.title) + "-" + n++ + ".md";
    if (old && old !== name) rmSync(join(qdir, old), { force: true });
    mkdirSync(qdir, { recursive: true });
    writeFileSync(join(qdir, name), renderQuestion(q));
    names.set(name, q.id);
  }
}
// Index des questions : ouvertes par destinataire, puis répondues et classées
// sans suite. Rend 1 s'il a changé.
function writeQuestionIndex(qdir, questions, names) {
  const fileOf = new Map([...names].map(([file, id]) => [id, file]));
  const listed = questions.filter((q) => fileOf.has(q.id));
  const path = join(qdir, "README.md");
  if (!listed.length) {
    if (!existsSync(path)) return 0;
    rmSync(path);
    return 1;
  }
  const item = (q, more = "") =>
    "- " + (q.ref ? "Q-" + q.ref + " · " : "") + `[${oneLine(q.title)}](${fileOf.get(q.id)})` +
    (q.entry ? " · fiche " + (wikiRef(q.entry_ref) || oneLine(q.entry_title || q.entry)) : "") + more;
  const byRef = (a, b) => (a.ref ?? 0) - (b.ref ?? 0);
  const index = ["---", "arbitr: index", "---", "", "# Questions", ""];
  const open = listed.filter((q) => q.status === "open").sort(byRef);
  if (open.length) {
    index.push("## Ouvertes", "");
    for (const to of [...new Set(open.map((q) => q.asked_to || ""))].sort((a, b) => (!a) - (!b) || a.localeCompare(b, "fr"))) {
      index.push("### " + (to ? "Pour : " + to : "Destinataire à définir"), "");
      for (const q of open.filter((x) => (x.asked_to || "") === to)) index.push(item(q, q.priority ? " · " + q.priority : ""));
      index.push("");
    }
  }
  for (const [status, title] of [["answered", "Répondues"], ["dropped", "Sans suite"]]) {
    const items = listed.filter((q) => q.status === status).sort(byRef);
    if (!items.length) continue;
    index.push("## " + title, "");
    for (const q of items) index.push(item(q, status === "answered" ? " — répondue le " + frenchDay(q.answered_at) : ""));
    index.push("");
  }
  const text = index.join("\n");
  let current = null;
  try {
    current = readFileSync(path, "utf8");
  } catch {}
  if (current === text) return 0;
  writeFileSync(path, text);
  return 1;
}

// Sources : une par fichier dans sources/, avec leur index. Partagées par git
// sans arbitrage, en texte entier ou en extraits ; une source locale n'y est
// pas. Le poste qui a déposé une source en écrit le texte (ses extraits
// suivent ses cartes) ; un autre poste reprend le fichier tel quel. Les
// propriétés (catégorie, document clé, partage) suivent la révision la plus
// récente.
export const sourcesDir = "sources";
const sharingWord = { full: "entier", excerpts: "extraits" };
const sharingOfWord = { entier: "full", extraits: "excerpts" };
// Ligne lisible sous le titre (l'en-tête fait foi), ignorée à la lecture.
const sharingLabel = /^\*\*(Texte entier|Extraits)\*\*/;
// s : source de /api/repo/state (text : texte écrit dans le dépôt).
export function renderSource(s) {
  const lines = ["---", "arbitr: " + s.id, "revision: " + s.revision, "partage: " + yaml(sharingWord[s.sharing])];
  if (s.kind) lines.push("categorie: " + yaml(s.kind));
  if (s.key_document) lines.push("document_cle: true");
  if (s.url) lines.push("lien: " + yaml(s.url));
  lines.push("deposee: " + yaml(s.created));
  if (s.author) lines.push("par: " + yaml(s.author));
  if (s.analyzed_at) lines.push("analysee: " + yaml(s.analyzed_at));
  if (s.fingerprint) lines.push("empreinte: " + yaml(s.fingerprint));
  const about = [
    s.sharing === "excerpts" ? "**Extraits** : passages cités par les cartes et les questions, avec leur contexte" : "**Texte entier**",
    s.key_document && "document clé",
    s.kind,
    "déposée le " + frenchDay(s.created) + (s.author ? " par " + s.author : ""),
    s.analyzed_at && "cartes proposées le " + frenchDay(s.analyzed_at),
    s.sharing === "excerpts" &&
      "texte entier : " + (s.url ? "[source originale](" + s.url + ")" : "sur le poste " + (s.author ? "de " + s.author : "qui l'a déposée")),
  ];
  lines.push("---", "", "# " + oneLine(s.title), "", about.filter(Boolean).join(" · ") + ".", "", s.text, "");
  return lines.join("\n");
}
export function parseSource(text) {
  const fm = frontMatter(text);
  if (!fm?.meta.arbitr || fm.meta.arbitr === "index") return null;
  const { meta } = fm,
    lines = fm.rest.split("\n"),
    t = lines.findIndex((l) => l.startsWith("# "));
  // Après le titre : une ligne vide, la ligne lisible et la suivante, puis le texte.
  let rest = lines.slice(t + 1);
  if (rest[0]?.trim() === "") rest = rest.slice(1);
  if (sharingLabel.test(rest[0] || "")) rest = rest.slice(rest[1]?.trim() === "" ? 2 : 1);
  if (rest.length && rest.at(-1) === "") rest = rest.slice(0, -1);
  return {
    id: String(meta.arbitr),
    revision: Number(meta.revision),
    title: t >= 0 ? lines[t].slice(2).trim() : "",
    // Partage inconnu (écrit à la main) : texte entier.
    sharing: sharingOfWord[meta.partage] || "full",
    kind: meta.categorie || "",
    key_document: meta.document_cle === true || meta.document_cle === "true",
    url: meta.lien || "",
    created: meta.deposee || "",
    author: meta.par || "",
    analyzed_at: meta.analysee || "",
    fingerprint: meta.empreinte || "",
    text: rest.join("\n"),
  };
}
// La source de la base (s) et celle du fichier (f) ont les mêmes propriétés ;
// reçue du dépôt, le même texte.
const sameSource = (s, f) =>
  oneLine(s.title) === f.title &&
  (s.kind || "") === f.kind &&
  !!s.key_document === f.key_document &&
  (s.url || "") === f.url &&
  s.sharing === f.sharing &&
  (!s.received || ((s.created || "") === f.created && (s.author || "") === f.author &&
    (s.analyzed_at || "") === f.analyzed_at && s.text === f.text));
// Opérations sur la base et fichiers à écrire ou retirer, d'après les fichiers
// du dossier ; names : fichiers du dossier après la synchronisation.
function sourcePlan(sdir, sources) {
  const files = new Map(),
    names = new Map();
  let list = [];
  try {
    list = readdirSync(sdir);
  } catch {}
  for (const name of list) {
    if (!name.endsWith(".md") || name === "README.md") continue;
    const text = readFileSync(join(sdir, name), "utf8"),
      f = parseSource(text);
    if (!f) continue;
    files.set(f.id, { ...f, file: name, text: f.text, raw: text });
    names.set(name, f.id);
  }
  const ops = [],
    writes = [],
    removes = [],
    known = new Set();
  let again = false;
  const adopt = (f) => {
    ops.push({ op: "source", source: f });
    again = true;
  };
  for (const s of sources) {
    known.add(s.id);
    const f = files.get(s.id);
    // Connue ici par la seule citation d'une fiche : son fichier la complète.
    if (s.received === "quote") {
      if (f) adopt(f);
      continue;
    }
    // Révision plus récente reçue par git : elle l'emporte.
    if (f && s.synced_rev != null && f.revision > s.synced_rev && f.revision >= s.revision) {
      adopt(f);
      continue;
    }
    // Déposée, modifiée ou rendue locale ici : on l'écrit, ou on retire son fichier.
    if (s.synced_rev == null || s.revision > s.synced_rev) {
      if (s.sharing !== "local") writes.push(s);
      else if (f) removes.push(f.file);
      ops.push({ op: "source-synced", id: s.id, rev: s.revision });
      continue;
    }
    // Fichier retiré du dépôt après y avoir été écrit : la source devient locale.
    if (!f) {
      if (s.sharing !== "local") ops.push({ op: "source-unshared", id: s.id });
      continue;
    }
    // Locale ici : un fichier plus ancien est retiré ; sinon (retiré puis revenu
    // par git) il la partage de nouveau.
    if (s.sharing === "local") {
      if (f.revision < s.revision) removes.push(f.file);
      else adopt(f);
      continue;
    }
    // Retouche à la main, ou texte reçu changé : le fichier fait foi ; déposée
    // ici, son texte est réécrit.
    if (!sameSource(s, f)) adopt(f);
    else if (renderSource(s) !== f.raw) writes.push(s);
  }
  for (const f of files.values()) if (!known.has(f.id)) adopt(f);
  // Noms des fichiers écrits : le titre, sans doublon.
  for (const file of removes) names.delete(file);
  for (const s of writes) {
    const old = files.get(s.id)?.file;
    if (old) names.delete(old);
    let name = slug(s.title) + ".md",
      n = 2;
    while ((names.has(name) && names.get(name) !== s.id) || name === "README.md") name = slug(s.title) + "-" + n++ + ".md";
    s.file = name;
    names.set(name, s.id);
    if (old && old !== name) removes.push(old);
  }
  return { ops, writes, removes, again, names };
}
function writeSources(sdir, { writes, removes }) {
  for (const file of removes) rmSync(join(sdir, file), { force: true });
  for (const s of writes) {
    mkdirSync(sdir, { recursive: true });
    writeFileSync(join(sdir, s.file), renderSource(s));
  }
}
// Index des sources : documents clés, puis par catégorie. Rend 1 s'il a changé.
function writeSourceIndex(sdir, sources, names) {
  const fileOf = new Map([...names].map(([file, id]) => [id, file]));
  const listed = sources.filter((s) => fileOf.has(s.id) && s.sharing !== "local").sort((a, b) => b.created.localeCompare(a.created));
  const path = join(sdir, "README.md");
  if (!listed.length) {
    if (!existsSync(path)) return 0;
    rmSync(path);
    return 1;
  }
  const item = (s) =>
    `- [${linkText(s.title)}](${fileOf.get(s.id)}) · ` + frenchDay(s.created) + (s.sharing === "excerpts" ? " · extraits" : "");
  const index = [
    "---",
    "arbitr: index",
    "---",
    "",
    "# Sources",
    "",
    "Documents déposés dans arbitr, en texte entier ou en extraits (passages cités par les cartes et les questions, avec leur contexte). Les sources locales n'y sont pas.",
    "",
  ];
  const groups = [
    ["Documents clés", (s) => s.key_document],
    ...[...new Set(listed.filter((s) => !s.key_document && s.kind).map((s) => s.kind))]
      .sort((a, b) => a.localeCompare(b, "fr"))
      .map((k) => [k, (s) => !s.key_document && s.kind === k]),
    ["Sans catégorie", (s) => !s.key_document && !s.kind],
  ];
  for (const [title, keep] of groups) {
    const items = listed.filter(keep);
    if (!items.length) continue;
    index.push("## " + title, "", ...items.map(item), "");
  }
  const text = index.join("\n");
  let current = null;
  try {
    current = readFileSync(path, "utf8");
  } catch {}
  if (current === text) return 0;
  writeFileSync(path, text);
  return 1;
}

// Index d'un dossier de fiches : par type, puis les archivées. Rend 1 s'il a changé.
// groups : sections de l'index, [titre, filtre d'une fiche] ; par défaut une par type.
function writeIndex(dir, title, all, none, intro, groups = categories.map((c) => [c, (e) => e.category === c])) {
  const listed = all.filter((x) => !x.e.archived_at),
    archived = all.filter((x) => x.e.archived_at);
  const index = ["---", "arbitr: index", "---", "", "# " + title, "", ...intro];
  if (!all.length && none) index.push(none, "");
  for (const [heading, keep] of groups) {
    const items = listed.filter((x) => keep(x.e));
    if (!items.length) continue;
    index.push("## " + heading, "");
    for (const { file, e } of items) index.push("- " + (e.ref ? e.ref + " · " : "") + `[${e.title}](${file})`);
    index.push("");
  }
  // Fiches archivées : plus en vigueur, gardées pour mémoire.
  if (archived.length) {
    index.push("## Archivées", "");
    for (const { file, e } of archived)
      index.push("- " + (e.ref ? e.ref + " · " : "") + `[${e.title}](${file}) — archivée le ` + frenchDay(e.archived_at));
    index.push("");
  }
  const text = index.join("\n");
  let current = null;
  try {
    current = readFileSync(join(dir, "README.md"), "utf8");
  } catch {}
  if (current === text) return 0;
  writeFileSync(join(dir, "README.md"), text);
  return 1;
}
// Une synchronisation à la fois par projet.
export function syncWiki(p, log) {
  const next = (p.syncing ?? Promise.resolve()).catch(() => {}).then(() => run(p, log));
  p.syncing = next;
  return next;
}
