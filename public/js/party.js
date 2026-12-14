// Vue Partie prenante : ce qui attend sa décision, document à envoyer.
import { partyItems } from "/shared/model.js";
import { onAct } from "./actions.js";
import { $, badge, chips, count, ficheRef, h, hero, icon, opts, parties, priorityRank, questionRef, refTag } from "./base.js";
import { api, projectName, toast } from "./core.js";
import { who } from "./questions.js";
import { data, project } from "./state.js";

// Vue d'une partie prenante : ce qui attend une décision de sa part, à
// montrer en réunion. Questions ouvertes qui lui sont posées, fiches du wiki
// encore en réflexion qui la concernent.
export let party = null;
export const setParty = (v) => (party = v);
export const partyKey = () => "arbitr-party:" + project;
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
    return;
  }
  const { questions, fiches } = partyItems({ ...data, priorities: data.settings.priorities }, party);
  const section = (symbol, title, list, body, empty) =>
    '<h2 class="section-title with-icon">' +
    icon(symbol) +
    title +
    ' <span class="count">' +
    list.length +
    "</span>" +
    "</h2>" +
    (list.length ? '<div class="cards">' + list.map(body).join("") + "</div>" : '<p class="empty">' + empty + "</p>");
  $("#main").innerHTML =
    hero(
      h(party),
      [
        h(projectName()),
        count(questions.length, "question ouverte", "questions ouvertes"),
        count(fiches.length, "fiche en réflexion", "fiches en réflexion"),
      ].join(" · "),
      '<div class="hero-action party-actions"><select id="party-pick" aria-label="Partie prenante">' +
        opts(all, party) +
        "</select>" +
        (questions.length || fiches.length
          ? '<button class="outline" data-act="party-copy">' +
            icon("copy") +
            'Copier</button><button class="outline" data-act="party-download">' +
            icon("download") +
            "Télécharger</button>"
          : "") +
        "</div>",
    ) +
    section(
      "question",
      "Questions",
      questions,
      (q) =>
        '<button class="tile" data-question-deck="' +
        h(party) +
        '" data-question="' +
        h(q.id) +
        '"><h3>' +
        refTag(questionRef(q)) +
        h(q.title).replace(/ ([?!:;»€%])/g, "&nbsp;$1") +
        "</h3>" +
        (q.body ? "<p>" + h(q.body) + "</p>" : "") +
        '<span class="chips"><span class="chip party">' +
        icon("users", "mini") +
        "De : " +
        h(who(q.asked_by)) +
        "</span>" +
        (q.priority
          ? '<span class="chip priority' + (priorityRank(q.priority) === 0 ? " top" : "") + '">' + icon("flag", "mini") + h(q.priority) + "</span>"
          : "") +
        "</span></button>",
      "Aucune question ouverte pour " + h(party) + ".",
    ) +
    section(
      "steps",
      "Fiches en réflexion",
      fiches,
      (e) =>
        '<button class="tile" data-entry="' +
        h(e.entry_id) +
        '"><span class="row">' +
        badge(e.category) +
        "</span><h3>" +
        refTag(ficheRef(e)) +
        h(e.title) +
        '</h3><p class="clamp">' +
        h(e.body) +
        "</p>" +
        chips(e, ["maturity"]) +
        "</button>",
      "Aucune fiche en réflexion pour " + h(party) + ".",
    );
}
// Document à envoyer à la partie prenante (server/party.js) : HTML pour un mail
// ou un document partagé, Markdown en texte brut.
const partyDocument = () => api("/api/party?name=" + encodeURIComponent(party));
async function copyPartyDocument() {
  if (window.ClipboardItem && navigator.clipboard?.write) {
    // Le document se lit pendant l'écriture : le geste de l'utilisateur reste valable (Safari).
    const doc = partyDocument();
    const blob = (key, type) => doc.then((d) => new Blob([d[key]], { type }));
    await navigator.clipboard.write([
      new ClipboardItem({ "text/html": blob("html", "text/html"), "text/plain": blob("markdown", "text/plain") }),
    ]);
  } else await navigator.clipboard.writeText((await partyDocument()).markdown);
  toast("Document copié pour " + party + ".");
}
// Actions des boutons.
onAct({
  "party-copy": async () => {
    await copyPartyDocument();
  },
  "party-download": async (_d, t) => {
    const d = await partyDocument();
    const link = Object.assign(document.createElement("a"), {
      href: URL.createObjectURL(new Blob([d.html], { type: "text/html" })),
      download: d.file,
    });
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 0);
    toast("Document téléchargé : " + d.file);
  },
});
