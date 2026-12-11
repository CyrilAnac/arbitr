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
const versions = ["À définir", "V1", "V1.1", "V2"],
  scopes = ["À préciser", "Inclus", "Hors devis"];
const views = {
  review: ["Arbitrage", "inbox"],
  wiki: ["Wiki du projet", "book"],
  tickets: ["Tickets à exporter", "link"],
  checks: ["Vérifications du code", "code"],
  sources: ["Sources", "source"],
};
const statuses = {
  pending: "À trancher",
  approved: "Validées",
  rejected: "Écartées",
};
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
const brand = '<img src="/arbitre.svg" alt="" width="50" height="50">',
  // Logo : le sifflet redressé tient lieu de « b ».
  wordmark =
    '<span class="wordmark" role="img" aria-label="arbitr">ar<svg class="wordmark-b" viewBox="22 -49 30 42" aria-hidden="true"><path transform="matrix(0 -1 1 0 0 0)" fill="currentColor" fill-rule="evenodd" d="M22 22h12v5h5v-5h10v11H43l-9 12a15 15 0 1 1-12-23Zm0 10a5 5 0 1 0 0 10 5 5 0 0 0 0-10Z"/></svg>itr</span>';
// Reprend les préférences enregistrées sous l’ancien nom du projet (aval).
for (const key of Object.keys(localStorage))
  if (key.startsWith("aval-")) {
    const renamed = "arbitr-" + key.slice(5);
    if (localStorage.getItem(renamed) == null)
      localStorage.setItem(renamed, localStorage.getItem(key));
    localStorage.removeItem(key);
  }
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
    throw Error(
      "Connexion à arbitr interrompue. Vérifie que le serveur est lancé, puis réessaie.",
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
  let d;
  try {
    d = await api("/api/state?project=" + encodeURIComponent(project));
  } catch (e) {
    if (e.status === 404 && project) {
      project = "";
      return load();
    }
    throw e;
  }
  if (seq !== epoch) return;
  project = d.project;
  data = d;
  render();
}
function toast(msg) {
  $("#toast").textContent = msg;
  clearTimeout(timer);
  timer = setTimeout(() => ($("#toast").textContent = ""), 3500);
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
  status = preferred?.status || "pending";
  go("review", id);
}
function sourceName(id) {
  return data.sources.find((s) => s.id === id)?.title || "Source";
}
const projectName = () =>
  data.projects.find((p) => p.id === project)?.name || "Projet";
