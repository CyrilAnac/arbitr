// Modèle commun au serveur, au CLI et à l'interface : types, propriétés et identifiants.
// Type de l'information (category) et propriétés de la carte.
// Les questions ouvertes ne sont pas des cartes : elles ont leur section (questions).
export const categories = ["Fonctionnalité", "Règle métier", "Décision projet", "Glossaire"];
// Longueur maximale du contenu d'une carte ou d'une fiche.
export const bodyMax = 30000;
// Propriétés qui s'appliquent à chaque type ; les autres restent vides.
export const allProps = ["maturity", "priority", "stakeholders", "scope", "delivery", "milestone"];
export const typeProps = {
  Fonctionnalité: allProps,
  "Règle métier": allProps,
  "Décision projet": ["maturity", "priority", "stakeholders"],
  Glossaire: [],
};
// La propriété k s'applique-t-elle au type de la carte ? (type inconnu : toutes)
export const takes = (x, k) => (typeProps[x.category] ?? allProps).includes(k);
// Gabarit de rédaction par type : le premier paragraphe énonce l'information
// (la règle, la décision retenue, la définition), puis des sections « ## »
// facultatives, dans cet ordre ; Sources et Voir aussi ferment la fiche. Une
// section sans contenu s'omet ; une autre section reste possible.
export const typeSections = {
  Fonctionnalité: ["Objectif", "Acteurs", "Déclencheur", "Comportement attendu", "Cas particuliers"],
  "Règle métier": ["Contexte", "Exceptions"],
  "Décision projet": ["Contexte", "Options envisagées", "Justification", "Impacts"],
  Glossaire: ["Synonymes", "Contexte d'usage"],
};
export const endSections = ["Sources", "Voir aussi"];
export const sectionsOf = (category) => [...(typeSections[category] ?? []), ...endSections];
// Contenu découpé : énoncé (avant la première section) et sections { title, text }.
export function sections(body) {
  const lines = String(body ?? "").replace(/\r\n?/g, "\n").split("\n");
  const parts = [];
  let lead = [],
    cur = null;
  for (const line of lines) {
    const m = line.match(/^##\s+(.+?)\s*#*\s*$/);
    if (m) parts.push((cur = { title: m[1], text: [] }));
    else (cur ? cur.text : lead).push(line);
  }
  return { lead: lead.join("\n").trim(), parts: parts.map((p) => ({ title: p.title, text: p.text.join("\n").trim() })) };
}
// Énoncé seul : aperçus des listes.
export const leadOf = (body) => sections(body).lead || String(body ?? "");
// Contenu à rédiger pour un type : ses titres de section, vides.
export const template = (category) => "\n\n" + sectionsOf(category).map((s) => "## " + s).join("\n\n\n\n") + "\n";
// Sections restées vides (gabarit non rempli) retirées.
export function withoutEmptySections(body) {
  const { lead, parts } = sections(body);
  const kept = parts.filter((p) => p.text);
  if (kept.length === parts.length) return String(body ?? "").trim();
  return [lead, ...kept.map((p) => "## " + p.title + "\n\n" + p.text)].filter(Boolean).join("\n\n");
}
// Synonymes d'un terme du glossaire : section Synonymes, séparés par ; ou , ou
// en liste.
export const synonymsOf = (body) =>
  (sections(body).parts.find((p) => /^synonymes?$/i.test(p.title))?.text || "")
    .split(/[;,\n]/)
    .map((s) => s.replace(/^\s*[-*•]\s*/, "").replace(/[.\s]+$/, "").trim())
    .filter(Boolean);
export const maturities = ["Réflexion", "Décidé", "Implémenté"];
// Périmètre : inclus au devis, ou évolution (demande d'évolution de la
// plateforme, pas encore facturée : hors wiki, page et dossier Évolutions).
// Sans indication explicite : évolution.
export const included = "Inclus";
export const evolution = "Évolution";
export const scopes = [included, evolution];
// Un ticket se crée depuis une fiche « Décidé ».
export const decided = "Décidé";
// Livraison : seulement pour un périmètre « Inclus », sinon « À définir ».
export const undecided = "À définir";
// Jalon : seulement pour une évolution, sinon « À préciser » (sa valeur par
// défaut). Les jalons (milestones) se paramètrent à part des livraisons.
export const unspecified = "À préciser";
// Tags : thèmes libres d'une carte, pour tous les types. Minuscules, espaces
// réduits, sans « # », 40 caractères au plus ; 10 tags au plus par carte.
export const maxTags = 10;
export const normalTag = (t) => t.replace(/\s+/g, " ").trim().replace(/^#+\s*/, "").toLocaleLowerCase("fr");
// Identifiants courts : WIKI-<ref> pour une fiche du wiki, Q-<ref> pour une question.
export const wikiRef = (n) => (n ? "WIKI-" + n : "");
export const questionRef = (n) => (n ? "Q-" + n : "");
// Identifiants cités dans un texte (prefix : « WIKI » ou « Q »), sans doublon.
export const citedRefs = (text, prefix) => [
  ...new Set([...String(text ?? "").matchAll(new RegExp("\\b" + prefix + "-(\\d+)\\b", "gi"))].map((m) => prefix + "-" + +m[1])),
];
// Un extrait qui cite des identifiants du même genre doit citer celui du point
// auquel on le rattache (n : son numéro).
export const citesOwnRef = (text, prefix, n) => {
  const cited = citedRefs(text, prefix);
  return !cited.length || cited.includes(prefix + "-" + n);
};
// Une fiche publiée est en vigueur (décidée ou implémentée, incluse au
// périmètre ou sans périmètre), en réflexion (rien de décidé : rangée à part,
// à ne pas implémenter ; le périmètre n'y compte pas), évolution (décidée
// hors du périmètre facturé : rangée à part, à ne pas implémenter) ou archivée.
export const reflection = "Réflexion";
// Une carte ou fiche en évolution (hors réflexion). Un type sans périmètre a scope "".
export const isEvolution = (r) => r.scope === evolution && r.maturity !== reflection;
export const ficheStatus = (r) =>
  r.archived_at ? "archivée" : r.maturity === reflection ? "en réflexion" : isEvolution(r) ? "évolution" : "en vigueur";
export const ficheRank = (r) => ["en vigueur", "en réflexion", "évolution", "archivée"].indexOf(ficheStatus(r));
// Vérification du code ou commentaire IA d'une fiche : a ({ at, rev }) est
// plus à jour que b s'il porte sur une révision plus récente, ou sur la même
// mais fait plus tard. Sert à fusionner ceux de deux postes (git).
export const newerAnalysis = (a, b) => a.rev > b.rev || (a.rev === b.rev && a.at > b.at);
// Partage d'une source dans le dépôt (docs/arbitr/sources/) : texte entier,
// extraits (passages cités par ses cartes et ses questions, avec leur
// contexte ; le texte entier reste sur le poste qui l'a déposée, ou derrière
// son lien) ou locale.
export const sharings = { full: "Texte entier", excerpts: "Extraits", local: "Locale" };
// Au dépôt, sans choix : un document clé en entier, une source dont des cartes
// sont proposées en extraits, une autre en entier.
export const defaultSharing = ({ key_document, propose }) => (key_document || !propose ? "full" : "excerpts");
// Partages possibles d'une source sur ce poste : tous si elle y a été déposée ;
// reçue du dépôt, celui reçu ou locale (on ne publie que ce qu'on a) ; connue
// seulement par une citation, aucun.
export const sharingsOf = (s) =>
  !s.received ? Object.keys(sharings) : s.received === "quote" ? [] : [s.received, "local"];
export const excerptGap = "[…]";
// Extraits partagés d'un texte : chaque citation trouvée telle quelle, étendue
// dans son paragraphe à des lignes entières (sinon des phrases, sinon des mots)
// dans la limite de context caractères de chaque côté ; passages voisins
// fusionnés, séparés par excerptGap, dans l'ordre du texte.
export function excerpts(text, quotes, context = 300) {
  const ranges = [];
  for (const q of new Set(quotes.filter((x) => typeof x === "string" && x.trim()))) {
    const at = text.indexOf(q);
    if (at >= 0) ranges.push([widen(text, at, -context), widen(text, at + q.length, context)]);
  }
  ranges.sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const r of ranges)
    if (merged.length && r[0] <= merged.at(-1)[1] + 1) merged.at(-1)[1] = Math.max(merged.at(-1)[1], r[1]);
    else merged.push(r);
  const parts = merged.map(([a, b]) => text.slice(a, b).trim()).filter(Boolean);
  if (!parts.length) return "";
  return [
    ...(merged[0][0] > 0 ? [excerptGap] : []),
    parts.join("\n\n" + excerptGap + "\n\n"),
    ...(merged.at(-1)[1] < text.length ? [excerptGap] : []),
  ].join("\n\n");
}
// Borde une citation (début : step < 0, fin : step > 0) : sans sortir de son
// paragraphe, la limite de ligne la plus éloignée dans la marge, sinon de
// phrase, sinon d'espace.
function widen(text, at, step) {
  const back = step < 0;
  const limit = back ? Math.max(0, at + step) : Math.min(text.length, at + step);
  const zone = back ? text.slice(limit, at) : text.slice(at, limit);
  const breaks = [...zone.matchAll(/\n[ \t]*\n/g)];
  if (breaks.length) {
    const b = back ? breaks.at(-1) : breaks[0];
    return back ? limit + b.index + b[0].length : at + b.index;
  }
  if (back ? limit === 0 : limit === text.length) return limit;
  // [motif, longueur gardée en fin de passage] : la ponctuation d'une phrase reste.
  for (const [re, keep] of [[/\n/g, 0], [/[.!?…]\s/g, 1], [/\s/g, 0]]) {
    const hits = [...zone.matchAll(re)];
    if (!hits.length) continue;
    // Début : après la première limite de la marge ; fin : à la dernière.
    return back ? limit + hits[0].index + hits[0][0].length : at + hits.at(-1).index + keep;
  }
  return at;
}
// Parties prenantes d'une carte (JSON en base, liste dans l'interface).
export const stakeholdersOf = (x) => (Array.isArray(x.stakeholders) ? x.stakeholders : JSON.parse(x.stakeholders || "[]"));
// Ce qui attend une décision d'une partie prenante : les questions ouvertes
// qui lui sont posées et les fiches publiées en réflexion qui la concernent,
// par priorité (rang dans priorities, la première est la plus haute).
// entries : fiches (published, archived_at…), questions : questions du projet.
export function partyItems({ entries, questions, priorities }, party) {
  const rank = (p) => (p ? (priorities.includes(p) ? priorities.indexOf(p) : 98) : 99);
  return {
    questions: questions
      .filter((q) => q.status === "open" && q.asked_to === party)
      .sort((a, b) => rank(a.priority) - rank(b.priority) || a.created.localeCompare(b.created)),
    fiches: entries
      .filter(
        (e) =>
          e.published &&
          !e.archived_at &&
          takes(e, "maturity") &&
          (e.maturity || reflection) === reflection &&
          stakeholdersOf(e).includes(party),
      )
      .sort((a, b) => rank(a.priority) - rank(b.priority) || a.title.localeCompare(b.title, "fr")),
  };
}
