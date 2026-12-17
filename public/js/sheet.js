// Panneau d'une fiche : modification, historique, décision, archivage.
import { decided, evolution, included, scopes, sections, takes, template, withoutEmptySections } from "/shared/model.js";
import { onAct, onAction } from "./actions.js";
import { aiReviewInfo, codeCheckInfo, fixInfo } from "./agents.js";
import { $, badge, cats, chips, citedBy, ficheRef, ficheText, h, icon, isEvolution, isReflection, linked, propsEditor, questionRef, readProps, refTag, rich, segmented, select, tagEditor, tagsOf } from "./base.js";
import { commentDrafts, commentThread, entryComments } from "./comments.js";
import { api, load, openDeck, toast } from "./core.js";
import { closeModal, modal, warn } from "./dialog.js";
import { changes } from "./journal.js";
import { typing } from "./keyboard.js";
import { ficheQuestions, questionPanel, who } from "./questions.js";
import { excerpt } from "./review.js";
import { focusSearch, searchTitle, searchView } from "./search.js";
import { data, setBusy, setSheetTabs, sheetActive, sheetTabs } from "./state.js";
import { ficheTicket } from "./tickets.js";

// Contenu vide : le gabarit du type (ses sections), remplacé si le type change
// avant d'être rempli.
export function editForm(x) {
  const body = x.body || template(x.category);
  return (
    '<label class="field"><span>Titre</span><input id="edit-title" class="full" maxlength="250" value="' +
    h(x.title) +
    '"></label><label class="field"><span>Contenu</span><textarea id="edit-body" rows="' +
    (sections(body).parts.length ? 14 : 4) +
    '">' +
    h(body) +
    "</textarea></label>" +
    select("edit-category", "Type", Object.keys(cats), x.category)
  );
}
export function revised() {
  const title = $("#edit-title").value.trim(),
    body = withoutEmptySections($("#edit-body").value);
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
  if (r.origin === "undo") return "Mise à jour annulée";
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
          "</strong>" +
          rich(v.body) +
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
  (x.archive_reason ? " · " + linked(x.archive_reason) : "") +
  "</p>";
// Disposition du panneau, propre à ce navigateur : largeur choisie (poignée du
// bord gauche) et panneau réduit à une bande, qui garde ses onglets.
const layoutKey = "arbitr-sheet-layout";
let layout = { width: 540, collapsed: false };
try {
  layout = { ...layout, ...JSON.parse(localStorage.getItem(layoutKey)) };
} catch {}
// Au moins 360 px, et la page garde au moins 480 px.
const clampWidth = (w) => Math.round(Math.max(360, Math.min(Number(w) || 540, innerWidth - 480)));
const applyWidth = () => document.documentElement.style.setProperty("--sheet-width", clampWidth(layout.width) + "px");
function setLayout(v) {
  layout = { ...layout, ...v };
  localStorage.setItem(layoutKey, JSON.stringify(layout));
  applyWidth();
}
applyWidth();
window.addEventListener("resize", applyWidth);
// Poignée : glisser, ← / → au clavier, double-clic pour la largeur d'origine.
document.addEventListener("pointerdown", (e) => {
  const handle = e.target.closest?.("[data-sheet-resize]");
  if (!handle || e.button !== 0) return;
  e.preventDefault();
  handle.setPointerCapture(e.pointerId);
  document.body.classList.add("sheet-resizing");
  const move = (ev) => {
    layout.width = clampWidth(innerWidth - ev.clientX);
    applyWidth();
  };
  const end = () => {
    handle.removeEventListener("pointermove", move);
    document.body.classList.remove("sheet-resizing");
    setLayout({ width: layout.width });
  };
  handle.addEventListener("pointermove", move);
  handle.addEventListener("lostpointercapture", end, { once: true });
});
document.addEventListener("dblclick", (e) => {
  if (e.target.closest?.("[data-sheet-resize]")) setLayout({ width: 540 });
});
document.addEventListener(
  "keydown",
  (e) => {
    if (!e.target.closest?.("[data-sheet-resize]") || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return;
    e.preventDefault();
    e.stopPropagation();
    setLayout({ width: clampWidth(clampWidth(layout.width) + (e.key === "ArrowLeft" ? 40 : -40)) });
  },
  true,
);
// Maj+M : réduit le panneau, ou le rouvre (sur un onglet vide s'il n'en a
// aucun) ; Échap le réduit.
export const toggleSheet = () => (sheetTabs.length ? setCollapsed(!layout.collapsed) : newTab());
export const foldSheet = () => sheetTabs.length && setCollapsed(true);
function setCollapsed(collapsed) {
  if (layout.collapsed === collapsed) return;
  setLayout({ collapsed });
  showSheet();
}
// Panneau latéral en onglets : une fiche, une question, ou un onglet vide
// (barre de recherche, search.js). Un élément s'ouvre dans un nouvel onglet,
// après l'onglet actif, ou dans l'onglet actif s'il est vide et sans saisie
// ni demande ; déjà ouvert, son onglet devient actif.
// replace (↑ / ↓ dans un tableau) : il prend la place de l'onglet actif.
// Seule la croix d'un onglet (ou Maj+X) le ferme.
function openTab(tab, replace) {
  if ($("#dialog").open) closeModal();
  const tabs = [...sheetTabs];
  let i = tabs.findIndex((t) => t.kind === tab.kind && t.id === tab.id);
  if (i < 0) {
    const blank = (t) => t.kind === "empty" && !(t.text || "").trim() && !t.asks?.length;
    if (sheetActive >= 0 && (replace || blank(tabs[sheetActive]))) tabs[(i = sheetActive)] = tab;
    else tabs.splice((i = sheetActive + 1), 0, tab);
  }
  setSheetTabs(tabs, i);
  layout.collapsed = false;
  setLayout({});
  showSheet();
}
export const entryModal = (id, replace = false) => openTab({ kind: "entry", id }, replace);
export const questionSheet = (id, replace = false) => openTab({ kind: "question", id }, replace);
export function newTab() {
  const tabs = [...sheetTabs];
  tabs.splice(sheetActive + 1, 0, { kind: "empty", id: "", text: "", asks: [] });
  setSheetTabs(tabs, sheetActive + 1);
  layout.collapsed = false;
  setLayout({});
  showSheet();
  focusSearch();
}
export function closeTab(i = sheetActive) {
  if (i < 0 || i >= sheetTabs.length) return;
  setSheetTabs(
    sheetTabs.filter((_, k) => k !== i),
    i < sheetActive ? sheetActive - 1 : i === sheetActive ? Math.min(i, sheetTabs.length - 2) : sheetActive,
  );
  showSheet();
}
// Ligne du tableau dont le panneau est ouvert.
function markRow(selector) {
  document.querySelectorAll("tr.on:is([data-entry-row], [data-question-row])").forEach((r) => r.classList.remove("on"));
  if (selector) document.querySelector(selector)?.classList.add("on");
}
const tabItem = (t) =>
  t.kind === "entry" ? data.entries.find((r) => r.entry_id === t.id) : t.kind === "question" ? data.questions.find((q) => q.id === t.id) : null;
const tabRef = (t) => {
  const x = tabItem(t);
  return t.kind === "entry" ? ficheRef(x) : t.kind === "question" ? questionRef(x) : "";
};
function tabBar() {
  return (
    '<div class="sheet-bar"><div class="sheet-tabs" role="tablist">' +
    sheetTabs
      .map((t, i) => {
        const x = tabItem(t),
          ref = tabRef(t),
          title = x ? x.title : searchTitle(t);
        return (
          '<div class="sheet-tab' +
          (i === sheetActive ? " on" : "") +
          '"><button role="tab" aria-selected="' +
          (i === sheetActive) +
          '" data-sheet-tab="' +
          i +
          '" title="' +
          h([ref, title].filter(Boolean).join(" · ")) +
          '">' +
          (ref ? '<span class="ref">' + h(ref) + "</span>" : "") +
          '<span class="tab-title">' +
          h(title) +
          '</span></button><button class="tab-close" aria-label="Fermer l\'onglet" title="Fermer l\'onglet" data-sheet-close="' +
          i +
          '"' +
          (i === sheetActive ? ' aria-keyshortcuts="Shift+X"' : "") +
          ">" +
          icon("close", "mini") +
          "</button></div>"
        );
      })
      .join("") +
    '<button class="sheet-new" aria-label="Nouvel onglet" aria-keyshortcuts="Shift+T" data-act="new-tab">' +
    icon("plus", "mini") +
    '</button></div><button class="sheet-fold" aria-label="Réduire le panneau" aria-keyshortcuts="Escape Shift+M" data-act="collapse-sheet">' +
    icon("collapse", "mini") +
    "</button></div>"
  );
}
// Panneau réduit, ou sans onglet : une bande avec ses onglets, chacun le
// rouvre sur lui.
function strip() {
  return (
    '<button class="sheet-unfold" aria-label="' +
    (sheetTabs.length ? "Rouvrir le panneau" : "Ouvrir le panneau") +
    '" aria-keyshortcuts="Shift+M" data-act="expand-sheet">' +
    icon("expand", "mini") +
    "</button>" +
    sheetTabs
      .map((t, i) => {
        const x = tabItem(t);
        return (
          '<button class="strip-tab' +
          (i === sheetActive ? " on" : "") +
          '" data-sheet-tab="' +
          i +
          '" title="' +
          h([tabRef(t), x ? x.title : searchTitle(t)].filter(Boolean).join(" · ")) +
          '">' +
          h(tabRef(t) || (x ? x.title : searchTitle(t))) +
          "</button>"
        );
      })
      .join("")
  );
}
function questionView(q) {
  return (
    '<div class="sheet-head"><h2>' +
    refTag(questionRef(q)) +
    h(q.title) +
    '</h2></div><div class="sheet-body modal-body question-sheet">' +
    questionPanel(q) +
    "</div>"
  );
}
export function showSheet() {
  const el = $("#sheet");
  // Onglet d'un élément disparu (supprimé, retiré par git) : fermé.
  const kept = sheetTabs.filter((t) => t.kind === "empty" || tabItem(t));
  if (kept.length < sheetTabs.length) {
    const active = sheetTabs[sheetActive];
    setSheetTabs(kept, kept.includes(active) ? kept.indexOf(active) : sheetTabs.slice(0, sheetActive).filter((t) => kept.includes(t)).length);
  }
  // Sans onglet, le panneau reste une bande, prête à l'ouvrir.
  const collapsed = !sheetTabs.length || layout.collapsed;
  document.body.classList.toggle("sheet-open", !collapsed);
  document.body.classList.toggle("sheet-min", collapsed);
  el.classList.toggle("collapsed", collapsed);
  const tab = sheetTabs[sheetActive];
  el.hidden = false;
  if (collapsed) {
    el.innerHTML = strip();
    markRow("");
    return;
  }
  el.innerHTML =
    '<div class="sheet-resize" role="separator" aria-orientation="vertical" aria-label="Largeur du panneau" title="Largeur du panneau" tabindex="0" data-sheet-resize></div>' +
    tabBar() +
    (tab.kind === "entry" ? entryView(tabItem(tab)) : tab.kind === "question" ? questionView(tabItem(tab)) : searchView(tab));
  el.hidden = false;
  markRow(
    tab.kind === "entry"
      ? 'tr[data-entry-row="' + CSS.escape(tab.id) + '"]'
      : tab.kind === "question"
        ? 'tr[data-question-row="' + CSS.escape(tab.id) + '"]'
        : "",
  );
  if (tab.kind === "entry") loadHistory();
}
function entryView(x) {
  const id = x.entry_id;
  const archived = !!x.archived_at,
    reflecting = isReflection(x),
    // Évolution : hors du périmètre facturé, rien à implémenter (comme la réflexion).
    evolving = isEvolution(x),
    asked = ficheQuestions(x);
  return (
    '<div class="sheet-head"><h2>' +
    refTag(ficheRef(x)) +
    h(x.title) +
    '</h2></div><div class="sheet-body modal-body">' +
    badge(x.category) +
    (archived ? archivedNote(x) : "") +
    ficheText(x, "sheet-text") +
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
              '<button class="text-link" data-question-sheet="' +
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
    citedBy(ficheRef(x), x) +
    codeCheckInfo(x, { readOnly: archived || reflecting || evolving }) +
    // Commentaire IA : celui de la carte, gardé avec la fiche ; pas de nouvelle demande depuis la fiche.
    (x.ai_review || x.review_job ? aiReviewInfo(x, { readOnly: archived }) : "") +
    (archived ? "" : fixInfo(x)) +
    commentThread(entryComments(id), { entry: id }, { draft: commentDrafts.get(id) || "" }) +
    historyZone(id) +
    ((archived || reflecting || evolving) && !x.external_ticket ? "" : ficheTicket(x)) +
    '<div class="actions">' +
    (reflecting && !archived
      ? '<button class="primary" data-decide="' + h(id) + '">' + icon("check") + "Décider</button>"
      : "") +
    (evolving && !archived
      ? '<button class="primary" data-include="' + h(id) + '">' + icon("book") + "Inclure au périmètre</button>"
      : "") +
    (archived
      ? '<button class="outline" data-restore="' +
        h(id) +
        '">' +
        icon("history") +
        'Restaurer</button><button class="outline danger" data-delete-fiche="' +
        h(id) +
        '">' +
        icon("trash") +
        "Supprimer</button>"
      : '<button class="outline" data-revise="' +
        h(id) +
        '">' +
        icon("edit") +
        'Proposer une mise à jour</button><button class="outline" data-archive="' +
        h(id) +
        '">' +
        icon("box") +
        "Archiver</button>") +
    "</div></div>"
  );
}
// Mise à jour d'une fiche, soumise à l'arbitrage ; over : valeurs proposées (correction IA).
export function reviseModal(id, over = {}) {
  const x = data.entries.find((r) => r.entry_id === id);
  modal(
    "Mettre à jour la fiche",
    editForm({ ...x, ...over }) +
      propsEditor(x) +
      '<div class="actions"><button class="primary" data-revision="' +
      h(x.entry_id) +
      '">Soumettre à l’arbitrage</button></div>',
  );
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
// Décider une fiche : son périmètre (masqué en réflexion) se choisit alors.
function decideModal(id) {
  const x = data.entries.find((r) => r.entry_id === id);
  modal(
    "Décider " + (ficheRef(x) ? h(ficheRef(x)) + " · " : "") + h(x.title),
    (takes(x, "scope")
      ? '<form class="props decide-scope"><div class="prop"><span class="prop-label">' +
        icon("target", "mini") +
        "Périmètre</span>" +
        segmented("scope", scopes, x.scope || evolution) +
        "</div></form>"
      : "") +
      questionDrops(x) +
      '<div class="actions"><button class="primary" data-decide-confirm="' +
      h(id) +
      '">' +
      icon("check") +
      "Décider</button></div>",
  );
}
async function decide(id, drops = [], scope) {
  const x = data.entries.find((e) => e.entry_id === id);
  await api("/api/wiki/update", {
    entry: x.entry_id,
    base_rev: x.entry_rev,
    changes: { maturity: decided, ...(scope ? { scope } : {}) },
    drop_questions: drops,
  });
  if ($("#dialog").open) closeModal();
  await load();
  entryModal(x.entry_id);
  const now = data.entries.find((e) => e.entry_id === id);
  toast(
    (ficheRef(x) || "La fiche") +
      (now && isEvolution(now) ? " est décidée : elle rejoint les évolutions." : " est décidée : elle entre dans le wiki."),
  );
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
// Enregistrements des tags d'une fiche, l'un après l'autre (chacun part de la
// révision laissée par le précédent).
let tagSaves = Promise.resolve();
export function saveSheetTags(form) {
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
// Actions des boutons.
onAction({
  entry: async (d) => {
    entryModal(d.entry);
  },
  questionSheet: async (d) => {
    questionSheet(d.questionSheet);
  },
  sheetTab: async (d) => {
    setSheetTabs(sheetTabs, Number(d.sheetTab));
    layout.collapsed = false;
    setLayout({});
    showSheet();
  },
  sheetClose: async (d) => {
    closeTab(Number(d.sheetClose));
  },
  revise: async (d) => {
    reviseModal(d.revise);
  },
  revision: async (d) => {
    setBusy(true);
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
  },
  archive: async (d) => {
    archiveModal(d.archive);
  },
  archiveConfirm: async (d) => {
    setBusy(true);
    await setArchived(d.archiveConfirm, true, $("#archive-reason").value.trim(), chosenDrops());
  },
  restore: async (d) => {
    setBusy(true);
    await setArchived(d.restore, false);
  },
  deleteFiche: async (d) => {
    const x = data.entries.find((r) => r.entry_id === d.deleteFiche);
    modal(
      "Supprimer " + (ficheRef(x) ? h(ficheRef(x)) + " · " : "") + h(x.title),
      '<p class="meta">Suppression définitive : la fiche, ses versions, ses commentaires, ses analyses et son ticket. ' +
        "Ses questions restent, sans fiche. Son fichier quitte le wiki du dépôt.</p>" +
        '<div class="actions"><button class="primary danger" data-delete-fiche-confirm="' +
        h(x.entry_id) +
        '">' +
        icon("trash") +
        "Supprimer</button></div>",
    );
  },
  deleteFicheConfirm: async (d) => {
    setBusy(true);
    const x = data.entries.find((r) => r.entry_id === d.deleteFicheConfirm);
    await api("/api/wiki/delete", { entry: x.entry_id, base_rev: x.entry_rev });
    closeModal();
    await load();
    toast((ficheRef(x) || "Fiche") + " supprimée.");
  },
  decide: async (d) => {
    // Périmètre à choisir ou questions ouvertes (classées sans suite) : on les règle d'abord.
    const x = data.entries.find((e) => e.entry_id === d.decide);
    if (takes(x, "scope") || ficheQuestions(x).length) return decideModal(d.decide);
    setBusy(true);
    await decide(d.decide);
  },
  decideConfirm: async (d) => {
    setBusy(true);
    await decide(d.decideConfirm, chosenDrops(), $('#dialog [name="scope"]:checked')?.value);
  },
  // Évolution incluse au périmètre : elle entre dans le wiki.
  include: async (d) => {
    const x = data.entries.find((e) => e.entry_id === d.include);
    setBusy(true);
    await api("/api/wiki/update", { entry: x.entry_id, base_rev: x.entry_rev, changes: { scope: included } });
    await load();
    toast((ficheRef(x) || "La fiche") + " est incluse au périmètre : elle entre dans le wiki.");
  },
});
onAct({
  "new-tab": async () => {
    newTab();
  },
  "collapse-sheet": async () => {
    setCollapsed(true);
  },
  "expand-sheet": async () => {
    if (!sheetTabs.length) newTab();
    else setCollapsed(false);
  },
});
