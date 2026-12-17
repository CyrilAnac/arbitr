// Arbitrage : piles de cartes par source, carte affichée, brouillons et décision.
import { categories, decided } from "/shared/model.js";
import { onAct, onAction } from "./actions.js";
import { agentButton, aiReviewInfo, aiState, checkState, codeCheckInfo, fixInfo } from "./agents.js";
import { $, badge, cardState, chips, count, ficheRef, ficheText, h, hero, icon, isEvolution, isReflection, parties, propsEditor, refTag, rich, statuses, tagsOf } from "./base.js";
import { commentThread, entryComments } from "./comments.js";
import { api, drafts, isNew, load, main, newBadge, openDeck, sourceName, toast } from "./core.js";
import { closeModal, modal } from "./dialog.js";
import { poll } from "./refresh.js";
import { editForm, revised } from "./sheet.js";
import { category, data, deckId, project, search, selected, setBusy, setDeckId, setSelected, setStatus, status } from "./state.js";

// Cartes de l'arbitrage : à trancher, écartées par un humain, ou validées par
// une décision. Pas les versions d'une fiche reçues par git, modifiées
// directement ou créées dans le wiki, ni une retouche du dépôt annulée seule.
function arbitrationCards() {
  const decided = new Set(data.revisions.filter((r) => r.origin === "arbitrage").map((r) => r.proposal));
  return data.proposals.filter((p) =>
    p.status === "approved" ? decided.has(p.id) : p.status !== "rejected" || p.origin !== "repo-cancelled",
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
export function findBox(label) {
  return (
    '<label class="search">' +
    icon("search") +
    '<input id="search" aria-keyshortcuts="/" aria-label="' +
    label +
    '" placeholder="' +
    label +
    '" value="' +
    h(search) +
    '"></label>'
  );
}
export function matches(r) {
  return (
    (!category || r.category === category) &&
    (!search ||
      (ficheRef(r) + " " + r.title + " " + r.body + " " + r.category + " " + parties(r).join(" ") + " " + tagsOf(r).join(" ") + " " + sourceName(r.source))
        .toLocaleLowerCase("fr")
        .includes(search.toLocaleLowerCase("fr")))
  );
}
function deckLibrary() {
  const bySource = new Map();
  for (const card of arbitrationCards()) {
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
      arbitrationScore(arbitrationCards()),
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
// Sous-piles : une pile se regroupe par type ou par tag (choix gardé dans le
// navigateur). Une carte à plusieurs tags est dans la sous-pile de chacun.
const groupings = { "": "Sans regroupement", category: "Par type", tag: "Par tag" };
const groupingKey = () => "arbitr-group:" + project;
export function grouping() {
  const g = localStorage.getItem(groupingKey());
  return g && g in groupings ? g : "";
}
export function setGrouping(g) {
  if (g) localStorage.setItem(groupingKey(), g);
  else localStorage.removeItem(groupingKey());
}
const partKey = () => "arbitr-part:" + project + ":" + deckId + ":" + grouping();
// Sous-piles des cartes, dans l'ordre des types ou des tags, « Sans tag » en dernier.
function deckParts(list, mode) {
  const parts = new Map();
  for (const p of list)
    for (const k of mode === "category" ? [p.category] : tagsOf(p).length ? tagsOf(p) : [""])
      parts.set(k, [...(parts.get(k) || []), p]);
  const rank = mode === "category" ? (k) => categories.indexOf(k) : (k) => (k ? 0 : 1);
  return [...parts].sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b, "fr"));
}
const partName = (k) => (grouping() === "tag" && !k ? "Sans tag" : k);
// Cartes du paquet ouvert, filtrées par onglet et recherche, puis celles de la
// sous-pile ouverte : celle de la carte choisie, sinon la dernière ouverte,
// sinon la première qui a des cartes.
function deckItems() {
  const cards = arbitrationCards().filter((p) => p.source === deckId);
  const shown = cards.filter((p) => cardState(p) === status && matches(p));
  const mode = grouping();
  if (!mode) return { cards, items: shown, parts: [], part: null };
  const parts = deckParts(shown, mode);
  let part = sessionStorage.getItem(partKey());
  const holding = parts.filter(([, list]) => list.some((x) => x.id === selected));
  if (holding.length && !holding.some(([k]) => k === part)) part = holding[0][0];
  if (!parts.some(([k]) => k === part)) part = parts[0]?.[0] ?? null;
  if (part !== null) sessionStorage.setItem(partKey(), part);
  return { cards, items: parts.find(([k]) => k === part)?.[1] || [], parts, part };
}
function partBar(parts, part) {
  if (!parts.length) return "";
  const tag = grouping() === "tag";
  return (
    '<nav class="subdecks" aria-label="Sous-piles">' +
    parts
      .map(
        ([k, list]) =>
          '<button class="subdeck' +
          (k === part ? ' on" aria-current="true' : "") +
          '" data-deck-part="' +
          h(k) +
          '">' +
          (tag && k ? icon("tag", "mini") : "") +
          "<span>" +
          h(partName(k)) +
          '</span><span class="count">' +
          list.length +
          "</span></button>",
      )
      .join("") +
    "</nav>"
  );
}
function groupingSelect() {
  return (
    '<select id="deck-group" aria-label="Regrouper">' +
    Object.entries(groupings)
      .map(([k, v]) => '<option value="' + k + '"' + (k === grouping() ? " selected" : "") + ">" + v + "</option>")
      .join("") +
    "</select>"
  );
}
export function reviewView() {
  const source = data.sources.find((s) => s.id === deckId);
  if (!source) {
    if (deckId) {
      setDeckId("");
      history.replaceState(null, "", "#review");
    }
    deckLibrary();
    return;
  }
  const { cards, items, parts, part } = deckItems();
  const bulk = bulkButtons(items);
  const placeKey = "arbitr-card:" + project + ":" + deckId;
  if (!items.some((x) => x.id === selected)) {
    const remembered = sessionStorage.getItem(placeKey);
    setSelected(items.find((x) => x.id === remembered)?.id || items[0]?.id || "");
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
    '</div><div class="actions">' +
    groupingSelect() +
    bulkToggle(bulk) +
    findBox("Rechercher un point") +
    "</div></div>" +
    partBar(parts, part) +
    bulkSection(bulk) +
    '<div class="stack-zone"><div class="stack" data-under="' +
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
export function leaveCard() {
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
export function step(dir) {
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
  setSelected(target.id);
  main();
  if (play) play();
  else returnCard();
}
export function current(x) {
  return { ...x, ...drafts.get(x.id) };
}
export function excerpt(x) {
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
    "</strong></p>" +
    rich(old.body) +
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
    "</h2>" +
    ficheText(x, "summary") +
    comparison(x) +
    excerpt(x) +
    (x.status !== "rejected" ? codeCheckInfo(x) + aiReviewInfo(x) : "") +
    (pending ? fixInfo(x) : "") +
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
// Espace d'une carte ou d'une fiche : en réflexion, évolution (hors du
// périmètre facturé) ou wiki.
const spaceOf = (x) => (isReflection(x) ? "reflection" : isEvolution(x) ? "evolution" : "wiki");
const entering = {
  reflection: ["idea", " retourne en réflexion."],
  evolution: ["evolution", " rejoint les évolutions, hors du périmètre facturé."],
  wiki: ["book", " entre dans le wiki."],
};
// Sorties d'une carte : la carte en réflexion rejoint les fiches en réflexion,
// l'évolution les évolutions, la carte décidée ou implémentée et incluse le
// wiki. Une mise à jour qui change d'espace le dit.
export function reviewFoot(x) {
  const space = spaceOf(x),
    reflecting = space === "reflection",
    target = x.target && data.entries.find((e) => e.entry_id === x.target && e.published),
    withTicket = x.maturity === decided && !!data.ticketDestination;
  const move =
    target && spaceOf(target) !== space
      ? '<p class="exit-note">' +
        icon(entering[space][0], "mini") +
        h(ficheRef(target) || target.title) +
        entering[space][1] +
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
      : space === "evolution"
        ? '<button class="primary push" data-review="wiki" aria-keyshortcuts="W">' + icon("evolution") + "Évolution</button>"
      : // Un ticket part d'une fiche « Décidé » incluse au périmètre, vers la destination du projet.
        (withTicket
          ? '<button class="outline push" data-review="ticket" aria-keyshortcuts="T">' + icon("link") + "Wiki + ticket</button>"
          : "") +
        '<button class="primary' +
        (withTicket ? "" : " push") +
        '" data-review="wiki" aria-keyshortcuts="W">' +
        icon("book") +
        "Wiki</button>") +
    "</div>"
  );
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
    // Carte suivante de la sous-pile ; la sous-pile vidée, la suivante qui a des cartes.
    const remaining = deckItems().items.filter((p) => p.status === "pending");
    const i = remaining.findIndex((p) => p.id === x.id);
    setSelected(remaining[i + 1]?.id || remaining[i - 1]?.id || "");
    play = leaveCard();
  }
  drafts.delete(x.id);
  lastDecision = kind === "pending" ? lastDecision : x.id;
  await load();
  play();
  toast(
    {
      wiki: isReflection(x)
        ? "Carte rangée en réflexion."
        : isEvolution(x)
          ? "Carte rangée dans les évolutions."
          : "Carte publiée dans le wiki.",
      ticket: "Carte publiée dans le wiki ; création du ticket demandée.",
      pending: "Brouillon enregistré.",
      rejected: "Carte écartée.",
    }[kind],
    kind === "pending" ? "" : '<button class="toast-action" data-act="undo-review" aria-keyshortcuts="Z">Annuler</button>',
  );
  if (kind === "ticket") poll(1500);
}
// Dernière carte tranchée seule : sa décision s'annule (Z, ou le bouton du
// message) tant que rien n'a changé depuis ; la carte revient dans sa pile.
let lastDecision = "";
export const canUndo = () => !!lastDecision;
export async function undoDecision() {
  const id = lastDecision;
  if (!id) return;
  lastDecision = "";
  await api("/api/review/undo", { id });
  await load();
  const x = data.proposals.find((p) => p.id === id);
  if (x) {
    openDeck(x.source, x);
    returnCard();
  }
  toast("Décision annulée : la carte est de nouveau à trancher.");
}
// Actions groupées : sur les cartes affichées de la pile (onglet, sous-pile, recherche
// comprise). Vérification du code et commentaire IA : cartes sans résultat à
// jour (aucun, en échec, ou fait sur une révision antérieure de la fiche) ni
// demande en cours ; valider et écarter : onglet À trancher, brouillons compris.
const toRedo = (state, rev) => state === "none" || state === "failed" || (state === "done" && !!rev);
const bulkKinds = {
  check: {
    label: "Tout vérifier dans le code",
    icon: "code",
    agent: true,
    takes: (p) =>
      !p.archived_at &&
      (p.status === "pending" || (p.status === "approved" && p.maturity !== "Réflexion" && p.scope !== "Évolution")) &&
      toRedo(checkState(p), p.code_rev),
    done: ["vérification du code demandée", "vérifications du code demandées"],
    left: "vérification à jour, en cours, fiche en réflexion ou évolution",
    confirm: "Vérifier",
  },
  ai: {
    label: "Tout commenter par IA",
    icon: "spark",
    agent: true,
    takes: (p) => (p.status === "pending" || p.status === "approved") && toRedo(aiState(p), p.ai_rev),
    done: ["commentaire IA demandé", "commentaires IA demandés"],
    left: "commentaire à jour ou en cours",
    confirm: "Commenter",
  },
  rejected: {
    label: "Tout écarter",
    icon: "close",
    takes: (p) => p.status === "pending",
    confirm: "Écarter",
  },
  wiki: {
    label: "Tout valider",
    icon: "book",
    primary: true,
    takes: (p) => p.status === "pending",
    confirm: "Valider",
  },
};
const bulkCards = (kind) => deckItems().items.filter(bulkKinds[kind].takes);
// Actions possibles sur les cartes affichées, repliées par défaut : le bouton
// de la barre les déplie (pour la session, d'une pile à l'autre).
let bulkOpen = false;
function bulkButtons(items) {
  if (items.length < 2) return [];
  return Object.entries(bulkKinds)
    .map(([kind, k]) => [kind, k, items.filter(k.takes).length])
    .filter(([, , n]) => n)
    .map(
      ([kind, k, n]) =>
        '<button class="outline" data-bulk="' +
        kind +
        '"' +
        (k.agent ? agentButton() : "") +
        ">" +
        icon(k.icon) +
        h(k.label) +
        ' <span class="count">' +
        n +
        "</span></button>",
    );
}
function bulkToggle(buttons) {
  if (!buttons.length) return "";
  return (
    '<button class="outline bulk-toggle" data-act="bulk-toggle" aria-expanded="' +
    bulkOpen +
    '" aria-controls="bulk-panel">Actions groupées' +
    icon("chev", "mini") +
    "</button>"
  );
}
function bulkSection(buttons) {
  if (!buttons.length || !bulkOpen) return "";
  return '<section class="bulk-panel" id="bulk-panel" aria-label="Actions groupées"><div class="bulk-actions">' + buttons.join("") + "</div></section>";
}
function bulkModal(kind) {
  const k = bulkKinds[kind];
  const cards = bulkCards(kind).map(current);
  const left = deckItems().items.length - cards.length;
  const reflecting = cards.filter(isReflection).length,
    evolving = cards.filter(isEvolution).length,
    updates = cards.filter((x) => x.target).length;
  const lines =
    kind === "wiki"
      ? [
          reflecting + evolving < cards.length &&
            count(cards.length - reflecting - evolving, "carte publiée dans le wiki", "cartes publiées dans le wiki"),
          reflecting && count(reflecting, "carte rangée en réflexion", "cartes rangées en réflexion"),
          evolving && count(evolving, "carte rangée dans les évolutions", "cartes rangées dans les évolutions"),
          updates && count(updates, "mise à jour de fiche", "mises à jour de fiches"),
        ]
      : kind === "rejected"
        ? [count(cards.length, "carte écartée", "cartes écartées")]
        : [count(cards.length, ...k.done), left && count(left, "carte laissée", "cartes laissées") + " : " + k.left];
  modal(
    k.label,
    '<ul class="bulk-summary">' +
      lines
        .filter(Boolean)
        .map((l) => "<li>" + h(l) + "</li>")
        .join("") +
      "</ul>" +
      (search ? '<p class="meta">Recherche : « ' + h(search) + " »</p>" : "") +
      '<div class="actions"><button class="' +
      (k.primary ? "primary" : "button") +
      '" data-bulk-confirm="' +
      kind +
      '">' +
      icon(k.icon) +
      k.confirm +
      " " +
      count(cards.length, "carte", "cartes").toLocaleLowerCase("fr") +
      "</button></div>",
  );
}
const leftNote = (r) =>
  r.skipped.length ? " · " + count(r.skipped.length, "carte laissée", "cartes laissées") + " : " + r.skipped[0].reason : "";
async function bulkReview(kind) {
  const cards = bulkCards(kind).map((p) => {
    const x = current(p);
    return { ...x, stakeholders: parties(x), tags: tagsOf(x) };
  });
  const r = await api("/api/review/batch", { outcome: kind, cards });
  lastDecision = "";
  for (const x of cards) if (!r.skipped.some((k) => k.id === x.id)) drafts.delete(x.id);
  closeModal();
  setSelected("");
  await load();
  toast(
    (kind === "wiki" ? count(r.done, "carte validée", "cartes validées") : count(r.done, "carte écartée", "cartes écartées")) +
      leftNote(r) +
      ".",
  );
}
// Vérifications du code ou commentaires IA demandés au runner.
async function bulkRequest(kind) {
  const ids = bulkCards(kind).map((p) => p.id);
  const r = await api(kind === "check" ? "/api/checks/batch" : "/api/ai/batch", { ids });
  closeModal();
  await load();
  toast(count(r.done, ...bulkKinds[kind].done) + leftNote(r) + ".");
  poll(1500);
}
export function changeDraft(key, value) {
  drafts.set(selected, { ...drafts.get(selected), [key]: value });
}
// Contenu de la carte affichée à modifier ; over : valeurs proposées (correction IA).
export function editModal(over = {}) {
  modal(
    "Modifier la proposition",
    editForm({ ...current(data.proposals.find((p) => p.id === selected)), ...over }) +
      '<div class="actions"><button class="primary" data-act="apply-edit">Appliquer</button></div>',
  );
}
// Actions des boutons.
onAction({
  deck: async (d) => {
    openDeck(d.deck);
  },
  status: async (d) => {
    setStatus(d.status);
    setSelected("");
    main();
  },
  deckPart: async (d) => {
    sessionStorage.setItem(partKey(), d.deckPart);
    setSelected("");
    main();
  },
  step: async (d) => {
    step(Number(d.step));
  },
  jump: async (d) => {
    const x = data.proposals.find((r) => r.id === d.jump);
    closeModal();
    openDeck(x.source, x);
  },
  bulk: async (d) => {
    bulkModal(d.bulk);
  },
  bulkConfirm: async (d, t) => {
    setBusy(true);
    t.disabled = true;
    await (d.bulkConfirm === "check" || d.bulkConfirm === "ai" ? bulkRequest : bulkReview)(d.bulkConfirm);
  },
  review: async (d, t) => {
    setBusy(true);
    t.disabled = true;
    await reviewCard(d.review);
  },
});
onAct({
  "undo-review": async () => {
    await undoDecision();
  },
  "bulk-toggle": async () => {
    bulkOpen = !bulkOpen;
    main();
  },
  edit: async () => {
    editModal();
  },
  "apply-edit": async () => {
    const ed = revised();
    drafts.set(selected, { ...drafts.get(selected), ...ed });
    closeModal();
    main();
  },
});
