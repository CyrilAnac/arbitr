// Travaux du runner vus depuis l'interface : agent, vérification du code, commentaire et hypothèse IA.
import { onAction } from "./actions.js";
import { $, h, icon, linked, rich } from "./base.js";
import { api, load, runState, sourceName, toast } from "./core.js";
import { poll } from "./refresh.js";
import { editModal } from "./review.js";
import { entryModal, reviseModal } from "./sheet.js";
import { data, setBusy, sheetEntry } from "./state.js";
import { slugClass } from "./tickets.js";

export const runnerOnline = () => {
  const seen = data.project.runner_seen;
  return !!seen && Date.now() - Date.parse(seen) < 30000;
};
// Raison pour laquelle l'agent du runner ne peut pas travailler, sinon "".
const agentError = () => (runnerOnline() && data.project.runner_agent_error) || "";
export const waitLabel = () =>
  !runnerOnline() ? "Aucun runner connecté" : agentError() ? "Agent indisponible" : "En attente";
// Attributs d'un bouton qui lance l'agent.
export const agentButton = () =>
  agentError() ? ' disabled title="' + h(agentError()) + '"' : "";
export const agentNote = () =>
  agentError() ? '<p class="agent-comment agent-off">' + h(agentError()) + "</p>" : "";
export function agentStatus() {
  const off = !runnerOnline(),
    error = agentError();
  return (
    '<span class="agent-status' +
    (off || error ? " off" : "") +
    '"' +
    (error ? ' title="' + h(error) + '"' : "") +
    ">" +
    icon("spark", "mini") +
    (off
      ? "Aucun runner connecté"
      : error
        ? "Agent indisponible"
        : h(data.project.runner_agent || "Agent")) +
    "</span>"
  );
}
export function checkState(card) {
  if (card.check_job) return runState(card.check_job);
  return card.code_status ? "done" : "none";
}
export const checkInFlight = (card) =>
  ["queued", "running"].includes(checkState(card)) && card.status !== "rejected";
// Date d'une analyse, et révision analysée si le contenu a changé depuis.
const analysisMeta = (at, rev) =>
  '<span class="meta">' +
  h(new Date(at).toLocaleString("fr-FR")) +
  (rev ? '<span class="stale">Sur la révision ' + rev + ", modifiée depuis</span>" : "") +
  "</span>";
// Résultat précédent, affiché pendant une relance ou après son échec.
const previous = (label, body, meta) =>
  '<div class="previous-analysis"><div class="label">Précédent : ' + h(label) + "</div>" + body + '<div class="code-check-foot">' + meta + "</div></div>";
const progress = (state) =>
  '<div class="check-progress' + (state === "running" ? " on" : "") + '"></div>' + (state === "running" ? "" : agentNote());
// readOnly : fiche archivée ou en réflexion, le résultat se lit sans relance.
export function codeCheckInfo(card, { readOnly = false } = {}) {
  const state = checkState(card);
  const relaunch = readOnly
    ? ""
    : '<button class="outline" data-request-check="' + h(card.id) + '"' + agentButton() + ">" + icon("history") + "Relancer</button>";
  if (state === "none")
    return readOnly
      ? ""
      : '<div class="code-check"><button class="outline" data-request-check="' +
          h(card.id) +
          '"' +
          agentButton() +
          ">" +
          icon("code") +
          "Vérifier dans le code</button>" +
          agentNote() +
          "</div>";
  const head = (label) =>
    '<div class="excerpt-title">' +
    icon("code") +
    "Vérification du code" +
    (label ? '<span class="check-state ' + state + '">' + h(label) + "</span>" : "") +
    "</div>";
  const body = card.code_status ? '<p class="agent-comment">' + linked(card.code_comment) + "</p>" : "",
    meta = card.code_status ? analysisMeta(card.checked_at, card.code_rev) : "",
    before = card.code_status ? previous(card.code_status, body, meta) : "";
  if (state === "done")
    return '<div class="excerpt code-check">' + head(card.code_status) + body + '<div class="code-check-foot">' + meta + relaunch + "</div></div>";
  if (state === "failed")
    return (
      '<div class="excerpt code-check">' +
      head("Sans constat") +
      '<p class="agent-comment">' +
      h(card.check_job?.error) +
      '</p><div class="code-check-foot">' +
      relaunch +
      "</div>" +
      before +
      "</div>"
    );
  return '<div class="excerpt code-check">' + head(state === "running" ? "En cours" : waitLabel()) + progress(state) + before + "</div>";
}
// Commentaire IA : wiki, documents clés et vérification du code.
export function aiState(card) {
  if (card.review_job) return runState(card.review_job);
  return card.ai_review ? "done" : "none";
}
export const aiInFlight = (card) =>
  ["queued", "running"].includes(aiState(card)) && card.status !== "rejected";
