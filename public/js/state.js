// État partagé de l'interface : données du projet, vue, sélection, action en
// cours. Les autres modules le lisent directement et le modifient par ses
// setters (un import ne peut pas être réaffecté).
export let data,
  project = "",
  view = "review",
  deckId = "",
  // Wiki : type affiché (#wiki/rule…), pour les vues qui le portent dans l'adresse.
  wikiType = "",
  sheetViews = ["wiki", "reflection", "party"],
  // Panneau latéral : ses onglets ({ kind: "entry" | "question" | "empty", id }),
  // l'onglet actif, et ce qu'il montre (sheetEntry ou sheetQuestion). Les
  // onglets restent d'une vue à l'autre et au rechargement, par projet.
  sheetTabs = [],
  sheetActive = -1,
  sheetEntry = "",
  sheetQuestion = "";
export const setWikiType = (v) => (wikiType = v);
export const setDeckId = (v) => (deckId = v);
export const setView = (v) => (view = v);
export const setData = (v) => (data = v);
export const setProject = (v) => (project = v);
const tabsKey = () => "arbitr-sheet:" + project;
export function setSheetTabs(tabs, active) {
  sheetTabs = tabs;
  sheetActive = tabs.length ? Math.max(0, Math.min(active, tabs.length - 1)) : -1;
  const tab = sheetTabs[sheetActive];
  sheetEntry = tab?.kind === "entry" ? tab.id : "";
  sheetQuestion = tab?.kind === "question" ? tab.id : "";
  localStorage.setItem(tabsKey(), JSON.stringify({ tabs: sheetTabs, active: sheetActive }));
}
// Onglets gardés du projet (au premier chargement).
export function restoreSheetTabs() {
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(tabsKey()));
  } catch {}
  const tabs = Array.isArray(saved?.tabs) ? saved.tabs.filter((t) => ["entry", "question", "empty"].includes(t?.kind)) : [];
  setSheetTabs(tabs, saved?.active ?? 0);
}
export let status = "pending",
  selected = "",
  search = "",
  category = "",
  busy = false,
  timer,
  epoch = 0;
export const setEpoch = (v) => (epoch = v);
export const setStatus = (v) => (status = v);
export const setSelected = (v) => (selected = v);
export const setCategory = (v) => (category = v);
export const setSearch = (v) => (search = v);
export const setTimer = (v) => (timer = v);
export const setBusy = (v) => (busy = v);
