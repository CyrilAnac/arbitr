// Références dans les champs de texte : après « @ », les fiches du wiki, les
// questions, les termes du glossaire et les sources qui correspondent
// (identifiant ou titre) ; le choix insère @WIKI-<n>, @Q-<n> ou @[Nom], rendu
// en lien par rich() et linked().
import { h } from "./base.js";
import { data } from "./state.js";
import { questionRef, wikiRef } from "/shared/model.js";

// Le retour sur arbitr part hors du projet : ses références n'y mènent nulle part.
const fields = "textarea:not([readonly]):not(#fb-description)";
const typed = /(^|[^\w@])@([^\s@]{0,60})$/;
const fold = (v) =>
  String(v ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
let list = null,
  current = null; // { field, start, items, index }

function candidates(query) {
  const q = fold(query.replace(/^\[/, ""));
  // Nom (terme, source) : inséré entre crochets, sans crochet fermant possible.
  const named = (label, title, archived = false) => (title.includes("]") ? [] : [{ id: label, title, archived, name: true }]);
  const all = [
    ...data.entries.filter((e) => e.ref).map((e) => ({ id: wikiRef(e.ref), title: e.title, archived: !!e.archived_at })),
    ...data.questions.filter((x) => x.ref).map((x) => ({ id: questionRef(x.ref), title: x.title, archived: x.status !== "open" })),
    ...data.entries.filter((e) => e.published && e.category === "Glossaire").flatMap((e) => named("Glossaire", e.title, !!e.archived_at)),
    ...data.sources.flatMap((x) => named("Source", x.title)),
  ];
  // Identifiant ou nom qui commence par la saisie d'abord, puis titre qui la
  // contient ; en vigueur avant archivé ou clos.
  const starts = (c) => (c.name ? fold(c.title).startsWith(q) : fold(c.id).startsWith(q) || fold(c.id.replace(/^\w+-/, "")).startsWith(q));
  const rank = (c) => (starts(c) ? 0 : 1) * 2 + (c.archived ? 1 : 0);
  return all
    .filter((c) => !q || (!c.name && fold(c.id).includes(q)) || fold(c.title).includes(q))
    .sort((a, b) => rank(a) - rank(b))
    .slice(0, 8);
}
function hideList() {
  current = null;
  if (list?.matches(":popover-open")) list.hidePopover();
}
function showList() {
  if (!list) {
    // Popover : au-dessus d'une fenêtre modale ouverte.
    list = document.createElement("div");
    list.className = "mention-list";
    list.popover = "manual";
    list.setAttribute("role", "listbox");
    list.addEventListener("mousedown", (e) => {
      const item = e.target.closest("[data-mention]");
      e.preventDefault();
      if (item) pick(Number(item.dataset.mention));
    });
    document.body.append(list);
  }
  list.innerHTML = current.items
    .map(
      (c, i) =>
        '<div role="option" class="mention' +
        (i === current.index ? " on" : "") +
        (c.archived ? " closed" : "") +
        '" data-mention="' +
        i +
        '" aria-selected="' +
        (i === current.index) +
        '"><span class="ref">' +
        h(c.id) +
        "</span>" +
        h(c.title) +
        "</div>",
    )
    .join("");
  const box = current.field.getBoundingClientRect();
  const width = Math.max(280, Math.min(box.width, 480));
  list.style.width = width + "px";
  list.style.left = Math.max(4, Math.min(box.left, innerWidth - width - 4)) + "px";
  if (!list.matches(":popover-open")) list.showPopover();
  // Sous le champ, ou au-dessus s'il n'y a pas la place.
  const height = list.offsetHeight,
    below = box.bottom + 4 + height <= innerHeight || box.top - 4 - height < 0;
  list.style.top = (below ? box.bottom + 4 : box.top - 4 - height) + "px";
}
function pick(i) {
  const { field, start } = current,
    c = current.items[i];
  const end = field.selectionStart;
  field.setRangeText("@" + (c.name ? "[" + c.title + "]" : c.id) + " ", start, end, "end");
  hideList();
  field.focus();
  field.dispatchEvent(new Event("input", { bubbles: true }));
}
document.addEventListener("input", (e) => {
  const field = e.target;
  if (!field.matches?.(fields)) return;
  const m = field.value.slice(0, field.selectionStart).match(typed);
  const items = m ? candidates(m[2]) : [];
  if (!items.length) return hideList();
  current = { field, start: field.selectionStart - m[2].length - 1, items, index: 0 };
  showList();
});
document.addEventListener(
  "keydown",
  (e) => {
    if (!current || e.target !== current.field) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      current.index = (current.index + (e.key === "ArrowDown" ? 1 : -1) + current.items.length) % current.items.length;
      showList();
    } else if (e.key === "Enter" || e.key === "Tab") pick(current.index);
    else if (e.key === "Escape") hideList();
    else return;
    e.preventDefault();
    e.stopPropagation();
  },
  true,
);
document.addEventListener("focusout", (e) => {
  if (current && e.target === current.field) hideList();
});
window.addEventListener("resize", hideList);
// Défilement de la page (pas du champ lui-même, qui défile pendant la saisie).
document.addEventListener("scroll", (e) => e.target !== current?.field && hideList(), true);
