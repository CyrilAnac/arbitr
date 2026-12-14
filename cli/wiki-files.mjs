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
// implémentées) ; les fiches en réflexion, où rien n'est décidé, sont rangées
// dans son sous-dossier reflexion/, avec leur propre index.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { slug } from "./project.mjs";

const yaml = (v) => JSON.stringify(String(v ?? ""));
const noteLabel = "**Note d'arbitrage :** ";
// Ligne lisible sous le titre d'une fiche archivée (l'en-tête fait foi).
const archiveLabel = "**Fiche archivée";
// Ligne sous le titre d'une fiche en réflexion.
const reflectionLabel = "**En réflexion**";
export const reflectionDir = "reflexion";
const inReflection = (e) => e.maturity === "Réflexion";
// Chemin d'une fiche, relatif au dossier du wiki.
export const ficheFolder = (e) => (inReflection(e) ? reflectionDir + "/" : "");
const day = (iso) => String(iso).slice(0, 10);
const frenchDay = (iso) => day(iso).split("-").reverse().join("/");

const sourceLabel = "**Source :** ";
const parties = (v) => (Array.isArray(v) ? v : JSON.parse(v || "[]"));
// Tags : liste JSON en base ; dans le fichier, la ligne n'est écrite que s'il y en a.
const tagsOf = (v) => (Array.isArray(v) ? v : typeof v === "string" && v.startsWith("[") ? JSON.parse(v) : []);
// Dernier ticket exporté : { tool, ref, url, at } en base, clés françaises dans le fichier.
const ticketOf = (v) => (typeof v === "string" ? JSON.parse(v) : v || null);
const newer = (a, b) => !!a && (!b || a.at > b.at);

// Identifiant court d'une fiche (entries.ref), absent pour le glossaire.
const wikiRef = (n) => (n ? "WIKI-" + n : "");

// e : { id, ref, revision, title, body, category, maturity, priority, stakeholders,
//       tags, scope, delivery, comment, archived_at, archive_reason, external_ticket,
//       source: { title, url, quote } }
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
  if (e.scope === "Inclus") lines.push("livraison: " + yaml(e.delivery));
  if (tagsOf(e.tags).length) lines.push("tags: " + JSON.stringify(tagsOf(e.tags)));
  lines.push("source: " + yaml(e.source.title));
  if (e.source.url) lines.push("lien: " + yaml(e.source.url));
  const t = ticketOf(e.external_ticket);
  if (t)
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
  lines.push(e.body, "");
  if (e.source.quote)
    lines.push(
      ...e.source.quote.split("\n").map((l) => "> " + l),
      "> — " + e.source.title,
      "",
    );
  else lines.push(sourceLabel + e.source.title, "");
  if (e.comment) lines.push(noteLabel + e.comment, "");
  return lines.join("\n");
}

