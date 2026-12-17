// Clavier : carte visée, raccourcis.
import { onAct } from "./actions.js";
import { $, h } from "./base.js";
import { modal, warn } from "./dialog.js";
import { moveCard, reorderSetting } from "./drag.js";
import { questionDeck, questionShown } from "./questions.js";
import { canUndo, step, undoDecision } from "./review.js";
import { closeTab, entryModal, foldSheet, newTab, questionSheet, toggleSheet } from "./sheet.js";
import { busy, data, deckId, setBusy, sheetEntry, sheetQuestion, view } from "./state.js";
import { partyShown } from "./party.js";
import { wikiShown } from "./wiki.js";
import { journalShown } from "./journal.js";

export const typing = (e) => e.target.closest?.("input, textarea, select, [contenteditable]");
// Au clavier, comme sur un tableau Trello : les raccourcis visent la carte (ou
// la valeur des paramètres) sous la souris, sinon celle qui a le focus.
// Entrée ouvre une carte des vues ; Alt+← / Alt+→ la déplace vers la colonne
// voisine, ou déplace une valeur des paramètres.
const hoverable = ".board-card[data-move], [data-setting-key]";
export let hovered = null;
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
// Raccourci d'un élément (aria-keyshortcuts) rappelé dans son infobulle, au
// premier survol : son libellé, puis la touche (« Écarter (X) »).
const keyNames = { Shift: "Maj", Alt: "Alt", Control: "Ctrl", Meta: "⌘", ArrowLeft: "←", ArrowRight: "→", ArrowUp: "↑", ArrowDown: "↓", Escape: "Échap", Enter: "Entrée" };
const keyLabel = (keys) =>
  keys
    .split(" ")
    .map((k) => k.split("+").map((p) => keyNames[p] || p).join("+"))
    .join(" ou ");
document.addEventListener("mouseover", (e) => {
  const el = e.target.closest?.("[aria-keyshortcuts]");
  if (!el || el.dataset.keytip === el.getAttribute("aria-keyshortcuts")) return;
  const label = el.dataset.keytipLabel ?? (el.getAttribute("title") || el.getAttribute("aria-label") || el.textContent.trim());
  el.dataset.keytipLabel = label;
  el.dataset.keytip = el.getAttribute("aria-keyshortcuts");
  el.title = (label ? label + " " : "") + "(" + keyLabel(el.dataset.keytip) + ")";
});
// Raccourcis clavier, rappelés par « ? ».
const shortcuts = [
  [
    "Partout",
    [
      [["?"], "Raccourcis clavier"],
      [["/"], "Recherche de la page"],
      [["Échap"], "Fermer la fenêtre"],
      [["Maj", "T"], "Nouvel onglet du panneau"],
      [["Maj", "X"], "Fermer l'onglet du panneau"],
      [["Échap"], "Réduire le panneau"],
      [["Maj", "M"], "Réduire ou rouvrir le panneau"],
    ],
  ],
  [
    "Arbitrage",
    [
      [["←", "→"], "Carte précédente, suivante"],
      [["W"], "Wiki"],
      [["T"], "Wiki + ticket"],
      [["X"], "Écarter"],
      [["S"], "Enregistrer le brouillon"],
      [["Z"], "Annuler la dernière décision"],
    ],
  ],
  [
    "Wiki, questions, partie prenante · panneau ouvert",
    [[["↑", "↓"], "Ligne précédente, suivante"]],
  ],
  [
    "Vues et évolutions · carte sous la souris",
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
  // Dernière décision annulée, depuis l'arbitrage.
  if (e.key.toLowerCase() === "z" && !e.shiftKey && view === "review" && !busy && canUndo()) {
    e.preventDefault();
    setBusy(true);
    undoDecision()
      .catch(warn)
      .finally(() => setBusy(false));
  }
});
// Wiki, questions, partie prenante, journal : une ligne du tableau ouvre sa fiche (ou sa question)
// dans un nouvel onglet du panneau latéral ; ↑ / ↓ passent à la ligne voisine,
// dans le même onglet.
// Partout : Maj+T ouvre un onglet vide, Maj+X ferme l'onglet actif, Échap
// réduit le panneau, Maj+M le réduit ou le rouvre.
document.addEventListener("click", (e) => {
  const row = e.target.closest?.("tr[data-entry-row], tr[data-question-row]");
  if (!row || e.target.closest("button, a, input, select")) return;
  if (row.dataset.entryRow) entryModal(row.dataset.entryRow);
  else questionSheet(row.dataset.questionRow);
});
document.addEventListener("keydown", (e) => {
  if ($("#dialog").open || e.altKey || e.ctrlKey || e.metaKey || typing(e)) return;
  const sheetKey = e.shiftKey ? { KeyT: newTab, KeyX: closeTab, KeyM: toggleSheet }[e.code] : e.key === "Escape" && foldSheet;
  if (sheetKey) {
    e.preventDefault();
    sheetKey();
    return;
  }
  if ((!sheetEntry && !sheetQuestion) || e.shiftKey) return;
  // Lignes affichées : identifiants de fiches (wiki, réflexion), « e:… » / « q:… » (questions, partie prenante, journal).
  const fiches = view === "wiki" || view === "reflection";
  const shown = fiches ? wikiShown : view === "party" ? partyShown : view === "questions" ? questionShown : view === "journal" ? journalShown : null;
  if (typing(e) || !shown || (e.key !== "ArrowDown" && e.key !== "ArrowUp")) return;
  const at = fiches ? sheetEntry : sheetQuestion ? "q:" + sheetQuestion : "e:" + sheetEntry;
  const i = shown.indexOf(at),
    next = shown[i + (e.key === "ArrowDown" ? 1 : -1)];
  if (i < 0 || !next) return;
  e.preventDefault();
  // Parcours du tableau : la ligne voisine prend la place de l'onglet actif.
  if (next.startsWith("q:")) questionSheet(next.slice(2), true);
  else entryModal(next.replace(/^e:/, ""), true);
  document.querySelector("tr.on")?.scrollIntoView({ block: "nearest" });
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
// Pile de questions : → question suivante, ← question précédente.
document.addEventListener("keydown", (e) => {
  if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
  if (view !== "questions" || !questionDeck || busy || $("#dialog").open) return;
  if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  if (e.target.closest("input, textarea, select, [contenteditable]")) return;
  const button = $('[data-question-step="' + (e.key === "ArrowRight" ? 1 : -1) + '"]');
  if (!button || button.disabled) return;
  e.preventDefault();
  button.click();
});
// Actions des boutons.
onAct({
  shortcuts: async () => {
    shortcutsModal();
  },
});
