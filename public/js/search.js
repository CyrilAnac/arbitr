// Onglet vide du panneau latéral : une barre de recherche enrichie. Le texte
// cherche les fiches, questions et sources ; il peut aussi devenir une
// question posée à l'IA (réponse appuyée sur le projet), ou le début d'une
// question ou d'une fiche, créée telle quelle ou rédigée par l'IA. Demandes à
// l'IA : table asks (locale), travail du runner (sorte ask).
import { decided } from "/shared/model.js";
import { onAct, onAction } from "./actions.js";
import { agentButton, agentNote, aiDocuments, waitLabel } from "./agents.js";
import { $, ficheRef, h, icon, isEvolution, isReflection, linked, plain, questionRef, rich } from "./base.js";
import { api, load, runState } from "./core.js";
import { questionModal } from "./questions.js";
import { poll } from "./refresh.js";
import { data, setBusy, setSheetTabs, sheetActive, sheetTabs } from "./state.js";
import { newFicheModal } from "./wiki.js";

const fold = (t) =>
  String(t ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
const searchTab = () => (sheetTabs[sheetActive]?.kind === "empty" ? sheetTabs[sheetActive] : null);
// Onglet modifié en place : gardé dans le navigateur, sans nouveau rendu.
const saveTab = (change) => {
  const tab = searchTab();
  if (!tab) return;
  Object.assign(tab, change);
  setSheetTabs(sheetTabs, sheetActive);
};
const askOf = (id) => data.asks.find((a) => a.id === id);
// Titre de l'onglet : le texte saisi, sinon la dernière demande.
export const searchTitle = (tab) =>
  (tab.text || "").trim() || askOf((tab.asks || [])[0])?.text || "Nouvel onglet";

// Éléments trouvés : identifiant exact, puis titre, puis contenu.
const statusLabel = { open: "Ouverte", answered: "Répondue", dropped: "Sans suite" };
function hits(text) {
  const words = fold(text).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const ref = fold(text.trim()).replace(/^@/, "");
  const items = [
    ...data.entries
      .filter((e) => e.published)
      .map((e) => ({
        attr: 'data-entry="' + h(e.entry_id) + '"',
        mark: isReflection(e) ? "idea" : isEvolution(e) ? "evolution" : "book",
        ref: ficheRef(e),
        title: e.title,
        body: e.body,
        sub: [e.category, e.archived_at ? "Archivée" : isReflection(e) ? "En réflexion" : isEvolution(e) ? "Évolution" : ""]
          .filter(Boolean)
          .join(" · "),
      })),
    ...data.questions.map((q) => ({
      attr: 'data-question-sheet="' + h(q.id) + '"',
      mark: "question",
      ref: questionRef(q),
      title: q.title,
      body: [q.body, q.answer].filter(Boolean).join(" "),
      sub: "Question · " + statusLabel[q.status],
    })),
    ...data.sources.map((s) => ({
      attr: 'data-source="' + h(s.id) + '"',
      mark: s.key_document ? "key" : "source",
      ref: "",
      title: s.title,
      body: "",
      sub: s.key_document ? "Document clé" : "Source",
    })),
  ];
  const score = (x) => {
    if (x.ref && (fold(x.ref) === ref || fold(x.ref).replace(/^\D+-/, "") === ref)) return 0;
    const title = fold(x.title);
    if (title.startsWith(fold(text.trim()))) return 1;
    if (words.every((w) => title.includes(w))) return 2;
    const all = title + " " + fold(x.ref) + " " + fold(plain(x.body));
    return words.every((w) => all.includes(w)) ? 3 : -1;
  };
  return items
    .map((x) => [score(x), x])
    .filter(([s]) => s >= 0)
    .sort((a, b) => a[0] - b[0])
    .slice(0, 12)
    .map(([, x]) => x);
}
const hit = (attr, mark, title, sub = "", ref = "") =>
  '<button class="search-hit" ' +
  attr +
  ">" +
  icon(mark, "mini") +
  (ref ? '<span class="ref">' + h(ref) + "</span>" : "") +
  '<span class="hit-title">' +
  h(title) +
  "</span>" +
  (sub ? '<span class="hit-sub">' + h(sub) + "</span>" : "") +
  "</button>";
function results(tab) {
  const text = (tab.text || "").trim();
  if (!text) return '<div class="search-results" data-search-results></div>';
  const found = hits(text);
  const ai = (mode) => 'data-ask="' + mode + '"' + agentButton();
  return (
    '<div class="search-results" data-search-results>' +
    (found.length
      ? found.map((x) => hit(x.attr, x.mark, x.title, x.sub, x.ref)).join("")
      : '<p class="empty">Aucune fiche, question ni source trouvée.</p>') +
    '<div class="search-actions">' +
    hit(ai("answer") + ' aria-keyshortcuts="Control+Enter"', "spark", "Demander à l'IA", "Réponse avec le wiki, les sources et les questions") +
    hit('data-act="search-question"', "question", "Nouvelle question", "Avec ce texte") +
    hit(ai("question"), "spark", "Rédiger la question avec l'IA") +
    hit('data-act="search-fiche"', "book", "Nouvelle fiche", "Avec ce texte") +
    hit(ai("fiche"), "spark", "Rédiger la fiche avec l'IA") +
    "</div></div>"
  );
}

// Demande à l'IA et son résultat.
const modeLabel = { answer: "Question à l'IA", question: "Question rédigée", fiche: "Fiche rédigée" };
const askState = (a) => {
  const job = data.jobs.find((j) => j.kind === "ask" && j.target === a.id);
  return job ? runState(job) : a.result ? "done" : "failed";
};
export const askInFlight = () => data.jobs.some((j) => j.kind === "ask" && !j.error);
const refList = (label, mark, list, attr) =>
  list.length
    ? '<div class="ai-group"><div class="label">' +
      icon(mark) +
      label +
      "</div>" +
      list
        .map((x) => '<div class="ai-ref"><button class="text-link" ' + attr + '="' + h(x.id) + '">' + h(x.title) + "</button><p>" + linked(x.note) + "</p></div>")
        .join("") +
      "</div>"
    : "";
function draftView(a, r) {
  const facts =
    a.mode === "fiche"
      ? [r.category, r.category === "Glossaire" ? "" : r.maturity]
      : ["Pour : " + (r.asked_to || "À définir"), r.priority ? "Priorité " + r.priority : ""];
  const linkedFiche = a.mode === "question" && data.entries.find((e) => e.entry_id === r.entry);
  return (
    '<div class="ask-draft"><strong>' +
    h(r.title) +
    "</strong>" +
    (r.body ? rich(r.body) : "") +
    '<p class="meta">' +
    h([...facts, ...(r.tags || []).map((t) => "#" + t)].filter(Boolean).join(" · ")) +
    "</p>" +
    (linkedFiche
      ? '<p class="meta">Fiche : <button class="text-link" data-entry="' + h(linkedFiche.entry_id) + '">' + h([ficheRef(linkedFiche), linkedFiche.title].filter(Boolean).join(" · ")) + "</button></p>"
      : "") +
    '</div><p class="agent-comment">' +
    linked(r.note) +
    "</p>"
  );
}
function askCard(a) {
  const state = askState(a);
  const head =
    '<div class="excerpt-title">' +
    icon("spark") +
    h(modeLabel[a.mode]) +
    (state === "done"
      ? ""
      : '<span class="check-state ' + state + '">' + h(state === "running" ? "En cours" : state === "failed" ? "Échec" : waitLabel()) + "</span>") +
    '<button class="tab-close ask-close" aria-label="Retirer de l\'onglet" title="Retirer de l\'onglet" data-ask-close="' +
    h(a.id) +
    '">' +
    icon("close", "mini") +
    "</button></div>" +
    '<blockquote class="ask-text">' +
    linked(a.text) +
    "</blockquote>";
  let body;
  if (state === "failed") {
    const job = data.jobs.find((j) => j.kind === "ask" && j.target === a.id);
    body =
      '<p class="agent-comment">' +
      h(job?.error || "Demande interrompue.") +
      '</p><div class="code-check-foot"><button class="outline" data-ask-retry="' +
      h(a.id) +
      '"' +
      agentButton() +
      ">" +
      icon("history") +
      "Relancer</button></div>";
  } else if (state !== "done")
    body = '<div class="check-progress' + (state === "running" ? " on" : "") + '"></div>' + (state === "running" ? "" : agentNote());
  else {
    const r = JSON.parse(a.result);
    body =
      (a.mode === "answer"
        ? rich(r.answer, "ask-answer") +
          refList("Wiki", "book", r.wiki, "data-entry") +
          refList("Questions", "question", r.questions, "data-question-sheet") +
          aiDocuments(r.sources, "Sources", "source")
        : draftView(a, r)) +
      '<div class="code-check-foot"><span class="meta">' +
      h(new Date(a.answered_at).toLocaleString("fr-FR")) +
      "</span>" +
      (a.mode === "answer"
        ? ""
        : '<button class="primary" data-ask-use="' +
          h(a.id) +
          '">' +
          icon(a.mode === "fiche" ? "book" : "question") +
          (a.mode === "fiche" ? "Créer la fiche" : "Ouvrir la question") +
          "</button>") +
      "</div>";
  }
  return '<div class="excerpt ai-review ask" data-ask-card="' + h(a.id) + '">' + head + body + "</div>";
}
export const askList = (tab) =>
  '<div class="ask-list" data-ask-list>' +
  (tab.asks || [])
    .map(askOf)
    .filter(Boolean)
    .map(askCard)
    .join("") +
  "</div>";

export function searchView(tab) {
  return (
    '<div class="sheet-body search-tab"><label class="search-field">' +
    icon("search") +
    '<textarea rows="2" aria-label="Rechercher, demander à l\'IA ou commencer une question ou une fiche" data-search-field>' +
    h(tab.text || "") +
    "</textarea></label>" +
    results(tab) +
    askList(tab) +
    "</div>"
  );
}

// Saisie : résultats et titre de l'onglet mis à jour sans toucher au champ.
document.addEventListener("input", (e) => {
  if (!e.target.matches?.("#sheet [data-search-field]")) return;
  const tab = searchTab();
  if (!tab) return;
  saveTab({ text: e.target.value });
  $("#sheet [data-search-results]").outerHTML = results(tab);
  const title = $("#sheet .sheet-tab.on .tab-title");
  if (title) title.textContent = searchTitle(tab);
});
// ↓ du champ vers les résultats, ↑ / ↓ entre eux ; Ctrl+Entrée demande à l'IA.
document.addEventListener(
  "keydown",
  (e) => {
    const field = e.target.matches?.("#sheet [data-search-field]");
    const onHit = e.target.matches?.("#sheet .search-hit");
    if (!field && !onHit) return;
    if (field && e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      $('#sheet [data-ask="answer"]')?.click();
      return;
    }
    if (!["ArrowDown", "ArrowUp"].includes(e.key) || e.shiftKey || e.altKey || e.ctrlKey || e.metaKey) return;
    if ($(".mention-list:not([hidden])")) return;
    const list = [...document.querySelectorAll("#sheet .search-hit:not([disabled])")];
    if (field) {
      if (e.key !== "ArrowDown" || e.target.selectionStart !== e.target.value.length || !list.length) return;
      list[0].focus();
    } else {
      const i = list.indexOf(e.target) + (e.key === "ArrowDown" ? 1 : -1);
      if (i < 0) $("#sheet [data-search-field]").focus();
      else list[Math.min(i, list.length - 1)].focus();
    }
    e.preventDefault();
    e.stopPropagation();
  },
  true,
);
export const focusSearch = () => {
  const field = $("#sheet [data-search-field]");
  if (!field) return;
  field.focus();
  field.setSelectionRange(field.value.length, field.value.length);
};

// Texte du champ : titre s'il tient sur une ligne courte, sinon contenu.
const typed = () => {
  const text = (searchTab()?.text || "").trim();
  return text.length <= 250 && !text.includes("\n") ? { title: text, body: "" } : { title: "", body: text };
};
onAction({
  ask: async (d) => {
    const tab = searchTab();
    const text = (tab?.text || "").trim();
    if (!text) return;
    setBusy(true);
    const r = await api("/api/asks", { mode: d.ask, text });
    saveTab({ text: "", asks: [r.id, ...(tab.asks || [])] });
    await load();
    poll(1500);
  },
  askRetry: async (d) => {
    setBusy(true);
    await api("/api/asks/retry", { id: d.askRetry });
    await load();
    poll(1500);
  },
  askClose: async (d) => {
    saveTab({ asks: (searchTab()?.asks || []).filter((x) => x !== d.askClose) });
    $('#sheet [data-ask-card="' + d.askClose + '"]')?.remove();
  },
  askUse: async (d) => {
    const a = askOf(d.askUse);
    const r = JSON.parse(a.result);
    if (a.mode === "fiche") newFicheModal(r.maturity, r);
    else questionModal("", "", r);
  },
});
onAct({
  "search-question": async () => {
    questionModal("", "", typed());
  },
  "search-fiche": async () => {
    newFicheModal(decided, typed());
  },
});
