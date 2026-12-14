// Fenêtre modale et erreurs.
import { onAct } from "./actions.js";
import { $, icon } from "./base.js";
import { toast } from "./core.js";

// full : pleine page (lecture d'un long document).
export function modal(title, body, { full = false } = {}) {
  const el = $("#dialog");
  el.classList.toggle("full", full);
  el.innerHTML =
    '<div class="modal-head"><h2>' +
    title +
    '</h2><button class="button" aria-label="Fermer" data-act="close">' +
    icon("close") +
    '</button></div><div class="modal-body">' +
    body +
    '<div class="error" role="alert" id="err"></div></div>';
  if (!el.open) el.showModal();
}
export function closeModal() {
  $("#dialog").close();
}
// Erreur inattendue (serveur ou interface, pas une saisie refusée) : elle peut
// être signalée au développeur d'arbitr.
export let lastError = "";
export function warn(e) {
  if ($("#dialog").open && $("#err")) {
    $("#err").textContent = e.message;
    return;
  }
  const unexpected = e.status === undefined || e.status >= 500;
  lastError = unexpected ? e.message : "";
  toast(
    e.message,
    unexpected ? '<button class="toast-action" data-act="feedback" data-from-error="1">Signaler</button>' : "",
  );
}
$("#dialog").addEventListener("click", (e) => {
  if (e.target === $("#dialog") && e.offsetX >= 0 && e.offsetY >= 0) {
    const r = e.target.getBoundingClientRect();
    if (
      e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom
    )
      closeModal();
  }
});
// Actions des boutons.
onAct({
  close: async () => {
    closeModal();
  },
});
