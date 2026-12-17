// Saisies et changements de champs communs à plusieurs vues.
import { decided, evolution, included, reflection, template, undecided, unspecified, withoutEmptySections } from "/shared/model.js";
import { actionFor } from "./actions.js";
import { fixDrafts } from "./agents.js";
import { $, addTags, propsEditor, readProps } from "./base.js";
import { boardSets, setBoardParty, setBoardSets } from "./board.js";
import { api, load, main, render, toast } from "./core.js";
import { warn } from "./dialog.js";
import { journalFilters, resetJournalPage } from "./journal.js";
import { party, partyChange, partyKey, setParty } from "./party.js";
import { answerDrafts, saveQuestionTags, setQuestionFrom, setQuestionTag, setQuestionTo } from "./questions.js";
import { changeDraft, current, reviewFoot, setGrouping } from "./review.js";
import { saveSheetTags } from "./sheet.js";
import { busy, data, selected, setBusy, setCategory, setSearch } from "./state.js";
import { wikiFilter } from "./wiki.js";

document.addEventListener("input", (e) => {
  const t = e.target;
  if (t.id === "search") {
    setSearch(t.value);
    const pos = t.selectionStart;
    main();
    $("#search").focus();
    $("#search").setSelectionRange(pos, pos);
  }
  // Livraison pour un périmètre « Inclus », jalon pour une évolution ; le
  // périmètre ne compte pas en réflexion.
  if (t.name === "scope") {
    const delivery = t.form?.querySelector("[data-delivery]"),
      milestone = t.form?.querySelector("[data-milestone]");
    if (delivery) delivery.hidden = t.value !== included;
    if (milestone) milestone.hidden = t.value !== evolution;
  }
  if (t.name === "maturity") {
    const scope = t.form?.querySelector("[data-scope-props]");
    if (scope) scope.hidden = t.value === reflection;
  }
  if (t.dataset.answer) answerDrafts.set(t.dataset.answer, t.value);
  if (t.dataset.fixDraft) fixDrafts.set(t.dataset.fixDraft, t.value);
  if (t.matches("[data-tag-input]") && t.value.includes(",")) addTags(t);
  // Tags d'une fiche publiée : enregistrés aussitôt (nouvelle révision).
  if (t.name === "tags" && t.closest("[data-sheet-tags]")) saveSheetTags(t.closest("[data-sheet-tags]"));
  // Tags d'une question : enregistrés aussitôt, quel que soit son état.
  if (t.name === "tags" && t.closest("[data-question-tags]")) return saveQuestionTags(t.closest("[data-question-tags]"));
  if (t.closest("#detail") && t.name) {
    changeDraft(
      t.name,
      t.name === "stakeholders" || t.name === "tags" ? readProps(t.form)[t.name] : t.type === "checkbox" ? t.checked : t.value,
    );
    // La sortie suit la maturité et le périmètre choisis.
    const foot = $("#detail .detail-foot"),
      card = data.proposals.find((p) => p.id === selected);
    if ((t.name === "maturity" || t.name === "scope") && foot && card) foot.outerHTML = reviewFoot(current(card));
  }
});
// Les formulaires de propriétés ne s'envoient jamais (Entrée dans un champ).
document.addEventListener("submit", (e) => e.preventDefault());
document.addEventListener("keydown", (e) => {
  if (e.key !== "Enter" || !e.target.matches?.("[data-tag-input]")) return;
  e.preventDefault();
  e.stopPropagation();
  addTags(e.target);
});
document.addEventListener("change", async (e) => {
  const t = e.target;
  try {
    if (t.id === "deck-group") {
      setGrouping(t.value);
      main();
    }
    if (t.id === "category") {
      setCategory(t.value);
      main();
    }
    if (t.id === "party-pick") {
      setParty(t.value);
      localStorage.setItem(partyKey(), party);
      main();
    }
    if (t.id === "question-from" || t.id === "question-to" || t.id === "question-tag") {
      if (t.id === "question-from") setQuestionFrom(t.value);
      else if (t.id === "question-tag") setQuestionTag(t.value);
      else setQuestionTo(t.value);
      main();
    }
    if (partyChange(t)) return;
    if (t.dataset.wikiFilter) {
      wikiFilter[t.dataset.wikiFilter] = t.value;
      main();
    }
    if (t.dataset.journalFilter) {
      journalFilters[t.dataset.journalFilter] = t.value;
      resetJournalPage();
      main();
    }
    if (t.id === "board-party") {
      setBoardParty(t.value);
      main();
    }
    if (t.dataset.boardSet) {
      setBoardSets(t.checked
        ? [...boardSets, t.dataset.boardSet]
        : boardSets.filter((k) => k !== t.dataset.boardSet));
      main();
    }
    if (t.id === "current-delivery") {
      data.settings = await api("/api/settings", { currentDelivery: t.value });
      render();
      toast(t.value ? "Version en cours : " + t.value + "." : "Aucune version en cours.");
    }
    if (t.id === "fiche-source") $("#fiche-quote").hidden = !t.value;
    if (t.matches("[data-tag-input]")) addTags(t);
    // Gabarit pas encore rempli : celui du type choisi.
    if (t.name === "edit-category") {
      const body = $("#edit-body");
      if (body && !withoutEmptySections(body.value)) {
        body.value = template(t.value);
        body.rows = 14;
      }
    }
    // Nouvelle fiche : les propriétés suivent le type choisi.
    if (t.name === "edit-category" && $("#dialog form.props")) {
      const form = $("#dialog form.props");
      const kept = Object.fromEntries(Object.entries(readProps(form)).filter(([, v]) => v !== undefined));
      form.outerHTML = propsEditor({
        maturity: decided,
        scope: evolution,
        delivery: undecided,
        milestone: unspecified,
        priority: "",
        stakeholders: [],
        tags: [],
        ...kept,
        category: t.value,
      });
    }
    if (t.id === "source-kind") {
      await api("/api/sources/kind", { source: t.dataset.kindSource, kind: t.value });
      await load();
      toast(t.value ? "Catégorie : " + t.value + "." : "Catégorie retirée.");
    }
  } catch (err) {
    warn(err);
    if (t.id === "current-delivery") render();
  }
});
// Clic sur un bouton : son action (actions.js), une à la fois.
document.addEventListener("click", async (e) => {
  const t = e.target.closest('button, [role="button"]:not([aria-disabled])'),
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
  const run = actionFor(d);
  if (!run) return;
  try {
    await run(d, t, e);
  } catch (err) {
    warn(err);
  } finally {
    setBusy(false);
    t.disabled = false;
  }
});
