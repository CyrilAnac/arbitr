// Type et propriétés d'une carte, tags.
import { allProps, categories, evolution, included, maturities, maxTags, normalTag, scopes, typeProps, undecided, unspecified } from "../shared/model.js";
import { option, Problem, requireThat } from "./core.js";
import { settings } from "./settings.js";

// Type d'une carte ; une question ouverte n'en est pas un.
export function cardType(c) {
  requireThat(
    !["Question", "Question ouverte"].includes(c),
    "Une question ouverte n'est pas une carte : la poser avec open_questions.",
  );
  return option(c, categories, "type (category)");
}
// Tags normalisés (normalTag), doublons retirés. Liste JSON en base. strict :
// un tag trop long ou un tag de trop est refusé, sinon coupé.
export function tagList(v, strict = true) {
  if (typeof v === "string")
    try {
      v = JSON.parse(v);
    } catch {
      v = v.split(",");
    }
  if (v == null) v = [];
  requireThat(Array.isArray(v), "Tags : liste attendue.");
  const tags = [];
  for (const t of v) {
    requireThat(typeof t === "string", "Tags : texte attendu.");
    const tag = normalTag(t);
    if (!tag) continue;
    requireThat(!strict || tag.length <= 40, "Tag trop long (40 caractères au plus) : « " + tag.slice(0, 60) + " »");
    if (!tags.includes(tag.slice(0, 40))) tags.push(tag.slice(0, 40));
  }
  requireThat(!strict || tags.length <= maxTags, "Tags : " + maxTags + " au plus.");
  return tags.slice(0, maxTags);
}
// Propriétés d'une carte. Les listes viennent des paramètres ; une valeur que
// la carte porte déjà reste acceptée si elle a été retirée des paramètres depuis.
// Une propriété qui ne s'applique pas au type de la carte reste vide.
export function properties(x, env, current = {}) {
  const set = settings(env);
  const applies = typeProps[x.category ?? current.category] ?? allProps;
  const keep = (list, value) =>
    value && value !== undecided && value !== unspecified && !list.includes(value) ? [...list, value] : list;
  // Valeur vide : celle de la carte, sinon la valeur par défaut (type changé).
  const pick = (k, fallback) => x[k] || current[k] || fallback;
  // Périmètre : évolution sans indication. Livraison d'une carte incluse,
  // jalon d'une évolution ; l'autre reprend sa valeur par défaut.
  const scope = applies.includes("scope") ? option(pick("scope", evolution), scopes, "périmètre") : "";
  const delivery =
    scope === included
      ? option(
          x.delivery ?? (current.scope === included ? current.delivery : undecided) ?? undecided,
          [undecided, ...keep(set.deliveries, current.delivery)],
          "livraison",
        )
      : undecided;
  const milestone =
    scope === evolution
      ? option(
          x.milestone ?? (current.scope === evolution ? current.milestone : unspecified) ?? unspecified,
          [unspecified, ...keep(set.milestones, current.milestone)],
          "jalon",
        )
      : unspecified;
  const before = current.stakeholders ? JSON.parse(current.stakeholders) : [];
  let parties = x.stakeholders ?? before;
  // La carte telle que l'état la renvoie : liste encodée en JSON.
  if (typeof parties === "string")
    try {
      parties = JSON.parse(parties);
    } catch {}
  requireThat(Array.isArray(parties) && parties.length <= 30, "Parties prenantes : liste attendue.");
  const allowed = [...new Set([...set.stakeholders, ...before])];
  // Toutes les valeurs refusées sont signalées ensemble.
  const problems = [];
  const check = (f) => {
    try {
      return f();
    } catch (e) {
      if (!(e instanceof Problem)) throw e;
      problems.push(e.message);
    }
  };
  const result = {
    maturity: applies.includes("maturity")
      ? check(() => option(pick("maturity", maturities[0]), maturities, "maturité"))
      : "",
    priority: applies.includes("priority")
      ? check(() =>
          option(x.priority ?? current.priority ?? "", ["", ...keep(set.priorities, current.priority)], "priorité"),
        )
      : "",
    stakeholders: applies.includes("stakeholders")
      ? JSON.stringify([...new Set(parties.map((v) => check(() => option(v, allowed, "partie prenante"))))])
      : "[]",
    scope,
    delivery,
    milestone,
    tags: JSON.stringify(check(() => tagList(x.tags ?? current.tags)) ?? []),
  };
  requireThat(!problems.length, problems.join(" ; "));
  return result;
}
