// Questions : liste, piles par destinataire, réponse, réponse proposée.
import { onAct, onAction } from "./actions.js";
import { hypothesisInfo, proposedAnswerInfo, waitLabel } from "./agents.js";
import { $, count, ficheRef, h, hero, icon, isReflection, priorityRank, questionRef, refTag } from "./base.js";
import { api, go, load, main, sourceName, toast } from "./core.js";
import { closeModal, modal } from "./dialog.js";
import { poll } from "./refresh.js";
import { excerpt, findBox, leaveCard } from "./review.js";
import { jobInFlight, jobState } from "./sources.js";
import { data, search, setBusy, view } from "./state.js";

// Questions ouvertes : origine (qui demande) et destinataire (pour qui), une
// pile par destinataire pour y répondre. Une réponse clôt la question et
// devient une source, dont le runner propose des cartes à arbitrer.
const agentOrigin = "Agent",
  allWho = "*";
export let questionTab = "open",
  questionFrom = allWho,
  questionTo = allWho,
  questionDeck = null,
  questionIndex = 0;
export const setQuestionDeck = (v) => (questionDeck = v);
export const setQuestionTo = (v) => (questionTo = v);
export const setQuestionFrom = (v) => (questionFrom = v);
export const answerDrafts = new Map();
export const who = (v) => v || "À définir";
function questionMatches(q) {
  return (
    (questionFrom === allWho || q.asked_by === questionFrom) &&
    (questionTo === allWho || q.asked_to === questionTo) &&
    (!search ||
      (questionRef(q) + " " + q.title + " " + q.body + " " + q.answer).toLocaleLowerCase("fr").includes(search.toLocaleLowerCase("fr")))
  );
}
// Destinataires dans l'ordre des paramètres, « À définir » en dernier.
function recipients(list) {
  const order = data.settings.stakeholders;
  const rank = (v) => (v ? (order.includes(v) ? order.indexOf(v) : order.length) : order.length + 1);
  return [...new Set(list.map((q) => q.asked_to))].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b, "fr"));
}
const byQuestionPriority = (a, b) => priorityRank(a.priority) - priorityRank(b.priority) || a.created.localeCompare(b.created);
function whoSelect(id, label, values, current) {
  return (
    '<select id="' +
    id +
    '" aria-label="' +
    label +
    '"><option value="' +
    allWho +
    '">' +
    label +
    " : toutes</option>" +
    values
      .map((v) => '<option value="' + h(v) + '"' + (v === current ? " selected" : "") + ">" + label + " : " + h(who(v)) + "</option>")
      .join("") +
    "</select>"
  );
}
// Questions ouvertes qui portent sur une fiche.
export const ficheQuestions = (x) =>
  data.questions.filter((q) => q.status === "open" && q.entry === x.entry_id).sort((a, b) => (a.ref || 0) - (b.ref || 0));
const questionFiche = (q) => q.entry && data.entries.find((e) => e.entry_id === q.entry);
// Où en est la fiche d'une question : en réflexion, ou décidée depuis.
const ficheMaturity = (e) =>
  isReflection(e) ? " · en réflexion" : { Décidé: " · décidée", Implémenté: " · implémentée" }[e.maturity] || "";
