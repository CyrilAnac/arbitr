// Outils communs de l'interface : DOM, échappement, icônes, propriétés des cartes, petits composants.
import {
  evolution,
  included,
  leadOf,
  sections,
  sectionsOf,
  synonymsOf,
  maturities,
  questionRef as questionNumber,
  reflection,
  scopes,
  stakeholdersOf,
  takes,
  undecided,
  unspecified,
  wikiRef,
} from "/shared/model.js";
import { inline, markdown, plainText } from "/shared/markdown.js";
import { data } from "./state.js";

export const $ = (s) => document.querySelector(s);
export const h = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
// Texte libre (contenu d'une carte, commentaire, question, source) : markdown
// léger mis en forme, ou sur une ligne sans marques pour un aperçu.
// Références @WIKI-<n> et @Q-<n> : un lien vers la fiche ou la question
// chargée, ouverte dans le panneau latéral ; inconnue, elle reste du texte.
// Clé de comparaison d'un nom : casse, accents et espaces ignorés.
const nameKey = (v) =>
  String(v ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’']/g, "'")
    .replace(/\s+/g, " ")
    .trim()
    .toLocaleLowerCase("fr");
// @[Nom] : terme du glossaire publié (titre ou synonyme), sinon source (titre).
export function namedRef(name) {
  const k = nameKey(name);
  const terms = data.entries.filter((e) => e.published && e.category === "Glossaire");
  const term = terms.find((e) => nameKey(e.title) === k) || terms.find((e) => synonymsOf(e.body).some((s) => nameKey(s) === k));
  if (term) return { kind: "term", item: term };
  const source = data.sources.find((x) => nameKey(x.title) === k);
  return source ? { kind: "source", item: source } : null;
}
function nameLink(name) {
  const found = namedRef(name);
  if (!found) return null;
  const { kind, item } = found;
  return kind === "term"
    ? '<button type="button" class="ref-link name-link term-link" data-entry="' +
        h(item.entry_id) +
        '" title="' +
        h(item.title + " : " + plainText(leadOf(item.body))) +
        '">' +
        h(name) +
        "</button>"
    : '<button type="button" class="ref-link name-link source-ref" data-source="' +
        h(item.id) +
        '" title="Source">' +
        h(name) +
        "</button>";
}
function refLink(id) {
  if (id.startsWith("[")) return nameLink(id.slice(1, -1));
  const [key, item] = id.startsWith("Q-")
    ? ["question-sheet", data.questions.find((q) => questionNumber(q.ref) === id)]
    : ["entry", data.entries.find((e) => wikiRef(e.ref) === id)];
  if (!item) return null;
  return (
    '<button type="button" class="ref-link" data-' +
    key +
    '="' +
    h(item.entry_id || item.id) +
    '" title="' +
    h(item.title) +
    '">@' +
    id +
    "</button>"
  );
}
// Contenu d'une carte ou d'une fiche selon le gabarit de son type : énoncé
// mis en avant, puis ses sections ; sans section, le texte tel quel.
const partClass = (title) =>
  "part-" +
  title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
export function ficheText(x, cls = "") {
  const { lead, parts } = sections(x.body);
  if (!parts.length) return rich(x.body, cls);
  const known = sectionsOf(x.category);
  return (
    '<div class="md fiche-text' +
    (cls ? " " + cls : "") +
    '">' +
    (lead ? '<div class="lead">' + markdown(lead, 4, refLink) + "</div>" : "") +
    parts
      .map(
        (p) =>
          '<section class="part' +
          (known.includes(p.title) ? " " + partClass(p.title) : "") +
          '"><h4>' +
          inline(p.title, refLink) +
          "</h4>" +
          markdown(p.text, 5, refLink) +
          "</section>",
      )
      .join("") +
    "</div>"
  );
}
export const rich = (text, cls = "") => '<div class="md' + (cls ? " " + cls : "") + '">' + markdown(text, 3, refLink) + "</div>";
// Texte court d'un agent (constat, note) : ses lignes, avec code, liens et références.
export const linked = (text) =>
  String(text ?? "")
    .split("\n")
    .map((t) => inline(t, refLink))
    .join("<br>");
export const plain = (text) => h(plainText(text));
const paths = {
  inbox: "M3 13 6 5h12l3 8v6H3z M3 13h5l2 3h4l2-3h5",
  book: "M12 6c-3-2-6-2-9-1v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1Zm0 0v14",

  source: "M6 3h8l4 4v14H6z M14 3v5h4 M9 12h6 M9 16h6",
  code: "m9 6-6 6 6 6 M15 6l6 6-6 6",
  layers: "m12 3 9 5-9 5-9-5z M3 12l9 5 9-5 M3 16l9 5 9-5",
  chev: "m8 10 4 4 4-4",
  collapse: "m9 6 6 6-6 6",
  expand: "m15 6-6 6 6 6",
  updown: "m9 8 3-3 3 3 M9 16l3 3 3-3",
  plus: "M12 5v14 M5 12h14",
  upload: "M12 16V4 M7 9l5-5 5 5 M4 15v5h16v-5",
  download: "M12 4v12 M7 11l5 5 5-5 M4 15v5h16v-5",
  copy: "M9 9h11v11H9z M5 15H4V4h11v1",
  search: "M20 20l-5-5 M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0",
  feature: "M3 5h18v14H3z M3 9h18 M7 13h6 M7 16h4",
  rule: "M5 5h14 M5 12h14 M5 19h14 M8 3v4 M15 10v4 M10 17v4",
  decision: "m12 3 9 9-9 9-9-9z M8.5 12l2.5 2.5 4.5-5",
  question:
    "M9 8a3.3 3.3 0 0 1 6 2c0 2-3 2-3 5 M12 18v.1 M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0",
  term: "M3 19 8 5h2l5 14 M5 14h8 M16 11h5 M18 11v8",
  quote: "M4 13h5v6H3v-6c0-4 2-7 6-8 M15 13h5v6h-6v-6c0-4 2-7 6-8",
  trash: "M4 7h16 M9 7V4h6v3 M6 7l1 13h10l1-13 M10 11v6 M14 11v6",
  check: "m4 12 5 5L20 6",
  close: "m6 6 12 12 M18 6 6 18",
  edit: "m4 16 11-11 4 4L8 20H4z M13 7l4 4",
  menu: "M3 6h18 M3 12h18 M3 18h18",
  down: "M12 3v12 M7 10l5 5 5-5 M4 17v4h16v-4",
  clock: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M12 7v5l3 2",
  folder: "M3 7V5h7l2 2h9v12H3z",
  filter: "M4 6h16 M7 12h10 M10 18h4",
  link: "m9 15 6-6 M8 13l-2 2a3 3 0 0 0 4 4l3-3 M11 8l3-3a3 3 0 0 1 5 4l-3 3",
  save: "M4 3h13l3 3v15H4z M8 3v6h8V3 M8 21v-8h8v8",
  history: "M4 6v5h5 M4 11a8 8 0 1 1 1 6 M12 7v6l3 1",
  spark: "M12 3v4 M12 17v4 M3 12h4 M17 12h4 M6 6l2.5 2.5 M15.5 15.5 18 18 M6 18l2.5-2.5 M15.5 8.5 18 6",
  key: "M15 9a3 3 0 1 1-6 0 3 3 0 0 1 6 0 M12 12v9 M12 17h3 M12 20h2",
  sliders: "M4 6h9 M17 6h3 M15 4v4 M4 12h3 M11 12h9 M9 10v4 M4 18h11 M19 18h1 M17 16v4",
  steps: "M3 20h6v-5h6v-5h6V5",
  target: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0",
  box: "m3 7 9-4 9 4v10l-9 4-9-4z M3 7l9 4 9-4 M12 11v10",
  idea: "M9 18h6 M10 21h4 M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3",
  users: "M12 8a3 3 0 1 1-6 0 3 3 0 0 1 6 0 M3 20c0-3 3-5 6-5s6 2 6 5 M16 5a3 3 0 0 1 0 6 M18 15c2 .6 3 2.2 3 5",
  flag: "M5 21V4 M5 4h12l-2.5 4L17 12H5",
  megaphone: "M3 10v4 M3 10l12-5v14L3 14 M7 15v4h3v-3 M18 9.5a3 3 0 0 1 0 5",
  arrow: "M5 12h14 M13 6l6 6-6 6",
  tag: "M3 3h8l10 10-8 8L3 11z M7.5 7.5v.1",
  comment: "M4 5h16v11H10l-6 4z",
  evolution: "m3 17 6-6 4 4 8-8 M15 7h6v6",
  signpost: "M12 3v18 M5 5h11l3 3-3 3H5z",
};
export const icon = (name, cls = "") =>
  '<svg class="ico ' +
  cls +
  '" viewBox="0 0 24 24" aria-hidden="true"><path d="' +
  (paths[name] || "") +
  '"/></svg>';
export const cats = {
  Fonctionnalité: "feature",
  "Règle métier": "rule",
  "Décision projet": "decision",
  Glossaire: "term",
};
// Fiche ou carte en réflexion : rien n'est décidé. Ces fiches sont rangées à
// part (page En réflexion, dossier reflexion/) ; le wiki ne garde que le décidé.
// Les propriétés d'une carte dépendent de son type (takes, shared/model.js) ;
// les listes paramétrables viennent de data.settings.
export const isReflection = (x) => takes(x, "maturity") && (x.maturity || reflection) === reflection;
// Évolution : décidée hors du périmètre facturé (page Évolutions, dossier
// evolutions/), en colonnes par jalon. En réflexion, le périmètre ne compte pas.
export const isEvolution = (x) => takes(x, "scope") && !isReflection(x) && x.scope === evolution;
export const views = {
  review: ["Arbitrage", "inbox"],
  questions: ["Questions", "question"],
  reflection: ["En réflexion", "idea"],
  wiki: ["Wiki", "book"],
  evolutions: ["Évolutions", "evolution"],
  sources: ["Sources", "source"],
  journal: ["Journal", "history"],
  maturity: ["Maturité", "steps"],
  delivery: ["Livraison", "box"],
  party: ["Partie prenante", "users"],
  settings: ["Paramètres", "sliders"],
};
// Vues regroupées : une colonne par valeur du critère.
export const boards = ["maturity", "delivery"];
// Où en est une carte : dans sa pile, dans le wiki ou écartée. Un ticket part
// toujours d'une fiche du wiki.
export const cardState = (p) => (p.status === "approved" ? "wiki" : p.status);
export const statuses = {
  pending: "À trancher",
  wiki: "Wiki",
  rejected: "Écartées",
};
// Ticket demandé pour une fiche, pas encore créé dans l'outil (en attente,
// en cours ou en échec).
export const openTicket = (entryId) => data.tickets.find((t) => t.entry_id === entryId && t.status !== "exported");
// Fiche qui a un ticket, créé ou en cours de création.
export const hasTicket = (e) => !!e.external_ticket || !!openTicket(e.entry_id);
// Identifiants courts : WIKI-<n> pour une fiche (la sienne, ou celle que la
// carte met à jour), Q-<n> pour une question.
export function ficheRef(x) {
  const e = x.entry_id ? x : data.entries.find((r) => r.entry_id === x.target || r.id === x.id);
  return wikiRef(e?.ref);
}
export const questionRef = (q) => questionNumber(q.ref);
// Rétroliens : fiches publiées et questions dont le texte cite id (@WIKI-<n> ou
// @Q-<n>) ou le terme du glossaire self (@[Nom]), hors l'élément lui-même ;
// liens vers chacune, rien sans citation.
export function citedBy(id, self) {
  // Terme du glossaire : cité par son nom ou un synonyme (@[Nom]).
  const names = new Set(self?.category === "Glossaire" ? [self.title, ...synonymsOf(self.body)].map(nameKey) : []);
  if (!id && !names.size) return "";
  const mark = id ? new RegExp("(^|[^\\w@])@" + id + "(?!\\d)", "i") : null;
  const named = (t) => [...String(t || "").matchAll(/@\[([^\]\n]{1,120})\]/g)].some((m) => names.has(nameKey(m[1])));
  const cites = (...texts) => texts.some((t) => (mark && mark.test(t || "")) || (names.size && named(t)));
  const order = (a, b) => (a.ref || Infinity) - (b.ref || Infinity) || a.title.localeCompare(b.title, "fr");
  const entries = data.entries.filter((e) => e.published && e !== self && cites(e.title, e.body)).sort(order);
  const questions = data.questions.filter((q) => q !== self && cites(q.title, q.body, q.answer)).sort(order);
  if (!entries.length && !questions.length) return "";
  return (
    '<div class="cited-by"><div class="label">' +
    icon("link") +
    "Cité par</div>" +
    entries
      .map(
        (e) =>
          '<button class="text-link" data-entry="' + h(e.entry_id) + '">' + refTag(ficheRef(e)) + h(e.title) + "</button>",
      )
      .join("") +
    questions
      .map(
        (q) =>
          '<button class="text-link" data-question-sheet="' + h(q.id) + '">' + refTag(questionRef(q)) + h(q.title) + "</button>",
      )
      .join("") +
    "</div>"
  );
}
export const refTag = (ref) => (ref ? '<span class="ref">' + h(ref) + "</span>" : "");
export const ticketChip = () => '<span class="chip ticket-chip">' + icon("link", "mini") + "Ticket</span>";
export const badge = (cat) =>
  '<span class="badge ' +
  cats[cat] +
  '">' +
  icon(cats[cat]) +
  h(cat) +
  "</span>";
