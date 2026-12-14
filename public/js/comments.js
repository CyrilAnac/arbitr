// Commentaires d'une carte ou d'une fiche.
import { h, icon, rich } from "./base.js";
import { api, drafts, load, toast } from "./core.js";
import { warn } from "./dialog.js";
import { data } from "./state.js";

// Commentaires : fil d'une carte ou d'une fiche, par un humain ou un agent.
export const commentAuthor = (c) => c.author || "Sans nom";
const commentTime = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
export const entryComments = (id) => data.comments.filter((c) => c.entry === id);
// Commentaire en cours d'écriture sur une fiche : il survit aux rechargements.
export const commentDrafts = new Map();
function commentItems(list, fresh = new Set()) {
  return list
    .map(
      (c) =>
        '<li class="comment' +
        (c.agent ? " by-agent" : "") +
        (fresh.has(c.id) ? " fresh" : "") +
        '"><div class="comment-head"><b>' +
        (c.agent ? icon("spark", "mini") : "") +
        h(commentAuthor(c)) +
        "</b>" +
        (c.created ? '<span class="meta">' + h(commentTime.format(new Date(c.created))) + "</span>" : "") +
        (c.rev ? '<span class="meta">Révision ' + c.rev + "</span>" : "") +
        "</div>" +
        rich(c.body) +
        "</li>",
    )
    .join("");
}
// target : { entry } ou { proposal } ; sans target, fil en lecture seule.
// name : champ du brouillon d'une carte (envoyé aussi avec la décision).
export function commentThread(list, target, { title = "Commentaires", draft = "", name = "" } = {}) {
  return (
    '<section class="comments"><div class="label">' +
    icon("comment") +
    h(title) +
    (list.length ? ' <span class="count">' + list.length + "</span>" : "") +
    "</div>" +
    (list.length ? '<ol class="comment-list">' + commentItems(list) + "</ol>" : "") +
    (target
      ? '<form class="comment-form" data-comment-' +
        (target.entry ? 'entry="' + h(target.entry) : 'proposal="' + h(target.proposal)) +
        '"><textarea rows="2" maxlength="8000" aria-label="Nouveau commentaire"' +
        (name ? ' name="' + name + '"' : "") +
        ' placeholder="Commentaire…">' +
        h(draft) +
        '</textarea><button class="outline" type="submit">' +
        icon("comment") +
        "Commenter</button></form>"
      : "") +
    "</section>"
  );
}
// Commentaire d'une carte ou d'une fiche ; ⌘/Ctrl + Entrée l'envoie aussi.
async function sendComment(form) {
  const area = form.querySelector("textarea"),
    button = form.querySelector("button"),
    body = area.value.trim();
  if (!body || button.disabled) return;
  const target = form.dataset.commentEntry
    ? { entry: form.dataset.commentEntry }
    : { proposal: form.dataset.commentProposal };
  button.disabled = true;
  try {
    await api("/api/comments", { ...target, body });
    if (target.proposal) {
      const draft = drafts.get(target.proposal);
      if (draft) delete draft.reply;
    } else commentDrafts.delete(target.entry);
    area.value = "";
    await load();
    toast("Commentaire ajouté.");
  } catch (err) {
    warn(err);
  } finally {
    button.disabled = false;
  }
}
document.addEventListener("submit", (e) => {
  const form = e.target.closest?.(".comment-form");
  if (form) sendComment(form);
});
document.addEventListener("input", (e) => {
  const form = e.target.closest?.(".comment-form[data-comment-entry]");
  if (form) commentDrafts.set(form.dataset.commentEntry, e.target.value);
});
document.addEventListener("keydown", (e) => {
  const form = e.key === "Enter" && (e.metaKey || e.ctrlKey) && e.target.closest?.(".comment-form");
  if (!form) return;
  e.preventDefault();
  e.stopPropagation();
  sendComment(form);
});
