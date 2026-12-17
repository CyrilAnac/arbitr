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
// Événement : act (sorte d'action, nom au singulier et au pluriel), context
// (source, origine ou auteur), row (ouverture dans le panneau latéral) ou jump
// (carte, dans sa pile).
const acts = {
  published: ["Fiche publiée", "fiches publiées"],
  reflection: ["Fiche en réflexion", "fiches en réflexion"],
  created: ["Fiche créée dans le wiki", "fiches créées dans le wiki"],
  adopted: ["Fiche reprise du dépôt", "fiches reprises du dépôt"],
  archived: ["Fiche archivée", "fiches archivées"],
  restored: ["Fiche restaurée", "fiches restaurées"],
  undone: ["Mise à jour annulée", "mises à jour annulées"],
  decided: ["Fiche décidée", "fiches décidées"],
  unsettled: ["Fiche remise en réflexion", "fiches remises en réflexion"],
  revised: ["Révision", "révisions"],
  rejected: ["Carte écartée", "cartes écartées"],
  ticket: ["Ticket créé", "tickets créés"],
  asked: ["Question ouverte", "questions ouvertes"],
  answered: ["Question répondue", "questions répondues"],
  comment: ["Commentaire", "commentaires"],
};
const revisionOrigins = { arbitrage: "", repo: "dépôt", direct: "modification directe", wiki: "", archive: "", restore: "", undo: "" };
function journalEvents() {
  const byId = new Map(data.proposals.map((p) => [p.id, p]));
  const entryRow = (id) => (data.entries.some((e) => e.entry_id === id && e.published) ? 'data-entry-row="' + h(id) + '"' : "");
  const events = [];
  for (const r of data.revisions) {
    const p = byId.get(r.proposal);
    if (!p) continue;
    const previous = data.revisions
      .filter((x) => x.entry === r.entry && x.rev < r.rev)
      .sort((a, b) => b.rev - a.rev)[0];
    const before = previous && byId.get(previous.proposal);
    const act =
      r.rev === 1
        ? isReflection(p)
          ? "reflection"
          : { wiki: "created", repo: "adopted" }[r.origin] || "published"
        : { archive: "archived", restore: "restored", undo: "undone" }[r.origin] ||
          (before && isReflection(before) && !isReflection(p)
            ? "decided"
            : before && !isReflection(before) && isReflection(p)
              ? "unsettled"
              : "revised");
    events.push({
      at: r.at,
      kind: "wiki",
      symbol: r.rev === 1 ? "book" : "history",
      act,
      label: act === "revised" ? "Révision " + r.rev : acts[act][0],
      // Arbitrée : la source de la carte ; sinon l'origine de la révision.
      context: r.origin === "arbitrage" ? sourceName(p.source) : revisionOrigins[r.origin] || "",
      title: p.title,
      ref: ficheRef({ target: r.entry }),
      details: r.origin === "archive" ? [p.archive_reason].filter(Boolean) : before ? changes(before, p) : [],
      row: entryRow(r.entry),
    });
  }
  for (const p of data.proposals)
    if (p.decided_at && !p.target && p.status === "rejected")
      events.push({
        at: p.decided_at,
        kind: "rejected",
        symbol: "close",
        act: "rejected",
        label: acts.rejected[0],
        context: sourceName(p.source),
        title: p.title,
        details: [],
        jump: p.id,
      });
  for (const t of data.tickets)
    if (t.exported_at)
      events.push({
        at: t.exported_at,
        kind: "ticket",
        symbol: "link",
        act: "ticket",
        label: acts.ticket[0],
        context: t.external_tool,
        title: t.title,
        ref: t.entry_id ? ficheRef({ target: t.entry_id }) : "",
        details: [t.external_tool + " · " + t.external_ref],
        row: t.entry_id ? entryRow(t.entry_id) : "",
      });
  for (const q of data.questions) {
    const row = 'data-question-row="' + h(q.id) + '"';
    events.push({
      at: q.created,
      kind: "question",
      symbol: "question",
      act: "asked",
      label: acts.asked[0],
      context: who(q.asked_by),
      title: q.title,
      ref: questionRef(q),
      details: ["De : " + who(q.asked_by) + " · Pour : " + who(q.asked_to)],
      row,
    });
    if (q.answered_at)
      events.push({
        at: q.answered_at,
        kind: "question",
        symbol: "check",
        act: "answered",
        label: acts.answered[0],
        context: "",
        title: q.title,
        ref: questionRef(q),
        details: [q.answer],
        row,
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
      act: "comment",
      label: acts.comment[0],
      context: commentAuthor(c),
      title: (entry || card).title,
      ref: entry ? ficheRef(entry) : "",
      details: [commentAuthor(c) + " : " + c.body],
      ...(entry ? { row: entryRow(entry.entry_id) } : { jump: card.id }),
    });
  }
  return events.sort((a, b) => b.at.localeCompare(a.at));
}
// Rafales : même action, même contexte, moins de 2 minutes entre deux
// événements voisins, le même jour. Une rafale d'un seul événement reste une ligne.
const burstGap = 2 * 60 * 1000;
const dayOf = (at) => new Date(at).toDateString();
function bursts(list) {
  const out = [];
  for (const e of list) {
    const last = out.at(-1),
      prev = last?.events.at(-1);
    if (
      prev &&
      prev.act === e.act &&
      prev.context === e.context &&
      dayOf(prev.at) === dayOf(e.at) &&
      Date.parse(prev.at) - Date.parse(e.at) <= burstGap
    )
      last.events.push(e);
    else out.push({ events: [e] });
  }
  // Clé : le plus ancien événement, qui ne change pas quand la rafale s'allonge.
  for (const b of out) b.key = b.events[0].act + "|" + b.events[0].context + "|" + b.events.at(-1).at;
  return out;
}
// Période affichée, et nombre de lignes au-delà duquel « Plus ancien » charge la suite.
const periods = new Map([
  [7, "7 jours"],
  [30, "30 jours"],
  [0, "Tout"],
]);
const pageSize = 200;
let journalFilter = "",
  journalPeriod = 7,
  journalLimit = pageSize;