function questionChips(q) {
  const fiche = questionFiche(q);
  return (
    '<span class="chips"><span class="chip party">' +
    icon("users", "mini") +
    "De : " +
    h(who(q.asked_by)) +
    '</span><span class="chip party">' +
    icon("arrow", "mini") +
    "Pour : " +
    h(who(q.asked_to)) +
    "</span>" +
    (q.priority
      ? '<span class="chip priority' + (priorityRank(q.priority) === 0 ? " top" : "") + '">' + icon("flag", "mini") + h(q.priority) + "</span>"
      : "") +
    (fiche ? '<span class="chip">' + icon("book", "mini") + h(ficheRef(fiche) || fiche.title) + "</span>" : "") +
    (q.status === "open" && q.proposed_source
      ? '<span class="chip proposed">' + icon("source", "mini") + "Réponse trouvée</span>"
      : "") +
    "</span>"
  );
}
export function questionsView() {
  if (questionDeck) return questionDeckView();
  const all = data.questions,
    open = all.filter((q) => q.status === "open");
  const tabs = { open: "Ouvertes", answered: "Répondues", dropped: "Sans suite" };
  const shown = all.filter((q) => q.status === questionTab && questionMatches(q));
  const origins = [...new Set(["", ...data.settings.stakeholders, agentOrigin, ...all.map((q) => q.asked_by)])];
  const targets = [...new Set(["", ...data.settings.stakeholders, ...all.map((q) => q.asked_to)])];
  let body;
  if (questionTab === "open")
    body =
      recipients(shown)
        .map((to) => {
          const list = shown.filter((q) => q.asked_to === to).sort(byQuestionPriority);
          return (
            '<h2 class="section-title">' +
            icon("arrow") +
            "Pour : " +
            h(who(to)) +
            ' <span class="count">' +
            list.length +
            '</span><button class="primary section-action" data-question-deck="' +
            h(to) +
            '">' +
            icon("layers") +
            "Répondre</button></h2><div class=\"cards\">" +
            list
              .map(
                (q) =>
                  '<button class="tile" data-question-deck="' +
                  h(to) +
                  '" data-question="' +
                  h(q.id) +
                  '"><h3>' +
                  refTag(questionRef(q)) +
                  h(q.title) +
                  "</h3>" +
                  (q.body ? "<p>" + h(q.body) + "</p>" : "") +
                  questionChips(q) +
                  "</button>",
              )
              .join("") +
            "</div>"
          );
        })
        .join("") || '<p class="empty">Aucune question ouverte pour cette sélection.</p>';
  else
    body =
      '<div class="cards">' +
      (shown
        .sort((a, b) => (b.answered_at || b.created).localeCompare(a.answered_at || a.created))
        .map(
          (q) =>
            '<article class="tile"><h3>' +
            refTag(questionRef(q)) +
            h(q.title) +
            "</h3>" +
            (q.status === "answered" ? '<p class="answer">' + h(q.answer) + "</p>" : q.body ? "<p>" + h(q.body) + "</p>" : "") +
            questionChips(q) +
            '<div class="meta">' +
            (q.status === "answered"
              ? answerState(q)
              : '<button class="outline" data-question-reopen="' + h(q.id) + '">' + icon("history") + "Rouvrir</button>") +
            "</div></article>",
        )
        .join("") || '<p class="empty">Aucune question pour cette sélection.</p>') +
      "</div>";
  $("#main").innerHTML =
    hero(
      "Questions",
      count(open.length, "question ouverte", "questions ouvertes"),
      '<div class="hero-action"><button class="primary" data-act="new-question">' + icon("plus") + "Nouvelle question</button></div>",
    ) +
    '<div class="toolbar"><div class="tabs">' +
    Object.entries(tabs)
      .map(
        ([k, v]) =>
          '<button class="tab ' +
          (questionTab === k ? "on" : "") +
          '" data-question-tab="' +
          k +
          '">' +
          v +
          ' <span class="count">' +
          all.filter((q) => q.status === k && questionMatches(q)).length +
          "</span></button>",
      )
      .join("") +
    '</div><div class="actions">' +
    findBox("Rechercher une question") +
    whoSelect("question-from", "Origine", origins, questionFrom) +
    whoSelect("question-to", "Destinataire", targets, questionTo) +
    "</div></div>" +
    body;
}
// Réponse donnée : où en sont les cartes proposées à partir d'elle.
function answerState(q) {
  const job = data.source_jobs.find((j) => j.source === q.answer_source);
  const cards = data.proposals.filter((p) => p.source === q.answer_source);
  const date = new Date(q.answered_at).toLocaleDateString("fr-FR");
  // Répondue sur un autre poste (reçue par git) : ses cartes y ont été proposées.
  if (!q.answer_source) return "Répondue le " + date;
  // Réponse confirmée depuis une source déposée : la source, pas ses cartes.
  if (job && !job.title.startsWith("Réponse à " + questionRef(q) + " –"))
    return (
      "Répondue le " +
      date +
      ' · <button class="source-link" data-source="' +
      h(q.answer_source) +
      '">' +
      icon("source", "mini") +
      h(sourceName(q.answer_source)) +
      "</button>"
    );
  if (job && jobInFlight(job)) return "Répondue le " + date + " · " + h(jobState(job) === "running" ? "Analyse en cours" : waitLabel());
  if (job && jobState(job) === "failed") return "Répondue le " + date + " · Analyse en échec";
  return (
    "Répondue le " +
    date +
    " · " +
    (cards.length
      ? '<button class="source-link" data-deck="' + h(q.answer_source) + '">' + icon("layers", "mini") + count(cards.length, "carte proposée", "cartes proposées") + "</button>"
      : "Aucune carte proposée")
  );
}
// Pile d'un destinataire : les questions ouvertes de la sélection, une à la fois.
function openQuestionDeck(to, first) {
  const ids = data.questions
    .filter((q) => q.status === "open" && q.asked_to === to && questionMatches(q))
    .sort(byQuestionPriority)
    .map((q) => q.id);
  questionDeck = { to, ids };
  questionIndex = Math.max(0, ids.indexOf(first));
  main();
}
function questionDeckView() {
  const items = questionDeck.ids.map((id) => data.questions.find((q) => q.id === id)).filter((q) => q?.status === "open");
  questionIndex = Math.min(questionIndex, Math.max(0, items.length - 1));
  const q = items[questionIndex],
    total = questionDeck.ids.length,
    done = total - items.length;
  const under = Math.min(2, Math.max(0, items.length - questionIndex - 1));
  $("#main").innerHTML =
    '<div class="deck-bar"><button class="outline" data-question-back>' +
    icon("question") +
    "Questions</button><h1>Pour : " +
    h(who(questionDeck.to)) +
    '</h1><span class="deck-progress"><span class="subnum">' +
    done +
    " / " +
    total +
    '</span><progress aria-label="Questions traitées" value="' +
    done +
    '" max="' +
    Math.max(1, total) +
    '"></progress></span></div><div class="stack-zone"><div class="stack" data-under="' +
    under +
    '">' +
    (q
      ? '<i class="stack-sheet s2"></i><i class="stack-sheet s1"></i><section id="detail" class="panel stack-card">' +
        questionDetail(q, questionIndex + 1, items.length) +
        "</section>"
      : '<section id="detail" class="panel stack-card"><div class="empty"><h2>Pile traitée</h2><p>' +
        count(done, "question traitée", "questions traitées") +
        '.</p><button class="outline" data-question-back>Questions</button></div></section>') +
    "</div>" +
    (items.length > 1
      ? '<div class="stack-nav"><button class="outline" data-question-step="-1" ' +
        (questionIndex <= 0 ? "disabled" : "") +
        ' aria-keyshortcuts="ArrowLeft">← Précédente</button><span class="subnum">' +
        (questionIndex + 1) +
        " / " +
        items.length +
        '</span><button class="outline" data-question-step="1" ' +
        (questionIndex >= items.length - 1 ? "disabled" : "") +
        ' aria-keyshortcuts="ArrowRight">Suivante →</button></div>'
      : "") +
    "</div>";
}
function questionDetail(q, n, total) {
  return (
    '<div class="detail-head"><span class="row"><i class="pending-mark"></i>Question ouverte</span><span class="mono">' +
    String(n).padStart(2, "0") +
    " / " +
    String(total).padStart(2, "0") +
    '</span></div><div class="detail-body">' +
    questionBody(q) +
    '</div><div class="detail-foot">' +
    questionFoot(q) +
    "</div>"
  );
}
// Question dans le panneau latéral (son titre est dans l'en-tête) : ouverte,
// on y répond ; close, sa réponse ou son classement, et de quoi la rouvrir.
export function questionPanel(q) {
  if (q.status === "open") return questionBody(q, false) + '<div class="detail-foot">' + questionFoot(q) + "</div>";
  return (
    questionChips(q) +
    (q.status === "answered"
      ? '<p class="answer">' + h(q.answer) + '</p><p class="meta">' + answerState(q) + "</p>"
      : '<p class="meta">Classée sans suite <button class="outline" data-question-reopen="' + h(q.id) + '">' + icon("history") + "Rouvrir</button></p>") +
    (q.body ? '<p class="summary">' + h(q.body) + "</p>" : "") +
    ficheLink(q)
  );
}
const ficheLink = (q) => {
  const e = questionFiche(q);
  return e
    ? '<div class="excerpt"><button class="source-link" data-entry="' +
        h(q.entry) +
        '">' +
        icon("book", "mini") +
        h([ficheRef(e), e.title].filter(Boolean).join(" · ")) +
        ficheMaturity(e) +
        "</button></div>"
    : "";
};
const questionFoot = (q) =>
  '<button class="button" data-question-drop="' +
  h(q.id) +
  '">' +
  icon("close") +
  'Sans suite</button><button class="primary push" data-question-answer="' +
  h(q.id) +
  '">' +
  icon("check") +
  "Répondre</button>";
