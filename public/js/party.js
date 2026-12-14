// Vue Partie prenante : ce qui attend sa décision, en tableau filtrable, et le
// document à lui envoyer, pour tous les points affichés ou ceux qu'on coche.
import { partyItems } from "/shared/model.js";
import { onAct, onAction } from "./actions.js";
import { $, count, ficheRef, h, hero, icon, opts, parties, plain, priorityRank, questionRef, tagsOf } from "./base.js";
import { api, main, toast } from "./core.js";
import { who } from "./questions.js";
import { findBox } from "./review.js";
import { data, project, search, setSearch, sheetEntry, sheetQuestion } from "./state.js";

export let party = null;
export const setParty = (v) => (party = v);
export const partyKey = () => "arbitr-party:" + project;
// Points cochés, par partie prenante (identifiants Q-<n> et WIKI-<n>).
const picked = new Map();
const pickedOf = () => (picked.has(party) ? picked : picked.set(party, new Set())).get(party);
let partyFilter = { kind: "", priority: "", tag: "", origin: "" },
  partySort = { key: "", dir: 1 };
// Lignes affichées, dans l'ordre (« e:<fiche> », « q:<question> ») : ↑ / ↓
// dans le panneau latéral.
export let partyShown = [];

// Lignes du tableau : chaque fiche en réflexion suivie de ses questions, puis
// les autres questions (l'ordre du document envoyé).
function partyRows() {
  const { questions, fiches } = partyItems({ ...data, priorities: data.settings.priorities }, party);
  const byEntry = new Map(data.entries.map((e) => [e.entry_id, e]));
  const listed = new Set(fiches.map((e) => e.entry_id));
  const fiche = (e) => ({
    key: ficheRef(e),
    kind: "fiche",
    id: e.entry_id,
    title: e.title,
    body: e.body,
    priority: e.priority,
    tags: tagsOf(e),
    asked: questions.filter((q) => q.entry === e.entry_id).length,
  });
  const question = (q) => {
    const e = q.entry && byEntry.get(q.entry);
    return {
      key: questionRef(q),
      kind: "question",
      id: q.id,
      title: q.title,
      body: q.body,
      priority: q.priority,
      tags: e ? tagsOf(e) : [],
      fiche: e || null,
      parent: listed.has(q.entry) ? ficheRef(e) : "",
      origin: q.asked_by,
      created: q.created,
    };
  };
  return [
    ...fiches.flatMap((e) => [fiche(e), ...questions.filter((q) => q.entry === e.entry_id).map(question)]),
    ...questions.filter((q) => !listed.has(q.entry)).map(question),
  ];
}
const refNumber = (r) => Number(r.key.replace(/\D/g, "")) || 1e9;
// Fiche d'un point : la sienne pour une question, elle-même pour une fiche.
const ficheNumber = (r) => (r.kind === "fiche" ? refNumber(r) : r.fiche?.ref || 1e9);
const partySorters = {
  ref: (a, b) => a.kind.localeCompare(b.kind) || refNumber(a) - refNumber(b),
  title: (a, b) => a.title.localeCompare(b.title, "fr", { numeric: true }),
  fiche: (a, b) => ficheNumber(a) - ficheNumber(b),
  priority: (a, b) => priorityRank(a.priority) - priorityRank(b.priority),
  origin: (a, b) => (a.kind === "fiche") - (b.kind === "fiche") || (a.origin ?? "").localeCompare(b.origin ?? "", "fr"),
  created: (a, b) => (a.kind === "fiche") - (b.kind === "fiche") || (a.created ?? "").localeCompare(b.created ?? ""),
};
const columns = [
  ["ref", "Id"],
  ["title", "Titre"],
  ["fiche", "Fiche"],
  ["priority", "Priorité"],
  ["origin", "De"],
  ["created", "Ouverte le"],
];
// Points envoyés : ceux cochés, sinon ceux affichés ; une question emporte sa fiche.
function exported(rows, shown) {
  const set = pickedOf();
  const keys = set.size ? rows.filter((r) => set.has(r.key)) : shown;
  const all = new Set(keys.map((r) => r.key));
  for (const r of keys) if (r.parent) all.add(r.parent);
  return { items: keys.map((r) => r.key), total: all.size, context: all };
}
function cell(r, key) {
  const dash = '<span class="meta">—</span>';
  if (key === "ref")
    return '<span class="mono">' + icon(r.kind === "fiche" ? "idea" : "question", "mini") + h(r.key) + "</span>";
  if (key === "title")
    return (
      (r.kind === "fiche"
        ? '<button class="row-title" data-entry="' + h(r.id) + '">'
        : '<button class="row-title" data-question-sheet="' + h(r.id) + '">') +
      h(r.title) +
      "</button>" +
      (r.body ? '<span class="row-sub">' + plain(r.body) + "</span>" : "")
    );
  if (key === "fiche") {
    if (r.kind === "fiche") return r.asked ? count(r.asked, "question", "questions") : dash;
    return r.fiche ? '<button class="source-link mono" data-entry="' + h(r.fiche.entry_id) + '">' + h(ficheRef(r.fiche) || r.fiche.title) + "</button>" : dash;
  }
  if (key === "priority")
    return r.priority ? '<span class="chip priority' + (priorityRank(r.priority) === 0 ? " top" : "") + '">' + h(r.priority) + "</span>" : dash;
  if (key === "origin") return r.kind === "question" ? h(who(r.origin)) : dash;
  if (key === "created") return r.created ? h(new Date(r.created).toLocaleDateString("fr-FR")) : dash;
  return "";
}
export function partyView() {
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
    partyShown = [];
    return;
  }
  const rows = partyRows();
  // Une question close ou une fiche décidée entre-temps n'est plus cochée.
  const set = pickedOf();
  for (const k of [...set]) if (!rows.some((r) => r.key === k)) set.delete(k);
  const q = search.toLocaleLowerCase("fr");
  const sorted = partySort.key && partySorters[partySort.key];
  const shown = rows
    .filter(
      (r) =>
        (!partyFilter.kind || r.kind === partyFilter.kind) &&
        (!partyFilter.priority || r.priority === partyFilter.priority) &&
        (!partyFilter.tag || r.tags.includes(partyFilter.tag)) &&
        (!partyFilter.origin || (r.kind === "question" && r.origin === partyFilter.origin)) &&
        (!q ||
          [r.key, r.title, r.body, r.fiche ? ficheRef(r.fiche) + " " + r.fiche.title : "", r.tags.join(" ")]
            .join(" ")
            .toLocaleLowerCase("fr")
            .includes(q)),
    )
    .map((r, i) => ({ ...r, order: i }));
  if (sorted) shown.sort((a, b) => partySort.dir * sorted(a, b) || a.order - b.order);
  partyShown = shown.map((r) => (r.kind === "fiche" ? "e:" : "q:") + r.id);
  const nQuestions = rows.filter((r) => r.kind === "question").length,
    nFiches = rows.length - nQuestions;
  const out = exported(rows, shown);
  const tab = (key, label, n) =>
    '<button class="tab ' + (partyFilter.kind === key ? "on" : "") + '" data-party-kind="' + key + '">' + label + ' <span class="count">' + n + "</span></button>";
  const select = (key, label, values) =>
    '<select data-party-filter="' + key + '" aria-label="' + label + '"><option value="">' + label + "</option>" + opts(values, partyFilter[key]) + "</select>";
  const values = (list) => [...new Set(list.filter(Boolean))];
  const filtered = Object.values(partyFilter).some(Boolean) || search;
  const allOn = shown.length > 0 && shown.every((r) => set.has(r.key)),
    someOn = shown.some((r) => set.has(r.key));
  $("#main").innerHTML =
    hero(
      h(party),
      "",
      '<div class="hero-action party-actions"><select id="party-pick" aria-label="Partie prenante">' +
        opts(all, party) +
        "</select>" +
        (out.total
          ? '<button class="outline" data-act="party-copy">' +
            icon("copy") +
            'Copier <span class="count">' +
            out.total +
            '</span></button><button class="outline" data-act="party-download">' +
            icon("download") +
            'Télécharger <span class="count">' +
            out.total +
            "</span></button>"
          : "") +
        "</div>",
    ) +
    (rows.length
      ? '<div class="toolbar"><div class="tabs">' +
        tab("", "Tout", rows.length) +
        tab("question", "Questions", nQuestions) +
        tab("fiche", "Pistes en réflexion", nFiches) +
        '</div></div><div class="wiki-filters">' +
        findBox("Rechercher un point") +
        select("priority", "Priorité", values([...data.settings.priorities, ...rows.map((r) => r.priority)])) +
        (rows.some((r) => r.tags.length) ? select("tag", "Tag", values(rows.flatMap((r) => r.tags)).sort((a, b) => a.localeCompare(b, "fr"))) : "") +
        (nQuestions ? select("origin", "De", values(rows.map((r) => r.origin))) : "") +
        (filtered ? '<button class="button" data-act="party-reset">' + icon("close") + "Réinitialiser</button>" : "") +
        (set.size
          ? '<span class="party-picked">' +
            count(set.size, "point coché", "points cochés") +
            '</span><button class="button" data-act="party-unpick">' +
            icon("close") +
            "Tout décocher</button>"
          : "") +
        "</div>" +
        (shown.length
          ? '<div class="table-wrap"><table class="wiki-table party-table"><thead><tr><th class="col-pick"><input type="checkbox" data-party-all aria-label="Cocher les points affichés"' +
            (allOn ? " checked" : "") +
            (someOn && !allOn ? " data-mixed" : "") +
            "></th>" +
            columns
              .map(([k, label]) => {
                const on = partySort.key === k;
                return (
                  '<th aria-sort="' +
                  (on ? (partySort.dir > 0 ? "ascending" : "descending") : "none") +
                  '" class="col-' +
                  k +
                  '"><button data-party-sort="' +
                  k +
                  '">' +
                  label +
                  (on ? (partySort.dir > 0 ? " ↑" : " ↓") : "") +
                  "</button></th>"
                );
              })
              .join("") +
            "</tr></thead><tbody>" +
            shown
              .map(
                (r) =>
                  "<tr" +
                  (r.kind === "fiche" ? ' data-entry-row="' : ' data-question-row="') +
                  h(r.id) +
                  '"' +
                  ' class="' +
                  [r.kind, !sorted && r.parent && shown.some((x) => x.key === r.parent) ? "child" : "", r.id === (r.kind === "fiche" ? sheetEntry : sheetQuestion) ? "on" : ""]
                    .filter(Boolean)
                    .join(" ") +
                  '"><td class="col-pick"><input type="checkbox" data-party-pick="' +
                  h(r.key) +
                  '" aria-label="Cocher ' +
                  h(r.key) +
                  '"' +
                  (set.has(r.key) ? " checked" : "") +
                  (!set.has(r.key) && set.size && out.context.has(r.key) ? " data-mixed" : "") +
                  "></td>" +
                  columns.map(([k]) => '<td class="col-' + k + '">' + cell(r, k) + "</td>").join("") +
                  "</tr>",
              )
              .join("") +
            "</tbody></table></div>"
          : '<p class="empty">Aucun point pour cette sélection.</p>')
      : '<p class="empty">Aucun point en attente pour ' + h(party) + ".</p>");
  // Case à moitié cochée : tout n'est pas coché, ou fiche envoyée avec ses questions.
  for (const box of document.querySelectorAll("#main input[data-mixed]")) box.indeterminate = true;
}
// Changement d'un filtre ou d'une case de la vue ; rend true s'il est traité.
export function partyChange(t) {
  const d = t.dataset;
  if (d.partyFilter) partyFilter[d.partyFilter] = t.value;
  else if (d.partyPick !== undefined) {
    const set = pickedOf();
    if (t.checked) set.add(d.partyPick);
    else set.delete(d.partyPick);
  } else if (d.partyAll !== undefined) {
    const set = pickedOf();
    for (const box of document.querySelectorAll("#main [data-party-pick]"))
      if (t.checked) set.add(box.dataset.partyPick);
      else set.delete(box.dataset.partyPick);
  } else return false;
  const focus = d.partyPick !== undefined ? '[data-party-pick="' + CSS.escape(d.partyPick) + '"]' : d.partyAll !== undefined ? "[data-party-all]" : "";
  main();
  if (focus) $("#main " + focus)?.focus();
  return true;
}
// Document à envoyer (server/party.js), pour les points cochés ou affichés.
function partyDocument() {
  const keys = [...document.querySelectorAll("#main [data-party-pick]")].map((b) => b.dataset.partyPick);
  const set = pickedOf();
  const items = set.size ? [...set] : keys;
  return api("/api/party?name=" + encodeURIComponent(party) + "&items=" + encodeURIComponent(items.join(",")));
}
const copied = (d) => toast("Document copié pour " + party + " · " + d.items.length + " point" + (d.items.length > 1 ? "s" : "") + ".");
async function copyPartyDocument() {
  if (window.ClipboardItem && navigator.clipboard?.write) {
    // Le document se lit pendant l'écriture : le geste de l'utilisateur reste valable (Safari).
    const doc = partyDocument();
    const blob = (key, type) => doc.then((d) => new Blob([d[key]], { type }));
    await navigator.clipboard.write([
      new ClipboardItem({ "text/html": blob("html", "text/html"), "text/plain": blob("markdown", "text/plain") }),
    ]);
    copied(await doc);
  } else {
    const d = await partyDocument();
    await navigator.clipboard.writeText(d.markdown);
    copied(d);
  }
}
// Actions des boutons.
onAction({
  partyKind: async (d) => {
    partyFilter.kind = d.partyKind;
    main();
  },
  partySort: async (d) => {
    // Croissant, décroissant, puis retour à l'ordre du document.
    partySort =
      partySort.key !== d.partySort ? { key: d.partySort, dir: 1 } : partySort.dir > 0 ? { key: d.partySort, dir: -1 } : { key: "", dir: 1 };
    main();
  },
});
onAct({
  "party-copy": async () => {
    await copyPartyDocument();
  },
  "party-download": async () => {
    const d = await partyDocument();
    const link = Object.assign(document.createElement("a"), {
      href: URL.createObjectURL(new Blob([d.page], { type: "text/html" })),
      download: d.file,
    });
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 0);
    toast("Document téléchargé : " + d.file);
  },
  "party-reset": async () => {
    partyFilter = { kind: "", priority: "", tag: "", origin: "" };
    setSearch("");
    main();
  },
  "party-unpick": async () => {
    pickedOf().clear();
    main();
  },
});
