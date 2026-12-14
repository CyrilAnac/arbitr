// Vues regroupées (maturité, périmètre, livraison).
import { maturities, scopes, takes, undecided } from "/shared/model.js";
import { $, badge, chips, count, ficheRef, h, hasTicket, hero, icon, maturityClass, opts, parties, priorityRank, refTag } from "./base.js";
import { findBox, matches } from "./review.js";
import { data } from "./state.js";

// Vues regroupées : fiches du wiki (avec ou sans ticket) et cartes à trancher, en colonnes
// selon la maturité, le périmètre ou la livraison.
export let boardSets = ["wiki", "ticket"],
  boardParty = "";
export const setBoardSets = (v) => (boardSets = v);
export const setBoardParty = (v) => (boardParty = v);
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
export function boardView(criterion) {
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