export function aiReviewInfo(card, { readOnly = false } = {}) {
  const state = aiState(card);
  const head = (label, cls = state) =>
    '<div class="excerpt-title">' +
    icon("spark") +
    "Commentaire IA" +
    (label ? '<span class="check-state ' + cls + '">' + h(label) + "</span>" : "") +
    "</div>";
  const button = (label) =>
    readOnly
      ? ""
      : '<button class="outline" data-request-ai="' +
        h(card.id) +
        '"' +
        agentButton() +
        ">" +
        icon(label === "Relancer" ? "history" : "spark") +
        label +
        "</button>";
  if (state === "none")
    return readOnly ? "" : '<div class="excerpt ai-review">' + head("") + button("Générer") + agentNote() + "</div>";
  const r = card.ai_review ? JSON.parse(card.ai_review) : null;
  const body = r
      ? '<p class="agent-comment">' +
        linked(r.summary) +
        "</p>" +
        (r.wiki.length
          ? '<div class="ai-group"><div class="label">' +
            icon("book") +
            "Wiki</div>" +
            r.wiki
              .map(
                (w) =>
                  '<div class="ai-ref"><span class="ai-relation ' +
                  h(slugClass(w.relation)) +
                  '">' +
                  h(w.relation) +
                  '</span><button class="text-link" data-entry="' +
                  h(w.id) +
                  '">' +
                  h(w.title) +
                  "</button><p>" +
                  linked(w.note) +
                  "</p></div>",
              )
              .join("") +
            "</div>"
          : "") +
        aiDocuments(r.documents)
      : "",
    meta = r ? analysisMeta(card.ai_at, card.ai_rev) : "",
    before = r ? previous(r.recommendation, body, meta) : "";
  if (state === "failed")
    return (
      '<div class="excerpt ai-review">' +
      head("Sans commentaire") +
      '<p class="agent-comment">' +
      h(card.review_job?.error) +
      '</p><div class="code-check-foot">' +
      button("Relancer") +
      "</div>" +
      before +
      "</div>"
    );
  if (state !== "done")
    return '<div class="excerpt ai-review">' + head(state === "running" ? "En cours" : waitLabel()) + progress(state) + before + "</div>";
  const tone = { Valider: "done", "À préciser": "running", Écarter: "failed" }[r.recommendation] || "";
  return '<div class="excerpt ai-review">' + head(r.recommendation, tone) + body + '<div class="code-check-foot">' + meta + button("Relancer") + "</div></div>";
}
// Correction proposée par l'IA, après une vérification du code ou un
// commentaire IA : une demande libre, puis un titre et un contenu révisés, que
// l'humain reprend (dans la carte, ou dans une mise à jour de la fiche).
export const fixDrafts = new Map();
export function fixState(card) {
  if (card.fix_job) return runState(card.fix_job);
  return card.fix ? "done" : "none";
}
export const fixInFlight = (card) => ["queued", "running"].includes(fixState(card));
export function fixInfo(card) {
  if (!card.code_status && !card.ai_review) return "";
  const state = fixState(card),
    f = card.fix ? JSON.parse(card.fix) : null;
  const result = f
    ? '<div class="fix-result"><div class="fix-text"><p class="fix-title"><strong>' +
      h(f.title) +
      "</strong></p>" +
      rich(f.body) +
      '</div><p class="agent-comment">' +
      linked(f.note) +
      '</p><div class="code-check-foot"><span class="meta">' +
      h(new Date(card.fix_at).toLocaleString("fr-FR")) +
      (card.fix_request ? " · « " + h(card.fix_request) + " »" : "") +
      '</span><button class="outline" data-dismiss-fix="' +
      h(card.id) +
      '">' +
      icon("close") +
      'Écarter</button><button class="primary" data-take-fix="' +
      h(card.id) +
      '">' +
      icon("edit") +
      "Reprendre</button></div></div>"
    : "";
  const label = { running: "En cours", queued: waitLabel(), failed: "Sans correction", done: "" }[state] ?? "";
  return (
    '<div class="excerpt fix-panel" data-fix-panel="' +
    h(card.id) +
    '"><div class="excerpt-title">' +
    icon("edit") +
    (f && state === "done" ? "Correction proposée" : "Proposer une correction") +
    (label ? '<span class="check-state ' + state + '">' + h(label) + "</span>" : "") +
    "</div>" +
    (state === "failed" ? '<p class="agent-comment">' + h(card.fix_job?.error) + "</p>" : "") +
    (state === "queued" || state === "running" ? progress(state) : "") +
    (f ? (state === "done" ? result : '<div class="previous-analysis"><div class="label">Précédente</div>' + result + "</div>") : "") +
    '<label class="field fix-request"><span>Demande</span><textarea rows="2" maxlength="2000" data-fix-draft="' +
    h(card.id) +
    '">' +
    h(fixDrafts.get(card.id) ?? "") +
    '</textarea></label><div class="code-check-foot"><button class="outline" data-request-fix="' +
    h(card.id) +
    '"' +
    agentButton() +
    ">" +
    icon("spark") +
    "Proposer</button></div></div>"
  );
}
// Documents clés cités par l'IA, regroupés par document.
export function aiDocuments(list, label = "Documents clés", mark = "key") {
  if (!list.length) return "";
  return (
    '<div class="ai-group"><div class="label">' +
    icon(mark) +
    h(label) +
    "</div>" +
    [...Map.groupBy(list, (d) => d.id).values()]
      .map(
        (group) =>
          '<div class="ai-ref">' +
          // Document cité sur un autre poste (reçu par git) : pas de source ici.
          (data.sources.some((x) => x.id === group[0].id)
            ? '<button class="text-link" data-source="' + h(group[0].id) + '">' + h(group[0].title) + "</button>"
            : "<strong>" + h(group[0].title) + "</strong>") +
          group
            .map((d) => "<p>" + linked(d.note) + "</p>" + (d.quote ? "<blockquote>« " + h(d.quote) + " »</blockquote>" : ""))
            .join("") +
          "</div>",
      )
      .join("") +
    "</div>"
  );
}
// Hypothèse IA d'une question ouverte : réponse proposée à partir du wiki,
// des documents clés et des réponses déjà données, ou absence d'hypothèse.
export function hypothesisState(q) {
  if (q.hypothesis_job) return runState(q.hypothesis_job);
  return q.ai_hypothesis ? "done" : "none";
}
export function hypothesisInfo(q) {
  const state = hypothesisState(q);
  const head = (label, cls = state) =>
    '<div class="excerpt-title">' +
    icon("spark") +
    "Hypothèse IA" +
    (label ? '<span class="check-state ' + cls + '">' + h(label) + "</span>" : "") +
    "</div>";
  const button = (label) =>
    '<button class="outline" data-request-hypothesis="' +
    h(q.id) +
    '"' +
    agentButton() +
    ">" +
    icon(label === "Relancer" ? "history" : "spark") +
    label +
    "</button>";
  const box = (inner) => '<div class="excerpt ai-review hypothesis" data-hypothesis="' + h(q.id) + '">' + inner + "</div>";
  if (state === "none") return box(head("") + button("Proposer") + agentNote());
  if (state === "failed")
    return box(
      head("Échec", "failed") +
        '<p class="agent-comment">' +
        h(q.hypothesis_job?.error) +
        '</p><div class="code-check-foot">' +
        button("Relancer") +
        "</div>",
    );
  if (state !== "done")
    return box(
      head(state === "running" ? "En cours" : waitLabel()) +
        '<div class="check-progress' +
        (state === "running" ? " on" : "") +
        '"></div>' +
        (state === "running" ? "" : agentNote()),
    );
  const r = JSON.parse(q.ai_hypothesis);
  const tone = { Fondée: "done", Probable: "running" }[r.level] || "";
  return box(
    head(r.level, tone) +
      (r.answer ? '<blockquote class="hypothesis-answer">' + linked(r.answer) + "</blockquote>" : "") +
      '<p class="agent-comment">' +
      linked(r.reasoning) +
      "</p>" +
      (r.wiki.length
        ? '<div class="ai-group"><div class="label">' +
          icon("book") +
          "Wiki</div>" +
          r.wiki
            .map(
              (w) =>
                '<div class="ai-ref"><button class="text-link" data-entry="' +
                h(w.id) +
                '">' +
                h(w.title) +
                "</button><p>" +
                linked(w.note) +
                "</p></div>",
            )
            .join("") +
          "</div>"
        : "") +
      aiDocuments(r.documents) +
      '<div class="code-check-foot"><span class="meta">' +
      h(new Date(q.ai_at).toLocaleString("fr-FR")) +
      "</span>" +
      button("Relancer") +
      (r.answer
        ? '<button class="outline" data-use-hypothesis="' + h(q.id) + '">' + icon("edit") + "Reprendre dans la réponse</button>"
        : "") +
      "</div>",
  );
}
// Réponse trouvée dans une source déposée, à confirmer ou écarter.
export function proposedAnswerInfo(q) {
  if (q.status !== "open" || !q.proposed_source) return "";
  const id = h(q.id),
    source = h(q.proposed_source);
  return (
    '<div class="excerpt proposed-answer"><div class="excerpt-title">' +
    icon("source") +
    "Réponse trouvée dans une source</div>" +
    '<blockquote class="hypothesis-answer">' +
    linked(q.proposed_answer) +
    "</blockquote><blockquote>« " +
    h(q.proposed_quote) +
    ' »</blockquote><button class="source-link" data-source="' +
    source +
    '">' +
    icon("source", "mini") +
    h(sourceName(q.proposed_source)) +
    '</button><div class="code-check-foot"><span class="meta">' +
    h(new Date(q.proposed_at).toLocaleString("fr-FR")) +
    '</span><button class="outline" data-proposed-discard="' +
    id +
    '" data-proposed-source="' +
    source +
    '">' +
    icon("close") +
    'Écarter</button><button class="outline" data-use-proposed="' +
    id +
    '">' +
    icon("edit") +
    'Reprendre dans la réponse</button><button class="primary" data-proposed-confirm="' +
    id +
    '" data-proposed-source="' +
    source +
    '">' +
    icon("check") +
    "Confirmer</button></div></div>"
  );
}
// Actions des boutons.
onAction({
  requestAi: async (d) => {
    setBusy(true);
    await api("/api/ai/request", { id: d.requestAi });
    await load();
    poll(1500);
  },
  requestFix: async (d) => {
    setBusy(true);
    const field = document.querySelector('[data-fix-draft="' + CSS.escape(d.requestFix) + '"]');
    await api("/api/ai/fix", { id: d.requestFix, request: field?.value ?? "" });
    fixDrafts.delete(d.requestFix);
    await load();
    toast("Correction demandée.");
    poll(1500);
  },
  dismissFix: async (d) => {
    setBusy(true);
    await api("/api/ai/fix/dismiss", { id: d.dismissFix });
    await load();
  },
  takeFix: async (d) => {
    const card = data.proposals.find((p) => p.id === d.takeFix),
      f = JSON.parse(card.fix);
    // Carte à trancher : dans la carte ; fiche : mise à jour soumise à l'arbitrage.
    if (card.status === "pending") editModal({ title: f.title, body: f.body });
    else reviseModal(data.entries.find((e) => e.id === card.id).entry_id, { title: f.title, body: f.body });
  },
  requestCheck: async (d) => {
    setBusy(true);
    const modalOpen = $("#dialog").open || !!sheetEntry;
    await api("/api/checks/request", { id: d.requestCheck });
    await load();
    if (modalOpen) {
      const entry = data.entries.find((r) => r.id === d.requestCheck);
      if (entry) entryModal(entry.entry_id);
    }
    toast("Vérification demandée.");
    poll(1500);
  },
});
