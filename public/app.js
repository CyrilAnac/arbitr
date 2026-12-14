"use strict";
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
  search: "M20 20l-5-5 M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0",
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
  users: "M12 8a3 3 0 1 1-6 0 3 3 0 0 1 6 0 M3 20c0-3 3-5 6-5s6 2 6 5 M16 5a3 3 0 0 1 0 6 M18 15c2 .6 3 2.2 3 5",
  flag: "M5 21V4 M5 4h12l-2.5 4L17 12H5",
  megaphone: "M3 10v4 M3 10l12-5v14L3 14 M7 15v4h3v-3 M18 9.5a3 3 0 0 1 0 5",
  arrow: "M5 12h14 M13 6l6 6-6 6",
};
const icon = (name, cls = "") =>
  '<svg class="ico ' +
  cls +
  '" viewBox="0 0 24 24" aria-hidden="true"><path d="' +
  (paths[name] || "") +
  '"/></svg>';
const cats = {
  "Règle métier": "rule",
  "Décision métier": "decision",
  Glossaire: "term",
  Question: "question",
};
// Propriétés d'une carte. Les listes paramétrables viennent de data.settings.
const maturities = ["Réflexion", "Décidé", "Prêt à implémenter"],
  scopes = ["À préciser", "Inclus", "Non inclus"],
  undecided = "À définir",
  ready = "Prêt à implémenter";
const views = {
  review: ["Arbitrage", "inbox"],
  tickets: ["Tickets", "link"],
  wiki: ["Wiki", "book"],
  sources: ["Sources", "source"],
  journal: ["Journal", "history"],
  checks: ["Vérifications du code", "code"],
  maturity: ["Maturité", "steps"],
  scope: ["Périmètre", "target"],
  delivery: ["Livraison", "box"],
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
// Ticket ouvert (pas encore exporté) d'une fiche.
const openTicket = (entryId) => data.tickets.find((t) => t.entry_id === entryId && t.status !== "exported");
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
const parties = (x) =>
  Array.isArray(x.stakeholders) ? x.stakeholders : JSON.parse(x.stakeholders || "[]");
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
      !skip.includes("maturity") && chip("maturity " + maturityClass(x.maturity), x.maturity, "steps"),
      x.priority && chip("priority" + (priorityRank(x.priority) === 0 ? " top" : ""), x.priority, "flag"),
      !skip.includes("scope") && chip("scope", x.scope, "target"),
      x.scope === "Inclus" && !skip.includes("delivery") && chip("delivery", x.delivery, "box"),
      ...parties(x).map((v) => chip("party", v, "users")),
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
  return (
    '<form class="props">' +
    prop("Maturité", "steps", segmented("maturity", maturities, x.maturity)) +
    prop("Priorité", "flag", segmented("priority", ["", ...priorities], x.priority || "", ["Aucune", ...priorities])) +
    prop("Périmètre", "target", segmented("scope", scopes, x.scope)) +
    prop(
      "Livraison",
      "box",
      segmented("delivery", [undecided, ...withValue(set.deliveries, x.delivery)], inclus ? x.delivery : undecided),
      ' data-delivery' + (inclus ? "" : " hidden"),
    ) +
    prop(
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
    ) +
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
  };
}
const brand = '<img src="/arbitre.svg" alt="" width="50" height="50">',
  // Logo : le sifflet redressé tient lieu de « b ».
  wordmark =
    '<span class="wordmark" role="img" aria-label="arbitr">ar<svg class="wordmark-b" viewBox="22 -49 30 42" aria-hidden="true"><path transform="matrix(0 -1 1 0 0 0)" fill="currentColor" fill-rule="evenodd" d="M22 22h12v5h5v-5h10v11H43l-9 12a15 15 0 1 1-12-23Zm0 10a5 5 0 1 0 0 10 5 5 0 0 0 0-10Z"/></svg>itr</span>';
let data,
  project = "",
  view = "review",
  deckId = "";