// Question ouverte : propriétés, contexte, fiche, extrait, réponse trouvée,
// hypothèse IA, champ de réponse. withTitle : titre affiché.
function questionBody(q, withTitle = true) {
  return (
    '<div class="row">' +
    questionChips(q) +
    '<button class="button push" data-question-edit="' +
    h(q.id) +
    '" aria-label="Modifier la question">' +
    icon("edit") +
    "Modifier</button></div>" +
    (withTitle ? '<h2 class="detail-title">' + refTag(questionRef(q)) + h(q.title).replace(/ ([?!:;»€%])/g, "&nbsp;$1") + "</h2>" : "") +
    (q.body ? '<p class="summary">' + h(q.body) + "</p>" : "") +
    ficheLink(q) +
    (q.source ? excerpt(q) : "") +
    proposedAnswerInfo(q) +
    hypothesisInfo(q) +
    '<label class="field answer-field"><span>Réponse</span><textarea id="answer" data-answer="' +
    h(q.id) +
    '" rows="4">' +
    h(answerDrafts.get(q.id) || "") +
    "</textarea></label>"
  );
}
// Nouvelle question, ou question modifiée (id).
function questionModal(id, entry = "") {
  const q = id
    ? data.questions.find((x) => x.id === id)
    : { title: "", body: "", asked_by: "", asked_to: questionDeck?.to ?? "", priority: "", entry };
  // Fiche concernée : les fiches en réflexion d'abord, celles qu'une réponse permettra de décider.
  const fiches = data.entries
    .filter((e) => e.published && (!e.archived_at || e.entry_id === q.entry))
    .sort((a, b) => isReflection(b) - isReflection(a) || (a.ref || 1e9) - (b.ref || 1e9));
  const choice = (name, label, values, v) =>
    '<label class="field"><span>' +
    label +
    '</span><select id="' +
    name +
    '">' +
    values.map((x) => '<option value="' + h(x) + '"' + (x === v ? " selected" : "") + ">" + h(who(x)) + "</option>").join("") +
    "</select></label>";
  const parties = data.settings.stakeholders;
  modal(
    id ? "Modifier la question " + h(questionRef(q)) : "Nouvelle question",
    '<label class="field"><span>Question</span><input id="question-title" class="full" maxlength="500" value="' +
      h(q.title) +
      '"></label><label class="field"><span>Contexte</span><textarea id="question-body" rows="3">' +
      h(q.body) +
      '</textarea></label><div class="form-grid">' +
      choice("q-by", "Origine", [...new Set(["", ...parties, agentOrigin, q.asked_by])], q.asked_by) +
      choice("q-to", "Destinataire", [...new Set(["", ...parties, q.asked_to])], q.asked_to) +
      choice("q-priority", "Priorité", [...new Set(["", ...data.settings.priorities, q.priority])], q.priority).replace(
        ">À définir<",
        ">Aucune<",
      ) +
      '</div><label class="field"><span>Fiche concernée</span><select id="q-entry"><option value="">Aucune</option>' +
      fiches
        .map(
          (e) =>
            '<option value="' +
            h(e.entry_id) +
            '"' +
            (e.entry_id === q.entry ? " selected" : "") +
            ">" +
            h([ficheRef(e), e.title].filter(Boolean).join(" · ") + (isReflection(e) ? " (en réflexion)" : "")) +
            "</option>",
        )
        .join("") +
      '</select></label><div class="actions"><button class="primary" data-question-save="' +
      h(id || "") +
      '">' +
      icon("save") +
      "Enregistrer</button></div>",
  );
}
// Actions des boutons.
const settleProposedAnswer = async (d) => {
  setBusy(true);
  const confirm = !!d.proposedConfirm;
  const qid = d.proposedConfirm || d.proposedDiscard;
  const play = confirm && questionDeck ? leaveCard() : () => {};
  await api("/api/questions/proposed", { id: qid, source: d.proposedSource, confirm });
  if (confirm) answerDrafts.delete(qid);
  await load();
  play();
  toast(confirm ? "Réponse confirmée." : "Réponse proposée écartée.");
};
const dropOrReopenQuestion = async (d) => {
  setBusy(true);
  const q = data.questions.find((x) => x.id === (d.questionDrop || d.questionReopen));
  const play = d.questionDrop && questionDeck ? leaveCard() : () => {};
  await api("/api/questions/status", { id: q.id, rev: q.rev, status: d.questionDrop ? "dropped" : "open" });
  await load();
  play();
  toast(d.questionDrop ? "Question classée sans suite." : "Question rouverte.");
};
onAction({
  requestHypothesis: async (d) => {
    setBusy(true);
    await api("/api/questions/hypothesis", { id: d.requestHypothesis });
    await load();
    poll(1500);
  },
  proposedConfirm: settleProposedAnswer,
  proposedDiscard: settleProposedAnswer,
  useProposed: async (d) => {
    const q = data.questions.find((x) => x.id === d.useProposed);
    const field = $("#answer");
    field.value = q.proposed_answer;
    answerDrafts.set(q.id, field.value);
    field.focus();
  },
  useHypothesis: async (d) => {
    const q = data.questions.find((x) => x.id === d.useHypothesis);
    const field = $("#answer");
    field.value = JSON.parse(q.ai_hypothesis).answer;
    answerDrafts.set(q.id, field.value);
    field.focus();
  },
  questionTab: async (d) => {
    questionTab = d.questionTab;
    main();
  },
  questionDeck: async (d) => {
    if (view !== "questions") {
      go("questions");
      questionFrom = allWho;
      questionTo = allWho;
    }
    openQuestionDeck(d.questionDeck, d.question);
  },
  questionBack: async () => {
    questionDeck = null;
    main();
  },
  questionStep: async (d) => {
    questionIndex += Number(d.questionStep);
    main();
  },
  questionEdit: async (d) => {
    questionModal(d.questionEdit);
  },
  questionFor: async (d) => {
    questionModal("", d.questionFor);
  },
  questionSave: async (d) => {
    setBusy(true);
    const q = data.questions.find((x) => x.id === d.questionSave);
    const fields = {
      title: $("#question-title").value,
      body: $("#question-body").value,
      asked_by: $("#q-by").value,
      asked_to: $("#q-to").value,
      priority: $("#q-priority").value,
      entry: $("#q-entry").value,
    };
    if (q) await api("/api/questions/update", { id: q.id, rev: q.rev, ...fields });
    else {
      const r = await api("/api/questions/open", fields);
      questionDeck?.ids.push(r.id);
    }
    await load();
    closeModal();
    toast(q ? "Question modifiée." : "Question ouverte.");
  },
  questionAnswer: async (d) => {
    setBusy(true);
    const q = data.questions.find((x) => x.id === d.questionAnswer);
    const answer = $("#answer").value.trim();
    if (!answer) throw Error("Réponse vide.");
    const play = leaveCard();
    await api("/api/questions/answer", { id: q.id, rev: q.rev, answer });
    answerDrafts.delete(q.id);
    await load();
    play();
    toast("Réponse enregistrée.");
    poll(1500);
  },
  questionDrop: dropOrReopenQuestion,
  questionReopen: dropOrReopenQuestion,
});
onAct({
  "new-question": async () => {
    questionModal();
  },
});
