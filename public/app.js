import {
  allProps,
  decided,
  maturities,
  questionRef as questionNumber,
  reflection,
  scopes,
  partyItems,
  stakeholdersOf,
  takes,
  typeProps,
  undecided,
  wikiRef,
} from "/shared/model.js";
const $ = (s) => document.querySelector(s);
const h = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const paths = {
  inbox: "M3 13 6 5h12l3 8v6H3z M3 13h5l2 3h4l2-3h5",
  book: "M12 6c-3-2-6-2-9-1v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1Zm0 0v14",

  source: "M6 3h8l4 4v14H6z M14 3v5h4 M9 12h6 M9 16h6",
  code: "m9 6-6 6 6 6 M15 6l6 6-6 6",
  layers: "m12 3 9 5-9 5-9-5z M3 12l9 5 9-5 M3 16l9 5 9-5",
  chev: "m8 10 4 4 4-4",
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
};
const icon = (name, cls = "") =>
  '<svg class="ico ' +
  cls +
  '" viewBox="0 0 24 24" aria-hidden="true"><path d="' +
  (paths[name] || "") +
  '"/></svg>';
const cats = {
  Fonctionnalité: "feature",
  "Règle métier": "rule",
  "Décision projet": "decision",
  Glossaire: "term",
};
// Fiche ou carte en réflexion : rien n'est décidé. Ces fiches sont rangées à
// part (page En réflexion, dossier reflexion/) ; le wiki ne garde que le décidé.
// Les propriétés d'une carte dépendent de son type (takes, shared/model.js) ;
// les listes paramétrables viennent de data.settings.
const isReflection = (x) => takes(x, "maturity") && (x.maturity || reflection) === reflection;
const views = {
  review: ["Arbitrage", "inbox"],
  questions: ["Questions", "question"],
  reflection: ["En réflexion", "idea"],
  wiki: ["Wiki", "book"],
  sources: ["Sources", "source"],
  journal: ["Journal", "history"],
  maturity: ["Maturité", "steps"],
  scope: ["Périmètre", "target"],
  delivery: ["Livraison", "box"],
  party: ["Partie prenante", "users"],
  settings: ["Paramètres", "sliders"],
};
// Vues regroupées : une colonne par valeur du critère.
const boards = ["maturity", "scope", "delivery"];
// Où en est une carte : dans sa pile, dans le wiki ou écartée. Un ticket part
// toujours d'une fiche du wiki.
const cardState = (p) => (p.status === "approved" ? "wiki" : p.status);
const statuses = {
  pending: "À trancher",
  wiki: "Wiki",
  rejected: "Écartées",
};
// Ticket demandé pour une fiche, pas encore créé dans l'outil (en attente,
// en cours ou en échec).
const openTicket = (entryId) => data.tickets.find((t) => t.entry_id === entryId && t.status !== "exported");
// Fiche qui a un ticket, créé ou en cours de création.
const hasTicket = (e) => !!e.external_ticket || !!openTicket(e.entry_id);
// Identifiants courts : WIKI-<n> pour une fiche (la sienne, ou celle que la
// carte met à jour), Q-<n> pour une question.
function ficheRef(x) {
  const e = x.entry_id ? x : data.entries.find((r) => r.entry_id === x.target || r.id === x.id);
  return wikiRef(e?.ref);
}
const questionRef = (q) => questionNumber(q.ref);
const refTag = (ref) => (ref ? '<span class="ref">' + h(ref) + "</span>" : "");
const ticketChip = () => '<span class="chip ticket-chip">' + icon("link", "mini") + "Ticket</span>";
const badge = (cat) =>
  '<span class="badge ' +
  cats[cat] +
  '">' +
  icon(cats[cat]) +
  h(cat) +
  "</span>";
const opts = (values, v) =>
  values
    .map(
      (k) =>
        "<option " + (k === v ? "selected" : "") + ">" + h(k) + "</option>",
    )
    .join("");
const select = (key, label, values, v) =>
  '<label class="field"><span>' +
  label +
  '</span><select name="' +
  key +
  '">' +
  opts(values, v) +
  "</select></label>";
