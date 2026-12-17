// Paramètres partagés du projet (arbitr.config.json) et nom de l'arbitre.
import { undecided, unspecified } from "../shared/model.js";
import { first, requireThat, sql } from "./core.js";

// Paramètres partagés du projet (arbitr.config.json, fournis par le CLI).
const defaultSettings = {
  stakeholders: [],
  priorities: ["P1", "P2", "P3"],
  deliveries: ["V1", "V2", "V3"],
  // Jalons des évolutions, distincts des livraisons.
  milestones: ["V1", "V2", "V3"],
  sourceKinds: ["Réunion", "Document client", "Échange écrit", "Arbitrage"],
};
// Version en cours (currentDelivery) : une des livraisons, sinon "".
export function settings(env = {}) {
  const stored = env.SETTINGS?.get?.() || {};
  const set = Object.fromEntries(
    Object.entries(defaultSettings).map(([k, v]) => [
      k,
      Array.isArray(stored[k]) && stored[k].every((x) => typeof x === "string") ? stored[k] : v,
    ]),
  );
  set.currentDelivery = set.deliveries.includes(stored.currentDelivery) ? stored.currentDelivery : "";
  return set;
}
// Nom de l'arbitre sur cette machine : réglé dans les paramètres, sinon celui de git.
export async function me(db, env = {}) {
  const row = await first(db, "SELECT value FROM local_settings WHERE key='name'");
  return row ? row.value : env.AUTHOR || "";
}
export async function setMe(db, b) {
  const name = typeof b.name === "string" ? b.name.trim() : "";
  requireThat(name.length <= 80, "Nom trop long.");
  await sql(db, "INSERT OR REPLACE INTO local_settings(key,value) VALUES('name',?)", name).run();
  return { name };
}
export async function saveSettings(b, env) {
  requireThat(env.SETTINGS?.set, "Paramètres non modifiables ici.", 500);
  const labels = {
    stakeholders: "parties prenantes",
    priorities: "priorités",
    deliveries: "livraisons",
    milestones: "jalons",
    sourceKinds: "catégories de sources",
  };
  const next = {};
  for (const [k, label] of Object.entries(labels)) {
    if (b[k] === undefined) continue;
    requireThat(
      Array.isArray(b[k]) && b[k].length <= 50 && b[k].every((v) => typeof v === "string"),
      "Liste attendue pour les " + label + ".",
    );
    const list = [...new Set(b[k].map((v) => v.trim()).filter(Boolean))];
    requireThat(list.every((v) => v.length <= 60), "Valeur trop longue dans les " + label + ".");
    requireThat(k !== "deliveries" || !list.includes(undecided), "« " + undecided + " » est déjà proposé pour la livraison.");
    requireThat(k !== "milestones" || !list.includes(unspecified), "« " + unspecified + " » est déjà proposé pour le jalon.");
    next[k] = list;
  }
  if (b.currentDelivery !== undefined) {
    const deliveries = next.deliveries || settings(env).deliveries;
    requireThat(
      b.currentDelivery === "" || deliveries.includes(b.currentDelivery),
      "Version en cours inconnue : choisir une des livraisons.",
    );
    next.currentDelivery = b.currentDelivery;
  } else if (next.deliveries && !next.deliveries.includes(settings(env).currentDelivery)) {
    // Livraison retirée : elle n'est plus la version en cours.
    next.currentDelivery = "";
  }
  await env.SETTINGS.set(next);
  return settings(env);
}
// Routes POST de l'interface : (db, corps, env).
export const routes = {
  "/api/settings": (db, b, env) => saveSettings(b, env),
  "/api/me": (db, b) => setMe(db, b),
};
