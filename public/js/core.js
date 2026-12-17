// Routes, appels à l'API, chargement et rendu des vues.
import { onAct, onAction } from "./actions.js";
import { agentStatus } from "./agents.js";
import { $, boards, brand, cardState, h, icon, isEvolution, isReflection, knownTags, views, wordmark } from "./base.js";
import { boardView } from "./board.js";
import { journalView } from "./journal.js";
import { hovered } from "./keyboard.js";
import { partyView } from "./party.js";
import { questionsView, setQuestionDeck } from "./questions.js";
import { reviewView } from "./review.js";
import { settingsView } from "./settings.js";
import { showSheet } from "./sheet.js";
import { sourcesView } from "./sources.js";
import { data, epoch, project, restoreSheetTabs, setCategory, setData, setDeckId, setEpoch, setProject, setSearch, setSelected, setStatus, setTimer, setView, setWikiType, sheetViews, timer, view } from "./state.js";
import { wikiView } from "./wiki.js";

export function readRoute() {
  const [name, sourceId] = location.hash.slice(1).split("/");
  setView(Object.hasOwn(views, name) ? name : "review");
  setDeckId(view === "review" ? sourceId || "" : "");
  setWikiType(sheetViews.includes(view) ? decodeURIComponent(sourceId || "") : "");
}
export const drafts = new Map();
export async function api(url, body) {
  const sending = body !== undefined;
  const payload =
    sending && !(body instanceof Blob) ? JSON.stringify(body) : body;
  let r, text;
  try {
    r = await fetch(
      url,
      sending
        ? {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: payload,
          }
        : {},
    );
    text = await r.text();
  } catch {
    throw Object.assign(
      Error("Connexion à arbitr interrompue. Vérifie que le serveur est lancé, puis réessaie."),
      { status: 0 },
    );
  }
  let result;
  try {
    result = JSON.parse(text);
  } catch {}
  if (!r.ok)
    throw Object.assign(
      new Error(
        result?.error ||
          (r.status === 413
            ? "Le serveur a refusé la taille de cet envoi (HTTP 413)."
            : "Le serveur a renvoyé une erreur HTTP " + r.status + "."),
      ),
      { status: r.status },
    );
  if (result == null) throw Error("Réponse JSON illisible du serveur arbitr.");
  return result;
}
// Travaux du runner (d.jobs) rattachés à leur cible : check_job, review_job et fix_job
// d'une carte ou de la version courante d'une fiche, hypothesis_job d'une
// question, job d'un dépôt de source.
function withJobs(d) {
  const of = new Map(d.jobs.map((j) => [j.kind + ":" + j.target, j]));
  for (const p of [...d.proposals, ...d.entries]) {
    p.check_job = of.get("check:" + p.id) ?? null;
    p.review_job = of.get("review:" + p.id) ?? null;
    p.fix_job = of.get("fix:" + p.id) ?? null;
  }
  for (const q of d.questions) q.hypothesis_job = of.get("hypothesis:" + q.id) ?? null;
  for (const j of d.source_jobs) j.job = of.get("source:" + j.id) ?? null;
  return d;
}
export const loadState = async () => withJobs(await api("/api/state"));
// Travail du runner : en échec, en cours (réservation valide) ou en attente.
export function runState(job) {
  if (job.error) return "failed";
  return job.claim_until && Date.parse(job.claim_until) > Date.now() ? "running" : "queued";
}
export async function load() {
  const seq = setEpoch(epoch + 1);
  const d = await loadState();
  if (seq !== epoch) return;
  const first = !data;
  setProject(d.project.id);
  setData(d);
  if (first) restoreSheetTabs();
  render();
}
// action : bouton joint au message (HTML), qui laisse le message affiché plus longtemps.
export function toast(msg, action = "") {
  $("#toast").innerHTML = h(msg) + action;
  clearTimeout(timer);
  setTimer(setTimeout(() => ($("#toast").innerHTML = ""), action ? 10000 : 3500));
}
export function go(v, sourceId = "") {
  document.body.classList.remove("side-open");
  setView(v);
  setDeckId(v === "review" ? sourceId : "");
  setWikiType(sheetViews.includes(v) ? sourceId : "");
  setQuestionDeck(null);
  setSearch("");
  setCategory("");
  const hash = "#" + v + (sourceId ? "/" + sourceId : "");
  if (location.hash !== hash) history.pushState(null, "", hash);
  render();
}
window.addEventListener("hashchange", () => {
  readRoute();
  setSelected("");
  setQuestionDeck(null);
  setSearch("");
  setCategory("");
  setStatus("pending");
  if (data) render();
});
// Paquets déjà ouverts, par projet. Au premier passage, les sources présentes
// sont considérées comme vues : seules les suivantes portent le badge « New ».
export function seenSources() {
  const key = "arbitr-seen:" + project,
    stored = localStorage.getItem(key);
  if (stored) return new Set(JSON.parse(stored));
  const all = new Set(data.sources.map((s) => s.id));
  localStorage.setItem(key, JSON.stringify([...all]));
  return all;
}
function markSeen(id) {
  const seen = seenSources();
  if (seen.has(id)) return;
  seen.add(id);
  localStorage.setItem("arbitr-seen:" + project, JSON.stringify([...seen]));
}
export const isNew = (id) => !seenSources().has(id);
// Commentaires des autres (agents compris) écrits depuis la dernière visite de
// l'onglet Commentaires du journal. Au premier passage, tout est considéré comme vu.
export const commentsSeenKey = () => "arbitr-comments-seen:" + project;
export const lastComment = () => data.comments.reduce((m, c) => (c.created > m ? c.created : m), "");
export function freshComments() {
  let seen = localStorage.getItem(commentsSeenKey());
  if (seen === null) localStorage.setItem(commentsSeenKey(), (seen = lastComment()));
  return data.comments.filter((c) => c.created > seen && (c.agent || c.author !== data.me));
}
export const newBadge = '<span class="new-badge">New</span>';
export function openDeck(id, card) {
  markSeen(id);
  const cards = data.proposals.filter((p) => p.source === id);
  const preferred =
    card || cards.find((p) => p.status === "pending") || cards[0];
  setSelected(card?.id || "");
  setStatus(preferred ? cardState(preferred) : "pending");
  go("review", id);
}
export function sourceName(id) {
  return data.sources.find((s) => s.id === id)?.title || "Source";
}
export const projectName = () => data.project.name;
// Entrée du menu ; primary : arbitrage et wiki, mis en avant.
function nav(k, primary = false) {
  const n =
    k === "review"
      ? data.proposals.filter((x) => x.status === "pending").length
      : k === "questions"
        ? data.questions.filter((q) => q.status === "open").length
        : k === "reflection"
          ? data.entries.filter((x) => x.published && !x.archived_at && isReflection(x)).length
          : k === "evolutions"
            ? data.entries.filter((x) => x.published && !x.archived_at && isEvolution(x)).length
          : k === "journal"
            ? freshComments().length
            : 0;
  return (
    '<button class="nav' +
    (primary ? " nav-primary" : "") +
    (view === k ? " active" : "") +
    '" data-view="' +
    k +
    '">' +
    icon(views[k][1]) +
    views[k][0] +
    (n ? '<span class="push n">' + n + "</span>" : "") +
    "</button>"
  );
}
// Version en cours du projet, choisie parmi les livraisons des paramètres.
function currentDelivery() {
  const set = data.settings;
  return (
    '<label class="project-version" title="Version en cours">' +
    icon("box") +
    '<select id="current-delivery" aria-label="Version en cours">' +
    '<option value=""' +
    (set.currentDelivery ? "" : " selected") +
    ">Version en cours : aucune</option>" +
    set.deliveries
      .map(
        (v) =>
          '<option value="' + h(v) + '"' + (v === set.currentDelivery ? " selected" : "") + ">" + h(v) + "</option>",
      )
      .join("") +
    "</select></label>"
  );
}
export function render() {
  $("#side").innerHTML =
    '<div class="brand">' +
    wordmark +
    '</div><div class="project"><span class="project-icon">' +
    icon("layers") +
    '</span><div class="project-text"><b>' +
    h(projectName()) +
    "</b>" +
    currentDelivery() +
    '</div></div><div class="nav-main">' +
    nav("review", true) +
    nav("wiki", true) +
    '</div><div class="navlabel">En cours</div>' +
    ["questions", "reflection", "evolutions"].map((k) => nav(k)).join("") +
    '<div class="navlabel">Vues</div>' +
    [...boards, "party"].map((k) => nav(k)).join("") +
    '<div class="navlabel">Projet</div>' +
    ["sources", "journal"].map((k) => nav(k)).join("") +
    '<div class="nav-foot">' +
    nav("settings") +
    "</div>";
  $("#top").innerHTML =
    '<div class="crumb"><button class="mobile-menu" data-act="menu" aria-label="Menu arbitr">' +
    brand +
    icon("menu") +
    '</button><span class="space">' +
    h(projectName()) +
    '</span><span class="sep">/</span><b>' +
    views[view][0] +
    '</b></div><div class="top-actions">' +
    agentStatus() +
    '<button class="feedback-button" data-act="feedback" aria-label="Retour sur arbitr : bug, suggestion, remarque">' +
    icon("megaphone") +
    "Retour</button>" +
    '<button class="help-key" data-act="shortcuts" aria-label="Raccourcis clavier" aria-keyshortcuts="?">?</button></div>';
  main();
  showSheet();
  // Suggestions des champs de tags.
  const list = $("#known-tags") || document.body.appendChild(Object.assign(document.createElement("datalist"), { id: "known-tags" }));
  list.innerHTML = knownTags().map((t) => '<option value="' + h(t) + '">').join("");
}
export function main() {
  if (view === "review") reviewView();
  if (view === "wiki" || view === "reflection") wikiView();
  if (view === "questions") questionsView();
  if (view === "sources") sourcesView();
  if (view === "journal") journalView();
  if (view === "settings") settingsView();
  if (boards.includes(view)) boardView(view);
  if (view === "evolutions") boardView("milestone");
  if (view === "party") partyView();
  // La carte visée au clavier le reste après un nouveau rendu.
  if (hovered) document.querySelector(hovered)?.classList.add("kbd-active");
}
// Actions des boutons.
onAction({
  view: async (d) => {
    go(d.view);
  },
});
onAct({
  menu: async () => {
    document.body.classList.toggle("side-open");
  },
});