function nav(k) {
  return (
    '<button class="nav ' +
    (view === k ? "active" : "") +
    '" data-view="' +
    k +
    '">' +
    icon(views[k][1]) +
    views[k][0] +
    (k === "review"
      ? '<span class="push n">' +
        data.proposals.filter((x) => x.status === "pending").length +
        "</span>"
      : "") +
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
    ["review", "wiki", "tickets", "checks", "sources"].map(nav).join("");
  $("#top").innerHTML =
    '<div class="crumb"><button class="mobile-menu" data-act="menu" aria-label="Menu arbitr">' +
    brand +
    icon("menu") +
    '</button><span class="space">' +
    h(projectName()) +
    '</span><span class="sep">/</span><b>' +
    views[view][0] +
    "</b></div>";
  main();
}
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
      (r.title + " " + r.body + " " + r.category + " " + sourceName(r.source))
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
}
function deckLibrary() {
  const bySource = new Map();
  for (const card of data.proposals) {
    if (!bySource.has(card.source)) bySource.set(card.source, []);
    bySource.get(card.source).push(card);
  }
  const sources = data.sources.filter((s) =>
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
    const action = !total
      ? "Ouvrir"
      : !pending
        ? "Consulter"
        : done
          ? "Reprendre"
          : "Commencer";
    return `<button class="deck-cover" data-deck="${h(source.id)}"><span class="deck-face">
      <span class="deck-band">${icon("layers")}${isNew(source.id) ? newBadge : ""}<span>${total} carte${total > 1 ? "s" : ""}</span></span>
      <span class="deck-content"><strong>${h(source.title)}</strong><small>Importé le ${h(dateFormat.format(new Date(source.created)))}</small></span>
      <span class="deck-bottom"><span class="deck-count">${done} / ${total} arbitrées</span><span class="deck-action">${action}</span></span></span></button>`;
  }
  $("#main").innerHTML =
    hero(
      "Salle d’arbitrage",
      "Ouvre le paquet d’une source pour arbitrer ses cartes.",
      arbitrationScore(data.proposals),
    ) +
    '<div class="toolbar"><h2 class="section-title deck-heading">Paquets de sources <span class="count">' +
    data.sources.length +
    "</span></h2>" +
    findBox("Rechercher une source") +
    "</div>" +
    (sources.length
      ? '<div class="deck-grid">' + sources.map(cover).join("") + "</div>"
      : '<p class="empty">' +
        (search
          ? "Aucune source pour cette recherche."
          : "Importe ta première source pour ouvrir son paquet de cartes.") +
        "</p>");
}
// Cartes du paquet ouvert, filtrées par onglet et recherche.
function deckItems() {
  const cards = data.proposals.filter((p) => p.source === deckId);
  return { cards, items: cards.filter((p) => p.status === status && matches(p)) };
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
      ? '<div class="empty"><h2>Paquet arbitré</h2><p>Toutes les cartes de cette source ont été traitées.</p><button class="outline" data-view="review">Tous les paquets</button></div>'
      : '<p class="empty">Aucune carte dans cette sélection.</p>';
  $("#main").innerHTML =
    '<div class="deck-bar"><button class="outline" data-view="review">' +
    icon("layers") +
    'Tous les paquets</button><h1>' +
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
          cards.filter((x) => x.status === k).length +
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
    '</p><p class="meta">' +
    h(old.category) +
    " · " +
    h(old.version) +
    " · " +
    h(old.scope) +
    "</p></div>"
  );
}
function detail(original, n, total) {
  const x = current(original),
    pending = x.status === "pending";
  return (
    '<div class="detail-head"><span class="row"><i class="pending-mark"></i>' +
    { pending: "Arbitrage en cours", approved: "Validée", rejected: "Écartée" }[
      x.status
    ] +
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
      ? '<div class="form-grid">' +
        select("version", "Version cible", versions, x.version) +
        select("scope", "Périmètre du devis", scopes, x.scope) +
        '</div><div class="label">Destination</div><div class="destinations">' +
        [
          ["wiki", "book", "Wiki du projet"],
          ["ticket", "link", "Préparer un ticket"],
        ]
          .map(
            ([k, symbol, label]) =>
              '<label><input name="' +
              k +
              '" type="checkbox" ' +
              (x[k] ? "checked" : "") +
              ">" +
              icon(symbol, "mini") +
              label +
              "</label>",
          )
          .join("") +
        '</div><label class="field"><span>Note d’arbitrage</span><textarea name="comment" rows="2" placeholder="Ajouter une précision…">' +
        h(x.comment) +
        "</textarea></label>"
      : '<div class="meta">' +
        h(x.version) +
        " · " +
        h(x.scope) +
        (x.status === "approved"
          ? " · " +
            [
              x.wiki ? "Wiki" : "",
              x.ticket ? "Ticket" : "",
            ]
              .filter(Boolean)
              .join(" + ")
          : "") +
        "</div>" +
        (x.comment
          ? '<p class="section-title">Commentaire</p><p>' +
            h(x.comment) +
            "</p>"
          : "")) +
    "</div>" +
    (pending
      ? '<div class="detail-foot"><button class="button" data-review="rejected">' +
        icon("close") +
        'Écarter</button><button class="outline" data-review="pending" title="Enregistrer le brouillon">' +
        icon("save") +
        'Enregistrer</button><button class="primary" data-review="approved">' +
        icon("check") +
        "Valider</button></div>"
      : "")
  );
}
function wikiView() {
  const entries = data.entries.filter((x) => x.published && matches(x));
  $("#main").innerHTML =
    hero(
      "Wiki du projet",
      "Retrouve les connaissances validées et les extraits qui les justifient.",
    ) +
    '<div class="toolbar"><div class="actions">' +
    findBox("Rechercher une fiche") +
    '<select id="category" aria-label="Catégorie"><option value="">Toutes les catégories</option>' +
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
          '</p><div class="meta">' +
          h(x.version) +
          " · " +
          h(x.scope) +
          "</div></button>",
      )
      .join("") || '<p class="empty">Aucune fiche pour cette sélection.</p>') +
    "</div>";
}
const runnerOnline = () => {
  const seen = data.projects.find((p) => p.id === project)?.runner_seen;
  return !!seen && Date.now() - Date.parse(seen) < 30000;
};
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
    '">' +
    icon("history") +
    "Relancer</button>";
  if (state === "none")
    return (
      '<div class="code-check"><button class="outline" data-request-check="' +
      h(card.id) +
      '">' +
      icon("code") +
      "Vérifier dans le code</button></div>"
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
    head(
      state === "running"
        ? "En cours"
        : runnerOnline()
          ? "En attente"
          : "Aucun runner connecté",
    ) +
    '<div class="check-progress' +
    (state === "running" ? " on" : "") +
    '"></div></div>'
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
    '">' +
    icon(label === "Relancer" ? "history" : "spark") +
    label +
    "</button>";
  if (state === "none")
    return '<div class="excerpt ai-review">' + head("") + button("Générer") + "</div>";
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
      head(
        state === "running" ? "En cours" : runnerOnline() ? "En attente" : "Aucun runner connecté",
      ) +
      '<div class="check-progress' +
      (state === "running" ? " on" : "") +
      '"></div></div>'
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
      "Compare les cartes sélectionnées à l’implémentation du projet avec ton agent.",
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
                      (checkState(c) === "running" ? "En cours" : "En attente") +
                      "</span>") +
                '<span class="meta">' +
                icon("source", "mini") +
                h(sourceName(c.source)) +
                "</span></button>",
            )
            .join("") ||
            '<p class="empty">' +
              (i
                ? "Les constats de l’agent apparaîtront ici."
                : "Aucune vérification en attente.") +
              "</p>") +
          "</div>",
      )
      .join("");
}
function ticketsView() {
  const sections = [
    ["ready", "Prêts à exporter"],
    ["claimed", "Exports réservés"],
    ["legacy", "Anciens tickets à vérifier"],
    ["exported", "Exportés"],
  ];
  const dest = data.ticketDestination;
  $("#main").innerHTML =
    hero(
      "Tickets à exporter",
      dest ? h(dest.tool) + " · " + h(dest.target) : "Destination non configurée",
    ) +
    (dest?.instructions
      ? '<p class="destination-note">' + h(dest.instructions) + "</p>"
      : "") +

    sections
      .map(([state, title]) => {
        const list = data.tickets.filter((t) => ticketSection(t) === state);
        if (!list.length && state !== "ready") return "";
        const batch = list.filter((t) => ["ready", "failed"].includes(ticketState(t)));
        return (
          '<h2 class="section-title">' +
          title +
          ' <span class="count">' +
          list.length +
          "</span>" +
          (state === "ready" && dest && batch.length > 1
            ? '<button class="outline section-action" data-export-all>' +
              icon("link") +
              "Tout exporter</button>"
            : "") +
          '</h2><div class="cards">' +
          (list
            .map(
              (t) =>
                '<article class="tile">' +
                badge(t.category) +
                "<h3>" +
                h(t.title) +
                "</h3><p>" +
                h(t.body) +
                '</p><div class="meta">' +
                h(t.version) +
                " · " +
                h(t.scope) +
                "</div>" +
                ticketAction(t) +
                "</article>",
            )
            .join("") ||
            '<p class="empty">Aucun ticket prêt.</p>') +
          "</div>"
        );
      })
      .join("");
}
// Export lancé depuis l'interface : en attente, en cours ou en échec.
function ticketState(t) {
  if (t.status === "exported" || t.status === "legacy") return t.status;
  if (t.export_error) return "failed";
  if (t.export_requested) return t.status === "claimed" ? "running" : "queued";
  return t.status;
}
const ticketSection = (t) =>
  ["queued", "running", "failed"].includes(ticketState(t)) ? "ready" : t.status;