const legacyTypes = { "Décision métier": "Règle métier" };
// Propriétés sans objet selon le type (voir typeProps dans server/worker.js).
const unused = {
  "Décision projet": ["scope", "delivery"],
  Glossaire: ["maturity", "priority", "stakeholders", "scope", "delivery"],
};
// Tags lus dans un fichier, écrits comme le serveur les enregistre (tagList
// dans server/worker.js) : minuscules, espaces réduits, sans « # », sans doublon.
const normalTags = (list) => [
  ...new Set(
    list
      .filter((t) => typeof t === "string")
      .map((t) => t.replace(/\s+/g, " ").trim().replace(/^#+\s*/, "").toLocaleLowerCase("fr").slice(0, 40))
      .filter(Boolean),
  ),
].slice(0, 10);
// Lecture tolérante : une fiche retouchée à la main reste lisible.
export function parse(text) {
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
  if (!meta.arbitr) return null;
  const lines = m[2].split(/\r?\n/);
  const t = lines.findIndex((l) => l.startsWith("# "));
  const rest = lines.slice(t + 1).filter((l) => !l.startsWith(archiveLabel) && !l.startsWith(reflectionLabel));
  const q = rest.findIndex((l) => l.startsWith(">"));
  const n = rest.findIndex((l) => l.startsWith(noteLabel));
  const sl = rest.findIndex((l) => l.startsWith(sourceLabel));
  const bodyEnd = [q, n, sl].filter((i) => i >= 0).reduce((a, b) => Math.min(a, b), rest.length);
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
    // Types d'une version antérieure.
    category: legacyTypes[meta.categorie] ?? meta.categorie,
    // Propriété absente (fiche d'une version antérieure) : celle de la base.
    // « Prêt à implémenter » (version antérieure) se lit « Décidé ».
    maturity: meta.maturite === "Prêt à implémenter" ? "Décidé" : meta.maturite,
    priority: meta.priorite,
    stakeholders: meta.parties === undefined ? undefined : parties(meta.parties),
    // Absents : aucun tag. Une ligne « tags: a, b » écrite à la main se lit aussi.
    tags: normalTags(Array.isArray(meta.tags) ? meta.tags : typeof meta.tags === "string" ? meta.tags.split(",") : []),
    scope: meta.perimetre === "Hors devis" ? "Non inclus" : meta.perimetre,
    delivery: meta.livraison ?? meta.version,
    source: meta.source,
    url: meta.lien || "",
    quote: quoteLines.join("\n"),
    comment: n >= 0 ? rest[n].slice(noteLabel.length).trim() : "",
    // Absent : fiche en vigueur.
    archived_at: meta.archivee || "",
    archive_reason: meta.archivee ? meta.motif_archivage || "" : "",
    ticket:
      meta.ticket && typeof meta.ticket === "object"
        ? { tool: meta.ticket.outil, ref: meta.ticket.reference, url: meta.ticket.lien || "", at: meta.ticket.date }
        : null,
  };
  // Propriété sans objet pour le type (fiche écrite avant) : ignorée.
  for (const k of unused[fiche.category] ?? []) fiche[k] = undefined;
  return fiche;
}

// b : fiche lue dans le dépôt ; une propriété qu'elle ne porte pas ne compte pas.
const sameFields = (a, b) =>
  ["title", "body", "category", "maturity", "priority", "scope", "comment", "quote"].every(
    (k) => b[k] === undefined || (a[k] || "") === (b[k] || ""),
  ) &&
  (b.scope !== "Inclus" || b.delivery === undefined || a.delivery === b.delivery) &&
  (b.stakeholders === undefined ||
    JSON.stringify(parties(a.stakeholders)) === JSON.stringify(b.stakeholders)) &&
  JSON.stringify(tagsOf(a.tags)) === JSON.stringify(tagsOf(b.tags)) &&
  !!a.archived_at === !!b.archived_at &&
  (!a.archived_at || (a.archive_reason || "") === (b.archive_reason || ""));
const asEntry = (r) => ({
  ...r,
  source: { title: r.source_title, url: r.source_url, quote: r.quote },
});

// Fiches du wiki et de son sous-dossier reflexion/ ; file : chemin relatif.
export function ficheFiles(dir) {
  const files = [];
  for (const folder of ["", reflectionDir + "/"]) {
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
  const { entries, edits } = await json(await call("/api/repo/state"));
  const ops = [],
    writes = [],
    removes = [];
  const known = new Set();
  // Numéro de chaque fiche, celui du fichier s'il en porte un (il fait foi).
  const refOf = (x) => fiches.get(x.id)?.ref ?? x.ref;
  for (const row of entries) {
    const e = asEntry(row),
      f = fiches.get(e.id);
    known.add(e.id);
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
      continue;
    }
    if (e.synced_rev == null || e.revision > e.synced_rev) {
      // Validation faite dans arbitr : on l'écrit dans le dépôt.
      if (e.wiki) writes.push(e);
      else if (f) removes.push(f.file);
      ops.push({ op: "synced", id: e.id, rev: e.revision });
      continue;
    }
    if (!f) {
      if (e.wiki) ops.push({ op: "unpublish", id: e.id });
      continue;
    }
    if (f.revision !== e.revision || !e.wiki) {
      ops.push({ op: "adopt", fiche: f });
      continue;
    }
    const open = edits.filter((x) => x.target === e.id && x.status === "pending");
    if (render(e) === f.text) {
      for (const x of open) ops.push({ op: "cancel", proposal: x.id });
      // Fichier rangé dans le mauvais dossier (déplacé à la main) : on le range.
      if (!f.file.startsWith(ficheFolder(e)) || (!ficheFolder(e) && f.file.includes("/"))) writes.push(e);
      continue;
    }
    // Même contenu dans un autre format (fiche écrite par une version
    // antérieure) : on réécrit le fichier, sans retouche à arbitrer.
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
  for (const f of fiches.values())
    if (!known.has(f.id)) ops.push({ op: "adopt", fiche: f });

  let renumbered = 0;
  if (ops.length) {
    const r = await json(await call("/api/repo/apply", { ops }));
    for (const e of r.errors) log("Fiche " + (e.id || "?") + " ignorée :", e.error);
    renumbered = r.renumbered;
  }
  for (const file of removes) {
    rmSync(join(dir, file), { force: true });
    names.delete(file);
  }
  for (const e of writes) {
    const old = fiches.get(e.id)?.file;
    if (old) names.delete(old);
    // Le dossier suit la maturité : une fiche décidée quitte reflexion/.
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
  const wikiFiles = all.filter((x) => !x.file.includes("/")),
    reflectionFiles = all
      .filter((x) => x.file.startsWith(reflectionDir + "/"))
      .map((x) => ({ ...x, file: x.file.slice(reflectionDir.length + 1) }));
  const pending = reflectionFiles.filter((x) => !x.e.archived_at).length;
  let indexes = writeIndex(
    dir,
    "Wiki du projet",
    wikiFiles,
    "Aucune fiche validée.",
    reflectionFiles.length
      ? [
          `Les fiches en réflexion (${pending}), où rien n'est encore décidé, sont rangées à part : [${reflectionDir}/README.md](${reflectionDir}/README.md).`,
          "",
        ]
      : [],
  );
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
  const done = ops.length + writes.length + removes.length + indexes;
  // Fiches (re)numérotées par le serveur : un second passage réécrit leurs fichiers.
  return renumbered && depth < 2 ? done + (await run({ root, config, call }, log, depth + 1)) : done;
}

// Index d'un dossier de fiches : par type, puis les archivées. Rend 1 s'il a changé.
const categories = ["Fonctionnalité", "Règle métier", "Décision projet", "Glossaire"];
function writeIndex(dir, title, all, none, intro) {
  const listed = all.filter((x) => !x.e.archived_at),
    archived = all.filter((x) => x.e.archived_at);
  const index = ["---", "arbitr: index", "---", "", "# " + title, "", ...intro];
  if (!all.length && none) index.push(none, "");
  for (const cat of categories) {
    const items = listed.filter((x) => x.e.category === cat);
    if (!items.length) continue;
    index.push("## " + cat, "");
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
