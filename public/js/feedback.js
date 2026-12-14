// Retours sur arbitr (bouton « Retour »).
import { onAct } from "./actions.js";
import { $, h, icon, segmented, views } from "./base.js";
import { api, toast } from "./core.js";
import { lastError, modal } from "./dialog.js";
import { setBusy, view } from "./state.js";

// Retour sur arbitr : formulaire, aperçu exact de l'issue publique, envoi.
let feedbackDraft = null;
function feedbackModal(draft) {
  feedbackDraft = draft;
  modal(
    "Retour sur arbitr",
    '<div class="field"><span>Type</span>' +
      segmented("feedback-kind", ["Bug", "Suggestion", "Remarque"], draft.kind) +
      "</div>" +
      '<label class="field"><span>Titre</span><input id="fb-title" class="full" maxlength="200" value="' +
      h(draft.title) +
      '"></label><label class="field"><span>Description</span><textarea id="fb-description" rows="6">' +
      h(draft.description) +
      '</textarea></label><p class="meta">Issue publique sur GitHub · contexte technique joint : versions d’arbitr et de Node, système, agent, vue « ' +
      h(draft.context.view) +
      " », navigateur</p>" +
      '<div class="actions"><button class="primary" data-act="feedback-preview">' +
      icon("megaphone") +
      "Aperçu de l’issue</button></div>",
  );
}
function readFeedback() {
  const draft = {
    ...feedbackDraft,
    kind: $('#dialog input[name="feedback-kind"]:checked')?.value || "Bug",
    title: $("#fb-title").value.trim(),
    description: $("#fb-description").value.trim(),
  };
  if (!draft.title || !draft.description) throw Error("Renseigne le titre et la description.");
  return draft;
}
function feedbackPreview(r) {
  modal(
    "Aperçu de l’issue",
    '<p class="meta">Publique · github.com/' +
      h(r.repo) +
      '</p><h3 class="issue-title">' +
      h(r.issue.title) +
      '</h3><pre class="issue-preview">' +
      h(r.issue.body) +
      "</pre>" +
      (r.similar.length
        ? '<div class="label">Issues proches</div><ul class="issue-similar">' +
          r.similar
            .map(
              (x) =>
                '<li><a href="' +
                h(x.url) +
                '" target="_blank" rel="noopener noreferrer">#' +
                x.number +
                " " +
                h(x.title) +
                '</a> <span class="meta">' +
                (x.state === "OPEN" ? "ouverte" : "fermée") +
                "</span></li>",
            )
            .join("") +
          "</ul>"
        : "") +
      '<div class="actions"><button class="button" data-act="feedback-edit">' +
      icon("edit") +
      'Modifier</button><button class="primary" data-act="feedback-send">' +
      icon("megaphone") +
      "Publier l’issue</button></div>",
  );
}
// Actions des boutons.
onAct({
  feedback: async (d) => {
    feedbackModal({
      kind: d.fromError ? "Bug" : "Suggestion",
      title: "",
      description: d.fromError && lastError ? "Erreur affichée : « " + lastError + " »" : "",
      context: { view: views[view][0], browser: navigator.userAgent },
    });
  },
  "feedback-edit": async () => {
    feedbackModal(feedbackDraft);
  },
  "feedback-preview": async () => {
    setBusy(true);
    const draft = readFeedback();
    const r = await api("/api/feedback", { ...draft, send: false });
    feedbackDraft = draft;
    feedbackPreview(r);
  },
  "feedback-send": async () => {
    setBusy(true);
    const r = await api("/api/feedback", { ...feedbackDraft, send: true });
    if (r.sent) {
      modal(
        "Issue publiée",
        '<p><a href="' +
          h(r.url) +
          '" target="_blank" rel="noopener noreferrer">' +
          h(r.url) +
          "</a></p>",
      );
      feedbackDraft = null;
      toast("Retour publié sur GitHub.");
    } else
      modal(
        "Envoi direct impossible",
        '<p class="meta">' +
          h(r.reason || "") +
          '</p><div class="actions"><a class="primary" href="' +
          h(r.manual_url) +
          '" target="_blank" rel="noopener noreferrer">' +
          icon("megaphone") +
          "Créer l’issue sur GitHub</a></div>",
      );
  },
});