function readRoute() {
  const [name, sourceId] = location.hash.slice(1).split("/");
  view = Object.hasOwn(views, name) ? name : "review";
  deckId = view === "review" ? sourceId || "" : "";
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
async function load() {
  const seq = ++epoch;
  const d = await api("/api/state");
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
  view = v;
  deckId = sourceId;
  search = "";
  category = "";
  const hash = "#" + v + (deckId ? "/" + deckId : "");
  if (location.hash !== hash) history.pushState(null, "", hash);
  render();
}
window.addEventListener("hashchange", () => {
  readRoute();
  selected = "";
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
      : k === "tickets"
        ? data.tickets.filter((t) => t.status !== "exported").length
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
function render() {
  $("#side").innerHTML =
    '<div class="brand">' +
    wordmark +
    '</div><div class="project"><span class="project-icon">' +
    icon("layers") +
    "</span><b>" +
    h(projectName()) +
    '</b></div><div class="navlabel">Espace projet</div>' +
    ["review", "tickets", "wiki", "sources", "journal", "checks"].map(nav).join("") +
    '<div class="navlabel">Vues</div>' +
    boards.map(nav).join("") +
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
      (r.title + " " + r.body + " " + r.category + " " + parties(r).join(" ") + " " + sourceName(r.source))
        .toLocaleLowerCase("fr")
        .includes(search.toLocaleLowerCase("fr")))
  );
}
function main() {
  if (view === "review") reviewView();
  if (view === "wiki") wikiView();
  if (view === "tickets") ticketsView();
  if (view === "checks") checksView();
  if (view === "sources") sourcesView();
  if (view === "journal") journalView();
  if (view === "settings") settingsView();
  if (boards.includes(view)) boardView(view);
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
        (x.origin === "repo" ? "Modifiée dans le dépôt" : "Mise à jour") +
        "</span>"
      : "") +
    (pending
      ? '<button class="button push" data-act="edit" aria-label="Modifier la proposition">' +
        icon("edit") +
        "Modifier</button>"
      : "") +
    '</div><h2 class="detail-title">' +
    h(x.title) +
    '</h2><p class="summary">' +
    h(x.body) +
    "</p>" +
    comparison(x) +
    excerpt(x) +
    (x.status !== "rejected" ? codeCheckInfo(x) + aiReviewInfo(x) : "") +
    (pending
      ? propsEditor(x) +
        '<label class="field"><span>Note d’arbitrage</span><textarea name="comment" rows="2" placeholder="Ajouter une précision…">' +
        h(x.comment) +
        "</textarea></label>"
      : chips(x) +
        (x.comment
          ? '<p class="section-title">Note d’arbitrage</p><p>' + h(x.comment) + "</p>"
          : "")) +
    "</div>" +
    (pending
      ? '<div class="detail-foot"><button class="button" data-review="rejected" aria-keyshortcuts="X">' +
        icon("close") +
        'Écarter</button><button class="outline" data-review="pending" title="Enregistrer le brouillon" aria-keyshortcuts="S">' +
        icon("save") +
        "Enregistrer</button>" +
        '<button class="outline push" data-review="ticket" aria-keyshortcuts="T">' +
        icon("link") +
        "Wiki + ticket</button>" +
        '<button class="primary" data-review="wiki" aria-keyshortcuts="W">' +
        icon("book") +
        "Wiki</button></div>"
      : "")
  );
}
function wikiView() {
  const published = data.entries.filter((x) => x.published);
  const entries = published.filter(matches);
  $("#main").innerHTML =
    hero(
      "Wiki du projet",
      count(published.length, "fiche validée", "fiches validées"),
      '<div class="hero-action"><button class="primary" data-act="new-fiche">' +
        icon("plus") +
        "Nouvelle fiche</button></div>",
    ) +
    '<div class="toolbar"><div class="actions">' +
    findBox("Rechercher une fiche") +
    '<select id="category" aria-label="Type"><option value="">Tous les types</option>' +
    opts(Object.keys(cats), category) +
    '</select></div></div><div class="cards">' +
    (entries
      .map(
        (x) =>
          '<button class="tile" data-entry="' +
          h(x.entry_id) +
          '">' +
          badge(x.category) +
          "<h3>" +
          h(x.title) +
          "</h3><p>" +
          h(x.body) +
          "</p>" +
          chips(x) +
          (openTicket(x.entry_id) ? '<span class="chips">' + ticketChip() + "</span>" : "") +
          "</button>",
      )
      .join("") || '<p class="empty">Aucune fiche pour cette sélection.</p>') +
    "</div>";
}
// Fiche créée directement : source existante (extrait facultatif) ou arbitrage du jour.
function newFicheModal() {
  const day = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric" }).format(new Date());
  const fresh = "Arbitrage" + (data.me ? " " + data.me : "") + " – " + day;
  modal(
    "Nouvelle fiche",
    editForm({ title: "", body: "", category: "Décision métier" }) +
      propsEditor({ maturity: "Décidé", scope: "À préciser", delivery: undecided, priority: "", stakeholders: [] }) +
      '<label class="field"><span>Source</span><select id="fiche-source"><option value="">Nouvelle source : ' +
      h(fresh) +
      "</option>" +
      data.sources.map((x) => '<option value="' + h(x.id) + '">' + h(x.title) + "</option>").join("") +
      '</select></label><label class="field" id="fiche-quote" hidden><span>Extrait de la source (facultatif)</span><textarea rows="2"></textarea></label>' +
      '<label class="field"><span>Note d’arbitrage</span><textarea id="fiche-comment" rows="2"></textarea></label>' +
      '<div class="actions"><button class="outline" data-act="create-fiche" data-ticket="1">' +
      icon("link") +
      'Wiki + ticket</button><button class="primary" data-act="create-fiche">' +
      icon("book") +
      "Publier dans le wiki</button></div>",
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
  if (!card.check_code) return "none";
  if (card.code_status) return "done";
  if (card.code_error) return "failed";
  if (card.code_claim && Date.parse(card.code_claim_until) > Date.now())
    return "running";
  return "queued";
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
      h(card.code_error) +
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
  if (card.ai_review) return "done";
  if (card.ai_error) return "failed";
  if (!card.ai_requested) return "none";
  if (card.ai_claim && Date.parse(card.ai_claim_until) > Date.now()) return "running";
  return "queued";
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
      h(card.ai_error) +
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
    (r.documents.length
      ? '<div class="ai-group"><div class="label">' +
        icon("key") +
        "Documents clés</div>" +
        [...Map.groupBy(r.documents, (d) => d.id).values()]
          .map(
            (group) =>
              '<div class="ai-ref"><button class="text-link" data-source="' +
              h(group[0].id) +
              '">' +
              h(group[0].title) +
              "</button>" +
              group
                .map(
                  (d) =>
                    "<p>" +
                    h(d.note) +
                    "</p>" +
                    (d.quote ? "<blockquote>« " + h(d.quote) + " »</blockquote>" : ""),
                )
                .join("") +
              "</div>",
          )
          .join("") +
        "</div>"
      : "") +
    '<div class="code-check-foot"><span class="meta">' +
    h(new Date(card.ai_at).toLocaleString("fr-FR")) +
    "</span>" +
    button("Relancer") +
    "</div></div>"
  );
}
const slugClass = (t) =>
  String(t)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
