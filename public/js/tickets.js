// Ticket d'une fiche : création, destination, lien, relance.
import { decided } from "/shared/model.js";
import { onAct, onAction } from "./actions.js";
import { agentButton, agentNote, waitLabel } from "./agents.js";
import { $, ficheRef, h, icon, openTicket, parties } from "./base.js";
import { commentAuthor, entryComments } from "./comments.js";
import { api, load, toast } from "./core.js";
import { modal } from "./dialog.js";
import { poll } from "./refresh.js";
import { entryModal } from "./sheet.js";
import { data, setBusy } from "./state.js";

export const slugClass = (t) =>
  String(t)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
// Ticket d'une fiche : créé (lien), en cours de création, en échec, ou à
// créer si la fiche est « Décidé ».
export function ticketState(t) {
  if (t.export_error) return "failed";
  return t.status === "claimed" ? "running" : "queued";
}
export function ficheTicket(x) {
  const linked = x.external_ticket && JSON.parse(x.external_ticket),
    t = openTicket(x.entry_id),
    dest = data.ticketDestination;
  if (!linked && !t && x.maturity !== decided) return "";
  const state = linked ? "done" : t ? ticketState(t) : "none";
  const head =
    '<div class="excerpt-title">' +
    icon("link") +
    "Ticket" +
    (state !== "none"
      ? '<span class="check-state ' +
        state +
        '">' +
        { done: "Créé", queued: waitLabel(), running: "Création en cours", failed: "Échec" }[state] +
        "</span>"
      : "") +
    "</div>";
  const link =
    '<button class="outline" data-ticket-link="' + h(x.entry_id) + '">' + icon("edit") + "Lier un ticket</button>";
  const where = dest
    ? '<span class="meta ticket-destination">' + h(dest.tool) + " · " + h(dest.target) + "</span>"
    : '<span class="meta">Destination non configurée</span>' + requestButton("configure");
  let body;
  if (linked) {
    const label = linked.tool + " " + linked.ref;
    body =
      '<div class="code-check-foot"><span class="meta">' +
      (/^https?:\/\//.test(linked.url || "")
        ? '<a href="' + h(linked.url) + '" target="_blank" rel="noopener noreferrer">' + h(label) + "</a>"
        : h(label)) +
      " · " +
      h(new Date(linked.at).toLocaleDateString("fr-FR")) +
      '</span><button class="button" data-ticket-edit="' +
      h(x.entry_id) +
      '">' +
      icon("edit") +
      'Modifier</button><button class="button" data-ticket-unlink="' +
      h(x.entry_id) +
      '">' +
      icon("close") +
      "Retirer le lien</button></div>";
  } else if (state === "failed")
    body =
      '<p class="agent-comment">' +
      h(t.export_error) +
      '</p><div class="code-check-foot">' +
      where +
      '<button class="outline" data-export="' +
      h(t.id) +
      '"' +
      agentButton() +
      ">" +
      icon("history") +
      "Relancer</button>" +
      requestButton(t.id) +
      link +
      '<button class="button" data-ticket-remove="' +
      h(t.id) +
      '">' +
      icon("close") +
      "Annuler</button></div>";
  else if (t)
    body =
      '<div class="check-progress' +
      (state === "running" ? " on" : "") +
      '"></div><div class="code-check-foot">' +
      where +
      "</div>" +
      (state === "running" ? "" : agentNote());
  else
    body =
      '<div class="code-check-foot">' +
      where +
      (dest
        ? '<button class="primary" data-ticket-create="' +
          h(x.entry_id) +
          '"' +
          agentButton() +
          ">" +
          icon("link") +
          "Créer le ticket</button>"
        : "") +
      link +
      "</div>" +
      (dest ? agentNote() : "");
  return '<div class="excerpt code-check ticket-zone" data-ticket-entry="' + h(x.entry_id) + '">' + head + body + "</div>";
}
// Destination des tickets et procédure d'export (arbitr.tickets.md) : un
// agent les enregistre (set_ticket_destination). L'interface donne la demande
// à lui faire : configurer, modifier, ou corriger après un échec (id du ticket).
export const requestButton = (what) =>
  '<button class="button" data-agent-request="' + h(what) + '">' + icon("copy") + "Copier la demande pour l’agent</button>";
