// Journal des modifications.
import { onAction } from "./actions.js";
import { $, count, ficheRef, h, hero, icon, isReflection, parties, questionRef, refTag, tagsOf } from "./base.js";
import { commentAuthor } from "./comments.js";
import { commentsSeenKey, freshComments, lastComment, main, sourceName } from "./core.js";
import { who } from "./questions.js";
import { findBox } from "./review.js";
import { data, search } from "./state.js";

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
export function changes(before, after) {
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
              : r.origin === "undo"
                ? "Mise à jour annulée"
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
export function journalView() {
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
// Actions des boutons.
onAction({
  journal: async (d) => {
    journalFilter = d.journal;
    main();
  },
});