const parties = stakeholdersOf;
// Tags : thèmes libres, pour tous les types. Écrits comme le serveur les enregistre.
const tagsOf = (x) => (Array.isArray(x.tags) ? x.tags : JSON.parse(x.tags || "[]"));
const normalTag = (t) => t.replace(/\s+/g, " ").trim().replace(/^#+\s*/, "").toLocaleLowerCase("fr").slice(0, 40);
// Tags des fiches publiées, du plus au moins utilisé.
function knownTags() {
  const n = new Map();
  for (const x of data.entries) if (x.published) for (const t of tagsOf(x)) n.set(t, (n.get(t) || 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "fr")).map(([t]) => t);
}
const tagToggle = (v, on = true) =>
  '<label><input type="checkbox" name="tags" value="' + h(v) + '"' + (on ? " checked" : "") + "><span>" + h(v) + "</span></label>";
// Tags d'une carte : ceux qu'elle porte (décochés, ils sont retirés) et un champ
// pour en ajouter, avec les tags du wiki en suggestion.
const tagEditor = (mine) =>
  '<div class="toggles tag-toggles">' +
  mine.map((v) => tagToggle(v)).join("") +
  '<input class="tag-input" data-tag-input list="known-tags" maxlength="40" autocomplete="off" aria-label="Nouveau tag" placeholder="Nouveau tag">' +
  "</div>";
// Tags saisis (séparés par des virgules) : ajoutés cochés, sans doublon.
function addTags(input) {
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
const maturityClass = (m) => "m" + (maturities.indexOf(m) + 1);
// Rang d'une priorité dans les paramètres (la première est la plus haute).
const priorityRank = (p) => {
  const i = data.settings.priorities.indexOf(p);
  return p ? (i < 0 ? 98 : i) : 99;
};
// Propriétés d'une carte, en pastilles. skip : critères déjà donnés par le contexte.
function chips(x, skip = []) {
  const chip = (cls, label, symbol) =>
    '<span class="chip ' + cls + '">' + (symbol ? icon(symbol, "mini") : "") + h(label) + "</span>";
  return (
    '<span class="chips">' +
    [
      x.maturity && !skip.includes("maturity") && chip("maturity " + maturityClass(x.maturity), x.maturity, "steps"),
      x.priority && chip("priority" + (priorityRank(x.priority) === 0 ? " top" : ""), x.priority, "flag"),
      x.scope && !skip.includes("scope") && chip("scope", x.scope, "target"),
      x.scope === "Inclus" && !skip.includes("delivery") && chip("delivery", x.delivery, "box"),
      ...parties(x).map((v) => chip("party", v, "users")),
      ...(skip.includes("tags") ? [] : tagsOf(x).map((v) => chip("tag", v, "tag"))),
    ]
      .filter(Boolean)
      .join("") +
    "</span>"
  );
}
// Valeurs proposées : celles des paramètres, plus celle que porte la carte.
const withValue = (list, v) => (v && v !== undecided && !list.includes(v) ? [...list, v] : list);
function segmented(name, values, current, labels = values) {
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
function propsEditor(x) {
  const set = data.settings,
    inclus = x.scope === "Inclus",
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
    (has("scope")
      ? prop("Périmètre", "target", segmented("scope", scopes, x.scope || scopes[0])) +
        prop(
          "Livraison",
          "box",
          segmented("delivery", [undecided, ...withValue(set.deliveries, x.delivery)], inclus ? x.delivery : undecided),
          ' data-delivery' + (inclus ? "" : " hidden"),
        )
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
function readProps(form) {
  const value = (n) => form.querySelector('[name="' + n + '"]:checked')?.value;
  return {
    maturity: value("maturity"),
    priority: value("priority") ?? "",
    scope: value("scope"),
    delivery: value("delivery") ?? undecided,
    stakeholders: [...form.querySelectorAll('[name="stakeholders"]:checked')].map((i) => i.value),
    tags: [...form.querySelectorAll('[name="tags"]:checked')].map((i) => i.value),
  };
}
const brand = '<img src="/arbitre.svg" alt="" width="50" height="50">',
  // Logo : le sifflet redressé tient lieu de « b ».
  wordmark =
    '<span class="wordmark" role="img" aria-label="arbitr">ar<svg class="wordmark-b" viewBox="22 -49 30 42" aria-hidden="true"><path transform="matrix(0 -1 1 0 0 0)" fill="currentColor" fill-rule="evenodd" d="M22 22h12v5h5v-5h10v11H43l-9 12a15 15 0 1 1-12-23Zm0 10a5 5 0 1 0 0 10 5 5 0 0 0 0-10Z"/></svg>itr</span>';
let data,
  project = "",
  view = "review",
  deckId = "",
  // Wiki : type affiché (#wiki/rule…), fiche ouverte dans le panneau latéral.
  wikiType = "",
  sheetViews = ["wiki", "reflection"],
  sheetEntry = "";
function readRoute() {
  const [name, sourceId] = location.hash.slice(1).split("/");
  view = Object.hasOwn(views, name) ? name : "review";
  deckId = view === "review" ? sourceId || "" : "";
  wikiType = sheetViews.includes(view) ? decodeURIComponent(sourceId || "") : "";
}
readRoute();
let status = "pending",
  selected = "",
  search = "",
  category = "",
  busy = false,
  timer,
  epoch = 0;
const drafts = new Map();
async function api(url, body) {
  const sending = body !== undefined;
  const payload =
    sending && !(body instanceof Blob) ? JSON.stringify(body) : body;
  let r, text;
  try {
    r = await fetch(
      url,
      sending
        ? {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: payload,
          }
        : {},
    );
    text = await r.text();
  } catch {
    throw Object.assign(
      Error("Connexion à arbitr interrompue. Vérifie que le serveur est lancé, puis réessaie."),
      { status: 0 },
    );
  }
  let result;
  try {
    result = JSON.parse(text);
  } catch {}
  if (!r.ok)
    throw Object.assign(
      new Error(
        result?.error ||
          (r.status === 413
            ? "Le serveur a refusé la taille de cet envoi (HTTP 413)."
            : "Le serveur a renvoyé une erreur HTTP " + r.status + "."),
      ),
      { status: r.status },
    );
  if (result == null) throw Error("Réponse JSON illisible du serveur arbitr.");
  return result;
}
// Travaux du runner (d.jobs) rattachés à leur cible : check_job et review_job
// d'une carte, hypothesis_job d'une question, job d'un dépôt de source.
function withJobs(d) {
  const of = new Map(d.jobs.map((j) => [j.kind + ":" + j.target, j]));
  for (const p of d.proposals) {
    p.check_job = of.get("check:" + p.id) ?? null;
    p.review_job = of.get("review:" + p.id) ?? null;
  }
  for (const q of d.questions) q.hypothesis_job = of.get("hypothesis:" + q.id) ?? null;
  for (const j of d.source_jobs) j.job = of.get("source:" + j.id) ?? null;
  return d;
}
const loadState = async () => withJobs(await api("/api/state"));
// Travail du runner : en échec, en cours (réservation valide) ou en attente.
function runState(job) {
  if (job.error) return "failed";
  return job.claim_until && Date.parse(job.claim_until) > Date.now() ? "running" : "queued";
}
async function load() {
  const seq = ++epoch;
  const d = await loadState();
  if (seq !== epoch) return;
  project = d.project.id;
  data = d;
  render();
}
// action : bouton joint au message (HTML), qui laisse le message affiché plus longtemps.
function toast(msg, action = "") {
  $("#toast").innerHTML = h(msg) + action;
  clearTimeout(timer);
  timer = setTimeout(() => ($("#toast").innerHTML = ""), action ? 10000 : 3500);
}
function go(v, sourceId = "") {
  document.body.classList.remove("side-open");
  // Le panneau d'une fiche reste ouvert d'un type du wiki à l'autre, et entre
  // le wiki et les fiches en réflexion.
  if (!sheetViews.includes(v) || !sheetViews.includes(view)) closeSheet();
  view = v;
  deckId = v === "review" ? sourceId : "";
  wikiType = sheetViews.includes(v) ? sourceId : "";
  questionDeck = null;
  search = "";
  category = "";
  const hash = "#" + v + (sourceId ? "/" + sourceId : "");
  if (location.hash !== hash) history.pushState(null, "", hash);
  render();
}
window.addEventListener("hashchange", () => {
  const before = view;
  readRoute();
  if (view !== "wiki" || before !== "wiki") closeSheet();
  selected = "";
  questionDeck = null;
  search = "";
  category = "";
  status = "pending";
  if (data) render();
});
// Paquets déjà ouverts, par projet. Au premier passage, les sources présentes
// sont considérées comme vues : seules les suivantes portent le badge « New ».
function seenSources() {
  const key = "arbitr-seen:" + project,
    stored = localStorage.getItem(key);
  if (stored) return new Set(JSON.parse(stored));
  const all = new Set(data.sources.map((s) => s.id));
  localStorage.setItem(key, JSON.stringify([...all]));
  return all;
}
function markSeen(id) {
  const seen = seenSources();
  if (seen.has(id)) return;
  seen.add(id);
  localStorage.setItem("arbitr-seen:" + project, JSON.stringify([...seen]));
}
const isNew = (id) => !seenSources().has(id);
// Commentaires des autres (agents compris) écrits depuis la dernière visite de
// l'onglet Commentaires du journal. Au premier passage, tout est considéré comme vu.
const commentsSeenKey = () => "arbitr-comments-seen:" + project;
const lastComment = () => data.comments.reduce((m, c) => (c.created > m ? c.created : m), "");
function freshComments() {
  let seen = localStorage.getItem(commentsSeenKey());
  if (seen === null) localStorage.setItem(commentsSeenKey(), (seen = lastComment()));
  return data.comments.filter((c) => c.created > seen && (c.agent || c.author !== data.me));
}
const newBadge = '<span class="new-badge">New</span>';
function openDeck(id, card) {
  markSeen(id);
  const cards = data.proposals.filter((p) => p.source === id);
  const preferred =
    card || cards.find((p) => p.status === "pending") || cards[0];
  selected = card?.id || "";
  status = preferred ? cardState(preferred) : "pending";
  go("review", id);
}
function sourceName(id) {
  return data.sources.find((s) => s.id === id)?.title || "Source";
}
const projectName = () => data.project.name;
function nav(k) {
  const n =
    k === "review"
      ? data.proposals.filter((x) => x.status === "pending").length
      : k === "questions"
        ? data.questions.filter((q) => q.status === "open").length
        : k === "reflection"
          ? data.entries.filter((x) => x.published && !x.archived_at && isReflection(x)).length
          : k === "journal"
            ? freshComments().length
            : 0;
  return (
    '<button class="nav ' +
    (view === k ? "active" : "") +
    '" data-view="' +
    k +
    '">' +
    icon(views[k][1]) +
    views[k][0] +
    (n ? '<span class="push n">' + n + "</span>" : "") +
    "</button>"
  );
}
// Version en cours du projet, choisie parmi les livraisons des paramètres.
function currentDelivery() {
  const set = data.settings;
  return (
    '<label class="project-version" title="Version en cours">' +
    icon("box") +
    '<select id="current-delivery" aria-label="Version en cours">' +
    '<option value=""' +
    (set.currentDelivery ? "" : " selected") +
    ">Version en cours : aucune</option>" +
    set.deliveries
      .map(
        (v) =>
          '<option value="' + h(v) + '"' + (v === set.currentDelivery ? " selected" : "") + ">" + h(v) + "</option>",
      )
      .join("") +
    "</select></label>"
  );
}
function render() {
  $("#side").innerHTML =
    '<div class="brand">' +
    wordmark +
    '</div><div class="project"><span class="project-icon">' +
    icon("layers") +
    '</span><div class="project-text"><b>' +
    h(projectName()) +
    "</b>" +
    currentDelivery() +
    '</div></div><div class="navlabel">Espace projet</div>' +
    ["review", "questions", "reflection", "wiki", "sources", "journal"].map(nav).join("") +
    '<div class="navlabel">Vues</div>' +
    boards.map(nav).join("") +
    nav("party") +
    '<div class="nav-foot">' +
    nav("settings") +
    "</div>";
  $("#top").innerHTML =
    '<div class="crumb"><button class="mobile-menu" data-act="menu" aria-label="Menu arbitr">' +
    brand +
    icon("menu") +
    '</button><span class="space">' +
    h(projectName()) +
    '</span><span class="sep">/</span><b>' +
    views[view][0] +
    '</b></div><div class="top-actions">' +
    agentStatus() +
    '<button class="feedback-button" data-act="feedback" aria-label="Retour sur arbitr : bug, suggestion, remarque">' +
    icon("megaphone") +
    "Retour</button>" +
    '<button class="help-key" data-act="shortcuts" aria-label="Raccourcis clavier" aria-keyshortcuts="?">?</button></div>';
  main();
  if (sheetEntry) showSheet();
  // Suggestions des champs de tags.
  const list = $("#known-tags") || document.body.appendChild(Object.assign(document.createElement("datalist"), { id: "known-tags" }));
  list.innerHTML = knownTags().map((t) => '<option value="' + h(t) + '">').join("");
}
// Décompte pour un libellé féminin : « Aucune fiche validée », « 3 fiches validées ».
const count = (n, one, many) => (n ? n + " " + (n > 1 ? many : one) : "Aucune " + one);
function hero(title, sub, side = "") {
  return (
    '<section class="hero"><div class="hero-copy"><h1>' +
    title +
    "</h1><p>" +
    sub +
    "</p></div>" +
    side +
    "</section>"
  );
}
function arbitrationScore(points) {
  const total = points.length;
  const decided = points.filter(
    (p) => p.status === "approved" || p.status === "rejected",
  ).length;
  return (
    '<div class="score"><span class="score-label">Points arbitrés</span><div class="score-value"><strong>' +
    String(decided).padStart(2, "0") +
    "</strong><span> / " +
    String(total).padStart(2, "0") +
    '</span></div><progress aria-label="Points arbitrés" value="' +
    decided +
    '" max="' +
    Math.max(1, total) +
    '"></progress></div>'
  );
}
function findBox(label) {
  return (
    '<label class="search">' +
    icon("search") +
    '<input id="search" aria-label="' +
    label +
    '" placeholder="' +
    label +
    '" value="' +
    h(search) +
    '"></label>'
  );
}
function matches(r) {
  return (
    (!category || r.category === category) &&
    (!search ||
      (ficheRef(r) + " " + r.title + " " + r.body + " " + r.category + " " + parties(r).join(" ") + " " + tagsOf(r).join(" ") + " " + sourceName(r.source))
        .toLocaleLowerCase("fr")
        .includes(search.toLocaleLowerCase("fr")))
  );
}
function main() {
  if (view === "review") reviewView();
  if (view === "wiki" || view === "reflection") wikiView();
  if (view === "questions") questionsView();
  if (view === "sources") sourcesView();
  if (view === "journal") journalView();
  if (view === "settings") settingsView();
  if (boards.includes(view)) boardView(view);
  if (view === "party") partyView();
  // La carte visée au clavier le reste après un nouveau rendu.
  if (hovered) document.querySelector(hovered)?.classList.add("kbd-active");
}
function deckLibrary() {
  const bySource = new Map();
  for (const card of data.proposals) {
    if (!bySource.has(card.source)) bySource.set(card.source, []);
    bySource.get(card.source).push(card);
  }
  // Backlog : une pile disparaît quand toutes ses cartes sont traitées.
  const backlog = data.sources.filter((s) =>
    (bySource.get(s.id) || []).some((p) => p.status === "pending"),
  );
  const sources = backlog.filter((s) =>
    s.title.toLocaleLowerCase("fr").includes(search.toLocaleLowerCase("fr")),
  );
  const dateFormat = new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  function cover(source) {
    const cards = bySource.get(source.id) || [],
      total = cards.length;
    const pending = cards.filter((p) => p.status === "pending").length,
      done = total - pending;
    const action = done ? "Reprendre" : "Commencer";
    return `<button class="deck-cover" data-deck="${h(source.id)}"><span class="deck-face">
      <span class="deck-band">${icon("layers")}${isNew(source.id) ? newBadge : ""}<span>${total} carte${total > 1 ? "s" : ""}</span></span>
      <span class="deck-content"><strong>${h(source.title)}</strong><small>Importé le ${h(dateFormat.format(new Date(source.created)))}</small></span>
      <span class="deck-bottom"><span class="deck-count">${pending} à trancher</span><span class="deck-action">${action}</span></span></span></button>`;
  }
  $("#main").innerHTML =
    hero(
      "Backlog",
      count(data.proposals.filter((p) => p.status === "pending").length, "carte à trancher", "cartes à trancher"),
      arbitrationScore(data.proposals),
    ) +
    '<div class="toolbar"><h2 class="section-title deck-heading">Piles à traiter <span class="count">' +
    backlog.length +
    "</span></h2>" +
    findBox("Rechercher une pile") +
    "</div>" +
    (sources.length
      ? '<div class="deck-grid">' + sources.map(cover).join("") + "</div>"
      : '<p class="empty">' +
        (search ? "Aucune pile pour cette recherche." : "Backlog vide : toutes les cartes sont traitées.") +
        "</p>");
}
// Cartes du paquet ouvert, filtrées par onglet et recherche.
function deckItems() {
  const cards = data.proposals.filter((p) => p.source === deckId);
  return { cards, items: cards.filter((p) => cardState(p) === status && matches(p)) };
}
function reviewView() {
  const source = data.sources.find((s) => s.id === deckId);
  if (!source) {
    if (deckId) {
      deckId = "";
      history.replaceState(null, "", "#review");
    }
    deckLibrary();
    return;
  }
  const { cards, items } = deckItems();
  const placeKey = "arbitr-card:" + project + ":" + deckId;
  if (!items.some((x) => x.id === selected)) {
    const remembered = sessionStorage.getItem(placeKey);
    selected = items.find((x) => x.id === remembered)?.id || items[0]?.id || "";
  }
  const index = items.findIndex((x) => x.id === selected);
  const shown = items[index];
  if (shown?.status === "pending") sessionStorage.setItem(placeKey, shown.id);
  // Feuilles visibles sous la carte : jusqu'à deux cartes restantes.
  const under = Math.min(2, Math.max(0, items.length - index - 1));
  const decided = cards.filter((p) => p.status !== "pending").length;
  const empty =
    status === "pending" && !cards.some((p) => p.status === "pending") && cards.length
      ? '<div class="empty"><h2>Pile traitée</h2><p>Toutes les cartes de cette source ont été traitées.</p><button class="outline" data-view="review">Backlog</button></div>'
      : '<p class="empty">Aucune carte dans cette sélection.</p>';
  $("#main").innerHTML =
    '<div class="deck-bar"><button class="outline" data-view="review">' +
    icon("layers") +
    'Backlog</button><h1>' +
    h(source.title) +
    '</h1><span class="deck-progress"><span class="subnum">' +
    decided +
    " / " +
    cards.length +
    '</span><progress aria-label="Points arbitrés" value="' +
    decided +
    '" max="' +
    Math.max(1, cards.length) +
    '"></progress></span></div>' +
    '<div class="toolbar"><div class="tabs">' +
    Object.entries(statuses)
      .map(
        ([k, v]) =>
          '<button class="tab ' +
          (status === k ? "on" : "") +
          '" data-status="' +
          k +
          '">' +
          v +
          ' <span class="count">' +
          cards.filter((x) => cardState(x) === k).length +
          "</span></button>",
      )
      .join("") +
    "</div>" +
    findBox("Rechercher un point") +
    '</div><div class="stack-zone"><div class="stack" data-under="' +
    under +
    '">' +
    (shown
      ? '<i class="stack-sheet s2"></i><i class="stack-sheet s1"></i><section id="detail" class="panel stack-card">' +
        detail(shown, index + 1, items.length) +
        "</section>"
      : '<section id="detail" class="panel stack-card">' + empty + "</section>") +
    "</div>" +
    (items.length > 1
      ? '<div class="stack-nav"><button class="outline" data-step="-1" ' +
        (index <= 0 ? "disabled" : "") +
        ' aria-keyshortcuts="ArrowLeft">← Précédente</button><span class="subnum">' +
        (index + 1) +
        " / " +
        items.length +
        '</span><button class="outline" data-step="1" ' +
        (index >= items.length - 1 ? "disabled" : "") +
        ' aria-keyshortcuts="ArrowRight">Suivante →</button></div>'
      : "") +
    "</div>";
}
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
// La carte du dessus part vers la droite et dévoile la suivante.
// Appeler avant de changer de carte, puis lancer la fonction retournée après le rendu.
function leaveCard() {
  const card = $("#detail.stack-card");
  if (!card || calm()) return () => {};
  const ghost = card.cloneNode(true),
    box = card.getBoundingClientRect();
  ghost.removeAttribute("id");
  ghost.classList.add("stack-ghost");
  ghost.setAttribute("aria-hidden", "true");
  ghost.inert = true;
  return () => {
    const stack = $(".stack");
    if (!stack) return;
    ghost.style.height = box.height + "px";
    stack.append(ghost);
    ghost
      .animate(
        [
          { transform: "none", opacity: 1 },
          { opacity: 1, offset: 0.75 },
          { transform: "translateX(115%) rotate(7deg)", opacity: 0 },
        ],
        { duration: 380, easing: "cubic-bezier(.4,0,.7,.4)" },
      )
      .finished.finally(() => ghost.remove());
    $("#detail")?.animate(
      [{ transform: "translate(6px, 7px) scale(.985)" }, { transform: "none" }],
      { duration: 260, delay: 90, easing: "ease-out", fill: "backwards" },
    );
  };
}
// La carte précédente revient de la droite et se repose sur la pile.
function returnCard() {
  if (calm()) return;
  $("#detail")?.animate(
    [
      { transform: "translateX(115%) rotate(7deg)", opacity: 0 },
      { opacity: 1, offset: 0.25 },
      { transform: "none", opacity: 1 },
    ],
    { duration: 380, easing: "cubic-bezier(.2,.7,.3,1)" },
  );
}
function step(dir) {
  const { items } = deckItems();
  const i = items.findIndex((x) => x.id === selected),
    target = items[i + dir];
  if (!target) {
    if (!calm())
      $("#detail")?.animate(
        [
          { transform: "none" },
          { transform: "translateX(" + (dir > 0 ? 8 : -8) + "px)" },
          { transform: "none" },
        ],
        { duration: 200 },
      );
    return;
  }
  const play = dir > 0 ? leaveCard() : null;
  selected = target.id;
  main();
  if (play) play();
  else returnCard();
}
function current(x) {
  return { ...x, ...drafts.get(x.id) };
}
function excerpt(x) {
  if (!x.quote)
    return (
      '<div class="excerpt"><button class="source-link" data-source="' +
      h(x.source) +
      '">' +
      icon("source", "mini") +
      h(sourceName(x.source)) +
      "</button></div>"
    );
  return (
    '<div class="excerpt"><div class="excerpt-title">' +
    icon("quote") +
    "Extrait de la transcription</div><blockquote>« " +
    h(x.quote) +
    ' »</blockquote><button class="source-link" data-source="' +
    h(x.source) +
    '">' +
    icon("source", "mini") +
    h(sourceName(x.source)) +
    "</button></div>"
  );
}
function comparison(x) {
  const old = x.target && data.entries.find((r) => r.entry_id === x.target);
  if (!old || x.status !== "pending") return "";
  return (
    '<div class="excerpt"><div class="excerpt-title">' +
    icon("history") +
    "Fiche actuellement publiée</div><p><strong>" +
    h(old.title) +
    "</strong></p><p>" +
    h(old.body) +
    "</p>" +
    badge(old.category) +
    chips(old) +
    "</div>"
  );
}
// Commentaires : fil d'une carte ou d'une fiche, par un humain ou un agent.
const commentAuthor = (c) => c.author || "Sans nom";
const commentTime = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
const entryComments = (id) => data.comments.filter((c) => c.entry === id);
// Commentaire en cours d'écriture sur une fiche : il survit aux rechargements.
const commentDrafts = new Map();
function commentItems(list, fresh = new Set()) {
  return list
    .map(
      (c) =>
        '<li class="comment' +
        (c.agent ? " by-agent" : "") +
        (fresh.has(c.id) ? " fresh" : "") +
        '"><div class="comment-head"><b>' +
        (c.agent ? icon("spark", "mini") : "") +
        h(commentAuthor(c)) +
        "</b>" +
        (c.created ? '<span class="meta">' + h(commentTime.format(new Date(c.created))) + "</span>" : "") +
        (c.rev ? '<span class="meta">Révision ' + c.rev + "</span>" : "") +
        "</div><p>" +
        h(c.body) +
        "</p></li>",
    )
    .join("");
}
// target : { entry } ou { proposal } ; sans target, fil en lecture seule.
// name : champ du brouillon d'une carte (envoyé aussi avec la décision).
function commentThread(list, target, { title = "Commentaires", draft = "", name = "" } = {}) {
  return (
    '<section class="comments"><div class="label">' +
    icon("comment") +
    h(title) +
    (list.length ? ' <span class="count">' + list.length + "</span>" : "") +
    "</div>" +
    (list.length ? '<ol class="comment-list">' + commentItems(list) + "</ol>" : "") +
    (target
      ? '<form class="comment-form" data-comment-' +
        (target.entry ? 'entry="' + h(target.entry) : 'proposal="' + h(target.proposal)) +
        '"><textarea rows="2" maxlength="8000" aria-label="Nouveau commentaire"' +
        (name ? ' name="' + name + '"' : "") +
        ' placeholder="Commentaire…">' +
        h(draft) +
        '</textarea><button class="outline" type="submit">' +
        icon("comment") +
        "Commenter</button></form>"
      : "") +
    "</section>"
  );
}
function detail(original, n, total) {
  const x = current(original),
    pending = x.status === "pending";
  return (
    '<div class="detail-head"><span class="row"><i class="pending-mark"></i>' +
    { pending: "Arbitrage en cours", wiki: "Dans le wiki", rejected: "Écartée" }[cardState(x)] +
    '</span><span class="mono">' +
    String(n).padStart(2, "0") +
    " / " +
    String(total).padStart(2, "0") +
    '</span></div><div class="detail-body"><div class="row">' +
    badge(x.category) +
    (x.target
      ? '<span class="badge">' +
        (x.origin?.startsWith("repo") ? "Modifiée dans le dépôt" : "Mise à jour") +
        "</span>"
      : "") +
    (pending
      ? '<button class="button push" data-act="edit" aria-label="Modifier la proposition">' +
        icon("edit") +
        "Modifier</button>"
      : "") +
    '</div><h2 class="detail-title">' +
    refTag(ficheRef(x)) +
    h(x.title) +
    '</h2><p class="summary">' +
    h(x.body) +
    "</p>" +
    comparison(x) +
    excerpt(x) +
    (x.status !== "rejected" ? codeCheckInfo(x) + aiReviewInfo(x) : "") +
    (pending ? propsEditor(x) : chips(x)) +
    (x.target && pending && entryComments(x.target).length
      ? commentThread(entryComments(x.target), null, { title: "Commentaires sur " + (ficheRef(x) || "la fiche") })
      : "") +
    commentThread(
      data.comments.filter((c) => c.proposal === x.id),
      pending ? { proposal: x.id } : null,
      { draft: x.reply || "", name: "reply" },
    ) +
    "</div>" +
    (pending ? reviewFoot(x) : "")
  );
}
// Sorties d'une carte : la carte en réflexion rejoint les fiches en réflexion,
// la carte décidée ou implémentée le wiki. Une mise à jour qui change d'espace
// le dit.
function reviewFoot(x) {
  const reflecting = isReflection(x),
    target = x.target && data.entries.find((e) => e.entry_id === x.target && e.published);
  const move =
    target && isReflection(target) !== reflecting
      ? '<p class="exit-note">' +
        icon(reflecting ? "idea" : "book", "mini") +
        h(ficheRef(target) || target.title) +
        (reflecting ? " quitte le wiki : retour en réflexion." : " est décidée : elle entre dans le wiki.") +
        "</p>"
      : "";
  return (
    '<div class="detail-foot">' +
    move +
    '<button class="button" data-review="rejected" aria-keyshortcuts="X">' +
    icon("close") +
    'Écarter</button><button class="outline" data-review="pending" title="Enregistrer le brouillon" aria-keyshortcuts="S">' +
    icon("save") +
    "Enregistrer</button>" +
    (reflecting
      ? '<button class="primary push" data-review="wiki" aria-keyshortcuts="W">' + icon("idea") + "En réflexion</button>"
      : // Un ticket part d'une fiche « Décidé ».
        (x.maturity === decided
          ? '<button class="outline push" data-review="ticket" aria-keyshortcuts="T">' + icon("link") + "Wiki + ticket</button>"
          : "") +
        '<button class="primary' +
        (x.maturity === decided ? "" : " push") +
        '" data-review="wiki" aria-keyshortcuts="W">' +
        icon("book") +
        "Wiki</button>") +
    "</div>"
  );
}
// Wiki : un accueil par type, puis un tableau (des centaines de fiches), la
// fiche s'ouvrant dans un panneau latéral. Les fiches décidées, de la version
// en cours et incluses passent en tête ; des filtres rapides les isolent.
const wikiTypes = Object.fromEntries(Object.entries(cats).map(([name, key]) => [key, name]));
const wikiPlural = {
  Fonctionnalité: "Fonctionnalités",
  "Règle métier": "Règles métier",
  "Décision projet": "Décisions projet",
  Glossaire: "Glossaire",
};
// Filtres rapides et tri, gardés d'une visite à l'autre sur cette machine.
const wikiPrefs = JSON.parse(localStorage.getItem("arbitr.wiki") || "{}");
let wikiQuick = { decided: false, current: false, included: false, ...wikiPrefs.quick },
  wikiFilter = { maturity: "", priority: "", party: "", delivery: "", tag: "" },
  wikiSort = { key: "", dir: 1 },
  wikiShown = [];
const saveWikiPrefs = () => localStorage.setItem("arbitr.wiki", JSON.stringify({ quick: wikiQuick }));
const maturityRank = (m) => ({ Décidé: 0, Implémenté: 1, Réflexion: 2 })[m] ?? 3;
const deliveryRank = (x) => {
  if (x.scope !== "Inclus" || !x.delivery || x.delivery === undecided) return 999;
  const i = data.settings.deliveries.indexOf(x.delivery);
  return i < 0 ? 998 : i;
};
// Pertinence : décidé, version en cours, inclus, puis priorité et identifiant.
function relevance(a, b) {
  const cur = data.settings.currentDelivery;
  const key = (x) => [
    maturityRank(x.maturity),
    cur && x.scope === "Inclus" && x.delivery === cur ? 0 : 1,
    x.scope === "Inclus" ? 0 : 1,
    priorityRank(x.priority),
    x.ref || 1e9,
  ];
  const ka = key(a),
    kb = key(b);
  for (let i = 0; i < ka.length; i++) if (ka[i] !== kb[i]) return ka[i] - kb[i];
  return byTitle(a, b);
}
const byTitle = (a, b) => a.title.localeCompare(b.title, "fr", { numeric: true });
const wikiSorters = {
  ref: (a, b) => (a.ref || 1e9) - (b.ref || 1e9),
  category: (a, b) => a.category.localeCompare(b.category, "fr"),
  title: byTitle,
  maturity: (a, b) => maturityRank(a.maturity) - maturityRank(b.maturity),
  priority: (a, b) => priorityRank(a.priority) - priorityRank(b.priority),
  scope: (a, b) => scopes.indexOf(a.scope) - scopes.indexOf(b.scope),
  delivery: (a, b) => deliveryRank(a) - deliveryRank(b),
  archived_at: (a, b) => b.archived_at.localeCompare(a.archived_at),
};
// Colonnes selon le type affiché (propriétés du type).
function wikiColumns(type, space) {
  const name = wikiTypes[type],
    props = name ? typeProps[name] : allProps;
  return [
    name !== "Glossaire" && ["ref", "Id"],
    !name && ["category", "Type"],
    ["title", name === "Glossaire" ? "Terme" : "Titre"],
    space === "wiki" && props.includes("maturity") && ["maturity", "Maturité"],
    space === "reflection" && ["questions", "Questions"],
    props.includes("priority") && ["priority", "Priorité"],
    props.includes("scope") && ["scope", "Périmètre"],
    props.includes("delivery") && ["delivery", "Livraison"],
    props.includes("stakeholders") && ["stakeholders", "Parties prenantes"],
    ["tags", "Tags"],
    type === "archived" && ["archived_at", "Archivée le"],
  ].filter(Boolean);
}
function wikiCell(x, key) {
  const dash = '<span class="meta">—</span>';
  if (key === "ref") return '<span class="mono">' + h(ficheRef(x)) + "</span>";
  if (key === "category") return badge(x.category);
  if (key === "title")
    return (
      '<button class="row-title" data-entry="' +
      h(x.entry_id) +
      '">' +
      h(x.title) +
      "</button>" +
      (hasTicket(x) ? ticketChip() : "") +
      '<span class="row-sub">' +
      h(x.body) +
      "</span>"
    );
  if (key === "maturity")
    return x.maturity ? '<span class="chip maturity ' + maturityClass(x.maturity) + '">' + h(x.maturity) + "</span>" : dash;
  if (key === "priority")
    return x.priority
      ? '<span class="chip priority' + (priorityRank(x.priority) === 0 ? " top" : "") + '">' + h(x.priority) + "</span>"
      : dash;
  if (key === "scope") return x.scope ? h(x.scope) : dash;
  if (key === "delivery") {
    if (x.scope !== "Inclus") return dash;
    const cur = x.delivery === data.settings.currentDelivery;
    return '<span class="' + (cur ? "current-delivery" : "") + '">' + h(x.delivery) + "</span>";
  }
  if (key === "stakeholders") return parties(x).map(h).join(", ") || dash;
  if (key === "tags")
    return (
      tagsOf(x)
        .map(
          (t) =>
            '<button class="chip tag' + (wikiFilter.tag === t ? " on" : "") + '" data-wiki-tag="' + h(t) + '" aria-pressed="' + (wikiFilter.tag === t) + '">' + h(t) + "</button>",
        )
        .join("") || dash
    );
  if (key === "archived_at") return h(new Date(x.archived_at).toLocaleDateString("fr-FR"));
  if (key === "questions") {
    const list = ficheQuestions(x);
    return list.length ? '<span class="mono">' + list.map((q) => h(questionRef(q))).join(", ") + "</span>" : dash;
  }
  return "";
}
// Deux espaces, même présentation : le wiki (fiches décidées ou implémentées,
// glossaire) et les fiches en réflexion, rangées à part, sans page d'accueil.
function wikiView() {
  const space = view === "reflection" ? "reflection" : "wiki";
  const spaceCats = Object.entries(cats).filter(([n]) => space === "wiki" || typeProps[n].includes("maturity"));
  if (wikiType && !spaceCats.some(([, k]) => k === wikiType) && wikiType !== "all" && wikiType !== "archived") wikiType = "";
  const published = data.entries.filter((x) => x.published && isReflection(x) === (space === "reflection"));
  const live = published.filter((x) => !x.archived_at),
    archived = published.filter((x) => x.archived_at);
  if (wikiType === "archived" && !archived.length) wikiType = "";
  if (space === "reflection" && !wikiType) wikiType = "all";
  const head = (sub) =>
    hero(
      space === "reflection"
        ? wikiType === "archived"
          ? "Pistes archivées"
          : wikiTypes[wikiType]
            ? wikiPlural[wikiTypes[wikiType]] + " en réflexion"
            : "En réflexion"
        : wikiType
          ? wikiTypes[wikiType]
            ? wikiPlural[wikiTypes[wikiType]]
            : wikiType === "archived"
              ? "Fiches archivées"
              : "Toutes les fiches"
          : "Wiki du projet",
      sub,
      '<div class="hero-action"><button class="primary" data-act="new-fiche">' + icon("plus") + "Nouvelle fiche</button></div>",
    );
  // Accueil : un accès par type ; une recherche porte sur toutes les fiches.
  if (!wikiType && !search) {
    const cur = data.settings.currentDelivery;
    $("#main").innerHTML =
      head(
        count(live.length, "fiche validée", "fiches validées") +
          (archived.length ? " · " + archived.length + " archivée" + (archived.length > 1 ? "s" : "") : ""),
      ) +
      '<div class="toolbar"><div class="actions">' +
      findBox("Rechercher dans le wiki") +
      '</div></div><div class="type-cards">' +
      Object.entries(cats)
        .map(([name, key]) => {
          const list = live.filter((x) => x.category === name),
            props = typeProps[name];
          const stats = [
            props.includes("maturity") && [list.filter((x) => x.maturity === decided).length, "décidée", "décidées"],
            props.includes("delivery") &&
              cur && [list.filter((x) => x.scope === "Inclus" && x.delivery === cur).length, "en " + cur, "en " + cur],
            props.includes("scope") && [list.filter((x) => x.scope === "Inclus").length, "incluse", "incluses"],
          ].filter(Boolean);
          return (
            '<button class="type-card ' +
            key +
            '" data-wiki-type="' +
            key +
            '"><span class="type-name">' +
            icon(key) +
            h(wikiPlural[name]) +
            '</span><strong class="type-count">' +
            list.length +
            "</strong>" +
            (stats.length
              ? '<span class="type-stats">' + stats.map(([n, one, many]) => n + " " + (n > 1 ? many : one)).join(" · ") + "</span>"
              : "") +
            "</button>"
          );
        })
        .join("") +
      '</div><div class="type-more"><button class="outline" data-wiki-type="all">' +
      icon("book") +
      'Toutes les fiches <span class="count">' +
      live.length +
      "</span></button>" +
      (archived.length
        ? '<button class="outline" data-wiki-type="archived">' +
          icon("box") +
          'Archivées <span class="count">' +
          archived.length +
          "</span></button>"
        : "") +
      "</div>";
    wikiShown = [];
    return;
  }
  const type = wikiType || "all",
    name = wikiTypes[type],
    props = name ? typeProps[name] : allProps,
    base = type === "archived" ? archived : live.filter((x) => !name || x.category === name);
  const unit = space === "reflection" ? ["fiche en réflexion", "fiches en réflexion"] : ["fiche", "fiches"];
  const cur = data.settings.currentDelivery;
  const q = search.toLocaleLowerCase("fr");
  const quick = [
    space === "wiki" && props.includes("maturity") && ["decided", decided, (x) => x.maturity === decided],
    props.includes("delivery") && cur && ["current", "Version en cours · " + cur, (x) => x.scope === "Inclus" && x.delivery === cur],
    props.includes("scope") && ["included", "Inclus", (x) => x.scope === "Inclus"],
  ].filter(Boolean);
  const rows = base
    .filter(
      (x) =>
        quick.every(([k, , test]) => !wikiQuick[k] || test(x)) &&
        (!wikiFilter.maturity || x.maturity === wikiFilter.maturity) &&
        (!wikiFilter.priority || x.priority === wikiFilter.priority) &&
        (!wikiFilter.party || parties(x).includes(wikiFilter.party)) &&
        (!wikiFilter.delivery || (x.scope === "Inclus" && x.delivery === wikiFilter.delivery)) &&
        (!wikiFilter.tag || tagsOf(x).includes(wikiFilter.tag)) &&
        (!q ||
          (ficheRef(x) + " " + x.title + " " + x.body + " " + x.category + " " + parties(x).join(" ") + " " + tagsOf(x).join(" "))
            .toLocaleLowerCase("fr")
            .includes(q)),
    )
    .sort(
      wikiSort.key && wikiSorters[wikiSort.key]
        ? (a, b) => wikiSort.dir * wikiSorters[wikiSort.key](a, b) || relevance(a, b)
        : type === "archived"
          ? wikiSorters.archived_at
          : relevance,
    );
  wikiShown = rows.map((x) => x.entry_id);
  const columns = wikiColumns(type, space);
  const typeTab = (key, label, n) =>
    '<button class="tab ' + (type === key ? "on" : "") + '" data-wiki-type="' + key + '">' + label + ' <span class="count">' + n + "</span></button>";
  const select = (key, label, values) =>
    '<select data-wiki-filter="' +
    key +
    '" aria-label="' +
    label +
    '"><option value="">' +
    label +
    "</option>" +
    opts(values, wikiFilter[key]) +
    "</select>";
  const values = (k, list) => [...new Set([...list, ...base.map((x) => x[k]).filter(Boolean)])].filter((v) => v !== undecided);
  const filtered =
    quick.some(([k]) => wikiQuick[k]) || Object.values(wikiFilter).some(Boolean) || search;
  $("#main").innerHTML =
    head(rows.length === base.length ? count(base.length, ...unit) : rows.length + " sur " + count(base.length, ...unit)) +
    '<div class="toolbar"><div class="tabs">' +
    spaceCats
      .map(([n, key]) => typeTab(key, wikiPlural[n], live.filter((x) => x.category === n).length))
      .join("") +
    typeTab("all", "Toutes", live.length) +
    (archived.length ? typeTab("archived", "Archivées", archived.length) : "") +
    '</div></div><div class="wiki-filters">' +
    findBox("Rechercher une fiche") +
    quick
      .map(
        ([k, label]) =>
          '<button class="quick-filter" aria-pressed="' + !!wikiQuick[k] + '" data-wiki-quick="' + k + '">' + h(label) + "</button>",
      )
      .join("") +
    (space === "wiki" && props.includes("maturity") ? select("maturity", "Maturité", maturities.filter((m) => m !== reflection)) : "") +
    (props.includes("priority") ? select("priority", "Priorité", values("priority", data.settings.priorities)) : "") +
    (props.includes("delivery") ? select("delivery", "Livraison", values("delivery", data.settings.deliveries)) : "") +
    (props.includes("stakeholders")
      ? select("party", "Partie prenante", [...new Set([...data.settings.stakeholders, ...base.flatMap(parties)])])
      : "") +
    (base.some((x) => tagsOf(x).length) || wikiFilter.tag
      ? select("tag", "Tag", knownTags().filter((t) => t === wikiFilter.tag || base.some((x) => tagsOf(x).includes(t))))
      : "") +
    (filtered ? '<button class="button" data-act="wiki-reset">' + icon("close") + "Réinitialiser</button>" : "") +
    "</div>" +
    (rows.length
      ? '<div class="table-wrap"><table class="wiki-table"><thead><tr>' +
        columns
          .map(([k, label]) => {
            const on = wikiSort.key === k;
            return (
              '<th aria-sort="' +
              (on ? (wikiSort.dir > 0 ? "ascending" : "descending") : "none") +
              '" class="col-' +
              k +
              '">' +
              (wikiSorters[k]
                ? '<button data-wiki-sort="' + k + '">' + label + (on ? (wikiSort.dir > 0 ? " ↑" : " ↓") : "") + "</button>"
                : label) +
              "</th>"
            );
          })
          .join("") +
        "</tr></thead><tbody>" +
        rows
          .map(
            (x) =>
              '<tr data-entry-row="' +
              h(x.entry_id) +
              '"' +
              (x.entry_id === sheetEntry ? ' class="on"' : "") +
              ">" +
              columns.map(([k]) => '<td class="col-' + k + '">' + wikiCell(x, k) + "</td>").join("") +
              "</tr>",
          )
          .join("") +
        "</tbody></table></div>"
      : '<p class="empty">' +
        (space === "reflection" && !published.length ? "Aucune fiche en réflexion." : "Aucune fiche pour cette sélection.") +
        "</p>");
}
// Fiche créée directement : source existante (extrait facultatif) ou arbitrage du jour.
function newFicheModal(maturity = decided) {
  const day = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric" }).format(new Date());
  const fresh = "Arbitrage" + (data.me ? " " + data.me : "") + " – " + day;
  modal(
    "Nouvelle fiche",
    editForm({ title: "", body: "", category: "Fonctionnalité" }) +
      propsEditor({ category: "Fonctionnalité", maturity, scope: scopes[0], delivery: undecided, priority: "", stakeholders: [], tags: [] }) +
      '<label class="field"><span>Source</span><select id="fiche-source"><option value="">Nouvelle source : ' +
      h(fresh) +
      "</option>" +
      data.sources.map((x) => '<option value="' + h(x.id) + '">' + h(x.title) + "</option>").join("") +
      '</select></label><label class="field" id="fiche-quote" hidden><span>Extrait de la source (facultatif)</span><textarea rows="2"></textarea></label>' +
      '<label class="field"><span>Commentaire</span><textarea id="fiche-comment" rows="2"></textarea></label>' +
      '<div class="actions"><button class="primary" data-act="create-fiche">' +
      icon("book") +
      "Créer la fiche</button></div>",
  );
}
const runnerOnline = () => {
  const seen = data.project.runner_seen;
  return !!seen && Date.now() - Date.parse(seen) < 30000;
};
// Raison pour laquelle l'agent du runner ne peut pas travailler, sinon "".
const agentError = () => (runnerOnline() && data.project.runner_agent_error) || "";
const waitLabel = () =>
  !runnerOnline() ? "Aucun runner connecté" : agentError() ? "Agent indisponible" : "En attente";
// Attributs d'un bouton qui lance l'agent.
const agentButton = () =>
  agentError() ? ' disabled title="' + h(agentError()) + '"' : "";
const agentNote = () =>
  agentError() ? '<p class="agent-comment agent-off">' + h(agentError()) + "</p>" : "";
function agentStatus() {
  const off = !runnerOnline(),
    error = agentError();
  return (
    '<span class="agent-status' +
    (off || error ? " off" : "") +
    '"' +
    (error ? ' title="' + h(error) + '"' : "") +
    ">" +
    icon("spark", "mini") +
    (off
      ? "Aucun runner connecté"
      : error
        ? "Agent indisponible"
        : h(data.project.runner_agent || "Agent")) +
    "</span>"
  );
}
const codeText = (text) =>
  h(text).replace(/`([^`\n]+)`/g, "<code>$1</code>");
function checkState(card) {
  if (card.check_job) return runState(card.check_job);
  return card.code_status ? "done" : "none";
}
const checkInFlight = (card) =>
  ["queued", "running"].includes(checkState(card)) && card.status !== "rejected";
function codeCheckInfo(card) {
  const state = checkState(card);
  const relaunch =
    '<button class="outline" data-request-check="' +
    h(card.id) +
    '"' +
    agentButton() +
    ">" +
    icon("history") +
    "Relancer</button>";
  if (state === "none")
    return (
      '<div class="code-check"><button class="outline" data-request-check="' +
      h(card.id) +
      '"' +
      agentButton() +
      ">" +
      icon("code") +
      "Vérifier dans le code</button>" +
      agentNote() +
      "</div>"
    );
  const head = (label, extra = "") =>
    '<div class="excerpt-title">' +
    icon("code") +
    "Vérification du code" +
    (label ? '<span class="check-state ' + state + '">' + h(label) + "</span>" : "") +
    extra +
    "</div>";
  if (state === "done")
    return (
      '<div class="excerpt code-check">' +
      head(card.code_status) +
      '<p class="agent-comment">' +
      codeText(card.code_comment) +
      '</p><div class="code-check-foot"><span class="meta">' +
      h(new Date(card.checked_at).toLocaleString("fr-FR")) +
      "</span>" +
      relaunch +
      "</div></div>"
    );
  if (state === "failed")
    return (
      '<div class="excerpt code-check">' +
      head("Sans constat") +
      '<p class="agent-comment">' +
      h(card.check_job?.error) +
      '</p><div class="code-check-foot">' +
      relaunch +
      "</div></div>"
    );
  return (
    '<div class="excerpt code-check">' +
    head(state === "running" ? "En cours" : waitLabel()) +
    '<div class="check-progress' +
    (state === "running" ? " on" : "") +
    '"></div>' +
    (state === "running" ? "" : agentNote()) +
    "</div>"
  );
}
// Commentaire IA : wiki, documents clés et vérification du code.
function aiState(card) {
  if (card.review_job) return runState(card.review_job);
  return card.ai_review ? "done" : "none";
}
const aiInFlight = (card) =>
  ["queued", "running"].includes(aiState(card)) && card.status !== "rejected";
function aiReviewInfo(card) {
  const state = aiState(card);
  const head = (label, cls = state) =>
    '<div class="excerpt-title">' +
    icon("spark") +
    "Commentaire IA" +
    (label ? '<span class="check-state ' + cls + '">' + h(label) + "</span>" : "") +
    "</div>";
  const button = (label) =>
    '<button class="outline" data-request-ai="' +
    h(card.id) +
    '"' +
    agentButton() +
    ">" +
    icon(label === "Relancer" ? "history" : "spark") +
    label +
    "</button>";
  if (state === "none")
    return (
      '<div class="excerpt ai-review">' + head("") + button("Générer") + agentNote() + "</div>"
    );
  if (state === "failed")
    return (
      '<div class="excerpt ai-review">' +
      head("Sans commentaire") +
      '<p class="agent-comment">' +
      h(card.review_job?.error) +
      '</p><div class="code-check-foot">' +
      button("Relancer") +
      "</div></div>"
    );
  if (state !== "done")
    return (
      '<div class="excerpt ai-review">' +
      head(state === "running" ? "En cours" : waitLabel()) +
      '<div class="check-progress' +
      (state === "running" ? " on" : "") +
      '"></div>' +
      (state === "running" ? "" : agentNote()) +
      "</div>"
    );
  const r = JSON.parse(card.ai_review);
  const tone = { Valider: "done", "À préciser": "running", Écarter: "failed" }[r.recommendation] || "";
  return (
    '<div class="excerpt ai-review">' +
    head(r.recommendation, tone) +
    '<p class="agent-comment">' +
    h(r.summary) +
    "</p>" +
    (r.wiki.length
      ? '<div class="ai-group"><div class="label">' +
        icon("book") +
        "Wiki</div>" +
        r.wiki
          .map(
            (w) =>
              '<div class="ai-ref"><span class="ai-relation ' +
              h(slugClass(w.relation)) +
              '">' +
              h(w.relation) +
              '</span><button class="text-link" data-entry="' +
              h(w.id) +
              '">' +
              h(w.title) +
              "</button><p>" +
              h(w.note) +
              "</p></div>",
          )
          .join("") +
        "</div>"
      : "") +
    aiDocuments(r.documents) +
    '<div class="code-check-foot"><span class="meta">' +
    h(new Date(card.ai_at).toLocaleString("fr-FR")) +
    "</span>" +
    button("Relancer") +
    "</div></div>"
  );
}
// Documents clés cités par l'IA, regroupés par document.
function aiDocuments(list) {
  if (!list.length) return "";
  return (
    '<div class="ai-group"><div class="label">' +
    icon("key") +
    "Documents clés</div>" +
    [...Map.groupBy(list, (d) => d.id).values()]
      .map(
        (group) =>
          '<div class="ai-ref"><button class="text-link" data-source="' +
          h(group[0].id) +
          '">' +
          h(group[0].title) +
          "</button>" +
          group
            .map((d) => "<p>" + h(d.note) + "</p>" + (d.quote ? "<blockquote>« " + h(d.quote) + " »</blockquote>" : ""))
            .join("") +
          "</div>",
      )
      .join("") +
    "</div>"
  );
}
// Hypothèse IA d'une question ouverte : réponse proposée à partir du wiki,
// des documents clés et des réponses déjà données, ou absence d'hypothèse.
function hypothesisState(q) {
  if (q.hypothesis_job) return runState(q.hypothesis_job);
  return q.ai_hypothesis ? "done" : "none";
}
function hypothesisInfo(q) {
  const state = hypothesisState(q);
  const head = (label, cls = state) =>
    '<div class="excerpt-title">' +
    icon("spark") +
    "Hypothèse IA" +
    (label ? '<span class="check-state ' + cls + '">' + h(label) + "</span>" : "") +
    "</div>";
  const button = (label) =>
    '<button class="outline" data-request-hypothesis="' +
    h(q.id) +
    '"' +
    agentButton() +
    ">" +
    icon(label === "Relancer" ? "history" : "spark") +
    label +
    "</button>";
  const box = (inner) => '<div class="excerpt ai-review hypothesis" data-hypothesis="' + h(q.id) + '">' + inner + "</div>";
  if (state === "none") return box(head("") + button("Proposer") + agentNote());
  if (state === "failed")
    return box(
      head("Échec", "failed") +
        '<p class="agent-comment">' +
        h(q.hypothesis_job?.error) +
        '</p><div class="code-check-foot">' +
        button("Relancer") +
        "</div>",
    );
  if (state !== "done")
    return box(
      head(state === "running" ? "En cours" : waitLabel()) +
        '<div class="check-progress' +
        (state === "running" ? " on" : "") +
        '"></div>' +
        (state === "running" ? "" : agentNote()),
    );
  const r = JSON.parse(q.ai_hypothesis);
  const tone = { Fondée: "done", Probable: "running" }[r.level] || "";
  return box(
    head(r.level, tone) +
      (r.answer ? '<blockquote class="hypothesis-answer">' + h(r.answer) + "</blockquote>" : "") +
      '<p class="agent-comment">' +
      h(r.reasoning) +
      "</p>" +
      (r.wiki.length
        ? '<div class="ai-group"><div class="label">' +
          icon("book") +
          "Wiki</div>" +
          r.wiki
            .map(
              (w) =>
                '<div class="ai-ref"><button class="text-link" data-entry="' +
                h(w.id) +
                '">' +
                h(w.title) +
                "</button><p>" +
                h(w.note) +
                "</p></div>",
            )
            .join("") +
          "</div>"
        : "") +
      aiDocuments(r.documents) +
      '<div class="code-check-foot"><span class="meta">' +
      h(new Date(q.ai_at).toLocaleString("fr-FR")) +
      "</span>" +
      button("Relancer") +
      (r.answer
        ? '<button class="outline" data-use-hypothesis="' + h(q.id) + '">' + icon("edit") + "Reprendre dans la réponse</button>"
        : "") +
      "</div>",
  );
}
// Réponse trouvée dans une source déposée, à confirmer ou écarter.
function proposedAnswerInfo(q) {
  if (q.status !== "open" || !q.proposed_source) return "";
  const id = h(q.id),
    source = h(q.proposed_source);
  return (
    '<div class="excerpt proposed-answer"><div class="excerpt-title">' +
    icon("source") +
    "Réponse trouvée dans une source</div>" +
    '<blockquote class="hypothesis-answer">' +
    h(q.proposed_answer) +
    "</blockquote><blockquote>« " +
    h(q.proposed_quote) +
    ' »</blockquote><button class="source-link" data-source="' +
    source +
    '">' +
    icon("source", "mini") +
    h(sourceName(q.proposed_source)) +
    '</button><div class="code-check-foot"><span class="meta">' +
    h(new Date(q.proposed_at).toLocaleString("fr-FR")) +
    '</span><button class="outline" data-proposed-discard="' +
    id +
    '" data-proposed-source="' +
    source +
    '">' +
    icon("close") +
    'Écarter</button><button class="outline" data-use-proposed="' +
    id +
    '">' +
    icon("edit") +
    'Reprendre dans la réponse</button><button class="primary" data-proposed-confirm="' +
    id +
    '" data-proposed-source="' +
    source +
    '">' +
    icon("check") +
    "Confirmer</button></div></div>"
  );
}
const slugClass = (t) =>
  String(t)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
// Ticket d'une fiche : créé (lien), en cours de création, en échec, ou à
// créer si la fiche est « Décidé ».
function ticketState(t) {
  if (t.export_error) return "failed";
  return t.status === "claimed" ? "running" : "queued";
}
function ficheTicket(x) {
  const linked = x.external_ticket && JSON.parse(x.external_ticket),
    t = openTicket(x.entry_id),
    dest = data.ticketDestination;
  if (!linked && !t && x.maturity !== decided) return "";
  const state = linked ? "done" : t ? ticketState(t) : "none";
  const head =
    '<div class="excerpt-title">' +
    icon("link") +
    "Ticket" +
    (state !== "none"
      ? '<span class="check-state ' +
        state +
        '">' +
        { done: "Créé", queued: waitLabel(), running: "Création en cours", failed: "Échec" }[state] +
        "</span>"
      : "") +
    "</div>";
  const link =
    '<button class="outline" data-ticket-link="' + h(x.entry_id) + '">' + icon("edit") + "Lier un ticket</button>";
  const where = dest
    ? '<span class="meta ticket-destination">' +
      h(dest.tool) +
      " · " +
      h(dest.target) +
      '<button class="button" data-destination="' +
      h(x.entry_id) +
      '" aria-label="Modifier la destination des tickets">' +
      icon("edit", "mini") +
      "</button></span>"
    : '<span class="meta">Destination non configurée</span>';
  let body;
  if (linked) {
    const label = linked.tool + " " + linked.ref;
    body =
      '<p class="meta">' +
      (/^https?:\/\//.test(linked.url || "")
        ? '<a href="' + h(linked.url) + '" target="_blank" rel="noopener noreferrer">' + h(label) + "</a>"
        : h(label)) +
      " · " +
      h(new Date(linked.at).toLocaleDateString("fr-FR")) +
      "</p>";
  } else if (state === "failed")
    body =
      '<p class="agent-comment">' +
      h(t.export_error) +
      '</p><div class="code-check-foot">' +
      where +
      '<button class="outline" data-export="' +
      h(t.id) +
      '"' +
      agentButton() +
      ">" +
      icon("history") +
      "Relancer</button>" +
      link +
      '<button class="button" data-ticket-remove="' +
      h(t.id) +
      '">' +
      icon("close") +
      "Annuler</button></div>";
  else if (t)
    body =
      '<div class="check-progress' +
      (state === "running" ? " on" : "") +
      '"></div><div class="code-check-foot">' +
      where +
      "</div>" +
      (state === "running" ? "" : agentNote());
  else
    body =
      '<div class="code-check-foot">' +
      where +
      '<button class="primary" data-ticket-create="' +
      h(x.entry_id) +
      '"' +
      agentButton() +
      ">" +
      icon("link") +
      "Créer le ticket</button>" +
      link +
      "</div>" +
      agentNote();
  return '<div class="excerpt code-check ticket-zone" data-ticket-entry="' + h(x.entry_id) + '">' + head + body + "</div>";
}
// Destination des tickets du projet (arbitr.config.json, partagée par l'équipe).
// then : action reprise une fois la destination enregistrée.
let afterDestination = null;
function destinationModal(then = null, creating = !!then) {
  afterDestination = then;
  const dest = data.ticketDestination || data.ticketSuggestion || {};
  modal(
    "Destination des tickets",
    '<div class="form-grid"><label class="field"><span>Outil</span><input id="dest-tool" class="full" value="' +
      h(dest.tool) +
      '" placeholder="GitHub Issues, Linear, Jira…"></label><label class="field"><span>Cible</span><input id="dest-target" class="full" value="' +
      h(dest.target) +
      '" placeholder="Dépôt, équipe ou projet"></label></div><label class="field"><span>Consignes</span><textarea id="dest-instructions" rows="2">' +
      h(dest.instructions) +
      '</textarea></label><label class="field"><span>Outils de l’agent (facultatif)</span><input id="dest-agent-tools" class="full" value="' +
      h((dest.agentTools || []).join(", ")) +
      '" placeholder="mcp__linear"></label><div class="actions"><button class="primary" data-act="save-destination">' +
      icon("save") +
      (creating ? "Enregistrer et créer le ticket" : "Enregistrer") +
      "</button></div>",
  );
}
function ticketText(x) {
  return [
    x.title,
    "",
    x.body,
    "",
    [
      x.category,
      x.maturity,
      x.priority,
      parties(x).join(", "),
      x.scope && x.scope + (x.scope === "Inclus" ? " · " + x.delivery : ""),
    ]
      .filter(Boolean)
      .join(" · "),
    entryComments(x.entry_id).length
      ? "Commentaires :\n" + entryComments(x.entry_id).map((c) => commentAuthor(c) + " : " + c.body).join("\n")
      : "",
    "Source : " + x.source_title + (x.source_url ? " — " + x.source_url : ""),
    x.quote ? "« " + x.quote + " »" : "",
    ficheRef(x) ? "Fiche arbitr : " + ficheRef(x) : "",
  ]
    .filter((v) => v !== "")
    .join("\n\n");
}
// Ticket créé à la main dans l'outil : la fiche garde son lien.
function linkModal(entryId) {
  const x = data.entries.find((e) => e.entry_id === entryId),
    dest = data.ticketDestination || {};
  modal(
    "Lier un ticket",
    '<label class="field"><span>Contenu du ticket</span><textarea rows="7" readonly id="ticket-text">' +
      h(ticketText(x)) +
      '</textarea></label><button class="outline" data-act="copy-ticket">Copier le contenu</button><div class="form-grid"><label class="field"><span>Outil</span><input id="ticket-tool" class="full" value="' +
      h(dest.tool) +
      '" placeholder="Ex. Linear"></label><label class="field"><span>Référence</span><input id="ticket-ref" class="full" placeholder="Ex. PROD-42"></label></div><label class="field"><span>Lien du ticket (facultatif)</span><input class="full" id="ticket-url" type="url"></label><div class="actions"><button class="primary" data-link-save="' +
      h(entryId) +
      '">Enregistrer le lien</button></div>',
  );
}
// Questions ouvertes : origine (qui demande) et destinataire (pour qui), une
// pile par destinataire pour y répondre. Une réponse clôt la question et
// devient une source, dont le runner propose des cartes à arbitrer.
const agentOrigin = "Agent",
  allWho = "*";
let questionTab = "open",
  questionFrom = allWho,
  questionTo = allWho,
  questionDeck = null,
  questionIndex = 0;
const answerDrafts = new Map();
const who = (v) => v || "À définir";
function questionMatches(q) {
  return (
    (questionFrom === allWho || q.asked_by === questionFrom) &&
    (questionTo === allWho || q.asked_to === questionTo) &&
    (!search ||
      (questionRef(q) + " " + q.title + " " + q.body + " " + q.answer).toLocaleLowerCase("fr").includes(search.toLocaleLowerCase("fr")))
  );
}
// Destinataires dans l'ordre des paramètres, « À définir » en dernier.
function recipients(list) {
  const order = data.settings.stakeholders;
  const rank = (v) => (v ? (order.includes(v) ? order.indexOf(v) : order.length) : order.length + 1);
  return [...new Set(list.map((q) => q.asked_to))].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b, "fr"));
}
const byQuestionPriority = (a, b) => priorityRank(a.priority) - priorityRank(b.priority) || a.created.localeCompare(b.created);
function whoSelect(id, label, values, current) {
  return (
    '<select id="' +
    id +
    '" aria-label="' +
    label +
    '"><option value="' +
    allWho +
    '">' +
    label +
    " : toutes</option>" +
    values
      .map((v) => '<option value="' + h(v) + '"' + (v === current ? " selected" : "") + ">" + label + " : " + h(who(v)) + "</option>")
      .join("") +
    "</select>"
  );
}
// Questions ouvertes qui portent sur une fiche.
const ficheQuestions = (x) =>
  data.questions.filter((q) => q.status === "open" && q.entry === x.entry_id).sort((a, b) => (a.ref || 0) - (b.ref || 0));
const questionFiche = (q) => q.entry && data.entries.find((e) => e.entry_id === q.entry);
// Où en est la fiche d'une question : en réflexion, ou décidée depuis.
const ficheMaturity = (e) =>
  isReflection(e) ? " · en réflexion" : { Décidé: " · décidée", Implémenté: " · implémentée" }[e.maturity] || "";
function questionChips(q) {
  const fiche = questionFiche(q);
  return (
    '<span class="chips"><span class="chip party">' +
    icon("users", "mini") +
    "De : " +
    h(who(q.asked_by)) +
    '</span><span class="chip party">' +
    icon("arrow", "mini") +
    "Pour : " +
    h(who(q.asked_to)) +
    "</span>" +
    (q.priority
      ? '<span class="chip priority' + (priorityRank(q.priority) === 0 ? " top" : "") + '">' + icon("flag", "mini") + h(q.priority) + "</span>"
      : "") +
    (fiche ? '<span class="chip">' + icon("book", "mini") + h(ficheRef(fiche) || fiche.title) + "</span>" : "") +
    (q.status === "open" && q.proposed_source
      ? '<span class="chip proposed">' + icon("source", "mini") + "Réponse trouvée</span>"
      : "") +
    "</span>"
  );
}
function questionsView() {
  if (questionDeck) return questionDeckView();
  const all = data.questions,
    open = all.filter((q) => q.status === "open");
  const tabs = { open: "Ouvertes", answered: "Répondues", dropped: "Sans suite" };
  const shown = all.filter((q) => q.status === questionTab && questionMatches(q));
  const origins = [...new Set(["", ...data.settings.stakeholders, agentOrigin, ...all.map((q) => q.asked_by)])];
  const targets = [...new Set(["", ...data.settings.stakeholders, ...all.map((q) => q.asked_to)])];
  let body;
  if (questionTab === "open")
    body =
      recipients(shown)
        .map((to) => {
          const list = shown.filter((q) => q.asked_to === to).sort(byQuestionPriority);
          return (
            '<h2 class="section-title">' +
            icon("arrow") +
            "Pour : " +
            h(who(to)) +
            ' <span class="count">' +
            list.length +
            '</span><button class="primary section-action" data-question-deck="' +
            h(to) +
            '">' +
            icon("layers") +
            "Répondre</button></h2><div class=\"cards\">" +
            list
              .map(
                (q) =>
                  '<button class="tile" data-question-deck="' +
                  h(to) +
                  '" data-question="' +
                  h(q.id) +
                  '"><h3>' +
                  refTag(questionRef(q)) +
                  h(q.title) +
                  "</h3>" +
                  (q.body ? "<p>" + h(q.body) + "</p>" : "") +
                  questionChips(q) +
                  "</button>",
              )
              .join("") +
            "</div>"
          );
        })
        .join("") || '<p class="empty">Aucune question ouverte pour cette sélection.</p>';
  else
    body =
      '<div class="cards">' +
      (shown
        .sort((a, b) => (b.answered_at || b.created).localeCompare(a.answered_at || a.created))
        .map(
          (q) =>
            '<article class="tile"><h3>' +
            refTag(questionRef(q)) +
            h(q.title) +
            "</h3>" +
            (q.status === "answered" ? '<p class="answer">' + h(q.answer) + "</p>" : q.body ? "<p>" + h(q.body) + "</p>" : "") +
            questionChips(q) +
            '<div class="meta">' +
            (q.status === "answered"
              ? answerState(q)
              : '<button class="outline" data-question-reopen="' + h(q.id) + '">' + icon("history") + "Rouvrir</button>") +
            "</div></article>",
        )
        .join("") || '<p class="empty">Aucune question pour cette sélection.</p>') +
      "</div>";
  $("#main").innerHTML =
    hero(
      "Questions",
      count(open.length, "question ouverte", "questions ouvertes"),
      '<div class="hero-action"><button class="primary" data-act="new-question">' + icon("plus") + "Nouvelle question</button></div>",
    ) +
    '<div class="toolbar"><div class="tabs">' +
    Object.entries(tabs)
      .map(
        ([k, v]) =>
          '<button class="tab ' +
          (questionTab === k ? "on" : "") +
          '" data-question-tab="' +
          k +
          '">' +
          v +
          ' <span class="count">' +
          all.filter((q) => q.status === k && questionMatches(q)).length +
          "</span></button>",
      )
      .join("") +
    '</div><div class="actions">' +
    findBox("Rechercher une question") +
    whoSelect("question-from", "Origine", origins, questionFrom) +
    whoSelect("question-to", "Destinataire", targets, questionTo) +
    "</div></div>" +
    body;
}
// Réponse donnée : où en sont les cartes proposées à partir d'elle.
function answerState(q) {
  const job = data.source_jobs.find((j) => j.source === q.answer_source);
  const cards = data.proposals.filter((p) => p.source === q.answer_source);
  const date = new Date(q.answered_at).toLocaleDateString("fr-FR");
  // Répondue sur un autre poste (reçue par git) : ses cartes y ont été proposées.
  if (!q.answer_source) return "Répondue le " + date;
  // Réponse confirmée depuis une source déposée : la source, pas ses cartes.
  if (job && !job.title.startsWith("Réponse à " + questionRef(q) + " –"))
    return (
      "Répondue le " +
      date +
      ' · <button class="source-link" data-source="' +
      h(q.answer_source) +
      '">' +
      icon("source", "mini") +
      h(sourceName(q.answer_source)) +
      "</button>"
    );
  if (job && jobInFlight(job)) return "Répondue le " + date + " · " + h(jobState(job) === "running" ? "Analyse en cours" : waitLabel());
  if (job && jobState(job) === "failed") return "Répondue le " + date + " · Analyse en échec";
  return (
    "Répondue le " +
    date +
    " · " +
    (cards.length
      ? '<button class="source-link" data-deck="' + h(q.answer_source) + '">' + icon("layers", "mini") + count(cards.length, "carte proposée", "cartes proposées") + "</button>"
      : "Aucune carte proposée")
  );
}
// Pile d'un destinataire : les questions ouvertes de la sélection, une à la fois.
function openQuestionDeck(to, first) {
  const ids = data.questions
    .filter((q) => q.status === "open" && q.asked_to === to && questionMatches(q))
    .sort(byQuestionPriority)
    .map((q) => q.id);
  questionDeck = { to, ids };
  questionIndex = Math.max(0, ids.indexOf(first));
  main();
}
function questionDeckView() {
  const items = questionDeck.ids.map((id) => data.questions.find((q) => q.id === id)).filter((q) => q?.status === "open");
  questionIndex = Math.min(questionIndex, Math.max(0, items.length - 1));
  const q = items[questionIndex],
    total = questionDeck.ids.length,
    done = total - items.length;
  const under = Math.min(2, Math.max(0, items.length - questionIndex - 1));
  $("#main").innerHTML =
    '<div class="deck-bar"><button class="outline" data-question-back>' +
    icon("question") +
    "Questions</button><h1>Pour : " +
    h(who(questionDeck.to)) +
    '</h1><span class="deck-progress"><span class="subnum">' +
    done +
    " / " +
    total +
    '</span><progress aria-label="Questions traitées" value="' +
    done +
    '" max="' +
    Math.max(1, total) +
    '"></progress></span></div><div class="stack-zone"><div class="stack" data-under="' +
    under +
    '">' +
    (q
      ? '<i class="stack-sheet s2"></i><i class="stack-sheet s1"></i><section id="detail" class="panel stack-card">' +
        questionDetail(q, questionIndex + 1, items.length) +
        "</section>"
      : '<section id="detail" class="panel stack-card"><div class="empty"><h2>Pile traitée</h2><p>' +
        count(done, "question traitée", "questions traitées") +
        '.</p><button class="outline" data-question-back>Questions</button></div></section>') +
    "</div>" +
    (items.length > 1
      ? '<div class="stack-nav"><button class="outline" data-question-step="-1" ' +
        (questionIndex <= 0 ? "disabled" : "") +
        ' aria-keyshortcuts="ArrowLeft">← Précédente</button><span class="subnum">' +
        (questionIndex + 1) +
        " / " +
        items.length +
        '</span><button class="outline" data-question-step="1" ' +
        (questionIndex >= items.length - 1 ? "disabled" : "") +
        ' aria-keyshortcuts="ArrowRight">Suivante →</button></div>'
      : "") +
    "</div>";
}
function questionDetail(q, n, total) {
  return (
    '<div class="detail-head"><span class="row"><i class="pending-mark"></i>Question ouverte</span><span class="mono">' +
    String(n).padStart(2, "0") +
    " / " +
    String(total).padStart(2, "0") +
    '</span></div><div class="detail-body"><div class="row">' +
    questionChips(q) +
    '<button class="button push" data-question-edit="' +
    h(q.id) +
    '" aria-label="Modifier la question">' +
    icon("edit") +
    'Modifier</button></div><h2 class="detail-title">' +
    refTag(questionRef(q)) +
    h(q.title).replace(/ ([?!:;»€%])/g, "&nbsp;$1") +
    "</h2>" +
    (q.body ? '<p class="summary">' + h(q.body) + "</p>" : "") +
    (questionFiche(q)
      ? '<div class="excerpt"><button class="source-link" data-entry="' +
        h(q.entry) +
        '">' +
        icon("book", "mini") +
        h([ficheRef(questionFiche(q)), questionFiche(q).title].filter(Boolean).join(" · ")) +
        ficheMaturity(questionFiche(q)) +
        "</button></div>"
      : "") +
    (q.source ? excerpt(q) : "") +
    proposedAnswerInfo(q) +
    hypothesisInfo(q) +
    '<label class="field answer-field"><span>Réponse</span><textarea id="answer" data-answer="' +
    h(q.id) +
    '" rows="4">' +
    h(answerDrafts.get(q.id) || "") +
    '</textarea></label></div><div class="detail-foot"><button class="button" data-question-drop="' +
    h(q.id) +
    '">' +
    icon("close") +
    'Sans suite</button><button class="primary push" data-question-answer="' +
    h(q.id) +
    '">' +
    icon("check") +
    "Répondre</button></div>"
  );
}
// Nouvelle question, ou question modifiée (id).
function questionModal(id, entry = "") {
  const q = id
    ? data.questions.find((x) => x.id === id)
    : { title: "", body: "", asked_by: "", asked_to: questionDeck?.to ?? "", priority: "", entry };
  // Fiche concernée : les fiches en réflexion d'abord, celles qu'une réponse permettra de décider.
  const fiches = data.entries
    .filter((e) => e.published && (!e.archived_at || e.entry_id === q.entry))
    .sort((a, b) => isReflection(b) - isReflection(a) || (a.ref || 1e9) - (b.ref || 1e9));
  const choice = (name, label, values, v) =>
    '<label class="field"><span>' +
    label +
    '</span><select id="' +
    name +
    '">' +
    values.map((x) => '<option value="' + h(x) + '"' + (x === v ? " selected" : "") + ">" + h(who(x)) + "</option>").join("") +
    "</select></label>";
  const parties = data.settings.stakeholders;
  modal(
    id ? "Modifier la question " + h(questionRef(q)) : "Nouvelle question",
    '<label class="field"><span>Question</span><input id="question-title" class="full" maxlength="500" value="' +
      h(q.title) +
      '"></label><label class="field"><span>Contexte</span><textarea id="question-body" rows="3">' +
      h(q.body) +
      '</textarea></label><div class="form-grid">' +
      choice("q-by", "Origine", [...new Set(["", ...parties, agentOrigin, q.asked_by])], q.asked_by) +
      choice("q-to", "Destinataire", [...new Set(["", ...parties, q.asked_to])], q.asked_to) +
      choice("q-priority", "Priorité", [...new Set(["", ...data.settings.priorities, q.priority])], q.priority).replace(
        ">À définir<",
        ">Aucune<",
      ) +
      '</div><label class="field"><span>Fiche concernée</span><select id="q-entry"><option value="">Aucune</option>' +
      fiches
        .map(
          (e) =>
            '<option value="' +
            h(e.entry_id) +
            '"' +
            (e.entry_id === q.entry ? " selected" : "") +
            ">" +
            h([ficheRef(e), e.title].filter(Boolean).join(" · ") + (isReflection(e) ? " (en réflexion)" : "")) +
            "</option>",
        )
        .join("") +
      '</select></label><div class="actions"><button class="primary" data-question-save="' +
      h(id || "") +
      '">' +
      icon("save") +
      "Enregistrer</button></div>",
  );
}
// Sources : documents clés en tête, puis une section par catégorie.
// Sources déposées dans l'interface : transcription (PDF) et cartes proposées par le runner.
function jobState(j) {
  if (j.done_at) return "done";
  return j.job ? runState(j.job) : "queued";
}
const jobInFlight = (j) => ["queued", "running"].includes(jobState(j));
function jobTile(j) {
  const state = jobState(j);
  const label = {
    queued: waitLabel(),
    running: j.source ? "Analyse en cours" : j.file_type === "link" ? "Lecture du lien" : "Transcription en cours",
    failed: "Échec",
  }[state];
  return (
    '<div class="tile job-tile">' +
    icon(j.key_document ? "key" : "upload") +
    "<h3>" +
    h(j.title || j.url) +
    "</h3><p>" +
    [j.file_name || (j.title && j.url), new Date(j.requested).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" }),
      j.source ? (j.propose ? "Cartes à proposer" : "") : j.file_type === "pdf" ? "PDF à transcrire" : "Page à lire"]
      .filter(Boolean)
      .map(h)
      .join(" · ") +
    '</p><span class="check-state ' +
    state +
    '">' +
    h(label) +
    "</span>" +
    (state === "failed" ? '<p class="agent-comment agent-off">' + h(j.job.error) + "</p>" : "") +
    '<div class="check-progress' +
    (state === "running" ? " on" : "") +
    '"></div>' +
    (state === "running"
      ? ""
      : '<div class="job-actions">' +
        (state === "failed"
          ? '<button class="button" data-act="source-job-retry" data-job="' + h(j.id) + '"' + agentButton() + ">" +
            icon("history") +
            "Relancer</button>"
          : "") +
        '<button class="button" data-act="source-job-remove" data-job="' +
        h(j.id) +
        '">' +
        icon("close") +
        "Retirer</button></div>") +
    "</div>"
  );
}
function sourcesView() {
  const jobs = data.source_jobs.filter((j) => j.done_at === null);
  const busySources = new Set(jobs.map((j) => j.source).filter(Boolean));
  const list = data.sources.filter(
    (x) =>
      !busySources.has(x.id) &&
      (x.title + " " + x.kind).toLocaleLowerCase("fr").includes(search.toLocaleLowerCase("fr")),
  );
  const tile = (x) => {
    const cards = data.proposals.filter((p) => p.source === x.id),
      pending = cards.filter((p) => p.status === "pending").length;
    return (
      '<button class="tile" data-source="' +
      h(x.id) +
      '">' +
      icon(x.key_document ? "key" : "source") +
      (isNew(x.id) ? newBadge : "") +
      "<h3>" +
      h(x.title) +
      "</h3><p>" +
      new Date(x.created).toLocaleDateString("fr-FR") +
      " · " +
      cards.length +
      " carte" +
      (cards.length > 1 ? "s" : "") +
      (pending ? " · " + pending + " à trancher" : "") +
      "</p>" +
      (x.kind && x.key_document ? '<span class="chips"><span class="chip">' + h(x.kind) + "</span></span>" : "") +
      "</button>"
    );
  };
  const keys = list.filter((x) => x.key_document),
    others = list.filter((x) => !x.key_document);
  const kinds = [...new Set([...data.settings.sourceKinds, ...others.map((x) => x.kind).filter(Boolean)])];
  const section = (title, items, symbol) =>
    items.length
      ? '<h2 class="section-title with-icon">' +
        (symbol ? icon(symbol) : "") +
        h(title) +
        ' <span class="count">' +
        items.length +
        '</span></h2><div class="cards">' +
        items.map(tile).join("") +
        "</div>"
      : "";
  $("#main").innerHTML =
    hero(
      "Sources",
      count(data.sources.length, "source", "sources") +
        (keys.length ? " · " + keys.length + " document" + (keys.length > 1 ? "s" : "") + " clé" + (keys.length > 1 ? "s" : "") : ""),
    ) +
    '<div class="toolbar"><div class="actions">' +
    findBox("Rechercher une source") +
    '</div><button class="primary" data-act="source-add">' +
    icon("upload") +
    "Ajouter une source</button></div>" +
    (jobs.length
      ? '<h2 class="section-title with-icon">' +
        icon("spark") +
        'En cours <span class="count">' +
        jobs.length +
        '</span></h2><div class="cards">' +
        jobs.map(jobTile).join("") +
        "</div>"
      : "") +
    (list.length
      ? section("Documents clés", keys, "key") +
        kinds.map((k) => section(k, others.filter((x) => x.kind === k))).join("") +
        section("Sans catégorie", others.filter((x) => !x.kind))
      : jobs.length
        ? ""
        : '<p class="empty">Aucune source.</p>');
}
// Dépôt d'une source : fichier (texte, sous-titres, .docx, PDF) ou texte collé.
const textFormats = ["txt", "md", "markdown", "vtt", "srt", "csv", "json", "xml", "html", "htm", "eml"];
function sourceAddModal(file) {
  modal(
    "Ajouter une source",
    '<label class="dropzone" id="source-drop"><input type="file" id="source-file" accept=".' +
      [...textFormats, "docx", "pdf"].join(",.") +
      '">' +
      icon("upload") +
      '<span id="source-file-name">Texte, Markdown, sous-titres, Word (.docx), PDF</span></label>' +
      '<label class="field"><span>Ou texte</span><textarea id="source-text" rows="4"></textarea></label>' +
      '<label class="field"><span>Lien</span><input id="source-url" class="full" type="url"></label>' +
      '<label class="field"><span>Titre</span><input id="source-title" class="full" maxlength="250"></label>' +
      '<label class="field"><span>Catégorie</span><select id="source-new-kind"><option value="">Sans catégorie</option>' +
      opts(data.settings.sourceKinds, "") +
      "</select></label>" +
      '<div class="source-options"><label><input type="checkbox" id="source-propose" checked> Proposer des cartes</label>' +
      '<label><input type="checkbox" id="source-key"> Document clé</label></div>' +
      (agentNote() || (!runnerOnline() ? '<p class="meta">Aucun runner connecté</p>' : "")) +
      '<div class="actions"><button class="primary" data-act="source-upload">' +
      icon("upload") +
      "Ajouter</button></div>",
  );
  if (file) pickSourceFile(file);
}
function pickSourceFile(file) {
  const input = $("#source-file");
  if (input.files[0] !== file) {
    const list = new DataTransfer();
    list.items.add(file);
    input.files = list.files;
  }
  $("#source-file-name").textContent = file.name;
  $("#source-drop").classList.add("picked");
  const title = $("#source-title");
  if (!title.value.trim() || title.dataset.auto) {
    title.value = file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim();
    title.dataset.auto = "1";
  }
}
async function readSource(file) {
  const ext = file.name.includes(".") ? file.name.split(".").pop().toLowerCase() : "";
  if (ext === "pdf") return { pdf: await base64(file) };
  if (ext === "docx") return { text: await docxText(file) };
  if (textFormats.includes(ext) || file.type.startsWith("text/")) return { text: await file.text() };
  throw Error("Format non pris en charge : " + (ext ? "." + ext : file.name) + " (texte, Markdown, sous-titres, .docx ou PDF).");
}
async function base64(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let out = "";
  for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(out);
}
// .docx : archive zip dont le texte est dans word/document.xml.
async function docxText(file) {
  const buffer = await file.arrayBuffer(),
    bytes = new Uint8Array(buffer),
    v = new DataView(buffer);
  const broken = () => Error("Fichier .docx illisible : " + file.name);
  let end = buffer.byteLength - 22;
  while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw broken();
  let at = v.getUint32(end + 16, true);
  for (let i = 0, count = v.getUint16(end + 10, true); i < count; i++) {
    if (v.getUint32(at, true) !== 0x02014b50) break;
    const method = v.getUint16(at + 10, true),
      size = v.getUint32(at + 20, true),
      nameLength = v.getUint16(at + 28, true),
      local = v.getUint32(at + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength));
    at += 46 + nameLength + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
    if (name !== "word/document.xml") continue;
    const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
    let xml = bytes.subarray(start, start + size);
    if (method === 8)
      xml = new Uint8Array(
        await new Response(new Blob([xml]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer(),
      );
    else if (method !== 0) throw broken();
    return wordText(new TextDecoder().decode(xml));
  }
  throw broken();
}
function wordText(xml) {
  const w = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  const lines = [];
  for (const p of doc.getElementsByTagNameNS(w, "p")) {
    let line = "";
    const walk = (node) => {
      for (const c of node.childNodes) {
        if (c.nodeType !== 1 || c.localName === "Fallback") continue;
        if (c.namespaceURI === w && c.localName === "p") continue;
        if (c.namespaceURI === w && c.localName === "t") line += c.textContent;
        else if (c.namespaceURI === w && c.localName === "tab") line += "\t";
        else if (c.namespaceURI === w && (c.localName === "br" || c.localName === "cr")) line += "\n";
        else walk(c);
      }
    };
    walk(p);
    lines.push(line);
  }
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}
// Journal : révisions des fiches, cartes écartées, tickets créés, questions
// ouvertes et répondues ; du plus récent au plus ancien.
const fieldNames = {
  title: "Titre",
  body: "Contenu",
  category: "Type",
  maturity: "Maturité",
  priority: "Priorité",
  stakeholders: "Parties prenantes",
  scope: "Périmètre",
  delivery: "Livraison",
  tags: "Tags",
};
function changes(before, after) {
  const text = (x, k) =>
    k === "stakeholders" ? parties(x).join(", ") : k === "tags" ? tagsOf(x).join(", ") : k === "delivery" && x.scope !== "Inclus" ? "" : x[k] || "";
  return Object.keys(fieldNames)
    .filter((k) => text(before, k) !== text(after, k))
    .map((k) =>
      ["title", "body"].includes(k)
        ? fieldNames[k] + " modifié"
        : fieldNames[k] + " : " + (text(before, k) || "—") + " → " + (text(after, k) || "—"),
    );
}
let journalFilter = "";
function journalEvents() {
  const byId = new Map(data.proposals.map((p) => [p.id, p]));
  const events = [];
  for (const r of data.revisions) {
    const p = byId.get(r.proposal);
    if (!p) continue;
    const previous = data.revisions
      .filter((x) => x.entry === r.entry && x.rev < r.rev)
      .sort((a, b) => b.rev - a.rev)[0];
    const before = previous && byId.get(previous.proposal);
    events.push({
      at: r.at,
      kind: "wiki",
      symbol: r.rev === 1 ? "book" : "history",
      label:
        r.rev === 1
          ? isReflection(p)
            ? "Fiche en réflexion"
            : { wiki: "Fiche créée dans le wiki", repo: "Fiche reprise du dépôt", arbitrage: "Fiche publiée" }[r.origin]
          : r.origin === "archive"
            ? "Fiche archivée"
            : r.origin === "restore"
              ? "Fiche restaurée"
              : before && isReflection(before) && !isReflection(p)
                ? "Fiche décidée"
                : before && !isReflection(before) && isReflection(p)
                  ? "Fiche remise en réflexion"
                  : "Révision " + r.rev + (r.origin === "repo" ? " (dépôt)" : r.origin === "direct" ? " (directe)" : ""),
      title: p.title,
      ref: ficheRef({ target: r.entry }),
      details: r.origin === "archive" ? [p.archive_reason].filter(Boolean) : before ? changes(before, p) : [],
      open: 'data-entry="' + h(r.entry) + '"',
      live: data.entries.some((e) => e.entry_id === r.entry && e.published),
    });
  }
  for (const p of data.proposals)
    if (p.decided_at && !p.target && p.status === "rejected")
      events.push({
        at: p.decided_at,
        kind: "rejected",
        symbol: "close",
        label: "Carte écartée",
        title: p.title,
        details: [sourceName(p.source)],
        open: 'data-jump="' + h(p.id) + '"',
        live: true,
      });
  for (const t of data.tickets)
    if (t.exported_at)
      events.push({
        at: t.exported_at,
        kind: "ticket",
        symbol: "link",
        label: "Ticket créé",
        title: t.title,
        ref: t.entry_id ? ficheRef({ target: t.entry_id }) : "",
        details: [t.external_tool + " · " + t.external_ref],
        open: t.entry_id ? 'data-entry="' + h(t.entry_id) + '"' : "",
        live: true,
      });
  for (const q of data.questions) {
    events.push({
      at: q.created,
      kind: "question",
      symbol: "question",
      label: "Question ouverte",
      title: q.title,
      ref: questionRef(q),
      details: ["De : " + who(q.asked_by) + " · Pour : " + who(q.asked_to)],
      open: "",
      live: true,
    });
    if (q.answered_at)
      events.push({
        at: q.answered_at,
        kind: "question",
        symbol: "check",
        label: "Question répondue",
        title: q.title,
        ref: questionRef(q),
        details: [q.answer],
        open: q.answer_source ? 'data-deck="' + h(q.answer_source) + '"' : "",
        live: true,
      });
  }
  for (const c of data.comments) {
    if (!c.created) continue;
    const entry = c.entry && data.entries.find((e) => e.entry_id === c.entry),
      card = !entry && data.proposals.find((p) => p.id === c.proposal);
    if (!entry && !card) continue;
    events.push({
      id: c.id,
      at: c.created,
      kind: "comment",
      symbol: "comment",
      label: "Commentaire de " + commentAuthor(c),
      title: (entry || card).title,
      ref: entry ? ficheRef(entry) : "",
      details: [c.body],
      open: entry ? 'data-entry="' + h(entry.entry_id) + '"' : 'data-jump="' + h(card.id) + '"',
      live: entry ? !!entry.published : true,
    });
  }
  return events.sort((a, b) => b.at.localeCompare(a.at));
}
const commentHighlights = new Set();
function journalView() {
  const all = journalEvents();
  const filters = { "": "Tout", wiki: "Wiki", comment: "Commentaires", ticket: "Tickets", question: "Questions", rejected: "Écartées" };
  // Nouveaux commentaires : vus une fois l'onglet ouvert, ils restent marqués
  // tant qu'on y reste.
  const fresh = new Set(freshComments().map((c) => c.id));
  if (journalFilter !== "comment") commentHighlights.clear();
  else if (fresh.size) {
    for (const k of fresh) commentHighlights.add(k);
    localStorage.setItem(commentsSeenKey(), lastComment());
    $('#side [data-view="journal"] .n')?.remove();
  }
  for (const k of commentHighlights) fresh.add(k);
  const shown = all.filter(
    (e) =>
      (!journalFilter || e.kind === journalFilter) &&
      ((e.ref || "") + " " + e.title + " " + e.details.join(" ")).toLocaleLowerCase("fr").includes(search.toLocaleLowerCase("fr")),
  );
  const day = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const time = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit" });
  const groups = new Map();
  for (const e of shown) {
    const key = day.format(new Date(e.at));
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(e);
  }
  $("#main").innerHTML =
    hero("Journal des modifications", count(all.length, "modification", "modifications")) +
    '<div class="toolbar"><div class="tabs">' +
    Object.entries(filters)
      .map(
        ([k, v]) =>
          '<button class="tab ' +
          (journalFilter === k ? "on" : "") +
          '" data-journal="' +
          k +
          '">' +
          v +
          ' <span class="count">' +
          all.filter((e) => !k || e.kind === k).length +
          "</span>" +
          (k === "comment" && fresh.size ? '<span class="new-badge">' + fresh.size + (fresh.size > 1 ? " nouveaux" : " nouveau") + "</span>" : "") +
          "</button>",
      )
      .join("") +
    "</div>" +
    findBox("Rechercher dans le journal") +
    "</div>" +
    ([...groups]
      .map(
        ([label, list]) =>
          '<h2 class="section-title journal-day">' +
          h(label) +
          '</h2><ol class="journal">' +
          list
            .map(
              (e) =>
                '<li><button class="journal-item ' +
                e.kind +
                (fresh.has(e.id) ? " fresh" : "") +
                '" ' +
                (e.live && e.open ? e.open : "disabled") +
                '><span class="journal-mark">' +
                icon(e.symbol) +
                '</span><span class="journal-text"><span class="journal-head"><b>' +
                h(e.label) +
                '</b><span class="mono">' +
                time.format(new Date(e.at)) +
                "</span></span><strong>" +
                refTag(e.ref) +
                h(e.title) +
                "</strong>" +
                (e.details.length
                  ? "<span>" + e.details.map(h).join("<br>") + "</span>"
                  : "") +
                "</span></button></li>",
            )
            .join("") +
          "</ol>",
      )
      .join("") || '<p class="empty">Aucune modification pour cette sélection.</p>');
}
// Vues regroupées : fiches du wiki (avec ou sans ticket) et cartes à trancher, en colonnes
// selon la maturité, le périmètre ou la livraison.
let boardSets = ["wiki", "ticket"],
  boardParty = "";
function boardCards() {
  const cards = [];
  for (const e of data.entries.filter((x) => x.published && !x.archived_at)) {
    const kind = hasTicket(e) ? "ticket" : "wiki";
    if (boardSets.includes(kind))
      cards.push({ ...e, kind, move: "wiki", key: e.entry_id, open: 'data-entry="' + h(e.entry_id) + '"' });
  }
  if (boardSets.includes("pending"))
    for (const p of data.proposals.filter((x) => x.status === "pending"))
      cards.push({ ...p, kind: "pending", move: "pending", key: p.id, open: 'data-jump="' + h(p.id) + '"' });
  return cards.filter((c) => matches(c) && (!boardParty || parties(c).includes(boardParty)));
}
function boardView(criterion) {
  const cards = boardCards().filter((c) => takes(c, criterion) && (criterion !== "delivery" || c.scope === "Inclus"));
  const values = {
    maturity: maturities,
    scope: scopes,
    delivery: [...new Set([...data.settings.deliveries, ...cards.map((c) => c.delivery)].filter((v) => v !== undecided)), undecided],
  }[criterion];
  const title = { maturity: "Par maturité", scope: "Par périmètre", delivery: "Par livraison" }[criterion];
  const sets = { wiki: "Fiches", ticket: "Fiches avec ticket", pending: "À trancher" };
  const kinds = { wiki: ["book", "Wiki"], ticket: ["link", "Wiki + ticket"], pending: ["inbox", "À trancher"] };
  const byPriority = (a, b) => priorityRank(a.priority) - priorityRank(b.priority) || a.title.localeCompare(b.title, "fr");
  const all = [...new Set([...data.settings.stakeholders, ...cards.flatMap(parties)])];
  $("#main").innerHTML =
    hero(
      title,
      criterion === "delivery"
        ? count(cards.length, "carte incluse au périmètre", "cartes incluses au périmètre")
        : count(cards.length, "carte", "cartes"),
    ) +
    '<div class="toolbar"><div class="toggles board-sets">' +
    Object.entries(sets)
      .map(
        ([k, v]) =>
          '<label><input type="checkbox" data-board-set="' +
          k +
          '"' +
          (boardSets.includes(k) ? " checked" : "") +
          "><span>" +
          v +
          "</span></label>",
      )
      .join("") +
    '</div><div class="actions">' +
    findBox("Rechercher une carte") +
    (all.length
      ? '<select id="board-party" aria-label="Partie prenante"><option value="">Toutes les parties prenantes</option>' +
        opts(all, boardParty) +
        "</select>"
      : "") +
    '</div></div><div class="board" style="--columns:' +
    values.length +
    '">' +
    values
      .map((v) => {
        const list = cards.filter((c) => (c[criterion] || undecided) === v).sort(byPriority);
        return (
          '<section class="column ' +
          (criterion === "maturity" ? maturityClass(v) : "") +
          '" data-drop="' +
          h(v) +
          '"><h2><span>' +
          h(v) +
          '</span><span class="count">' +
          list.length +
          '</span></h2><div class="column-cards">' +
          (list
            .map(
              (c) =>
                '<div class="board-card" role="button" ' +
                'tabindex="0" draggable="true" data-move="' +
                c.move +
                '" data-key="' +
                h(c.key) +
                '" ' +
                c.open +
                '><span class="row">' +
                badge(c.category) +
                '<span class="board-kind push">' +
                icon(kinds[c.kind][0], "mini") +
                kinds[c.kind][1] +
                "</span></span><strong>" +
                refTag(ficheRef(c)) +
                h(c.title) +
                "</strong>" +
                chips(c, [criterion, ...(criterion === "delivery" ? ["scope"] : [])]) +
                "</div>",
            )
            .join("") || '<p class="column-empty">—</p>') +
          "</div></section>"
        );
      })
      .join("") +
    "</div>";
}
// Vue d'une partie prenante : ce qui attend une décision de sa part, à
// montrer en réunion. Questions ouvertes qui lui sont posées, fiches du wiki
// encore en réflexion qui la concernent.
let party = null;
const partyKey = () => "arbitr-party:" + project;
function partyView() {
  const all = [
    ...new Set([
      ...data.settings.stakeholders,
      ...data.questions.filter((q) => q.status === "open").map((q) => q.asked_to),
      ...data.entries.flatMap(parties),
    ]),
  ].filter(Boolean);
  party ??= localStorage.getItem(partyKey()) || "";
  if (!all.includes(party)) party = all[0] || "";
  if (!party) {
    $("#main").innerHTML =
      hero("Partie prenante", "Aucune partie prenante") +
      '<p class="empty"><button class="outline" data-view="settings">' +
      icon("sliders") +
      "Paramètres</button></p>";
    return;
  }
  const { questions, fiches } = partyItems({ ...data, priorities: data.settings.priorities }, party);
  const section = (symbol, title, list, body, empty) =>
    '<h2 class="section-title with-icon">' +
    icon(symbol) +
    title +
    ' <span class="count">' +
    list.length +
    "</span>" +
    "</h2>" +
    (list.length ? '<div class="cards">' + list.map(body).join("") + "</div>" : '<p class="empty">' + empty + "</p>");
  $("#main").innerHTML =
    hero(
      h(party),
      [
        h(projectName()),
        count(questions.length, "question ouverte", "questions ouvertes"),
        count(fiches.length, "fiche en réflexion", "fiches en réflexion"),
      ].join(" · "),
      '<div class="hero-action party-actions"><select id="party-pick" aria-label="Partie prenante">' +
        opts(all, party) +
        "</select>" +
        (questions.length || fiches.length
          ? '<button class="outline" data-act="party-copy">' +
            icon("copy") +
            'Copier</button><button class="outline" data-act="party-download">' +
            icon("download") +
            "Télécharger</button>"
          : "") +
        "</div>",
    ) +
    section(
      "question",
      "Questions",
      questions,
      (q) =>
        '<button class="tile" data-question-deck="' +
        h(party) +
        '" data-question="' +
        h(q.id) +
        '"><h3>' +
        refTag(questionRef(q)) +
        h(q.title).replace(/ ([?!:;»€%])/g, "&nbsp;$1") +
        "</h3>" +
        (q.body ? "<p>" + h(q.body) + "</p>" : "") +
        '<span class="chips"><span class="chip party">' +
        icon("users", "mini") +
        "De : " +
        h(who(q.asked_by)) +
        "</span>" +
        (q.priority
          ? '<span class="chip priority' + (priorityRank(q.priority) === 0 ? " top" : "") + '">' + icon("flag", "mini") + h(q.priority) + "</span>"
          : "") +
        "</span></button>",
      "Aucune question ouverte pour " + h(party) + ".",
    ) +
    section(
      "steps",
      "Fiches en réflexion",
      fiches,
      (e) =>
        '<button class="tile" data-entry="' +
        h(e.entry_id) +
        '"><span class="row">' +
        badge(e.category) +
        "</span><h3>" +
        refTag(ficheRef(e)) +
        h(e.title) +
        '</h3><p class="clamp">' +
        h(e.body) +
        "</p>" +
        chips(e, ["maturity"]) +
        "</button>",
      "Aucune fiche en réflexion pour " + h(party) + ".",
    );
}
// Document à envoyer à la partie prenante (server/party.js) : HTML pour un mail
// ou un document partagé, Markdown en texte brut.
const partyDocument = () => api("/api/party?name=" + encodeURIComponent(party));
async function copyPartyDocument() {
  if (window.ClipboardItem && navigator.clipboard?.write) {
    // Le document se lit pendant l'écriture : le geste de l'utilisateur reste valable (Safari).
    const doc = partyDocument();
    const blob = (key, type) => doc.then((d) => new Blob([d[key]], { type }));
    await navigator.clipboard.write([
      new ClipboardItem({ "text/html": blob("html", "text/html"), "text/plain": blob("markdown", "text/plain") }),
    ]);
  } else await navigator.clipboard.writeText((await partyDocument()).markdown);
  toast("Document copié pour " + party + ".");
}
// Paramètres : listes partagées par l'équipe (arbitr.config.json) et nom de
// l'arbitre sur cette machine. La destination des tickets se règle depuis une fiche.
const settingLists = [
  ["stakeholders", "Parties prenantes", "users", "Nouvelle partie prenante"],
  ["priorities", "Priorités", "flag", "Nouvelle priorité"],
  ["deliveries", "Livraisons", "box", "Nouvelle livraison"],
  ["sourceKinds", "Catégories de sources", "source", "Nouvelle catégorie"],
];
function settingsView() {
  const list = ([key, title, symbol, placeholder]) =>
    '<section class="setting"><h2 class="section-title">' +
    icon(symbol) +
    title +
    ' <span class="count">' +
    data.settings[key].length +
    '</span></h2><div class="setting-values">' +
    (data.settings[key]
      .map(
        (v, i) =>
          '<span class="setting-value" draggable="true" tabindex="0" data-setting-key="' +
          key +
          '" data-index="' +
          i +
          '"><span>' +
          h(v) +
          '</span><button class="button" data-setting-remove="' +
          key +
          '" data-index="' +
          i +
          '" aria-label="Retirer ' +
          h(v) +
          '">' +
          icon("close", "mini") +
          "</button></span>",
      )
      .join("") || '<span class="meta">Aucune valeur</span>') +
    '</div><form class="setting-add" data-setting-add="' +
    key +
    '"><input class="full" maxlength="60" placeholder="' +
    placeholder +
    '" aria-label="' +
    placeholder +
    '"><button class="outline" data-setting-add="' +
    key +
    '">' +
    icon("plus") +
    "Ajouter</button></form></section>";
  $("#main").innerHTML =
    hero("Paramètres", h(projectName())) +
    '<div class="settings"><section class="setting"><h2 class="section-title">' +
    icon("edit") +
    'Arbitre</h2><form class="setting-add"><input id="me" class="full" maxlength="80" value="' +
    h(data.me) +
    '" aria-label="Nom de l’arbitre"><button class="outline" data-act="save-me">' +
    icon("save") +
    'Enregistrer</button></form><p class="setting-note">Sources « Arbitrage ' +
    h(data.me || "…") +
    " – date » · propre à cette machine</p></section>" +
    settingLists.map(list).join("") +
    "</div>";
}
function modal(title, body) {
  const el = $("#dialog");
  el.innerHTML =
    '<div class="modal-head"><h2>' +
    title +
    '</h2><button class="button" aria-label="Fermer" data-act="close">' +
    icon("close") +
    '</button></div><div class="modal-body">' +
    body +
    '<div class="error" role="alert" id="err"></div></div>';
  if (!el.open) el.showModal();
}
function closeModal() {
  $("#dialog").close();
}
// Erreur inattendue (serveur ou interface, pas une saisie refusée) : elle peut
// être signalée au développeur d'arbitr.
let lastError = "";
function warn(e) {
  if ($("#dialog").open && $("#err")) {
    $("#err").textContent = e.message;
    return;
  }
  const unexpected = e.status === undefined || e.status >= 500;
  lastError = unexpected ? e.message : "";
  toast(
    e.message,
    unexpected ? '<button class="toast-action" data-act="feedback" data-from-error="1">Signaler</button>' : "",
  );
}
// Retour sur arbitr : formulaire, aperçu exact de l'issue publique, envoi.
let feedbackDraft = null;
function feedbackModal(draft) {
  feedbackDraft = draft;
  modal(
    "Retour sur arbitr",
    '<div class="field"><span>Type</span>' +
      segmented("feedback-kind", ["Bug", "Suggestion", "Remarque"], draft.kind) +
      "</div>" +
      '<label class="field"><span>Titre</span><input id="fb-title" class="full" maxlength="200" value="' +
      h(draft.title) +
      '"></label><label class="field"><span>Description</span><textarea id="fb-description" rows="6">' +
      h(draft.description) +
      '</textarea></label><p class="meta">Issue publique sur GitHub · contexte technique joint : versions d’arbitr et de Node, système, agent, vue « ' +
      h(draft.context.view) +
      " », navigateur</p>" +
      '<div class="actions"><button class="primary" data-act="feedback-preview">' +
      icon("megaphone") +
      "Aperçu de l’issue</button></div>",
  );
}
function readFeedback() {
  const draft = {
    ...feedbackDraft,
    kind: $('#dialog input[name="feedback-kind"]:checked')?.value || "Bug",
    title: $("#fb-title").value.trim(),
    description: $("#fb-description").value.trim(),
  };
  if (!draft.title || !draft.description) throw Error("Renseigne le titre et la description.");
  return draft;
}
function feedbackPreview(r) {
  modal(
    "Aperçu de l’issue",
    '<p class="meta">Publique · github.com/' +
      h(r.repo) +
      '</p><h3 class="issue-title">' +
      h(r.issue.title) +
      '</h3><pre class="issue-preview">' +
      h(r.issue.body) +
      "</pre>" +
      (r.similar.length
        ? '<div class="label">Issues proches</div><ul class="issue-similar">' +
          r.similar
            .map(
              (x) =>
                '<li><a href="' +
                h(x.url) +
                '" target="_blank" rel="noopener noreferrer">#' +
                x.number +
                " " +
                h(x.title) +
                '</a> <span class="meta">' +
                (x.state === "OPEN" ? "ouverte" : "fermée") +
                "</span></li>",
            )
            .join("") +
          "</ul>"
        : "") +
      '<div class="actions"><button class="button" data-act="feedback-edit">' +
      icon("edit") +
      'Modifier</button><button class="primary" data-act="feedback-send">' +
      icon("megaphone") +
      "Publier l’issue</button></div>",
  );
}
async function sourceModal(id) {
  const s = await api(
    "/api/source?id=" + encodeURIComponent(id),
  );
  modal(
    h(s.title),
    '<div class="source-actions"><button class="' +
      (s.key_document ? "primary" : "outline") +
      '" aria-pressed="' +
      !!s.key_document +
      '" data-key-document="' +
      (s.key_document ? "1" : "0") +
      '" data-key-source="' +
      h(s.id) +
      '">' +
      icon("key") +
      "Document clé</button>" +
      (data.source_jobs.some((j) => j.source === s.id && j.done_at === null)
        ? '<span class="check-state running">Analyse en cours</span>'
        : '<button class="outline" data-act="source-analyze" data-source-id="' +
          h(s.id) +
          '"' +
          agentButton() +
          ">" +
          icon("spark") +
          "Proposer des cartes</button>") +
      '<select id="source-kind" data-kind-source="' +
      h(s.id) +
      '" aria-label="Catégorie de la source"><option value="">Sans catégorie</option>' +
      opts(withValue(data.settings.sourceKinds, s.kind), s.kind) +
      "</select>" +
      (s.url
        ? '<a href="' +
          h(s.url) +
          '" target="_blank" rel="noopener noreferrer">Ouvrir la source originale</a>'
        : "") +
      "</div>" +
      '<div class="label">' +
      (s.key_document ? "Document" : "Transcription") +
      "</div><pre>" +
      h(s.transcript) +
      "</pre>" +
      (data.proposals.some((x) => x.source === id)
        ? '<h3 class="section-title">Propositions</h3>'
        : "") +
      data.proposals
        .filter((x) => x.source === id)
        .map(
          (x) =>
            '<button class="project-row" data-jump="' +
            x.id +
            '">' +
            h(x.title) +
            " · " +
            statuses[cardState(x)] +
            "</button>",
        )
        .join(""),
  );
}
function editForm(x) {
  return (
    '<label class="field"><span>Titre</span><input id="edit-title" class="full" maxlength="250" value="' +
    h(x.title) +
    '"></label><label class="field"><span>Contenu</span><textarea id="edit-body" rows="4">' +
    h(x.body) +
    "</textarea></label>" +
    select("edit-category", "Type", Object.keys(cats), x.category)
  );
}
function revised() {
  const title = $("#edit-title").value.trim(),
    body = $("#edit-body").value.trim();
  if (!title || !body) throw Error("Renseigne le titre et le contenu.");
  return { title, body, category: $('[name="edit-category"]').value };
}
// Révisions d'une fiche, de la plus récente à la plus ancienne : origine, date,
// changements par rapport à la précédente, et la version complète à déplier.
const historyDate = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});
function revisionOrigin(r) {
  if (r.origin === "repo") return "Reçue par git";
  if (r.origin === "direct") return "Modification directe";
  if (r.origin === "archive") return "Archivée" + (r.archive_reason ? " · " + r.archive_reason : "");
  if (r.origin === "restore") return "Restaurée";
  if (r.origin === "wiki") return "Créée dans le wiki";
  return (r.rev === 1 ? "Arbitrage · " : "Mise à jour arbitrée · ") + (r.source_title || "");
}
// Emplacement de l'historique, rempli par loadHistory une fois la fenêtre ouverte.
const historyZone = (entryId) => '<div class="history-zone" data-history="' + h(entryId) + '"></div>';
async function loadHistory() {
  const zone = $("#sheet [data-history]") || $("#dialog [data-history]");
  if (!zone) return;
  let r;
  try {
    r = await api("/api/wiki/history?entry=" + encodeURIComponent(zone.dataset.history));
  } catch (err) {
    zone.innerHTML = '<p class="meta">Historique indisponible : ' + h(err.message) + "</p>";
    return;
  }
  const list = r.revisions;
  if (!list.length || !zone.isConnected) return;
  zone.innerHTML =
    '<div class="label history-label">Révisions <span class="count">' +
    list.length +
    "</span>" +
    (r.git ? "" : '<span class="meta">hors dépôt git</span>') +
    '</div><ol class="history">' +
    list
      .map((v, i) => {
        const older = list[i + 1],
          details = older && older.rev === v.rev - 1 ? changes(older, v) : [];
        const shared =
          v.committed === true
            ? "commit " + v.commit + " · " + v.author
            : v.committed === false
              ? // Remplacée avant d'être commitée : elle n'arrivera jamais dans git.
                list.slice(0, i).some((x) => x.committed)
                ? "jamais commitée"
                : "non commitée"
              : "";
        return (
          '<li><details><summary><span class="history-head"><b>Révision ' +
          v.rev +
          (i ? "" : " · actuelle") +
          '</b><span class="meta">' +
          h(historyDate.format(new Date(v.at))) +
          " · " +
          h(revisionOrigin(v)) +
          "</span>" +
          (shared ? '<span class="history-git' + (v.committed ? "" : " off") + '">' + h(shared) + "</span>" : "") +
          "</span>" +
          (details.length ? '<span class="history-changes">' + details.map(h).join("<br>") + "</span>" : "") +
          '</summary><div class="history-body">' +
          (cats[v.category] ? badge(v.category) : "") +
          (v.archived_at ? archivedNote(v) : "") +
          "<strong>" +
          h(v.title) +
          "</strong><p>" +
          h(v.body) +
          "</p>" +
          chips(v) +
          "</div></details></li>"
        );
      })
      .join("") +
    "</ol>";
}
// Fiche archivée : date et motif.
const archivedNote = (x) =>
  '<p class="archived-note">' +
  icon("box", "mini") +
  "Archivée le " +
  h(new Date(x.archived_at).toLocaleDateString("fr-FR")) +
  (x.archive_reason ? " · " + h(x.archive_reason) : "") +
  "</p>";
// Fiche du wiki : ouverte dans le panneau latéral, qui reste ouvert pendant
// qu'on parcourt le tableau (une fenêtre ouverte par-dessus se ferme).
function entryModal(id) {
  if ($("#dialog").open) closeModal();
  sheetEntry = id;
  showSheet();
}
function closeSheet() {
  sheetEntry = "";
  const el = $("#sheet");
  if (!el || el.hidden) return;
  el.hidden = true;
  el.innerHTML = "";
  document.querySelectorAll("tr[data-entry-row].on").forEach((r) => r.classList.remove("on"));
}
function showSheet() {
  const id = sheetEntry,
    x = data.entries.find((r) => r.entry_id === id);
  if (!x) return closeSheet();
  const archived = !!x.archived_at,
    reflecting = isReflection(x),
    asked = ficheQuestions(x);
  const el = $("#sheet");
  el.innerHTML =
    '<div class="sheet-head"><h2>' +
    refTag(ficheRef(x)) +
    h(x.title) +
    '</h2><button class="button" aria-label="Fermer la fiche" data-act="close-sheet">' +
    icon("close") +
    '</button></div><div class="sheet-body modal-body">' +
    badge(x.category) +
    (archived ? archivedNote(x) : "") +
    (reflecting && !archived
      ? '<p class="reflection-note">' + icon("idea", "mini") + "En réflexion : rien n'est décidé.</p>"
      : "") +
    '<p class="section-title">' +
    h(x.body) +
    "</p>" +
    chips(x, archived ? [] : ["tags"]) +
    (archived
      ? ""
      : '<form class="props sheet-tags" data-sheet-tags="' +
        h(id) +
        '"><div class="prop"><span class="prop-label">' +
        icon("tag", "mini") +
        "Tags</span>" +
        tagEditor(tagsOf(x)) +
        "</div></form>") +
    excerpt(x) +
    (asked.length || (reflecting && !archived)
      ? '<div class="fiche-questions"><div class="label">' +
        icon("question") +
        "Questions ouvertes</div>" +
        asked
          .map(
            (q) =>
              '<button class="text-link" data-question-deck="' +
              h(q.asked_to) +
              '" data-question="' +
              h(q.id) +
              '">' +
              refTag(questionRef(q)) +
              h(q.title) +
              "</button><span class=\"meta\">Pour : " +
              h(who(q.asked_to)) +
              "</span>",
          )
          .join("") +
        (archived
          ? ""
          : '<button class="outline" data-question-for="' + h(id) + '">' + icon("plus") + "Nouvelle question</button>") +
        "</div>"
      : "") +
    (archived || reflecting ? "" : codeCheckInfo(x)) +
    commentThread(entryComments(id), { entry: id }, { draft: commentDrafts.get(id) || "" }) +
    historyZone(id) +
    ((archived || reflecting) && !x.external_ticket ? "" : ficheTicket(x)) +
    '<div class="actions">' +
    (reflecting && !archived
      ? '<button class="primary" data-decide="' + h(id) + '">' + icon("check") + "Décider</button>"
      : "") +
    (archived
      ? '<button class="outline" data-restore="' + h(id) + '">' + icon("history") + "Restaurer</button>"
      : '<button class="outline" data-revise="' +
        h(id) +
        '">' +
        icon("edit") +
        'Proposer une mise à jour</button><button class="outline" data-archive="' +
        h(id) +
        '">' +
        icon("box") +
        "Archiver</button>") +
    "</div></div>";
  el.hidden = false;
  document.querySelectorAll("tr[data-entry-row].on").forEach((r) => r.classList.remove("on"));
  document.querySelector('tr[data-entry-row="' + CSS.escape(id) + '"]')?.classList.add("on");
  loadHistory();
}
// Questions ouvertes d'une fiche qu'on décide ou qu'on archive : classées
// sans suite avec elle, sauf celles qu'on décoche.
function questionDrops(x) {
  const asked = ficheQuestions(x);
  if (!asked.length) return "";
  return (
    '<fieldset class="question-drops"><legend>Questions ouvertes classées sans suite</legend>' +
    asked
      .map(
        (q) =>
          '<label><input type="checkbox" name="drop-question" value="' +
          h(q.id) +
          '" checked><span>' +
          refTag(questionRef(q)) +
          h(q.title) +
          "</span></label>",
      )
      .join("") +
    "</fieldset>"
  );
}
const chosenDrops = () => [...document.querySelectorAll('#dialog input[name="drop-question"]:checked')].map((i) => i.value);
function decideModal(id) {
  const x = data.entries.find((r) => r.entry_id === id);
  modal(
    "Décider " + (ficheRef(x) ? h(ficheRef(x)) + " · " : "") + h(x.title),
    questionDrops(x) +
      '<div class="actions"><button class="primary" data-decide-confirm="' +
      h(id) +
      '">' +
      icon("check") +
      "Décider</button></div>",
  );
}
async function decide(id, drops = []) {
  const x = data.entries.find((e) => e.entry_id === id);
  await api("/api/wiki/update", { entry: x.entry_id, base_rev: x.entry_rev, changes: { maturity: decided }, drop_questions: drops });
  if ($("#dialog").open) closeModal();
  await load();
  entryModal(x.entry_id);
  toast((ficheRef(x) || "La fiche") + " est décidée : elle entre dans le wiki.");
}
function archiveModal(id) {
  const x = data.entries.find((r) => r.entry_id === id);
  modal(
    "Archiver " + (ficheRef(x) ? h(ficheRef(x)) + " · " : "") + h(x.title),
    '<label class="field"><span>Motif</span><textarea id="archive-reason" rows="3" maxlength="2000" placeholder="Remplacée, abandonnée, hors projet…"></textarea></label>' +
      questionDrops(x) +
      '<div class="actions"><button class="primary" data-archive-confirm="' +
      h(id) +
      '">' +
      icon("box") +
      "Archiver</button></div>",
  );
  $("#archive-reason").focus();
}
async function setArchived(id, archived, reason = "", drops = []) {
  const x = data.entries.find((r) => r.entry_id === id);
  await api("/api/wiki/archive", { entry: id, base_rev: x.entry_rev, archived, reason, drop_questions: drops });
  await load();
  entryModal(id);
  toast((ficheRef(x) || "Fiche") + (archived ? " archivée." : " restaurée."));
}
async function createTicket(entry) {
  await api("/api/tickets/create", { entry });
  await load();
  entryModal(entry);
  toast("Création du ticket demandée.");
  poll(1500);
}
// Sortie de la pile : wiki, wiki + ticket ou écartée ; « pending » garde le brouillon.
async function reviewCard(kind) {
  const x = current(data.proposals.find((p) => p.id === selected));
  await api("/api/review", {
    ...x,
    stakeholders: parties(x),
    tags: tagsOf(x),
    outcome: kind,
    // Commentaire en cours d'écriture : il part avec la décision.
    add_comment: x.reply || "",
  });
  if ($("#dialog").open) closeModal();
  let play = () => {};
  if (kind !== "pending") {
    const remaining = data.proposals.filter((p) => p.source === x.source && p.status === "pending" && matches(p));
    const i = remaining.findIndex((p) => p.id === x.id);
    selected = remaining[i + 1]?.id || remaining[i - 1]?.id || "";
    play = leaveCard();
  }
  drafts.delete(x.id);
  await load();
  play();
  toast(
    {
      wiki: isReflection(x) ? "Carte rangée en réflexion." : "Carte publiée dans le wiki.",
      ticket: "Carte publiée dans le wiki ; création du ticket demandée.",
      pending: "Brouillon enregistré.",
      rejected: "Carte écartée.",
    }[kind],
  );
  if (kind === "ticket") poll(1500);
}
function changeDraft(key, value) {
  drafts.set(selected, { ...drafts.get(selected), [key]: value });
}
document.addEventListener("input", (e) => {
  const t = e.target;
  if (t.id === "search") {
    search = t.value;
    const pos = t.selectionStart;
    main();
    $("#search").focus();
    $("#search").setSelectionRange(pos, pos);
  }
  // Livraison : seulement pour un périmètre « Inclus ».
  if (t.name === "scope") {
    const field = t.form?.querySelector("[data-delivery]");
    if (field) field.hidden = t.value !== "Inclus";
  }
  if (t.dataset.answer) answerDrafts.set(t.dataset.answer, t.value);
  if (t.matches("[data-tag-input]") && t.value.includes(",")) addTags(t);
  // Tags d'une fiche publiée : enregistrés aussitôt (nouvelle révision).
  if (t.name === "tags" && t.closest("[data-sheet-tags]")) saveSheetTags(t.closest("[data-sheet-tags]"));
  if (t.closest("#detail") && t.name) {
    changeDraft(
      t.name,
      t.name === "stakeholders" || t.name === "tags" ? readProps(t.form)[t.name] : t.type === "checkbox" ? t.checked : t.value,
    );
    // La sortie suit la maturité choisie.
    const foot = $("#detail .detail-foot"),
      card = data.proposals.find((p) => p.id === selected);
    if (t.name === "maturity" && foot && card) foot.outerHTML = reviewFoot(current(card));
  }
});
// Les formulaires de propriétés ne s'envoient jamais (Entrée dans un champ).
document.addEventListener("submit", (e) => e.preventDefault());
// Commentaire d'une carte ou d'une fiche ; ⌘/Ctrl + Entrée l'envoie aussi.
async function sendComment(form) {
  const area = form.querySelector("textarea"),
    button = form.querySelector("button"),
    body = area.value.trim();
  if (!body || button.disabled) return;
  const target = form.dataset.commentEntry
    ? { entry: form.dataset.commentEntry }
    : { proposal: form.dataset.commentProposal };
  button.disabled = true;
  try {
    await api("/api/comments", { ...target, body });
    if (target.proposal) {
      const draft = drafts.get(target.proposal);
      if (draft) delete draft.reply;
    } else commentDrafts.delete(target.entry);
    area.value = "";
    await load();
    toast("Commentaire ajouté.");
  } catch (err) {
    warn(err);
  } finally {
    button.disabled = false;
  }
}
document.addEventListener("submit", (e) => {
  const form = e.target.closest?.(".comment-form");
  if (form) sendComment(form);
});
document.addEventListener("input", (e) => {
  const form = e.target.closest?.(".comment-form[data-comment-entry]");
  if (form) commentDrafts.set(form.dataset.commentEntry, e.target.value);
});
document.addEventListener("keydown", (e) => {
  const form = e.key === "Enter" && (e.metaKey || e.ctrlKey) && e.target.closest?.(".comment-form");
  if (!form) return;
  e.preventDefault();
  e.stopPropagation();
  sendComment(form);
});
document.addEventListener("keydown", (e) => {
  if (e.key !== "Enter" || !e.target.matches?.("[data-tag-input]")) return;
  e.preventDefault();
  e.stopPropagation();
  addTags(e.target);
});
// Enregistrements des tags d'une fiche, l'un après l'autre (chacun part de la
// révision laissée par le précédent).
let tagSaves = Promise.resolve();
function saveSheetTags(form) {
  const id = form.dataset.sheetTags,
    tags = readProps(form).tags,
    typing = document.activeElement?.matches("[data-tag-input]");
  tagSaves = tagSaves
    .then(async () => {
      const x = data.entries.find((r) => r.entry_id === id);
      if (!x || JSON.stringify(tagsOf(x)) === JSON.stringify(tags)) return;
      await api("/api/wiki/update", { entry: id, base_rev: x.entry_rev, changes: { tags } });
      await load();
      if (typing) $("#sheet [data-tag-input]")?.focus();
    })
    .catch(async (err) => {
      warn(err);
      await load();
    });
}
document.addEventListener("change", async (e) => {
  const t = e.target;
  try {
    if (t.id === "category") {
      category = t.value;
      main();
    }
    if (t.id === "party-pick") {
      party = t.value;
      localStorage.setItem(partyKey(), party);
      main();
    }
    if (t.id === "question-from" || t.id === "question-to") {
      if (t.id === "question-from") questionFrom = t.value;
      else questionTo = t.value;
      main();
    }
    if (t.dataset.wikiFilter) {
      wikiFilter[t.dataset.wikiFilter] = t.value;
      main();
    }
    if (t.id === "board-party") {
      boardParty = t.value;
      main();
    }
    if (t.dataset.boardSet) {
      boardSets = t.checked
        ? [...boardSets, t.dataset.boardSet]
        : boardSets.filter((k) => k !== t.dataset.boardSet);
      main();
    }
    if (t.id === "current-delivery") {
      data.settings = await api("/api/settings", { currentDelivery: t.value });
      render();
      toast(t.value ? "Version en cours : " + t.value + "." : "Aucune version en cours.");
    }
    if (t.id === "fiche-source") $("#fiche-quote").hidden = !t.value;
    if (t.matches("[data-tag-input]")) addTags(t);
    // Nouvelle fiche : les propriétés suivent le type choisi.
    if (t.name === "edit-category" && $("#dialog form.props")) {
      const form = $("#dialog form.props");
      const kept = Object.fromEntries(Object.entries(readProps(form)).filter(([, v]) => v !== undefined));
      form.outerHTML = propsEditor({ maturity: decided, scope: scopes[0], delivery: undecided, priority: "", stakeholders: [], tags: [], ...kept, category: t.value });
    }
    if (t.id === "source-kind") {
      await api("/api/sources/kind", { source: t.dataset.kindSource, kind: t.value });
      await load();
      toast(t.value ? "Catégorie : " + t.value + "." : "Catégorie retirée.");
    }
  } catch (err) {
    warn(err);
    if (t.id === "current-delivery") render();
  }
});
document.addEventListener("click", async (e) => {
  const t = e.target.closest('button, [role="button"]:not([aria-disabled])'),
    d = t?.dataset;
  if (!d) {
    if (
      document.body.classList.contains("side-open") &&
      !e.target.closest("aside")
    )
      document.body.classList.remove("side-open");
    return;
  }
  if (busy) return;
  try {
    if (d.ticketLink) {
      linkModal(d.ticketLink);
      return;
    }
    if (d.linkSave) {
      busy = true;
      await api("/api/tickets/link", {
        entry: d.linkSave,
        tool: $("#ticket-tool").value,
        reference: $("#ticket-ref").value,
        url: $("#ticket-url").value,
      });
      await load();
      entryModal(d.linkSave);
      toast("Lien du ticket enregistré.");
      return;
    }
    if (d.act === "copy-ticket") {
      const field = $("#ticket-text");
      if (navigator.clipboard?.writeText) {
        try {
          await navigator.clipboard.writeText(field.value);
          toast("Contenu copié.");
          return;
        } catch {
          /* Leave the text selected for manual copy below. */
        }
      }
      field.focus();
      field.select();
      toast("Texte sélectionné. Copie-le avec ⌘C ou Ctrl+C.");
      return;
    }
    if (d.export) {
      busy = true;
      const entry = data.tickets.find((x) => x.id === d.export)?.entry_id;
      await api("/api/tickets/export", { id: d.export });
      await load();
      if (entry) entryModal(entry);
      toast("Création du ticket relancée.");
      poll(1500);
      return;
    }
    if (d.requestHypothesis) {
      busy = true;
      await api("/api/questions/hypothesis", { id: d.requestHypothesis });
      await load();
      poll(1500);
      return;
    }
    if (d.proposedConfirm || d.proposedDiscard) {
      busy = true;
      const confirm = !!d.proposedConfirm;
      const qid = d.proposedConfirm || d.proposedDiscard;
      const play = confirm && questionDeck ? leaveCard() : () => {};
      await api("/api/questions/proposed", { id: qid, source: d.proposedSource, confirm });
      if (confirm) answerDrafts.delete(qid);
      await load();
      play();
      toast(confirm ? "Réponse confirmée." : "Réponse proposée écartée.");
      return;
    }
    if (d.useProposed) {
      const q = data.questions.find((x) => x.id === d.useProposed);
      const field = $("#answer");
      field.value = q.proposed_answer;
      answerDrafts.set(q.id, field.value);
      field.focus();
      return;
    }
    if (d.useHypothesis) {
      const q = data.questions.find((x) => x.id === d.useHypothesis);
      const field = $("#answer");
      field.value = JSON.parse(q.ai_hypothesis).answer;
      answerDrafts.set(q.id, field.value);
      field.focus();
      return;
    }
    if (d.requestAi) {
      busy = true;
      await api("/api/ai/request", { id: d.requestAi });
      await load();
      poll(1500);
      return;
    }
    if (d.keyDocument !== undefined) {
      busy = true;
      const on = d.keyDocument !== "1";
      await api("/api/sources/key", { source: d.keySource, key_document: on });
      await load();
      await sourceModal(d.keySource);
      toast(on ? "Document clé." : "Document clé retiré.");
      return;
    }
    if (d.requestCheck) {
      busy = true;
      const modalOpen = $("#dialog").open || !!sheetEntry;
      await api("/api/checks/request", { id: d.requestCheck });
      await load();
      if (modalOpen) {
        const entry = data.entries.find((r) => r.id === d.requestCheck);
        if (entry) entryModal(entry.entry_id);
      }
      toast("Vérification demandée.");
      poll(1500);
      return;
    }
    if (d.deck) {
      openDeck(d.deck);
      return;
    }
    if (d.view) {
      go(d.view);
      return;
    }
    if (d.status) {
      status = d.status;
      selected = "";
      main();
      return;
    }
    if (d.step) {
      step(Number(d.step));
      return;
    }
    if (d.id) {
      selected = d.id;
      main();
      if (matchMedia("(max-width:640px)").matches)
        $("#detail").scrollIntoView({ behavior: "smooth" });
      return;
    }
    if (d.jump) {
      const x = data.proposals.find((r) => r.id === d.jump);
      closeModal();
      openDeck(x.source, x);
      return;
    }
    if (d.source) {
      await sourceModal(d.source);
      return;
    }
    if (d.entry) {
      entryModal(d.entry);
      return;
    }
    if (d.revise) {
      const x = data.entries.find((r) => r.entry_id === d.revise);
      modal(
        "Mettre à jour la fiche",
        editForm(x) +
          propsEditor(x) +
          '<div class="actions"><button class="primary" data-revision="' +
          h(x.entry_id) +
          '">Soumettre à l’arbitrage</button></div>',
      );
      return;
    }
    if (d.revision) {
      busy = true;
      const x = data.entries.find((r) => r.entry_id === d.revision),
        ed = revised(),
        s = await api("/api/source?id=" + encodeURIComponent(x.source));
      const r = await api("/api/import", {
        source: { title: s.title, transcript: s.transcript, url: s.url },
        points: [
          {
            ...ed,
            ...readProps($("#dialog form.props")),
            quote: x.quote,
            target: x.entry_id,
            base_rev: x.entry_rev,
          },
        ],
      });
      await load();
      closeModal();
      openDeck(
        r.source,
        data.proposals.find((p) => p.id === r.first_point),
      );
      toast("Mise à jour soumise à l’arbitrage.");
      return;
    }
    if (d.ticketRemove) {
      busy = true;
      const entry = data.tickets.find((x) => x.id === d.ticketRemove)?.entry_id;
      await api("/api/tickets/remove", { id: d.ticketRemove });
      await load();
      if (entry) entryModal(entry);
      toast("Création du ticket annulée.");
      return;
    }
    if (d.destination) {
      const entry = d.destination;
      destinationModal(() => entryModal(entry), false);
      return;
    }
    if (d.ticketCreate) {
      const entry = d.ticketCreate;
      if (!data.ticketDestination) {
        destinationModal(() => createTicket(entry));
        return;
      }
      busy = true;
      await createTicket(entry);
      return;
    }
    if (d.questionTab) {
      questionTab = d.questionTab;
      main();
      return;
    }
    if (d.wikiType !== undefined) {
      go(view === "reflection" ? "reflection" : "wiki", d.wikiType);
      return;
    }
    if (d.wikiTag !== undefined) {
      wikiFilter.tag = wikiFilter.tag === d.wikiTag ? "" : d.wikiTag;
      main();
      return;
    }
    if (d.wikiQuick) {
      wikiQuick[d.wikiQuick] = !wikiQuick[d.wikiQuick];
      saveWikiPrefs();
      main();
      return;
    }
    if (d.wikiSort) {
      // Croissant, décroissant, puis retour à la pertinence.
      wikiSort =
        wikiSort.key !== d.wikiSort
          ? { key: d.wikiSort, dir: 1 }
          : wikiSort.dir > 0
            ? { key: d.wikiSort, dir: -1 }
            : { key: "", dir: 1 };
      main();
      return;
    }
    if (d.archive) {
      archiveModal(d.archive);
      return;
    }
    if (d.archiveConfirm) {
      busy = true;
      await setArchived(d.archiveConfirm, true, $("#archive-reason").value.trim(), chosenDrops());
      return;
    }
    if (d.restore) {
      busy = true;
      await setArchived(d.restore, false);
      return;
    }
    if (d.questionDeck !== undefined) {
      if (view !== "questions") {
        go("questions");
        questionFrom = allWho;
        questionTo = allWho;
      }
      openQuestionDeck(d.questionDeck, d.question);
      return;
    }
    if (d.questionBack !== undefined) {
      questionDeck = null;
      main();
      return;
    }
    if (d.questionStep) {
      questionIndex += Number(d.questionStep);
      main();
      return;
    }
    if (d.questionEdit) {
      questionModal(d.questionEdit);
      return;
    }
    if (d.questionFor) {
      questionModal("", d.questionFor);
      return;
    }
    if (d.decide) {
      // Questions ouvertes : on choisit d'abord celles qui sont classées sans suite.
      if (ficheQuestions(data.entries.find((e) => e.entry_id === d.decide)).length) return decideModal(d.decide);
      busy = true;
      await decide(d.decide);
      return;
    }
    if (d.decideConfirm) {
      busy = true;
      await decide(d.decideConfirm, chosenDrops());
      return;
    }
    if (d.questionSave !== undefined) {
      busy = true;
      const q = data.questions.find((x) => x.id === d.questionSave);
      const fields = {
        title: $("#question-title").value,
        body: $("#question-body").value,
        asked_by: $("#q-by").value,
        asked_to: $("#q-to").value,
        priority: $("#q-priority").value,
        entry: $("#q-entry").value,
      };
      if (q) await api("/api/questions/update", { id: q.id, rev: q.rev, ...fields });
      else {
        const r = await api("/api/questions/open", fields);
        questionDeck?.ids.push(r.id);
      }
      await load();
      closeModal();
      if (sheetEntry) showSheet();
      toast(q ? "Question modifiée." : "Question ouverte.");
      return;
    }
    if (d.questionAnswer) {
      busy = true;
      const q = data.questions.find((x) => x.id === d.questionAnswer);
      const answer = $("#answer").value.trim();
      if (!answer) throw Error("Réponse vide.");
      const play = leaveCard();
      await api("/api/questions/answer", { id: q.id, rev: q.rev, answer });
      answerDrafts.delete(q.id);
      await load();
      play();
      toast("Réponse enregistrée.");
      poll(1500);
      return;
    }
    if (d.questionDrop || d.questionReopen) {
      busy = true;
      const q = data.questions.find((x) => x.id === (d.questionDrop || d.questionReopen));
      const play = d.questionDrop && questionDeck ? leaveCard() : () => {};
      await api("/api/questions/status", { id: q.id, rev: q.rev, status: d.questionDrop ? "dropped" : "open" });
      await load();
      play();
      toast(d.questionDrop ? "Question classée sans suite." : "Question rouverte.");
      return;
    }
    if (d.journal !== undefined) {
      journalFilter = d.journal;
      main();
      return;
    }
    if (d.settingAdd) {
      const input = t.form.querySelector("input"),
        value = input.value.trim();
      if (!value) return;
      busy = true;
      data.settings = await api("/api/settings", {
        [d.settingAdd]: [...data.settings[d.settingAdd], value],
      });
      render();
      $('[data-setting-add="' + d.settingAdd + '"] input').focus();
      return;
    }
    if (d.settingRemove) {
      busy = true;
      const list = [...data.settings[d.settingRemove]];
      list.splice(Number(d.index), 1);
      data.settings = await api("/api/settings", { [d.settingRemove]: list });
      render();
      return;
    }
    if (d.review) {
      // Ticket sans destination : la destination d'abord, puis la carte sort.
      if (d.review === "ticket" && !data.ticketDestination) {
        destinationModal(() => reviewCard("ticket"));
        return;
      }
      busy = true;
      t.disabled = true;
      await reviewCard(d.review);
      return;
    }
    switch (d.act) {
      case "shortcuts":
        shortcutsModal();
        break;
      case "source-add":
        sourceAddModal();
        break;
      case "source-upload": {
        busy = true;
        t.disabled = true;
        const file = $("#source-file").files[0],
          pasted = $("#source-text").value,
          url = $("#source-url").value.trim();
        if (!file && !pasted.trim() && !url) throw Error("Fichier, texte ou lien manquant.");
        const title = $("#source-title").value.trim();
        if (!title && (file || pasted.trim())) throw Error("Titre manquant.");
        const content = file ? await readSource(file) : pasted.trim() ? { text: pasted } : {};
        if (content.text !== undefined && !content.text.trim()) throw Error("Aucun texte dans « " + (file?.name || "le texte collé") + " ».");
        const r = await api("/api/sources/upload", {
          title,
          kind: $("#source-new-kind").value,
          key_document: $("#source-key").checked,
          propose: $("#source-propose").checked,
          file_name: file?.name || "",
          url,
          ...content,
        });
        closeModal();
        await load();
        toast(r.job ? "Source ajoutée · " + waitLabel().toLocaleLowerCase("fr") : "Source ajoutée.");
        break;
      }
      case "source-analyze":
        busy = true;
        await api("/api/sources/analyze", { source: d.sourceId });
        closeModal();
        await load();
        toast("Analyse demandée.");
        break;
      case "source-job-retry":
        busy = true;
        await api("/api/sources/retry", { id: d.job });
        await load();
        break;
      case "source-job-remove":
        busy = true;
        await api("/api/sources/remove", { id: d.job });
        await load();
        toast("Dépôt retiré.");
        break;
      case "feedback":
        feedbackModal({
          kind: d.fromError ? "Bug" : "Suggestion",
          title: "",
          description: d.fromError && lastError ? "Erreur affichée : « " + lastError + " »" : "",
          context: { view: views[view][0], browser: navigator.userAgent },
        });
        break;
      case "feedback-edit":
        feedbackModal(feedbackDraft);
        break;
      case "feedback-preview": {
        busy = true;
        const draft = readFeedback();
        const r = await api("/api/feedback", { ...draft, send: false });
        feedbackDraft = draft;
        feedbackPreview(r);
        break;
      }
      case "feedback-send": {
        busy = true;
        const r = await api("/api/feedback", { ...feedbackDraft, send: true });
        if (r.sent) {
          modal(
            "Issue publiée",
            '<p><a href="' +
              h(r.url) +
              '" target="_blank" rel="noopener noreferrer">' +
              h(r.url) +
              "</a></p>",
          );
          feedbackDraft = null;
          toast("Retour publié sur GitHub.");
        } else
          modal(
            "Envoi direct impossible",
            '<p class="meta">' +
              h(r.reason || "") +
              '</p><div class="actions"><a class="primary" href="' +
              h(r.manual_url) +
              '" target="_blank" rel="noopener noreferrer">' +
              icon("megaphone") +
              "Créer l’issue sur GitHub</a></div>",
          );
        break;
      }
      case "menu":
        document.body.classList.toggle("side-open");
        break;
      case "close":
        closeModal();
        break;
      case "close-sheet":
        closeSheet();
        break;
      case "wiki-reset":
        wikiQuick = { decided: false, current: false, included: false };
        wikiFilter = { maturity: "", priority: "", party: "", delivery: "", tag: "" };
        search = "";
        saveWikiPrefs();
        main();
        break;
      case "edit":
        modal(
          "Modifier la proposition",
          editForm(current(data.proposals.find((p) => p.id === selected))) +
            '<div class="actions"><button class="primary" data-act="apply-edit">Appliquer</button></div>',
        );
        break;
      case "new-fiche":
        newFicheModal(view === "reflection" ? reflection : decided);
        break;
      case "new-question":
        questionModal();
        break;
      case "party-copy":
        await copyPartyDocument();
        break;
      case "party-download": {
        const d = await partyDocument();
        const link = Object.assign(document.createElement("a"), {
          href: URL.createObjectURL(new Blob([d.html], { type: "text/html" })),
          download: d.file,
        });
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 0);
        toast("Document téléchargé : " + d.file);
        break;
      }
      case "create-fiche": {
        busy = true;
        const source = $("#fiche-source").value;
        const r = await api("/api/wiki/create", {
          ...revised(),
          ...readProps($("#dialog form.props")),
          comment: $("#fiche-comment").value,
          source: source ? { id: source } : undefined,
          quote: source ? $("#fiche-quote textarea").value.trim() : "",
        });
        await load();
        closeModal();
        entryModal(r.entry);
        const made = data.entries.find((e) => e.entry_id === r.entry);
        toast(made && isReflection(made) ? "Fiche créée en réflexion." : "Fiche publiée dans le wiki.");
        break;
      }
      case "save-me":
        busy = true;
        await api("/api/me", { name: $("#me").value });
        await load();
        toast("Nom enregistré.");
        break;
      case "save-destination": {
        busy = true;
        await api("/api/tickets/destination", {
          tool: $("#dest-tool").value,
          target: $("#dest-target").value,
          instructions: $("#dest-instructions").value,
          agent_tools: $("#dest-agent-tools")
            .value.split(/[,\s]+/)
            .filter(Boolean),
        });
        await load();
        const then = afterDestination;
        afterDestination = null;
        toast("Destination enregistrée.");
        if (then) await then();
        else closeModal();
        break;
      }
      case "apply-edit": {
        const ed = revised();
        drafts.set(selected, { ...drafts.get(selected), ...ed });
        closeModal();
        main();
        break;
      }
    }
  } catch (err) {
    warn(err);
  } finally {
    busy = false;
    t.disabled = false;
  }
});
// Glisser-déposer : ordre des valeurs des paramètres, et colonne d'une carte
// dans les vues (la propriété de la carte prend la valeur de la colonne).
let dragging = null;
async function reorderSetting(key, from, to) {
  if (from === to || busy) return;
  const list = [...data.settings[key]];
  const [value] = list.splice(from, 1);
  list.splice(to, 0, value);
  busy = true;
  try {
    data.settings = await api("/api/settings", { [key]: list });
    render();
  } catch (err) {
    warn(err);
  } finally {
    busy = false;
  }
}
async function moveCard(kind, key, value) {
  const criterion = view,
    card = kind === "wiki" ? data.entries.find((e) => e.entry_id === key) : data.proposals.find((x) => x.id === key);
  if (!card || (card[criterion] || undecided) === value || busy) return;
  busy = true;
  try {
    if (kind === "wiki")
      await api("/api/wiki/update", { entry: key, base_rev: card.entry_rev, changes: { [criterion]: value } });
    else {
      await api("/api/review", {
        ...card,
        [criterion]: value,
        outcome: "pending",
      });
      const draft = drafts.get(key);
      if (draft && criterion in draft) draft[criterion] = value;
    }
    await load();
    toast("« " + card.title + " » → " + value);
  } catch (err) {
    warn(err);
    await load().catch(() => {});
  } finally {
    busy = false;
  }
}
const clearDrop = () =>
  document
    .querySelectorAll(".drop, .drop-before, .drop-after")
    .forEach((x) => x.classList.remove("drop", "drop-before", "drop-after"));
document.addEventListener("dragstart", (e) => {
  const card = e.target.closest?.("[data-move]"),
    value = e.target.closest?.("[data-setting-key]");
  if (card)
    dragging = { kind: card.dataset.move, key: card.dataset.key, from: card.closest("[data-drop]").dataset.drop };
  else if (value) dragging = { setting: value.dataset.settingKey, index: Number(value.dataset.index) };
  else return;
  e.dataTransfer.effectAllowed = "move";
  e.dataTransfer.setData("text/plain", "");
  (card || value).classList.add("dragging");
});
document.addEventListener("dragend", () => {
  dragging = null;
  clearDrop();
  document.querySelectorAll(".dragging").forEach((x) => x.classList.remove("dragging"));
});
// Valeur des paramètres survolée : dépôt avant ou après, selon la moitié visée.
function settingTarget(e) {
  const over = e.target.closest?.("[data-setting-key]");
  if (!over || !dragging?.setting || over.dataset.settingKey !== dragging.setting) return null;
  const r = over.getBoundingClientRect();
  return { el: over, index: Number(over.dataset.index), after: e.clientX > r.left + r.width / 2 };
}
document.addEventListener("dragover", (e) => {
  if (!dragging) return;
  clearDrop();
  if (dragging.setting) {
    const target = settingTarget(e);
    if (!target) return;
    e.preventDefault();
    target.el.classList.add(target.after ? "drop-after" : "drop-before");
    return;
  }
  const column = e.target.closest?.("[data-drop]");
  if (!column || column.dataset.drop === dragging.from) return;
  e.preventDefault();
  column.classList.add("drop");
});
document.addEventListener("drop", (e) => {
  if (!dragging) return;
  e.preventDefault();
  const target = dragging.setting ? settingTarget(e) : null,
    drag = dragging;
  dragging = null;
  clearDrop();
  if (drag.setting) {
    if (!target) return;
    const to = target.index + (target.after ? 1 : 0);
    reorderSetting(drag.setting, drag.index, to > drag.index ? to - 1 : to);
    return;
  }
  const column = e.target.closest?.("[data-drop]");
  if (column && column.dataset.drop !== drag.from) moveCard(drag.kind, drag.key, column.dataset.drop);
});
const typing = (e) => e.target.closest?.("input, textarea, select, [contenteditable]");
// Au clavier, comme sur un tableau Trello : les raccourcis visent la carte (ou
// la valeur des paramètres) sous la souris, sinon celle qui a le focus.
// Entrée ouvre une carte des vues ; Alt+← / Alt+→ la déplace vers la colonne
// voisine, ou déplace une valeur des paramètres.
const hoverable = ".board-card[data-move], [data-setting-key]";
let hovered = null;
const selectorOf = (el) =>
  el.matches(".board-card")
    ? '.board-card[data-key="' + CSS.escape(el.dataset.key) + '"]'
    : '[data-setting-key="' + el.dataset.settingKey + '"][data-index="' + el.dataset.index + '"]';
function markActive(selector) {
  document.querySelectorAll(".kbd-active").forEach((x) => x.classList.remove("kbd-active"));
  hovered = selector;
  if (selector) document.querySelector(selector)?.classList.add("kbd-active");
}
// Après un déplacement au clavier, la cible reste la même tant que la souris
// ne bouge pas vraiment : le navigateur signale aussi un survol quand la page
// se redessine sous un pointeur immobile.
let pinned = null;
function hoverFrom(e) {
  if (pinned) {
    if (e.clientX === pinned.x && e.clientY === pinned.y) return;
    pinned = null;
  }
  const el = e.target.closest?.(hoverable);
  const selector = el ? selectorOf(el) : null;
  if (selector !== hovered) markActive(selector);
}
let pointer = { x: -1, y: -1 };
document.addEventListener("mousemove", (e) => {
  pointer = { x: e.clientX, y: e.clientY };
  hoverFrom(e);
});
document.addEventListener("mouseover", hoverFrom);
function activeTarget() {
  const over = hovered && document.querySelector(hovered);
  if (over) return over;
  return document.activeElement?.closest?.(hoverable) || null;
}
document.addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey || typing(e) || $("#dialog").open) return;
  const el = activeTarget();
  if (!el) return;
  if (el.matches(".board-card") && !e.altKey && e.key === "Enter") {
    e.preventDefault();
    el.click();
    return;
  }
  if (!e.altKey || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return;
  e.preventDefault();
  pinned = pointer;
  const dir = e.key === "ArrowRight" ? 1 : -1,
    focused = document.activeElement === el;
  if (el.matches("[data-setting-key]")) {
    const key = el.dataset.settingKey,
      from = Number(el.dataset.index),
      to = from + dir;
    if (to < 0 || to >= data.settings[key].length) return;
    reorderSetting(key, from, to).then(() => {
      const selector = '[data-setting-key="' + key + '"][data-index="' + to + '"]';
      markActive(selector);
      if (focused) document.querySelector(selector)?.focus();
    });
    return;
  }
  const columns = [...document.querySelectorAll("[data-drop]")].map((c) => c.dataset.drop),
    next = columns[columns.indexOf(el.closest("[data-drop]").dataset.drop) + dir];
  if (!next) return;
  const selector = selectorOf(el);
  // La carte reste visée après le déplacement, même si elle quitte la souris.
  moveCard(el.dataset.move, el.dataset.key, next).then(() => {
    markActive(selector);
    if (focused) document.querySelector(selector)?.focus();
  });
});
// Raccourcis clavier, rappelés par « ? ».
const shortcuts = [
  ["Partout", [[["?"], "Raccourcis clavier"], [["/"], "Recherche de la page"], [["Échap"], "Fermer la fenêtre"]]],
  [
    "Arbitrage",
    [
      [["←", "→"], "Carte précédente, suivante"],
      [["W"], "Wiki"],
      [["T"], "Wiki + ticket"],
      [["X"], "Écarter"],
      [["S"], "Enregistrer le brouillon"],
    ],
  ],
  [
    "Wiki · fiche ouverte",
    [
      [["↑", "↓"], "Fiche précédente, suivante"],
      [["Échap"], "Fermer la fiche"],
    ],
  ],
  [
    "Vues · carte sous la souris",
    [
      [["Alt", "←"], "Vers la colonne précédente"],
      [["Alt", "→"], "Vers la colonne suivante"],
      [["Entrée"], "Ouvrir"],
    ],
  ],
  [
    "Paramètres · valeur sous la souris",
    [
      [["Alt", "←"], "Vers la gauche"],
      [["Alt", "→"], "Vers la droite"],
    ],
  ],
];
function shortcutsModal() {
  modal(
    "Raccourcis clavier",
    '<div class="shortcuts">' +
      shortcuts
        .map(
          ([title, list]) =>
            '<section><h3 class="label">' +
            title +
            "</h3><dl>" +
            list
              .map(
                ([keys, label]) =>
                  "<div><dt>" + keys.map((k) => "<kbd>" + h(k) + "</kbd>").join(" ") + "</dt><dd>" + h(label) + "</dd></div>",
              )
              .join("") +
            "</dl></section>",
        )
        .join("") +
      "</div>",
  );
}
document.addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || typing(e)) return;
  if (e.key === "?" && !$("#dialog").open) {
    e.preventDefault();
    shortcutsModal();
    return;
  }
  if ($("#dialog").open) return;
  if (e.key === "/") {
    const field = $("#search");
    if (field) {
      e.preventDefault();
      field.focus();
    }
    return;
  }
  // Décision sur la carte affichée.
  const action = { w: "wiki", t: "ticket", x: "rejected", s: "pending" }[e.key.toLowerCase()];
  if (action && !e.shiftKey && view === "review" && deckId && !busy) {
    const button = $('#detail [data-review="' + action + '"]');
    if (button && !button.disabled) {
      e.preventDefault();
      button.click();
    }
  }
});
// Wiki : une ligne du tableau ouvre sa fiche dans le panneau latéral ; ↑ / ↓
// passent à la fiche voisine, Échap ferme le panneau.
document.addEventListener("click", (e) => {
  const row = e.target.closest?.("tr[data-entry-row]");
  if (row && !e.target.closest("button, a, input, select")) entryModal(row.dataset.entryRow);
});
document.addEventListener("keydown", (e) => {
  if (!sheetEntry || $("#dialog").open || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  if (e.key === "Escape") {
    e.preventDefault();
    closeSheet();
    return;
  }
  if (typing(e) || view !== "wiki" || (e.key !== "ArrowDown" && e.key !== "ArrowUp")) return;
  const i = wikiShown.indexOf(sheetEntry),
    next = wikiShown[i + (e.key === "ArrowDown" ? 1 : -1)];
  if (i < 0 || !next) return;
  e.preventDefault();
  entryModal(next);
  document.querySelector('tr[data-entry-row="' + CSS.escape(next) + '"]')?.scrollIntoView({ block: "nearest" });
});
// Mode arbitre : → carte suivante, ← carte précédente.
document.addEventListener("keydown", (e) => {
  if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
  if (view !== "review" || !deckId || busy || $("#dialog").open) return;
  if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  if (e.target.closest("input, textarea, select, [contenteditable]")) return;
  e.preventDefault();
  step(e.key === "ArrowRight" ? 1 : -1);
});
// Pile de questions : → question suivante, ← question précédente.
document.addEventListener("keydown", (e) => {
  if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
  if (view !== "questions" || !questionDeck || busy || $("#dialog").open) return;
  if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  if (e.target.closest("input, textarea, select, [contenteditable]")) return;
  const button = $('[data-question-step="' + (e.key === "ArrowRight" ? 1 : -1) + '"]');
  if (!button || button.disabled) return;
  e.preventDefault();
  button.click();
});
// Les sources envoyées par un agent et les résultats des vérifications
// apparaissent sans recharger la page. Pendant une saisie, seul le bloc de
// vérification de la carte affichée est mis à jour.
const hypothesisFields = ["ai_hypothesis", "ai_at", "hypothesis_job"];
const liveFields = ["code_status", "code_comment", "checked_at", "check_job", "ai_review", "ai_at", "review_job"];
function signature(d) {
  const seen = d.project.runner_seen;
  return JSON.stringify([
    d.sources.map((s) => s.id),
    d.proposals.map((p) => [p.id, p.status, p.rev, p.code_status, checkState(p), aiState(p), p.check_job?.error]),
    d.sources.map((s) => s.key_document),
    d.tickets.map((t) => [t.id, t.status, t.rev, t.external_ref, ticketState(t)]),
    d.revisions.length,
    d.settings,
    d.me,
    d.ticketDestination,
    d.entries.map((e) => [e.entry_id, e.entry_rev, e.published, e.id]),
    !!seen && Date.now() - Date.parse(seen) < 30000,
    d.project.runner_agent,
    d.project.runner_agent_error,
    d.questions.map((q) => [q.id, q.rev, q.status, hypothesisState(q), q.ai_at]),
  ]);
}
async function refresh() {
  if (!data || busy || document.hidden) return;
  const seq = epoch,
    before = data.sources.map((s) => s.id),
    pendingBefore = new Set(
      data.proposals.filter((x) => x.status === "pending").map((x) => x.id),
    ),
    old = signature(data);
  const d = await loadState();
  if (seq !== epoch || busy) return;
  if (signature(d) === old) {
    data.project = d.project;
    return;
  }
  const typing =
    $("#dialog").open || document.activeElement?.closest("input, textarea, select");
  if (typing) {
    const byId = new Map(d.proposals.map((p) => [p.id, p]));
    for (const p of data.proposals)
      if (byId.has(p.id))
        for (const k of liveFields) p[k] = byId.get(p.id)[k];
    data.project = d.project;
    // Ticket d'une fiche ouverte : création suivie en direct.
    const zone = $("#sheet .ticket-zone") || $("#dialog .ticket-zone");
    if (zone) {
      data.tickets = d.tickets;
      const fresh = new Map(d.entries.map((e) => [e.entry_id, e]));
      for (const e of data.entries) if (fresh.has(e.entry_id)) e.external_ticket = fresh.get(e.entry_id).external_ticket;
      const x = data.entries.find((e) => e.entry_id === zone.dataset.ticketEntry);
      if (x) zone.outerHTML = ficheTicket(x);
    }
    const shown = data.proposals.find((p) => p.id === selected);
    if (shown) {
      const code = $("#detail .code-check"),
        ai = $("#detail .ai-review");
      if (code) code.outerHTML = codeCheckInfo(current(shown));
      if (ai) ai.outerHTML = aiReviewInfo(current(shown));
    }
    // Hypothèse IA de la question affichée, pendant la saisie de la réponse.
    const hyp = $("#detail .hypothesis");
    if (hyp) {
      const fresh = d.questions.find((q) => q.id === hyp.dataset.hypothesis);
      const q = data.questions.find((x) => x.id === hyp.dataset.hypothesis);
      if (fresh && q) {
        for (const k of hypothesisFields) q[k] = fresh[k];
        hyp.outerHTML = hypothesisInfo(q);
      }
    }
    return;
  }
  seenSources();
  data = d;
  render();
  const fresh = d.sources.filter((s) => !before.includes(s.id));
  const edits = d.proposals.filter(
    (x) =>
      x.origin === "repo" &&
      x.status === "pending" &&
      !pendingBefore.has(x.id),
  );
  if (edits.length && !fresh.length)
    toast(
      edits.length > 1
        ? edits.length + " fiches modifiées dans le dépôt à arbitrer."
        : "Fiche modifiée dans le dépôt : " + edits[0].title,
    );
  if (fresh.length)
    toast(
      fresh.length > 1
        ? fresh.length + " nouveaux paquets à arbitrer."
        : "Nouveau paquet : " + fresh[0].title,
    );
}
let pollTimer;
function poll(delay) {
  clearTimeout(pollTimer);
  pollTimer = setTimeout(
    async () => {
      try {
        await refresh();
      } catch {}
      poll();
    },
    delay ??
      (data?.proposals.some(checkInFlight) ||
      data?.proposals.some(aiInFlight) ||
      data?.tickets.some((t) => t.status !== "exported" && !t.export_error) ||
      data?.source_jobs.some(jobInFlight)
        ? 2500
        : 8000),
  );
}
poll();
document.addEventListener("change", (e) => {
  if (e.target.id === "source-file" && e.target.files[0]) pickSourceFile(e.target.files[0]);
  if (e.target.id === "source-title") delete e.target.dataset.auto;
});
// Un fichier déposé sur la vue Sources ou sur la zone de dépôt ouvre l'ajout.
const droppable = (e) =>
  e.dataTransfer?.types.includes("Files") &&
  ($("#dialog").open ? e.target.closest?.("#source-drop") : view === "sources");
document.addEventListener("dragover", (e) => {
  if (!droppable(e)) return;
  e.preventDefault();
  (e.target.closest("#source-drop") || $("#main")).classList.add("file-over");
});
document.addEventListener("dragleave", (e) => {
  e.target.closest?.(".file-over")?.classList.remove("file-over");
});
document.addEventListener("drop", (e) => {
  if (!droppable(e)) return;
  e.preventDefault();
  document.querySelectorAll(".file-over").forEach((x) => x.classList.remove("file-over"));
  const file = e.dataTransfer.files[0];
  if (!file) return;
  if ($("#dialog").open) pickSourceFile(file);
  else sourceAddModal(file);
});
$("#dialog").addEventListener("click", (e) => {
  if (e.target === $("#dialog") && e.offsetX >= 0 && e.offsetY >= 0) {
    const r = e.target.getBoundingClientRect();
    if (
      e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom
    )
      closeModal();
  }
});
load().catch((e) => {
  $("#main").textContent = e.message;
});
