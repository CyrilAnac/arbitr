// Vues regroupées (maturité, livraison) et page Évolutions (par jalon).
import { included, maturities, takes, undecided, unspecified } from "/shared/model.js";
import { $, badge, chips, count, ficheRef, h, hasTicket, hero, icon, isEvolution, maturityClass, opts, parties, priorityRank, refTag } from "./base.js";
import { findBox, matches } from "./review.js";
import { data } from "./state.js";

// Vues regroupées : fiches du wiki (avec ou sans ticket) et cartes à trancher, en colonnes
// selon la maturité ou la livraison. Évolutions : fiches hors du périmètre
// facturé (et cartes à trancher en évolution), en colonnes selon le jalon.
export let boardSets = ["wiki", "ticket"],
  boardParty = "";
export const setBoardSets = (v) => (boardSets = v);
export const setBoardParty = (v) => (boardParty = v);
function boardCards(evolutions) {
  const cards = [];
  for (const e of data.entries.filter((x) => x.published && !x.archived_at && isEvolution(x) === evolutions)) {
    const kind = evolutions ? "evolution" : hasTicket(e) ? "ticket" : "wiki";
    if (evolutions || boardSets.includes(kind))
      cards.push({ ...e, kind, move: "wiki", key: e.entry_id, open: 'data-entry="' + h(e.entry_id) + '"' });
  }
  if (boardSets.includes("pending"))
    for (const p of data.proposals.filter((x) => x.status === "pending"))
      cards.push({ ...p, kind: "pending", move: "pending", key: p.id, open: 'data-jump="' + h(p.id) + '"' });
  return cards.filter(
    (c) => matches(c) && (!boardParty || parties(c).includes(boardParty)) && (c.kind !== "pending" || isEvolution(c) === evolutions),
  );
}
export function boardView(criterion) {
  const evolutions = criterion === "milestone";
  const cards = boardCards(evolutions).filter((c) => takes(c, criterion) && (criterion !== "delivery" || c.scope === included));
  const values = {
    maturity: maturities,
    delivery: [...new Set([...data.settings.deliveries, ...cards.map((c) => c.delivery)].filter((v) => v !== undecided)), undecided],
    milestone: [unspecified, ...new Set([...data.settings.milestones, ...cards.map((c) => c.milestone)].filter((v) => v !== unspecified))],
  }[criterion];
  const title = { maturity: "Par maturité", delivery: "Par livraison", milestone: "Évolutions" }[criterion];
  const sets = evolutions ? { pending: "À trancher" } : { wiki: "Fiches", ticket: "Fiches avec ticket", pending: "À trancher" };
  const kinds = {
    wiki: ["book", "Wiki"],
    ticket: ["link", "Wiki + ticket"],
    evolution: ["evolution", "Évolution"],
    pending: ["inbox", "À trancher"],
  };
  const byPriority = (a, b) => priorityRank(a.priority) - priorityRank(b.priority) || a.title.localeCompare(b.title, "fr");
  const all = [...new Set([...data.settings.stakeholders, ...cards.flatMap(parties)])];
  $("#main").innerHTML =
    hero(
      title,
      criterion === "delivery"
        ? count(cards.length, "carte incluse au périmètre", "cartes incluses au périmètre")
        : evolutions
          ? count(cards.length, "évolution", "évolutions") + ", hors du périmètre facturé"
          : count(cards.length, "carte", "cartes"),
      evolutions
        ? '<div class="hero-action"><button class="primary" data-act="new-fiche">' + icon("plus") + "Nouvelle évolution</button></div>"
        : "",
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
                chips(c, [criterion, ...(criterion === "delivery" || evolutions ? ["scope"] : [])]) +
                "</div>",
            )
            .join("") || '<p class="column-empty">—</p>') +
          "</div></section>"
        );
      })
      .join("") +
    "</div>";
}