const exportInFlight = (t) => ["queued", "running"].includes(ticketState(t));
function ticketAction(t) {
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
    (data.ticketDestination ? "" : " disabled") +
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
        : runnerOnline()
          ? "En attente"
          : "Aucun runner connecté") +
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
  if (t.status === "legacy")
    return (
      "<p>Ancien état : " +
      h(t.legacy_state) +
      '</p><button class="outline" data-legacy="' +
      h(t.id) +
      '">Rapprocher ou exporter</button>'
    );
  if (t.status === "claimed" && !sessionStorage.getItem("ticket:" + t.id))
    return '<div class="meta">Réservé pour un export en cours</div>';
  return (
    '<div class="meta ticket-actions">' +
    (t.status === "ready" ? exportButton("Exporter") : "") +
    manual +
    "</div>"
  );
}
function ticketText(t) {
  return [
    t.title,
    "",
    t.body,
    "",
    t.category + " · " + t.version + " · " + t.scope,
    t.comment ? "Commentaire : " + t.comment : "",
    "Source : " + t.source_title + (t.source_url ? " — " + t.source_url : ""),
    "« " + t.quote + " »",
    "Arbitr:" + t.id,
  ]
    .filter((x) => x !== "")
    .join("\n\n");
}
async function manualExport(id, legacy = false) {
  const t = data.tickets.find((x) => x.id === id);
  const key = sessionStorage.getItem("ticket:" + id) || crypto.randomUUID();
  await api(legacy ? "/api/tickets/reconcile" : "/api/tickets/claim", {
    project,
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
function sourcesView() {
  const tiles = (list) =>
    list
      .map(
        (s) =>
          '<button class="tile" data-source="' +
          h(s.id) +
          '">' +
          icon(s.key_document ? "key" : "source") +
          (isNew(s.id) ? newBadge : "") +
          "<h3>" +
          h(s.title) +
          "</h3><p>" +
          new Date(s.created).toLocaleDateString("fr-FR") +
          " · " +
          data.proposals.filter((x) => x.source === s.id).length +
          " proposition(s)</p></button>",
      )
      .join("");
  const keys = data.sources.filter((s) => s.key_document);
  const others = data.sources.filter((s) => !s.key_document);
  $("#main").innerHTML =
    hero(
      "Sources",
      data.sources.length +
        " source" +
        (data.sources.length > 1 ? "s" : "") +
        (keys.length ? " · " + keys.length + " document" + (keys.length > 1 ? "s" : "") + " clé" + (keys.length > 1 ? "s" : "") : ""),
    ) +
    (keys.length
      ? '<h2 class="section-title">Documents clés <span class="count">' +
        keys.length +
        '</span></h2><div class="cards">' +
        tiles(keys) +
        "</div>"
      : "") +
    '<h2 class="section-title">Transcriptions <span class="count">' +
    others.length +
    '</span></h2><div class="cards">' +
    (tiles(others) || '<p class="empty">Aucune source.</p>') +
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
function warn(e) {
  if ($("#dialog").open && $("#err")) $("#err").textContent = e.message;
  else toast(e.message);
}
async function sourceModal(id) {
  const s = await api(
    "/api/source?project=" +
      encodeURIComponent(project) +
      "&id=" +
      encodeURIComponent(id),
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
            statuses[x.status] +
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
    select("edit-category", "Catégorie", Object.keys(cats), x.category)
  );
}
function revised() {
  const title = $("#edit-title").value.trim(),
    body = $("#edit-body").value.trim();
  if (!title || !body) throw Error("Renseigne le titre et le contenu.");
  return { title, body, category: $('[name="edit-category"]').value };
}
function entryModal(id) {
  const x = data.entries.find((r) => r.entry_id === id);
  modal(
    h(x.title),
    badge(x.category) +
      '<p class="section-title">' +
      h(x.body) +
      "</p>" +
      excerpt(x) +
      "<p>" +
      h(x.version) +
      " · " +
      h(x.scope) +
      "</p>" +
      (x.comment
        ? '<div class="label">Note d’arbitrage</div><p>' + h(x.comment) + "</p>"
        : "") +
      codeCheckInfo(x) +
      '<div class="label">Révision ' +
      x.entry_rev +
      '</div><div class="actions"><button class="outline" data-revise="' +
      h(id) +
      '">' +
      icon("edit") +
      "Proposer une mise à jour</button></div>",
  );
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
  if (t.closest("#detail") && t.name)
    changeDraft(t.name, t.type === "checkbox" ? t.checked : t.value);
});
document.addEventListener("change", async (e) => {
  const t = e.target;
  try {
    if (t.id === "category") {
      category = t.value;
      main();
    }
  } catch (err) {
    warn(err);
  }
});
document.addEventListener("click", async (e) => {
  const t = e.target.closest("button"),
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
    if (d.legacy) {
      modal(
        "Rapprocher l’ancien ticket",
        '<p>Vérifie si ce point existe déjà dans ton outil. Tu pourras enregistrer sa référence ou créer un ticket.</p><button class="primary" data-resolve="' +
          h(d.legacy) +
          '">Préparer le rapprochement</button>',
      );
      return;
    }
    if (d.resolve) {
      busy = true;
      await manualExport(d.resolve, true);
      return;
    }
    if (d.ticket) {
      busy = true;
      await manualExport(d.ticket);
      return;
    }
    if (d.confirm) {
      busy = true;
      await api("/api/tickets/confirm", {
        project,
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
      const r = await api("/api/tickets/export", { project, ids });
      await load();
      toast(r.queued > 1 ? r.queued + " exports demandés." : "Export demandé.");
      poll(1500);
      return;
    }
    if (d.requestAi) {
      busy = true;
      await api("/api/ai/request", { project, id: d.requestAi });
      await load();
      poll(1500);
      return;
    }
    if (d.keyDocument !== undefined) {
      busy = true;
      const on = d.keyDocument !== "1";
      await api("/api/sources/key", { project, source: d.keySource, key_document: on });
      await load();
      await sourceModal(d.keySource);
      toast(on ? "Document clé." : "Document clé retiré.");
      return;
    }
    if (d.requestCheck) {
      busy = true;
      const modalOpen = $("#dialog").open;
      await api("/api/checks/request", { project, id: d.requestCheck });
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
        s = await api("/api/source?project=" + project + "&id=" + x.source);
      const r = await api("/api/import", {
        project,
        source: { title: s.title, transcript: s.transcript, url: s.url },
        points: [
          {
            ...ed,
            quote: x.quote,
            version: x.version,
            scope: x.scope,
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
    if (d.review) {
      busy = true;
      t.disabled = true;
      const x = current(data.proposals.find((p) => p.id === selected));
      await api("/api/review", {
        ...x,
        project,
        status: d.review,
        wiki: !!x.wiki,
        ticket: !!x.ticket,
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
          approved: "Proposition validée.",
          pending: "Brouillon enregistré.",
          rejected: "Proposition écartée.",
        }[d.review],
      );
      return;
    }
    switch (d.act) {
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
const codeFields = ["check_code", "code_status", "code_comment", "checked_at", "code_claim", "code_claim_until", "code_error"];
function signature(d) {
  const seen = d.projects.find((p) => p.id === project)?.runner_seen;
  return JSON.stringify([
    d.sources.map((s) => s.id),
    d.proposals.map((p) => [p.id, p.status, p.rev, p.code_status, p.code_error, checkState(p), aiState(p)]),
    d.sources.map((s) => s.key_document),
    d.tickets.map((t) => [t.id, t.status, t.external_ref, ticketState(t)]),
    d.ticketDestination,
    d.entries.map((e) => [e.entry_id, e.entry_rev, e.published, e.id]),
    !!seen && Date.now() - Date.parse(seen) < 30000,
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
  const d = await api("/api/state?project=" + encodeURIComponent(project));
  if (seq !== epoch || busy) return;
  if (signature(d) === old) {
    data.projects = d.projects;
    return;
  }
  const typing =
    $("#dialog").open || document.activeElement?.closest("input, textarea, select");
  if (typing) {
    const byId = new Map(d.proposals.map((p) => [p.id, p]));
    for (const p of data.proposals)
      if (byId.has(p.id))
        for (const k of codeFields) p[k] = byId.get(p.id)[k];
    data.projects = d.projects;
    const block = $("#detail .code-check"),
      shown = data.proposals.find((p) => p.id === selected);
    if (block && shown) block.outerHTML = codeCheckInfo(current(shown));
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
      data?.tickets.some(exportInFlight)
        ? 2500
        : 8000),
  );
}
poll();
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