export const opts = (values, v) =>
  values
    .map(
      (k) =>
        "<option " + (k === v ? "selected" : "") + ">" + h(k) + "</option>",
    )
    .join("");
export const select = (key, label, values, v) =>
  '<label class="field"><span>' +
  label +
  '</span><select name="' +
  key +
  '">' +
  opts(values, v) +
  "</select></label>";
export const parties = stakeholdersOf;
// Tags : thèmes libres, pour tous les types. Écrits comme le serveur les enregistre.
export const tagsOf = (x) => (Array.isArray(x.tags) ? x.tags : JSON.parse(x.tags || "[]"));
const normalTag = (t) => t.replace(/\s+/g, " ").trim().replace(/^#+\s*/, "").toLocaleLowerCase("fr").slice(0, 40);
// Tags des fiches publiées et des questions (hors sans suite), du plus au moins utilisé.
export function knownTags() {
  const n = new Map();
  for (const x of [...data.entries.filter((e) => e.published), ...data.questions.filter((q) => q.status !== "dropped")])
    for (const t of tagsOf(x)) n.set(t, (n.get(t) || 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "fr")).map(([t]) => t);
}
const tagToggle = (v, on = true) =>
  '<label><input type="checkbox" name="tags" value="' + h(v) + '"' + (on ? " checked" : "") + "><span>" + h(v) + "</span></label>";
// Tags d'une carte : ceux qu'elle porte (décochés, ils sont retirés) et un champ
// pour en ajouter, avec les tags du wiki en suggestion.
export const tagEditor = (mine) =>
  '<div class="toggles tag-toggles">' +
  mine.map((v) => tagToggle(v)).join("") +
  '<input class="tag-input" data-tag-input list="known-tags" maxlength="40" autocomplete="off" aria-label="Nouveau tag" placeholder="Nouveau tag">' +
  "</div>";
// Tags saisis (séparés par des virgules) : ajoutés cochés, sans doublon.
export function addTags(input) {
  const box = input.closest(".tag-toggles"),
    values = input.value.split(",").map(normalTag).filter(Boolean);
  input.value = "";
  let last;
  for (const v of values) {
    last = [...box.querySelectorAll('[name="tags"]')].find((i) => i.value === v);
    if (last) last.checked = true;
    else {
      input.insertAdjacentHTML("beforebegin", tagToggle(v));
      last = input.previousElementSibling.querySelector("input");
    }
  }
  last?.dispatchEvent(new Event("input", { bubbles: true }));
}
export const maturityClass = (m) => "m" + (maturities.indexOf(m) + 1);
// Rang d'une priorité dans les paramètres (la première est la plus haute).
export const priorityRank = (p) => {
  const i = data.settings.priorities.indexOf(p);
  return p ? (i < 0 ? 98 : i) : 99;
};
// Propriétés d'une carte, en pastilles. skip : critères déjà donnés par le contexte.
export function chips(x, skip = []) {
  const chip = (cls, label, symbol) =>
    '<span class="chip ' + cls + '">' + (symbol ? icon(symbol, "mini") : "") + h(label) + "</span>";
  return (
    '<span class="chips">' +
    [
      x.maturity && !skip.includes("maturity") && chip("maturity " + maturityClass(x.maturity), x.maturity, "steps"),
      x.priority && chip("priority" + (priorityRank(x.priority) === 0 ? " top" : ""), x.priority, "flag"),
      // En réflexion, le périmètre ne compte pas.
      x.scope && !isReflection(x) && !skip.includes("scope") && chip("scope", x.scope, "target"),
      x.scope === included && !isReflection(x) && !skip.includes("delivery") && chip("delivery", x.delivery, "box"),
      x.scope === evolution &&
        !isReflection(x) &&
        !skip.includes("milestone") &&
        chip("milestone", x.milestone || unspecified, "signpost"),
      ...parties(x).map((v) => chip("party", v, "users")),
      ...(skip.includes("tags") ? [] : tagsOf(x).map((v) => chip("tag", v, "tag"))),
    ]
      .filter(Boolean)
      .join("") +
    "</span>"
  );
}
// Valeurs proposées : celles des paramètres, plus celle que porte la carte.
export const withValue = (list, v) => (v && v !== undecided && v !== unspecified && !list.includes(v) ? [...list, v] : list);
export function segmented(name, values, current, labels = values) {
  return (
    '<div class="segmented">' +
    values
      .map(
        (v, i) =>
          '<label><input type="radio" name="' +
          name +
          '" value="' +
          h(v) +
          '"' +
          (v === current ? " checked" : "") +
          "><span>" +
          h(labels[i]) +
          "</span></label>",
      )
      .join("") +
    "</div>"
  );
}
// Éditeur des propriétés, dans son propre formulaire (groupes de boutons radio indépendants).
export function propsEditor(x) {
  const set = data.settings,
    scope = x.scope || evolution,
    mine = parties(x),
    all = [...new Set([...set.stakeholders, ...mine])];
  const prop = (label, symbol, body, extra = "") =>
    '<div class="prop"' + extra + '><span class="prop-label">' + icon(symbol, "mini") + label + "</span>" + body + "</div>";
  const priorities = withValue(set.priorities, x.priority);
  // Seules les propriétés du type ; une valeur vide (type changé) prend la valeur par défaut.
  const has = (k) => takes(x, k);
  return (
    '<form class="props">' +
    (has("maturity") ? prop("Maturité", "steps", segmented("maturity", maturities, x.maturity || maturities[0])) : "") +
    (has("priority")
      ? prop("Priorité", "flag", segmented("priority", ["", ...priorities], x.priority || "", ["Aucune", ...priorities]))
      : "") +
    // Périmètre, puis livraison (incluse) ou jalon (évolution) ; masqués en réflexion.
    (has("scope")
      ? '<div class="prop-group" data-scope-props' +
        (has("maturity") && (x.maturity || maturities[0]) === reflection ? " hidden" : "") +
        ">" +
        prop("Périmètre", "target", segmented("scope", scopes, scope)) +
        prop(
          "Livraison",
          "box",
          segmented("delivery", [undecided, ...withValue(set.deliveries, x.delivery)], scope === included ? x.delivery || undecided : undecided),
          " data-delivery" + (scope === included ? "" : " hidden"),
        ) +
        prop(
          "Jalon",
          "signpost",
          segmented(
            "milestone",
            [unspecified, ...withValue(set.milestones, x.milestone)],
            scope === evolution ? x.milestone || unspecified : unspecified,
          ),
          " data-milestone" + (scope === evolution ? "" : " hidden"),
        ) +
        "</div>"
      : "") +
    (has("stakeholders") ? prop(
      "Parties prenantes",
      "users",
      all.length
        ? '<div class="toggles">' +
            all
              .map(
                (v) =>
                  '<label><input type="checkbox" name="stakeholders" value="' +
                  h(v) +
                  '"' +
                  (mine.includes(v) ? " checked" : "") +
                  "><span>" +
                  h(v) +
                  "</span></label>",
              )
              .join("") +
            "</div>"
        : '<span class="meta">Aucune partie prenante paramétrée</span>',
    ) : "") +
    prop("Tags", "tag", tagEditor(tagsOf(x))) +
    "</form>"
  );
}
export function readProps(form) {
  const value = (n) => form.querySelector('[name="' + n + '"]:checked')?.value;
  return {
    maturity: value("maturity"),
    priority: value("priority") ?? "",
    scope: value("scope"),
    delivery: value("delivery") ?? undecided,
    milestone: value("milestone") ?? unspecified,
    stakeholders: [...form.querySelectorAll('[name="stakeholders"]:checked')].map((i) => i.value),
    tags: [...form.querySelectorAll('[name="tags"]:checked')].map((i) => i.value),
  };
}
export const brand = '<img src="/arbitre.svg" alt="" width="50" height="50">',
  // Logo : le sifflet redressé tient lieu de « b ».
  wordmark =
    '<span class="wordmark" role="img" aria-label="arbitr">ar<svg class="wordmark-b" viewBox="22 -49 30 42" aria-hidden="true"><path transform="matrix(0 -1 1 0 0 0)" fill="currentColor" fill-rule="evenodd" d="M22 22h12v5h5v-5h10v11H43l-9 12a15 15 0 1 1-12-23Zm0 10a5 5 0 1 0 0 10 5 5 0 0 0 0-10Z"/></svg>itr</span>';
// Décompte pour un libellé féminin : « Aucune fiche validée », « 3 fiches validées ».
export const count = (n, one, many) => (n ? n + " " + (n > 1 ? many : one) : "Aucune " + one);
export function hero(title, sub, side = "") {
  return (
    '<section class="hero"><div class="hero-copy"><h1>' +
    title +
    "</h1>" +
    (sub ? "<p>" + sub + "</p>" : "") +
    "</div>" +
    side +
    "</section>"
  );
}
