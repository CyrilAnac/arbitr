// État partagé de l'interface : données du projet, vue, sélection, action en
// cours. Les autres modules le lisent directement et le modifient par ses
// setters (un import ne peut pas être réaffecté).
export let data,
  project = "",
  view = "review",
  deckId = "",
  // Wiki : type affiché (#wiki/rule…), fiche ouverte dans le panneau latéral.
  wikiType = "",
  sheetViews = ["wiki", "reflection"],
  sheetEntry = "";
export const setWikiType = (v) => (wikiType = v);
export const setDeckId = (v) => (deckId = v);
export const setView = (v) => (view = v);
export const setData = (v) => (data = v);
export const setProject = (v) => (project = v);
export const setSheetEntry = (v) => (sheetEntry = v);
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
