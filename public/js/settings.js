// Paramètres du projet.
import { onAct, onAction } from "./actions.js";
import { $, h, hero, icon } from "./base.js";
import { api, load, projectName, render, toast } from "./core.js";
import { data, setBusy } from "./state.js";

// Paramètres : listes partagées par l'équipe (arbitr.config.json) et nom de
// l'arbitre sur cette machine. La destination des tickets se règle depuis une fiche.
const settingLists = [
  ["stakeholders", "Parties prenantes", "users", "Nouvelle partie prenante"],
  ["priorities", "Priorités", "flag", "Nouvelle priorité"],
  ["deliveries", "Livraisons", "box", "Nouvelle livraison"],
  ["milestones", "Jalons des évolutions", "signpost", "Nouveau jalon"],
  ["sourceKinds", "Catégories de sources", "source", "Nouvelle catégorie"],
];
export function settingsView() {
  const list = ([key, title, symbol, placeholder]) =>
    '<section class="setting"><h2 class="section-title">' +
    icon(symbol) +
    title +
    ' <span class="count">' +
    data.settings[key].length +
    '</span></h2><div class="setting-values">' +
    (data.settings[key]
      .map(
        (v, i) =>
          '<span class="setting-value" draggable="true" tabindex="0" data-setting-key="' +
          key +
          '" data-index="' +
          i +
          '"><span>' +
          h(v) +
          '</span><button class="button" data-setting-remove="' +
          key +
          '" data-index="' +
          i +
          '" aria-label="Retirer ' +
          h(v) +
          '">' +
          icon("close", "mini") +
          "</button></span>",
      )
      .join("") || '<span class="meta">Aucune valeur</span>') +
    '</div><form class="setting-add" data-setting-add="' +
    key +
    '"><input class="full" maxlength="60" placeholder="' +
    placeholder +
    '" aria-label="' +
    placeholder +
    '"><button class="outline" data-setting-add="' +
    key +
    '">' +
    icon("plus") +
    "Ajouter</button></form></section>";
  $("#main").innerHTML =
    hero("Paramètres", h(projectName())) +
    '<div class="settings"><section class="setting"><h2 class="section-title">' +
    icon("edit") +
    'Arbitre</h2><form class="setting-add"><input id="me" class="full" maxlength="80" value="' +
    h(data.me) +
    '" aria-label="Nom de l’arbitre"><button class="outline" data-act="save-me">' +
    icon("save") +
    'Enregistrer</button></form><p class="setting-note">Sources « Arbitrage ' +
    h(data.me || "…") +
    " – date » · propre à cette machine</p></section>" +
    settingLists.map(list).join("") +
    "</div>";
}
// Actions des boutons.
onAction({
  settingAdd: async (d, t) => {
    const input = t.form.querySelector("input"),
      value = input.value.trim();
    if (!value) return;
    setBusy(true);
    data.settings = await api("/api/settings", {
      [d.settingAdd]: [...data.settings[d.settingAdd], value],
    });
    render();
    $('[data-setting-add="' + d.settingAdd + '"] input').focus();
  },
  settingRemove: async (d) => {
    setBusy(true);
    const list = [...data.settings[d.settingRemove]];
    list.splice(Number(d.index), 1);
    data.settings = await api("/api/settings", { [d.settingRemove]: list });
    render();
  },
});
onAct({
  "save-me": async () => {
    setBusy(true);
    await api("/api/me", { name: $("#me").value });
    await load();
    toast("Nom enregistré.");
  },
});