function checksView() {
  const requested = data.proposals.filter(
    (p) => p.status !== "rejected" && p.check_code,
  );
  const groups = [
    ["À vérifier", requested.filter((p) => !p.code_status)],
    [
      "Retours de l’agent",
      requested
        .filter((p) => p.code_status)
        .sort((a, b) => b.checked_at.localeCompare(a.checked_at)),
    ],
  ];
  $("#main").innerHTML =
    hero(
      "Vérifications du code",
      count(groups[0][1].length, "vérification en attente", "vérifications en attente"),
    ) +

    groups
      .map(
        ([title, cards], i) =>
          '<h2 class="section-title">' +
          title +
          ' <span class="count">' +
          cards.length +
          '</span></h2><div class="cards">' +
          (cards
            .map(
              (c) =>
                '<button class="tile" data-check-card="' +
                h(c.id) +
                '">' +
                badge(c.category) +
                "<h3>" +
                h(c.title) +
                "</h3>" +
                (c.code_status
                  ? "<strong>" +
                    h(c.code_status) +
                    '</strong><p class="agent-comment">' +
                    codeText(c.code_comment) +
                    "</p>"
                  : c.code_error
                    ? '<strong>Sans constat</strong><p class="agent-comment">' +
                      h(c.code_error) +
                      "</p>"
                    : "<p>" +
                      h(c.body) +
                      '</p><span class="check-state ' +
                      checkState(c) +
                      '">' +
                      (checkState(c) === "running" ? "En cours" : waitLabel()) +
                      "</span>") +
                '<span class="meta">' +
                icon("source", "mini") +
                h(sourceName(c.source)) +
                "</span></button>",
            )
            .join("") ||
            '<p class="empty">' +
              (i
                ? "Aucun constat."
                : "Aucune vérification en attente.") +
              "</p>") +
          "</div>",
      )
      .join("");
}
// Tickets : fiches du wiki à implémenter. « Prêt à implémenter » : prêts à
// exporter ; sinon à retravailler (dans la fiche) avant l'export.
function ticketsView() {
  const dest = data.ticketDestination;
  const open = data.tickets.filter((t) => t.status !== "exported");
  const claimed = open.filter((t) => ticketSection(t) === "claimed");
  const rest = open.filter((t) => !claimed.includes(t) && matches(t));
  const sections = [
    ["ready", "Prêts à exporter", rest.filter((t) => t.maturity === ready)],
    ["rework", "À retravailler", rest.filter((t) => t.maturity !== ready)],
    ["claimed", "Exports réservés", claimed],
    ["exported", "Exportés", data.tickets.filter((t) => t.status === "exported" && matches(t))],
  ];
  const byPriority = (a, b) => priorityRank(a.priority) - priorityRank(b.priority);
  $("#main").innerHTML =
    hero(
      "Tickets",
      dest ? h(dest.tool) + " · " + h(dest.target) : "Destination non configurée",
    ) +
    (dest?.instructions
      ? '<p class="destination-note">' + h(dest.instructions) + "</p>"
      : "") +
    '<div class="toolbar"><div class="actions">' +
    findBox("Rechercher un ticket") +
    "</div></div>" +
    sections
      .map(([state, title, list]) => {
        if (!list.length && !["ready", "rework"].includes(state)) return "";
        const batch = list.filter((t) => ["ready", "failed"].includes(ticketState(t)));
        return (
          '<h2 class="section-title">' +
          title +
          ' <span class="count">' +
          list.length +
          "</span>" +
          (state === "ready" && dest && batch.length > 1
            ? '<button class="outline section-action" data-export-all' +
              agentButton() +
              ">" +
              icon("link") +
              "Tout exporter</button>"
            : "") +
          '</h2><div class="cards">' +
          (list
            .sort(byPriority)
            .map(
              (t) =>
                '<article class="tile">' +
                badge(t.category) +
                "<h3>" +
                h(t.title) +
                "</h3><p>" +
                h(t.body) +
                "</p>" +
                chips(t) +
                (state === "rework"
                  ? '<div class="meta ticket-actions"><button class="outline" data-ticket-edit="' +
                    h(t.id) +
                    '">' +
                    icon("edit") +
                    "Retravailler</button></div>"
                  : ticketAction(
                      t,
                      state === "ready" && editable(t)
                        ? '<button class="button" data-ticket-edit="' + h(t.id) + '">' + icon("edit") + "Modifier</button>"
                        : "",
                    )) +
                "</article>",
            )
            .join("") ||
            '<p class="empty">' +
              (state === "ready" ? "Aucun ticket prêt." : "Aucun ticket à retravailler.") +
              "</p>") +
          "</div>"
        );
      })
      .join("");
}
// Un ticket se retravaille tant qu'il n'est ni exporté, ni en cours d'export.
const editable = (t) =>
  t.status === "ready" && !t.export_requested;
