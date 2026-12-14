// Modèle commun au serveur, au CLI et à l'interface : types, propriétés et identifiants.
// Type de l'information (category) et propriétés de la carte.
// Les questions ouvertes ne sont pas des cartes : elles ont leur section (questions).
export const categories = ["Fonctionnalité", "Règle métier", "Décision projet", "Glossaire"];
// Propriétés qui s'appliquent à chaque type ; les autres restent vides.
export const allProps = ["maturity", "priority", "stakeholders", "scope", "delivery"];
export const typeProps = {
  Fonctionnalité: allProps,
  "Règle métier": allProps,
  "Décision projet": ["maturity", "priority", "stakeholders"],
  Glossaire: [],
};
export const maturities = ["Réflexion", "Décidé", "Implémenté"];
export const scopes = ["À préciser", "Inclus", "Non inclus"];
// Un ticket se crée depuis une fiche « Décidé ».
export const decided = "Décidé";
// Livraison : seulement pour un périmètre « Inclus », sinon « À définir ».
export const undecided = "À définir";
// Identifiants courts : WIKI-<ref> pour une fiche du wiki, Q-<ref> pour une question.
export const wikiRef = (n) => (n ? "WIKI-" + n : "");
export const questionRef = (n) => (n ? "Q-" + n : "");
// Une fiche publiée est en vigueur (décidée ou implémentée), en réflexion
// (rien de décidé : rangée à part, à ne pas implémenter) ou archivée.
const reflection = "Réflexion";
export const ficheStatus = (r) => (r.archived_at ? "archivée" : r.maturity === reflection ? "en réflexion" : "en vigueur");
export const ficheRank = (r) => ["en vigueur", "en réflexion", "archivée"].indexOf(ficheStatus(r));