function agentRequest(what) {
  const dest = data.ticketDestination,
    hint = data.ticketSuggestion;
  if (what === "configure")
    return (
      "Configure la destination des tickets d’arbitr pour ce projet." +
      (hint ? " Piste à confirmer : " + hint.tool + ", " + hint.target + " (" + hint.reason + ")." : "")
    );
  if (what === "update")
    return "Modifie la destination des tickets d’arbitr (" + dest.tool + " · " + dest.target + ") ou sa procédure d’export : ";
  const t = data.tickets.find((x) => x.id === what);
  return (
    "La création du ticket de « " + t.title + " »" + (t.ref ? " (WIKI-" + t.ref + ")" : "") +
    " par arbitr a échoué" + (dest ? " vers " + dest.tool + " · " + dest.target : "") + " : " + t.export_error +
    "\nTrouve la cause et corrige la destination des tickets d’arbitr ou sa procédure d’export."
  );
}
// Copie dans le presse-papiers, sinon texte sélectionné dans une fenêtre.
async function copyText(text, done) {
  if (navigator.clipboard?.writeText)
    try {
      await navigator.clipboard.writeText(text);
      toast(done);
      return;
    } catch {
      /* Fenêtre ci-dessous. */
    }
  modal("Demande pour l’agent", '<label class="field"><textarea rows="6" readonly id="copy-text">' + h(text) + "</textarea></label>");
  $("#copy-text").focus();
  $("#copy-text").select();
}
function ticketText(x) {
  return [
    x.title,
    "",
    x.body,
    "",
    [
      x.category,
      x.maturity,
      x.priority,
      parties(x).join(", "),
      x.scope && x.scope + (x.scope === "Inclus" ? " · " + x.delivery : x.scope === "Évolution" ? " · " + x.milestone : ""),
    ]
      .filter(Boolean)
      .join(" · "),
    entryComments(x.entry_id).length
      ? "Commentaires :\n" + entryComments(x.entry_id).map((c) => commentAuthor(c) + " : " + c.body).join("\n")
      : "",
    "Source : " + x.source_title + (x.source_url ? " — " + x.source_url : ""),
    x.quote ? "« " + x.quote + " »" : "",
    ficheRef(x) ? "Fiche arbitr : " + ficheRef(x) : "",
  ]
    .filter((v) => v !== "")
    .join("\n\n");
}
// Ticket créé à la main dans l'outil : la fiche garde son lien. linked : le
// ticket déjà lié, à corriger.
function linkModal(entryId, linked = null) {
  const x = data.entries.find((e) => e.entry_id === entryId),
    dest = data.ticketDestination || {};
  modal(
    linked ? "Modifier le ticket" : "Lier un ticket",
    (linked
      ? ""
      : '<label class="field"><span>Contenu du ticket</span><textarea rows="7" readonly id="ticket-text">' +
        h(ticketText(x)) +
        '</textarea></label><button class="outline" data-act="copy-ticket">Copier le contenu</button>') +
      '<div class="form-grid"><label class="field"><span>Outil</span><input id="ticket-tool" class="full" value="' +
      h(linked ? linked.tool : dest.tool) +
      '" placeholder="Ex. Linear"></label><label class="field"><span>Référence</span><input id="ticket-ref" class="full" value="' +
      h(linked?.ref) +
      '" placeholder="Ex. PROD-42"></label></div><label class="field"><span>Lien du ticket (facultatif)</span><input class="full" id="ticket-url" type="url" value="' +
      h(linked?.url) +
      '"></label><div class="actions"><button class="primary" ' +
      (linked ? "data-edit-save" : "data-link-save") +
      '="' +
      h(entryId) +
      '">Enregistrer le lien</button></div>',
  );
}
const ticketFields = () => ({
  tool: $("#ticket-tool").value,
  reference: $("#ticket-ref").value,
  url: $("#ticket-url").value,
});
async function createTicket(entry) {
  await api("/api/tickets/create", { entry });
  await load();
  entryModal(entry);
  toast("Création du ticket demandée.");
  poll(1500);
}
// Actions des boutons.
onAction({
  ticketLink: async (d) => {
    linkModal(d.ticketLink);
  },
  linkSave: async (d) => {
    setBusy(true);
    await api("/api/tickets/link", { entry: d.linkSave, ...ticketFields() });
    await load();
    entryModal(d.linkSave);
    toast("Lien du ticket enregistré.");
  },
  ticketEdit: async (d) => {
    const x = data.entries.find((e) => e.entry_id === d.ticketEdit);
    linkModal(d.ticketEdit, JSON.parse(x.external_ticket));
  },
  editSave: async (d) => {
    setBusy(true);
    await api("/api/tickets/edit", { entry: d.editSave, ...ticketFields() });
    await load();
    entryModal(d.editSave);
    toast("Ticket modifié.");
  },
  ticketUnlink: async (d) => {
    setBusy(true);
    await api("/api/tickets/unlink", { entry: d.ticketUnlink });
    await load();
    entryModal(d.ticketUnlink);
    toast("Lien du ticket retiré.");
  },
  export: async (d) => {
    setBusy(true);
    const entry = data.tickets.find((x) => x.id === d.export)?.entry_id;
    await api("/api/tickets/export", { id: d.export });
    await load();
    if (entry) entryModal(entry);
    toast("Création du ticket relancée.");
    poll(1500);
  },
  ticketRemove: async (d) => {
    setBusy(true);
    const entry = data.tickets.find((x) => x.id === d.ticketRemove)?.entry_id;
    await api("/api/tickets/remove", { id: d.ticketRemove });
    await load();
    if (entry) entryModal(entry);
    toast("Création du ticket annulée.");
  },
  agentRequest: async (d) => {
    await copyText(agentRequest(d.agentRequest), "Demande copiée.");
  },
  ticketCreate: async (d) => {
    setBusy(true);
    await createTicket(d.ticketCreate);
  },
});
onAct({
  "copy-ticket": async () => {
    const field = $("#ticket-text");
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(field.value);
        toast("Contenu copié.");
        return;
      } catch {
        /* Leave the text selected for manual copy below. */
      }
    }
    field.focus();
    field.select();
    toast("Texte sélectionné. Copie-le avec ⌘C ou Ctrl+C.");
  },
});
