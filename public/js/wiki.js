// Wiki et fiches en réflexion : tableau, filtres, tri, nouvelle fiche.
import { allProps, decided, evolution, included, leadOf, maturities, reflection, typeProps, undecided, unspecified } from "/shared/model.js";
import { onAct, onAction } from "./actions.js";
import { $, badge, cats, count, ficheRef, h, hasTicket, hero, icon, isEvolution, isReflection, knownTags, maturityClass, opts, parties, plain, priorityRank, propsEditor, questionRef, readProps, tagsOf, ticketChip } from "./base.js";
import { api, go, load, main, toast } from "./core.js";
import { closeModal, modal } from "./dialog.js";
import { ficheQuestions } from "./questions.js";
import { findBox } from "./review.js";
import { editForm, entryModal, revised } from "./sheet.js";
import { data, search, setBusy, setSearch, setWikiType, sheetEntry, view, wikiType } from "./state.js";

// Wiki : un accueil par type, puis un tableau (des centaines de fiches), la
// fiche s'ouvrant dans un panneau latéral. Les fiches décidées et de la version
// en cours passent en tête ; des filtres rapides les isolent. Le wiki ne
// contient que ce qui est inclus au périmètre (les évolutions ont leur page).
const wikiTypes = Object.fromEntries(Object.entries(cats).map(([name, key]) => [key, name]));
const wikiPlural = {
  Fonctionnalité: "Fonctionnalités",
  "Règle métier": "Règles métier",
  "Décision projet": "Décisions projet",
  Glossaire: "Glossaire",
};
// Filtres rapides et tri, gardés d'une visite à l'autre sur cette machine.
const wikiPrefs = JSON.parse(localStorage.getItem("arbitr.wiki") || "{}");
export let wikiQuick = { decided: false, current: false, ...wikiPrefs.quick },
  wikiFilter = { maturity: "", priority: "", party: "", delivery: "", tag: "" },
  wikiSort = { key: "", dir: 1 },
  wikiShown = [];
const saveWikiPrefs = () => localStorage.setItem("arbitr.wiki", JSON.stringify({ quick: wikiQuick }));
const maturityRank = (m) => ({ Décidé: 0, Implémenté: 1, Réflexion: 2 })[m] ?? 3;
const deliveryRank = (x) => {
  if (x.scope !== included || !x.delivery || x.delivery === undecided) return 999;
  const i = data.settings.deliveries.indexOf(x.delivery);
  return i < 0 ? 998 : i;
};
// Pertinence : décidé, version en cours, puis priorité et identifiant.
function relevance(a, b) {
  const cur = data.settings.currentDelivery;
  const key = (x) => [
    maturityRank(x.maturity),
    cur && x.scope === included && x.delivery === cur ? 0 : 1,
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
    space === "wiki" && props.includes("delivery") && ["delivery", "Livraison"],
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
      plain(leadOf(x.body)) +
      "</span>"
    );
  if (key === "maturity")
    return x.maturity ? '<span class="chip maturity ' + maturityClass(x.maturity) + '">' + h(x.maturity) + "</span>" : dash;
  if (key === "priority")
    return x.priority
      ? '<span class="chip priority' + (priorityRank(x.priority) === 0 ? " top" : "") + '">' + h(x.priority) + "</span>"
      : dash;
  if (key === "delivery") {
    if (x.scope !== included) return dash;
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
// incluses au périmètre, glossaire) et les fiches en réflexion, rangées à
// part, sans page d'accueil. Les évolutions ont leur page (board.js).
export function wikiView() {
  const space = view === "reflection" ? "reflection" : "wiki";
  const spaceCats = Object.entries(cats).filter(([n]) => space === "wiki" || typeProps[n].includes("maturity"));
  if (wikiType && !spaceCats.some(([, k]) => k === wikiType) && wikiType !== "all" && wikiType !== "archived") setWikiType("");
  const published = data.entries.filter(
    (x) => x.published && (space === "reflection" ? isReflection(x) : !isReflection(x) && !isEvolution(x)),
  );
  const live = published.filter((x) => !x.archived_at),
    archived = published.filter((x) => x.archived_at);
  if (wikiType === "archived" && !archived.length) setWikiType("");
  if (space === "reflection" && !wikiType) setWikiType("all");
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
              cur && [list.filter((x) => x.scope === included && x.delivery === cur).length, "en " + cur, "en " + cur],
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
    space === "wiki" && props.includes("delivery") && cur && ["current", "Version en cours · " + cur, (x) => x.scope === included && x.delivery === cur],
  ].filter(Boolean);
  const rows = base
    .filter(
      (x) =>
        quick.every(([k, , test]) => !wikiQuick[k] || test(x)) &&
        (!wikiFilter.maturity || x.maturity === wikiFilter.maturity) &&
        (!wikiFilter.priority || x.priority === wikiFilter.priority) &&
        (!wikiFilter.party || parties(x).includes(wikiFilter.party)) &&
        (!wikiFilter.delivery || (x.scope === included && x.delivery === wikiFilter.delivery)) &&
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
    (space === "wiki" && props.includes("delivery") ? select("delivery", "Livraison", values("delivery", data.settings.deliveries)) : "") +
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
// Fiche créée directement : source existante (extrait facultatif) ou arbitrage
// du jour. draft : fiche préremplie (onglet de recherche, rédaction par l'IA).
// scope : inclus depuis le wiki, évolution depuis la page Évolutions.
export function newFicheModal(maturity = decided, draft = null, scope = included) {
  const category = draft?.category || "Fonctionnalité";
  const day = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric" }).format(new Date());
  const fresh = "Arbitrage" + (data.me ? " " + data.me : "") + " – " + day;
  modal(
    "Nouvelle fiche",
    editForm({ title: draft?.title ?? "", body: draft?.body ?? "", category }) +
      propsEditor({
        category,
        maturity,
        scope,
        delivery: undecided,
        milestone: unspecified,
        priority: "",
        stakeholders: [],
        tags: draft?.tags ?? [],
      }) +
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
// Actions des boutons.
onAction({
  wikiType: async (d) => {
    go(view === "reflection" ? "reflection" : "wiki", d.wikiType);
  },
  wikiTag: async (d) => {
    wikiFilter.tag = wikiFilter.tag === d.wikiTag ? "" : d.wikiTag;
    main();
  },
  wikiQuick: async (d) => {
    wikiQuick[d.wikiQuick] = !wikiQuick[d.wikiQuick];
    saveWikiPrefs();
    main();
  },
  wikiSort: async (d) => {
    // Croissant, décroissant, puis retour à la pertinence.
    wikiSort =
      wikiSort.key !== d.wikiSort
        ? { key: d.wikiSort, dir: 1 }
        : wikiSort.dir > 0
          ? { key: d.wikiSort, dir: -1 }
          : { key: "", dir: 1 };
    main();
  },
});
onAct({
  "wiki-reset": async () => {
    wikiQuick = { decided: false, current: false };
    wikiFilter = { maturity: "", priority: "", party: "", delivery: "", tag: "" };
    setSearch("");
    saveWikiPrefs();
    main();
  },
  "new-fiche": async () => {
    if (view === "evolutions") newFicheModal(decided, null, evolution);
    else newFicheModal(view === "reflection" ? reflection : decided);
  },
  "create-fiche": async () => {
    setBusy(true);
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
    toast(
      made && isReflection(made)
        ? "Fiche créée en réflexion."
        : made && isEvolution(made)
          ? "Fiche rangée dans les évolutions."
          : "Fiche publiée dans le wiki.",
    );
  },
});
