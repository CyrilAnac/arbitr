// Glisser-déposer : ordre des paramètres et colonne d'une carte.
import { undecided } from "/shared/model.js";
import { api, drafts, load, render, toast } from "./core.js";
import { warn } from "./dialog.js";
import { busy, data, setBusy, view } from "./state.js";

// Glisser-déposer : ordre des valeurs des paramètres, et colonne d'une carte
// dans les vues (la propriété de la carte prend la valeur de la colonne).
let dragging = null;
export async function reorderSetting(key, from, to) {
  if (from === to || busy) return;
  const list = [...data.settings[key]];
  const [value] = list.splice(from, 1);
  list.splice(to, 0, value);
  setBusy(true);
  try {
    data.settings = await api("/api/settings", { [key]: list });
    render();
  } catch (err) {
    warn(err);
  } finally {
    setBusy(false);
  }
}
export async function moveCard(kind, key, value) {
  // Vue Évolutions : une colonne par jalon.
  const criterion = view === "evolutions" ? "milestone" : view,
    card = kind === "wiki" ? data.entries.find((e) => e.entry_id === key) : data.proposals.find((x) => x.id === key);
  if (!card || (card[criterion] || undecided) === value || busy) return;
  setBusy(true);
  try {
    if (kind === "wiki")
      await api("/api/wiki/update", { entry: key, base_rev: card.entry_rev, changes: { [criterion]: value } });
    else {
      await api("/api/review", {
        ...card,
        [criterion]: value,
        outcome: "pending",
      });
      const draft = drafts.get(key);
      if (draft && criterion in draft) draft[criterion] = value;
    }
    await load();
    toast("« " + card.title + " » → " + value);
  } catch (err) {
    warn(err);
    await load().catch(() => {});
  } finally {
    setBusy(false);
  }
}
const clearDrop = () =>
  document
    .querySelectorAll(".drop, .drop-before, .drop-after")
    .forEach((x) => x.classList.remove("drop", "drop-before", "drop-after"));
document.addEventListener("dragstart", (e) => {
  const card = e.target.closest?.("[data-move]"),
    value = e.target.closest?.("[data-setting-key]");
  if (card)
    dragging = { kind: card.dataset.move, key: card.dataset.key, from: card.closest("[data-drop]").dataset.drop };
  else if (value) dragging = { setting: value.dataset.settingKey, index: Number(value.dataset.index) };
  else return;
  e.dataTransfer.effectAllowed = "move";
  e.dataTransfer.setData("text/plain", "");
  (card || value).classList.add("dragging");
});
document.addEventListener("dragend", () => {
  dragging = null;
  clearDrop();
  document.querySelectorAll(".dragging").forEach((x) => x.classList.remove("dragging"));
});
// Valeur des paramètres survolée : dépôt avant ou après, selon la moitié visée.
function settingTarget(e) {
  const over = e.target.closest?.("[data-setting-key]");
  if (!over || !dragging?.setting || over.dataset.settingKey !== dragging.setting) return null;
  const r = over.getBoundingClientRect();
  return { el: over, index: Number(over.dataset.index), after: e.clientX > r.left + r.width / 2 };
}
document.addEventListener("dragover", (e) => {
  if (!dragging) return;
  clearDrop();
  if (dragging.setting) {
    const target = settingTarget(e);
    if (!target) return;
    e.preventDefault();
    target.el.classList.add(target.after ? "drop-after" : "drop-before");
    return;
  }
  const column = e.target.closest?.("[data-drop]");
  if (!column || column.dataset.drop === dragging.from) return;
  e.preventDefault();
  column.classList.add("drop");
});
document.addEventListener("drop", (e) => {
  if (!dragging) return;
  e.preventDefault();
  const target = dragging.setting ? settingTarget(e) : null,
    drag = dragging;
  dragging = null;
  clearDrop();
  if (drag.setting) {
    if (!target) return;
    const to = target.index + (target.after ? 1 : 0);
    reorderSetting(drag.setting, drag.index, to > drag.index ? to - 1 : to);
    return;
  }
  const column = e.target.closest?.("[data-drop]");
  if (column && column.dataset.drop !== drag.from) moveCard(drag.kind, drag.key, column.dataset.drop);
});