const opened = new Set();
// Lignes du tableau, dans l'ordre (↑ / ↓ du panneau latéral) : « e:… » (fiche) ou « q:… » (question).
export let journalShown = [];
const commentHighlights = new Set();
const day = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" }),
  time = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit" });
function eventRow(e, fresh, member = false) {
  const open = e.row || (e.jump ? 'data-jump-row="' + h(e.jump) + '"' : "");
  return (
    "<tr " +
    open +
    ' class="journal-row ' +
    e.kind +
    (member ? " member" : "") +
    (fresh.has(e.id) ? " fresh" : "") +
    (open ? "" : " inert") +
    '"><td class="col-time mono">' +
    time.format(new Date(e.at)) +
    '</td><td class="col-act"><span class="journal-act"><span class="journal-mark">' +
    icon(e.symbol, "mini") +
    "</span>" +
    h(e.label) +
    '</span></td><td class="col-title">' +
    (e.jump
      ? '<button class="row-title" data-jump="' + h(e.jump) + '">' + refTag(e.ref) + h(e.title) + "</button>"
      : '<span class="row-title">' + refTag(e.ref) + h(e.title) + "</span>") +
    (e.details.length ? '<span class="row-sub" title="' + h(e.details.join(" · ")) + '">' + h(e.details.join(" · ")) + "</span>" : "") +
    "</td></tr>"
  );
}
function burstRow(b, fresh) {
  const [first] = b.events,
    n = b.events.length,
    open = opened.has(b.key);
  const titles = b.events.map((e) => (e.ref ? e.ref + " " : "") + e.title).join(" · ");
  return (
    '<tr class="journal-row burst ' +
    first.kind +
    (b.events.some((e) => fresh.has(e.id)) ? " fresh" : "") +
    '" data-journal-burst="' +
    h(b.key) +
    '" aria-expanded="' +
    open +
    '"><td class="col-time mono">' +
    [...new Set([time.format(new Date(b.events.at(-1).at)), time.format(new Date(first.at))])].join("–") +
    '</td><td class="col-act"><span class="journal-act"><span class="journal-mark">' +
    icon(first.symbol, "mini") +
    "</span>" +
    h(n + " " + acts[first.act][1]) +
    icon("chev", "mini burst-chev") +
    '</span></td><td class="col-title"><span class="row-title">' +
    h(first.context || "—") +
    '</span><span class="row-sub" title="' +
    h(titles) +
    '">' +
    h(titles) +
    "</span></td></tr>" +
    (open ? b.events.map((e) => eventRow(e, fresh, true)).join("") : "")
  );
}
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
  const since = journalPeriod ? new Date(Date.now() - journalPeriod * 864e5).toISOString() : "";
  const inPeriod = all.filter(
    (e) =>
      e.at >= since &&
      [e.ref, e.label, e.context, e.title, ...e.details].join(" ").toLocaleLowerCase("fr").includes(search.toLocaleLowerCase("fr")),
  );
  const shown = inPeriod.filter((e) => !journalFilter || e.kind === journalFilter);
  const lines = bursts(shown),
    page = lines.slice(0, journalLimit);
  journalShown = [];
  const seen = new Set();
  for (const b of page)
    for (const e of b.events.length === 1 || opened.has(b.key) ? b.events : []) {
      const id = e.row?.match(/data-(entry|question)-row="([^"]+)"/);
      const key = id && (id[1] === "entry" ? "e:" : "q:") + id[2];
      if (key && !seen.has(key)) journalShown.push(key), seen.add(key);
    }
  let rows = "",
    current = "";
  for (const b of page) {
    const label = day.format(new Date(b.events[0].at));
    if (label !== current) rows += '<tr class="journal-day"><th colspan="3">' + h(label) + "</th></tr>";
    current = label;
    rows += b.events.length === 1 ? eventRow(b.events[0], fresh) : burstRow(b, fresh);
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
          inPeriod.filter((e) => !k || e.kind === k).length +
          "</span>" +
          (k === "comment" && fresh.size ? '<span class="new-badge">' + fresh.size + (fresh.size > 1 ? " nouveaux" : " nouveau") + "</span>" : "") +
          "</button>",
      )
      .join("") +
    '</div><div class="tabs" role="group" aria-label="Période">' +
    [...periods]
      .map(([k, v]) => '<button class="tab ' + (journalPeriod === k ? "on" : "") + '" data-journal-period="' + k + '">' + v + "</button>")
      .join("") +
    '</div></div><div class="wiki-filters">' +
    findBox("Rechercher dans le journal") +
    "</div>" +
    (page.length
      ? '<div class="table-wrap"><table class="wiki-table journal-table"><thead><tr><th class="col-time">Heure</th><th class="col-act">Événement</th><th class="col-title">Fiche, question ou carte</th></tr></thead><tbody>' +
        rows +
        "</tbody></table></div>" +
        (lines.length > page.length
          ? '<div class="journal-more"><button class="outline" data-journal-more="1">Plus ancien <span class="count">' +
            (lines.length - page.length) +
            "</span></button></div>"
          : "")
      : '<p class="empty">' + (journalPeriod ? "Aucune modification sur " + periods.get(journalPeriod) + "." : "Aucune modification pour cette sélection.") + "</p>");
}
// Actions des boutons ; un clic sur une ligne ouvre sa fiche ou sa question
// (keyboard.js), sa carte dans sa pile, ou déplie sa rafale.
onAction({
  journal: async (d) => {
    journalFilter = d.journal;
    journalLimit = pageSize;
    main();
  },
  journalPeriod: async (d) => {
    journalPeriod = Number(d.journalPeriod);
    journalLimit = pageSize;
    main();
  },
  journalMore: async () => {
    journalLimit += pageSize;
    main();
  },
});
document.addEventListener("click", (e) => {
  const row = e.target.closest?.("tr[data-journal-burst], tr[data-jump-row]");
  if (!row || e.target.closest("button, a")) return;
  if (row.dataset.jumpRow) return row.querySelector("[data-jump]")?.click();
  const key = row.dataset.journalBurst;
  if (opened.has(key)) opened.delete(key);
  else opened.add(key);
  main();
});