// État d'un ticket ouvert, pour la fiche du wiki.
const ticketLabel = (t) =>
  exportInFlight(t)
    ? "Export en cours"
    : ticketState(t) === "failed"
      ? "Export en échec"
      : t.maturity === ready
        ? "Prêt à exporter"
        : "À retravailler";
// Le ticket se retravaille dans sa fiche : enregistrer crée une révision.
function ticketModal(id) {
  const t = data.tickets.find((x) => x.id === id);
  modal(
    "Ticket",
    editForm(t) +
      propsEditor(t) +
      '<label class="field"><span>Note d’arbitrage</span><textarea id="ticket-comment" rows="2">' +
      h(t.comment) +
      "</textarea></label>" +
      excerpt(t) +
      (t.entry_id ? historyZone(t.entry_id) : "") +
      '<div class="actions"><button class="button" data-ticket-remove="' +
      h(id) +
      '">' +
      icon("close") +
      'Retirer le ticket</button><button class="primary" data-ticket-save="' +
      h(id) +
      '">' +
      icon("save") +
      "Enregistrer</button></div>",
  );
  loadHistory();
}
// Export lancé depuis l'interface : en attente, en cours ou en échec.
function ticketState(t) {
  if (t.status === "exported") return t.status;
  if (t.export_error) return "failed";
  if (t.export_requested) return t.status === "claimed" ? "running" : "queued";
  return t.status;
}
const ticketSection = (t) =>
  ["queued", "running", "failed"].includes(ticketState(t)) ? "ready" : t.status;
const exportInFlight = (t) => ["queued", "running"].includes(ticketState(t));
function ticketAction(t, extra = "") {
  const state = ticketState(t);
  const manual =
    '<button class="outline" data-ticket="' +
    h(t.id) +
    '">' +
    icon("link") +
    (t.status === "claimed" ? "Reprendre" : "Exporter manuellement") +
    "</button>";
  const exportButton = (label) =>
    '<button class="primary" data-export="' +
    h(t.id) +
    '"' +
    (data.ticketDestination ? agentButton() : " disabled") +
    ">" +
    icon(label === "Relancer" ? "history" : "link") +
    label +
    "</button>";
  if (state === "queued" || state === "running")
    return (
      '<div class="ticket-export"><span class="check-state ' +
      state +
      '">' +
      (state === "running"
        ? "Export en cours"
        : waitLabel()) +
      '</span><div class="check-progress' +
      (state === "running" ? " on" : "") +
      '"></div></div>'
    );
  if (state === "failed")
    return (
      '<div class="ticket-export"><span class="check-state failed">Export en échec</span><p class="agent-comment">' +
      h(t.export_error) +
      '</p><div class="code-check-foot">' +
      exportButton("Relancer") +
      manual +
      extra +
      "</div></div>"
    );
  if (t.status === "exported") {
    const label = h(t.external_tool) + " · " + h(t.external_ref);
    return (
      '<div class="meta">' +
      (t.external_url
        ? '<a target="_blank" rel="noopener noreferrer" href="' +
          h(t.external_url) +
          '">' +
          label +
          "</a>"
        : label) +
      "</div>"
    );
  }
  if (t.status === "claimed" && !sessionStorage.getItem("ticket:" + t.id))
    return '<div class="meta">Réservé pour un export en cours</div>';
  return (
    '<div class="meta ticket-actions">' +
    (t.status === "ready" ? exportButton("Exporter") : "") +
    manual +
    extra +
    "</div>"
  );
}
function ticketText(t) {
  return [
    t.title,
    "",
    t.body,
    "",
    [
      t.category,
      t.maturity,
      t.priority,
      parties(t).join(", "),
      t.scope + (t.scope === "Inclus" ? " · " + t.delivery : ""),
    ]
      .filter(Boolean)
      .join(" · "),
    t.comment ? "Commentaire : " + t.comment : "",
    "Source : " + t.source_title + (t.source_url ? " — " + t.source_url : ""),
    t.quote ? "« " + t.quote + " »" : "",
    "Arbitr:" + t.id,
  ]
    .filter((x) => x !== "")
    .join("\n\n");
}
async function manualExport(id) {
  const t = data.tickets.find((x) => x.id === id);
  const key = sessionStorage.getItem("ticket:" + id) || crypto.randomUUID();
  await api("/api/tickets/claim", {
    id,
    operation_id: key,
  });
  sessionStorage.setItem("ticket:" + id, key);
  await load();
  modal(
    "Exporter le ticket",
    '<p>Copie le contenu dans ton outil, puis renseigne la référence du ticket créé. Si le ticket existe déjà, utilise sa référence.</p><label class="field"><span>Contenu à copier</span><textarea rows="7" readonly id="ticket-text">' +
      h(ticketText(t)) +
      '</textarea></label><button class="outline" data-act="copy-ticket">Copier le contenu</button><div class="form-grid"><label class="field"><span>Outil</span><input id="ticket-tool" class="full" placeholder="Ex. Linear"></label><label class="field"><span>Référence</span><input id="ticket-ref" class="full" placeholder="Ex. PROD-42"></label></div><label class="field"><span>Lien du ticket (facultatif)</span><input class="full" id="ticket-url" type="url"></label><div class="actions"><button class="primary" data-confirm="' +
      h(id) +
      '">Confirmer l’export</button></div>',
  );
}
// Sources : documents clés en tête, puis une section par catégorie.
// Sources déposées dans l'interface : transcription (PDF) et cartes proposées par le runner.
function jobState(j) {
  if (j.done_at) return "done";
  if (j.error) return "failed";
  if (j.claim_until && Date.parse(j.claim_until) > Date.now()) return "running";
  return "queued";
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
    (state === "failed" ? '<p class="agent-comment agent-off">' + h(j.error) + "</p>" : "") +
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
// Journal : révisions des fiches, cartes mises en tickets ou écartées,
// tickets exportés ; du plus récent au plus ancien.
const fieldNames = {
  title: "Titre",
  body: "Contenu",
  category: "Type",
  maturity: "Maturité",
  priority: "Priorité",
  stakeholders: "Parties prenantes",
  scope: "Périmètre",
  delivery: "Livraison",
  comment: "Note d’arbitrage",
};
function changes(before, after) {
  const text = (x, k) =>
    k === "stakeholders" ? parties(x).join(", ") : k === "delivery" && x.scope !== "Inclus" ? "" : x[k] || "";
  return Object.keys(fieldNames)
    .filter((k) => text(before, k) !== text(after, k))
    .map((k) =>
      ["title", "body", "comment"].includes(k)
        ? fieldNames[k] + (k === "comment" ? " modifiée" : " modifié")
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
          ? { wiki: "Fiche créée dans le wiki", repo: "Fiche reprise du dépôt", arbitrage: "Fiche publiée" }[r.origin]
          : "Révision " + r.rev + (r.origin === "repo" ? " (dépôt)" : r.origin === "direct" ? " (directe)" : ""),
      title: p.title,
      details: before ? changes(before, p) : [],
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
  for (const t of data.tickets) {
    events.push({
      at: t.created,
      kind: "ticket",
      symbol: "link",
      label: "Ticket créé",
      title: t.title,
      details: [],
      open: t.entry_id ? 'data-entry="' + h(t.entry_id) + '"' : "",
      live: true,
    });
    if (t.exported_at)
      events.push({
        at: t.exported_at,
        kind: "ticket",
        symbol: "arrow",
        label: "Ticket exporté",
        title: t.title,
        details: [t.external_tool + " · " + t.external_ref],
        open: "",
        live: true,
      });
  }
  return events.sort((a, b) => b.at.localeCompare(a.at));
}
function journalView() {
  const all = journalEvents();
  const filters = { "": "Tout", wiki: "Wiki", ticket: "Tickets", rejected: "Écartées" };
  const shown = all.filter(
    (e) =>
      (!journalFilter || e.kind === journalFilter) &&
      (e.title + " " + e.details.join(" ")).toLocaleLowerCase("fr").includes(search.toLocaleLowerCase("fr")),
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
          "</span></button>",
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
                '" ' +
                (e.live && e.open ? e.open : "disabled") +
                '><span class="journal-mark">' +
                icon(e.symbol) +
                '</span><span class="journal-text"><span class="journal-head"><b>' +
                h(e.label) +
                '</b><span class="mono">' +
                time.format(new Date(e.at)) +
                "</span></span><strong>" +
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
// Vues regroupées : cartes du wiki, de Tickets et à trancher, en colonnes
// selon la maturité, le périmètre ou la livraison.
let boardSets = ["wiki", "ticket"],
  boardParty = "";
function boardCards() {
  const cards = [];
  for (const e of data.entries.filter((x) => x.published)) {
    const t = openTicket(e.entry_id);
    if (boardSets.includes(t ? "ticket" : "wiki"))
      cards.push({
        ...e,
        kind: t ? "ticket" : "wiki",
        move: "wiki",
        key: e.entry_id,
        open: t && editable(t) ? 'data-ticket-edit="' + h(t.id) + '"' : 'data-entry="' + h(e.entry_id) + '"',
      });
  }
  if (boardSets.includes("pending"))
    for (const p of data.proposals.filter((x) => x.status === "pending"))
      cards.push({ ...p, kind: "pending", move: "pending", key: p.id, open: 'data-jump="' + h(p.id) + '"' });
  return cards.filter((c) => matches(c) && (!boardParty || parties(c).includes(boardParty)));
}
function boardView(criterion) {
  const cards = boardCards().filter((c) => criterion !== "delivery" || c.scope === "Inclus");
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
// Paramètres : listes partagées par l'équipe (arbitr.config.json), nom de
// l'arbitre sur cette machine, destination des tickets.
const settingLists = [
  ["stakeholders", "Parties prenantes", "users", "Nouvelle partie prenante"],
  ["priorities", "Priorités", "flag", "Nouvelle priorité"],
  ["deliveries", "Livraisons", "box", "Nouvelle livraison"],
  ["sourceKinds", "Catégories de sources", "source", "Nouvelle catégorie"],
];
function settingsView() {
  const dest = data.ticketDestination || {};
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
    '<section class="setting wide"><h2 class="section-title">' +
    icon("link") +
    'Destination des tickets</h2><div class="form-grid"><label class="field"><span>Outil</span><input id="dest-tool" class="full" value="' +
    h(dest.tool) +
    '" placeholder="GitHub Issues, Linear, Jira…"></label><label class="field"><span>Cible</span><input id="dest-target" class="full" value="' +
    h(dest.target) +
    '" placeholder="Dépôt, équipe ou projet"></label></div><label class="field"><span>Consignes</span><textarea id="dest-instructions" rows="2">' +
    h(dest.instructions) +
    '</textarea></label><div class="actions"><button class="outline" data-act="save-destination">' +
    icon("save") +
    "Enregistrer</button></div></section></div>";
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
  if (r.origin === "wiki") return "Créée dans le wiki";
  return (r.rev === 1 ? "Arbitrage · " : "Mise à jour arbitrée · ") + (r.source_title || "");
}
// Emplacement de l'historique, rempli par loadHistory une fois la fenêtre ouverte.
const historyZone = (entryId) => '<div class="history-zone" data-history="' + h(entryId) + '"></div>';
async function loadHistory() {
  const zone = $("#dialog [data-history]");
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
          "<strong>" +
          h(v.title) +
          "</strong><p>" +
          h(v.body) +
          "</p>" +
          chips(v) +
          (v.comment ? '<p class="meta">Note : ' + h(v.comment) + "</p>" : "") +
          "</div></details></li>"
        );
      })
      .join("") +
    "</ol>";
}
// Dernier ticket exporté de la fiche (ici ou par un collègue, reçu par git).
function exportedTicket(x) {
  const t = x.external_ticket && JSON.parse(x.external_ticket);
  if (!t) return "";
  const label = t.tool + " " + t.ref;
  return (
    '<p class="chips">' +
    ticketChip() +
    '<span class="meta">Exporté : ' +
    (/^https?:\/\//.test(t.url || "")
      ? '<a href="' + h(t.url) + '" target="_blank" rel="noopener noreferrer">' + h(label) + "</a>"
      : h(label)) +
    " · " +
    h(new Date(t.at).toLocaleDateString("fr-FR")) +
    "</span></p>"
  );
}
function entryModal(id) {
  const x = data.entries.find((r) => r.entry_id === id),
    t = openTicket(id);
  modal(
    h(x.title),
    badge(x.category) +
      '<p class="section-title">' +
      h(x.body) +
      "</p>" +
      chips(x) +
      excerpt(x) +
      (x.comment
        ? '<div class="label">Note d’arbitrage</div><p>' + h(x.comment) + "</p>"
        : "") +
      codeCheckInfo(x) +
      historyZone(id) +
      exportedTicket(x) +
      (t ? '<p class="chips">' + ticketChip() + '<span class="meta">' + h(ticketLabel(t)) + "</span></p>" : "") +
      '<div class="actions">' +
      (t
        ? editable(t)
          ? '<button class="outline" data-ticket-edit="' + h(t.id) + '">' + icon("link") + "Modifier le ticket</button>"
          : ""
        : '<button class="outline" data-ticket-create="' + h(id) + '">' + icon("link") + "Créer un ticket</button>") +
      '<button class="outline" data-revise="' +
      h(id) +
      '">' +
      icon("edit") +
      "Proposer une mise à jour</button></div>",
  );
  loadHistory();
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
  if (t.closest("#detail") && t.name)
    changeDraft(
      t.name,
      t.name === "stakeholders" ? readProps(t.form).stakeholders : t.type === "checkbox" ? t.checked : t.value,
    );
});
// Les formulaires de propriétés ne s'envoient jamais (Entrée dans un champ).
document.addEventListener("submit", (e) => e.preventDefault());
document.addEventListener("change", async (e) => {
  const t = e.target;
  try {
    if (t.id === "category") {
      category = t.value;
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
    if (t.id === "fiche-source") $("#fiche-quote").hidden = !t.value;
    if (t.id === "source-kind") {
      await api("/api/sources/kind", { source: t.dataset.kindSource, kind: t.value });
      await load();
      toast(t.value ? "Catégorie : " + t.value + "." : "Catégorie retirée.");
    }
  } catch (err) {
    warn(err);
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
    if (d.ticket) {
      busy = true;
      await manualExport(d.ticket);
      return;
    }
    if (d.confirm) {
      busy = true;
      await api("/api/tickets/confirm", {
        id: d.confirm,
        operation_id: sessionStorage.getItem("ticket:" + d.confirm),
        tool: $("#ticket-tool").value,
        reference: $("#ticket-ref").value,
        url: $("#ticket-url").value,
      });
      sessionStorage.removeItem("ticket:" + d.confirm);
      await load();
      closeModal();
      toast("Référence du ticket enregistrée.");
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
    if (d.export !== undefined || d.exportAll !== undefined) {
      busy = true;
      const ids =
        d.export !== undefined
          ? [d.export]
          : data.tickets
              .filter((x) => ["ready", "failed"].includes(ticketState(x)))
              .map((x) => x.id);
      const r = await api("/api/tickets/export", { ids });
      await load();
      toast(r.queued > 1 ? r.queued + " exports demandés." : "Export demandé.");
      poll(1500);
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
      const modalOpen = $("#dialog").open;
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
    if (d.checkCard) {
      const card = data.proposals.find((p) => p.id === d.checkCard);
      if (card) openDeck(card.source, card);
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
    if (d.ticketEdit) {
      ticketModal(d.ticketEdit);
      return;
    }
    if (d.ticketSave) {
      busy = true;
      const x = data.tickets.find((r) => r.id === d.ticketSave);
      const r = await api("/api/wiki/update", {
        entry: x.entry_id,
        base_rev: x.entry_rev,
        changes: {
          ...revised(),
          ...readProps($("#dialog form.props")),
          comment: $("#ticket-comment").value,
        },
      });
      await load();
      closeModal();
      toast(r.rev > x.entry_rev ? "Ticket enregistré : révision " + r.rev + " de la fiche." : "Aucune modification.");
      return;
    }
    if (d.ticketRemove) {
      busy = true;
      await api("/api/tickets/remove", { id: d.ticketRemove });
      await load();
      closeModal();
      toast("Ticket retiré. La fiche reste dans le wiki.");
      return;
    }
    if (d.ticketCreate) {
      busy = true;
      await api("/api/tickets/create", { entry: d.ticketCreate });
      await load();
      entryModal(d.ticketCreate);
      toast("Ticket créé.");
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
      main();
      $('[data-setting-add="' + d.settingAdd + '"] input').focus();
      return;
    }
    if (d.settingRemove) {
      busy = true;
      const list = [...data.settings[d.settingRemove]];
      list.splice(Number(d.index), 1);
      data.settings = await api("/api/settings", { [d.settingRemove]: list });
      main();
      return;
    }
    if (d.review) {
      busy = true;
      t.disabled = true;
      const x = current(data.proposals.find((p) => p.id === selected));
      // Sortie de la pile : wiki, tickets ou écartée ; « pending » garde le brouillon.
      await api("/api/review", {
        ...x,
        stakeholders: parties(x),
        status: { wiki: "approved", ticket: "approved" }[d.review] || d.review,
        wiki: d.review === "pending" ? !!x.wiki : d.review === "wiki" || d.review === "ticket",
        ticket: d.review === "pending" ? !!x.ticket : d.review === "ticket",
      });
      let play = () => {};
      if (d.review !== "pending") {
        const remaining = data.proposals.filter(
          (p) => p.source === x.source && p.status === "pending" && matches(p),
        );
        const i = remaining.findIndex((p) => p.id === x.id);
        selected = remaining[i + 1]?.id || remaining[i - 1]?.id || "";
        play = leaveCard();
      }
      drafts.delete(x.id);
      await load();
      play();
      toast(
        {
          wiki: "Carte publiée dans le wiki.",
          ticket: "Carte publiée dans le wiki, avec un ticket.",
          pending: "Brouillon enregistré.",
          rejected: "Carte écartée.",
        }[d.review],
      );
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
      case "edit":
        modal(
          "Modifier la proposition",
          editForm(current(data.proposals.find((p) => p.id === selected))) +
            '<div class="actions"><button class="primary" data-act="apply-edit">Appliquer</button></div>',
        );
        break;
      case "new-fiche":
        newFicheModal();
        break;
      case "create-fiche": {
        busy = true;
        const source = $("#fiche-source").value;
        const r = await api("/api/wiki/create", {
          ...revised(),
          ...readProps($("#dialog form.props")),
          comment: $("#fiche-comment").value,
          source: source ? { id: source } : undefined,
          quote: source ? $("#fiche-quote textarea").value.trim() : "",
          ticket: !!d.ticket,
        });
        await load();
        closeModal();
        entryModal(data.entries.find((x) => x.entry_id === r.entry).entry_id);
        toast(d.ticket ? "Fiche publiée dans le wiki, avec un ticket." : "Fiche publiée dans le wiki.");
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
          agent_tools: data.ticketDestination?.agentTools,
        });
        await load();
        toast("Destination enregistrée.");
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
    main();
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
        status: "pending",
        wiki: !!card.wiki,
        ticket: !!card.ticket,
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
// Mode arbitre : → carte suivante, ← carte précédente.
document.addEventListener("keydown", (e) => {
  if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
  if (view !== "review" || !deckId || busy || $("#dialog").open) return;
  if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  if (e.target.closest("input, textarea, select, [contenteditable]")) return;
  e.preventDefault();
  step(e.key === "ArrowRight" ? 1 : -1);
});
// Les sources envoyées par un agent et les résultats des vérifications
// apparaissent sans recharger la page. Pendant une saisie, seul le bloc de
// vérification de la carte affichée est mis à jour.
const liveFields = [
  "check_code", "code_status", "code_comment", "checked_at", "code_claim", "code_claim_until", "code_error",
  "ai_requested", "ai_review", "ai_at", "ai_claim", "ai_claim_until", "ai_error",
];
function signature(d) {
  const seen = d.project.runner_seen;
  return JSON.stringify([
    d.sources.map((s) => s.id),
    d.proposals.map((p) => [p.id, p.status, p.rev, p.code_status, p.code_error, checkState(p), aiState(p)]),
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
  const d = await api("/api/state");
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
    const shown = data.proposals.find((p) => p.id === selected);
    if (shown) {
      const code = $("#detail .code-check"),
        ai = $("#detail .ai-review");
      if (code) code.outerHTML = codeCheckInfo(current(shown));
      if (ai) ai.outerHTML = aiReviewInfo(current(shown));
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
      data?.tickets.some(exportInFlight) ||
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
